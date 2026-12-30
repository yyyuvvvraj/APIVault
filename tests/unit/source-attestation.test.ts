import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeAttestationSelection, getAttestationTarget, parseAttestationSelections,
} from "../../src/lib/catalogue/source-attestation";

const homepageUrl = "https://example.test";
const documentationUrl = "https://docs.example.test/api";
const candidate = {
  status: "ACTIVE",
  verificationStatus: "PENDING_REVIEW",
  publishedAt: null,
  homepageUrl,
  documentationUrl,
  sources: [
    { id: "home", sourceKind: "OFFICIAL_HOMEPAGE", url: homepageUrl, isOfficial: false },
    { id: "docs", sourceKind: "DOCUMENTATION", url: documentationUrl, isOfficial: false },
  ],
};

test("a pending record with matching same-provider sources can be attested", () => {
  assert.deepEqual(getAttestationTarget(candidate), {
    state: "ready", homepageSourceId: "home", documentationSourceId: "docs",
  });
});

test("records that already have both official sources need no attestation", () => {
  const sources = candidate.sources.map((source) => ({ ...source, isOfficial: true }));
  assert.equal(getAttestationTarget({ ...candidate, sources }).state, "attested");
});

test("published, inactive, cross-domain, insecure and unmatched records are blocked", () => {
  const blocked = [
    { ...candidate, publishedAt: new Date() },
    { ...candidate, status: "DEPRECATED" },
    { ...candidate, verificationStatus: "VERIFIED" },
    { ...candidate, documentationUrl: "https://docs.other.test" },
    { ...candidate, documentationUrl: "https://notexample.test/docs" },
    { ...candidate, documentationUrl: null },
    { ...candidate, homepageUrl: "http://example.test" },
    { ...candidate, sources: candidate.sources.slice(0, 1) },
  ];
  for (const api of blocked) assert.equal(getAttestationTarget(api).state, "blocked");
});

test("selections round-trip, collapse duplicates and reject malformed input", () => {
  const id = (digit: string) => `${digit.repeat(8)}-${digit.repeat(4)}-${digit.repeat(4)}-${digit.repeat(4)}-${digit.repeat(12)}`;
  const selection = { apiId: id("1"), homepageSourceId: id("2"), documentationSourceId: id("3") };
  const encoded = encodeAttestationSelection(selection);
  assert.deepEqual(parseAttestationSelections([encoded, encoded]), [selection]);
  assert.equal(parseAttestationSelections([encoded, "nope"]), null);
});
