import type { Prisma } from "@/generated/prisma/client";
import { ApiStatus, RevisionAction, VerificationStatus } from "@/generated/prisma/client";
import { sameProviderDomain } from "@/lib/catalogue/provider-domain";

/** Small enough that a maintainer can really open every link in one batch. */
export const ATTESTATION_BATCH_LIMIT = 25;

export const ATTESTABLE_STATUSES: VerificationStatus[] = [
  VerificationStatus.PENDING_REVIEW,
  VerificationStatus.UNVERIFIED,
  VerificationStatus.STALE,
];

type AttestationInput = {
  status: string;
  verificationStatus: string;
  publishedAt: Date | null;
  homepageUrl: string;
  documentationUrl: string | null;
  sources: { id: string; sourceKind: string; url: string; isOfficial: boolean }[];
};

export type AttestationTarget =
  | { state: "ready"; homepageSourceId: string; documentationSourceId: string }
  | { state: "attested" }
  | { state: "blocked"; reason: string };

function httpsHost(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.hostname : null;
  } catch {
    return null;
  }
}

/** Decide whether a maintainer can attest this record's homepage and docs together. */
export function getAttestationTarget(api: AttestationInput): AttestationTarget {
  if (api.status !== ApiStatus.ACTIVE || api.publishedAt ||
      !(ATTESTABLE_STATUSES as string[]).includes(api.verificationStatus)) {
    return { state: "blocked", reason: "record is not an active, unpublished review candidate" };
  }
  const homepageHost = httpsHost(api.homepageUrl);
  const documentationHost = httpsHost(api.documentationUrl);
  if (!homepageHost || !documentationHost) {
    return { state: "blocked", reason: "HTTPS homepage and documentation URLs are required" };
  }
  if (!sameProviderDomain(homepageHost, documentationHost)) {
    return { state: "blocked", reason: "documentation is on a different domain; review it individually" };
  }
  const homepage = api.sources.find((source) =>
    source.sourceKind === "OFFICIAL_HOMEPAGE" && source.url === api.homepageUrl);
  const documentation = api.sources.find((source) =>
    source.sourceKind === "DOCUMENTATION" && source.url === api.documentationUrl);
  if (!homepage || !documentation) {
    return { state: "blocked", reason: "homepage and documentation need separate matching sources" };
  }
  if (homepage.isOfficial && documentation.isOfficial) return { state: "attested" };
  return { state: "ready", homepageSourceId: homepage.id, documentationSourceId: documentation.id };
}

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const selectionPattern = new RegExp(`^(${uuid})\\|(${uuid})\\|(${uuid})$`, "i");

export type AttestationSelection = { apiId: string; homepageSourceId: string; documentationSourceId: string };

/** The form carries the exact sources that were on screen, not just the record. */
export function encodeAttestationSelection(selection: AttestationSelection): string {
  return [selection.apiId, selection.homepageSourceId, selection.documentationSourceId].join("|");
}

export function parseAttestationSelections(values: string[]): AttestationSelection[] | null {
  const selections = new Map<string, AttestationSelection>();
  for (const value of values) {
    const match = selectionPattern.exec(value);
    if (!match) return null;
    selections.set(match[1]!, {
      apiId: match[1]!, homepageSourceId: match[2]!, documentationSourceId: match[3]!,
    });
  }
  return [...selections.values()];
}

/**
 * Record a maintainer's statement that the homepage and documentation belong to
 * the provider. This never verifies or publishes: the automated verifier still
 * runs its live HTTPS, domain and duplicate checks before publication.
 */
export async function attestOfficialSources(
  tx: Prisma.TransactionClient,
  selection: AttestationSelection,
  reviewer: string,
  note: string,
): Promise<string> {
  const include = {
    provider: { select: { name: true } },
    categories: { include: { category: { select: { slug: true } } } },
    authMethods: { select: { method: true } },
    sources: { select: { id: true, sourceKind: true, url: true, isOfficial: true, checkedAt: true } },
  } as const;
  const api = await tx.api.findUnique({ where: { id: selection.apiId }, include });
  if (!api) throw new Error("The API record no longer exists.");

  const target = getAttestationTarget(api);
  if (target.state === "attested") throw new Error("The sources were already attested.");
  if (target.state === "blocked") throw new Error(`Cannot attest: ${target.reason}.`);
  if (target.homepageSourceId !== selection.homepageSourceId ||
      target.documentationSourceId !== selection.documentationSourceId) {
    throw new Error("The links changed after you opened this page. Review them again.");
  }

  const now = new Date();
  await tx.apiSource.updateMany({
    where: { apiId: api.id, id: { in: [target.homepageSourceId, target.documentationSourceId] } },
    data: { isOfficial: true, checkedAt: now },
  });
  const updated = await tx.api.findUniqueOrThrow({ where: { id: api.id }, include });
  await tx.apiRevision.create({
    data: {
      apiId: api.id,
      action: RevisionAction.UPDATED,
      summary: `Official homepage and documentation attested by ${reviewer}: ${note}`,
      snapshot: {
        slug: updated.slug,
        name: updated.name,
        provider: updated.provider.name,
        status: updated.status,
        verificationStatus: updated.verificationStatus,
        publishedAt: updated.publishedAt?.toISOString() ?? null,
        categorySlugs: updated.categories.map((item) => item.category.slug),
        authMethods: updated.authMethods.map((item) => item.method),
        sources: updated.sources.map((source) => ({
          sourceKind: source.sourceKind,
          url: source.url,
          isOfficial: source.isOfficial,
          checkedAt: source.checkedAt?.toISOString() ?? null,
        })),
      },
    },
  });
  return updated.slug;
}
