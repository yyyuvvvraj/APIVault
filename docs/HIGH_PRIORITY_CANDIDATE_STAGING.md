# High-priority candidate staging

This workflow closes the gap between the report-only high-priority audit and the
canonical APIVault catalogue.

## Run

1. Open **Actions → Stage high-priority APIs for maintainer review**.
2. Enter the ID of a successful **High-priority verification evidence audit** run.
   Records whose homepage host is already in the catalogue under another slug are
   skipped, so a newer source snapshot does not add the same API twice.
3. Set **confirm_stage** to true and dispatch.

The workflow downloads the immutable audit artifact, validates its complete
manifest, runs the Python safety tests and Go importer tests, performs an
importer dry run, then imports in resumable batches of 100.

## Safety guarantees

- Every imported API must be `PENDING_REVIEW`; `VERIFIED` is rejected.
- Every source must remain `isOfficial=false`; the workflow cannot attest
  provider ownership.
- Featured records, duplicate slugs, duplicate provider homepage hosts,
  missing categories/auth classification, and non-HTTPS evidence are rejected.
- Records that are already verified, or that have an attested official source, are
  skipped unchanged.
- No verifier or publication endpoint is called.
- The admin verification queue is where a maintainer inspects each staged API,
  confirms official ownership and API-specific metadata, and records the review.

A successful staging run increases the canonical catalogue's review backlog,
not the verified or published count. Verification and publication remain
separate operations and continue to use the existing strict lifecycle policy.
