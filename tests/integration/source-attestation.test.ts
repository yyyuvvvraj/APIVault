import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { ApiStatus, AuthMethod, SourceKind, VerificationStatus } from "../../src/generated/prisma/client";
import { getPrisma } from "../../src/lib/db";
import { attestOfficialSources } from "../../src/lib/catalogue/source-attestation";

const prisma = getPrisma();
const prefix = `attest-${randomUUID().slice(0, 8)}`;

async function createCandidate(slug: string) {
  const homepageUrl = `https://${slug}.example.test`;
  const documentationUrl = `${homepageUrl}/docs`;
  const api = await prisma.api.create({
    data: {
      slug, name: slug, summary: "Fixture for source attestation.",
      provider: { create: { slug: `${slug}-provider`, name: slug } },
      homepageUrl, documentationUrl,
      status: ApiStatus.ACTIVE, verificationStatus: VerificationStatus.PENDING_REVIEW,
      authMethods: { create: [{ method: AuthMethod.UNKNOWN }] },
      sources: { create: [
        { sourceKind: SourceKind.OFFICIAL_HOMEPAGE, url: homepageUrl },
        { sourceKind: SourceKind.DOCUMENTATION, url: documentationUrl },
        { sourceKind: SourceKind.PRICING, url: `${homepageUrl}/pricing` },
      ] },
    },
    include: { sources: true },
  });
  const sourceId = (kind: SourceKind) => api.sources.find((source) => source.sourceKind === kind)!.id;
  return {
    api,
    selection: {
      apiId: api.id,
      homepageSourceId: sourceId(SourceKind.OFFICIAL_HOMEPAGE),
      documentationSourceId: sourceId(SourceKind.DOCUMENTATION),
    },
  };
}

after(async () => {
  await prisma.api.deleteMany({ where: { slug: { startsWith: prefix } } });
  await prisma.apiProvider.deleteMany({ where: { slug: { startsWith: prefix } } });
  await prisma.$disconnect();
});

test("attestation marks only homepage and docs, records a revision and publishes nothing", async () => {
  const { api, selection } = await createCandidate(`${prefix}-ok`);
  await prisma.$transaction((tx) => attestOfficialSources(tx, selection, "reviewer-1", "Opened both links"));

  const saved = await prisma.api.findUniqueOrThrow({
    where: { id: api.id }, include: { sources: true, revisions: true },
  });
  assert.equal(saved.verificationStatus, VerificationStatus.PENDING_REVIEW);
  assert.equal(saved.publishedAt, null);
  for (const source of saved.sources) {
    const attested = source.sourceKind !== SourceKind.PRICING;
    assert.equal(source.isOfficial, attested);
    assert.equal(source.checkedAt !== null, attested);
  }
  assert.equal(saved.revisions.length, 1);
  assert.match(saved.revisions[0]!.summary ?? "", /reviewer-1: Opened both links/);

  await assert.rejects(
    prisma.$transaction((tx) => attestOfficialSources(tx, selection, "reviewer-1", "Again")),
    /already attested/,
  );
});

test("attestation is refused when the reviewed links changed", async () => {
  const { api, selection } = await createCandidate(`${prefix}-changed`);
  const documentationUrl = `${api.homepageUrl}/new-docs`;
  await prisma.api.update({
    where: { id: api.id },
    data: { documentationUrl, sources: { create: [{ sourceKind: SourceKind.DOCUMENTATION, url: documentationUrl }] } },
  });
  await assert.rejects(
    prisma.$transaction((tx) => attestOfficialSources(tx, selection, "reviewer-1", "Opened both links")),
    /links changed/,
  );
  assert.equal(await prisma.apiSource.count({ where: { apiId: api.id, isOfficial: true } }), 0);
});
