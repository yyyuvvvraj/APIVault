# Changelog

## [Unreleased]

### Security
- Check authorization inside every admin page. Previously only the shared layout checked it, and a client-navigation request could return a page's data without running the layout.

### Fixed
- Stop reporting an outage when the free hosted instance is asleep and Render rate-limits the uptime check. The run now warns that nothing was checked.

### Added
- Add a limited `reviewer` role that can only attest official sources, a script to create one, and rules for AI-assisted source review. Attestations now record the reviewer's name.
- Research the current public-apis snapshot, and map 16 more of its categories that clearly match existing APIVault categories.
- Add Transportation, Health, Sports, Shopping and Jobs categories.
- Skip staged candidates whose homepage already belongs to another catalogue entry.

### Changed
- Choose better documentation links for discovery leads: blog, pricing, changelog and sign-up pages no longer count as API documentation.

## [0.4.1] - 2026-12-30

### Added
- Browse more than 2,000 unverified discovery leads at `/discover` and through the read-only discovery API, kept separate from verified APIs.
- Verify and publish catalogue records automatically when official evidence, live HTTPS, provider-domain and duplicate checks all pass.
- Research and stage high-priority discovery leads for maintainer review.
- Let maintainers attest official homepage and documentation sources in batches of up to 25 from the verification queue. Attestation records a revision and never publishes; the automated verifier still runs its own checks.
- Page through the whole verification queue instead of stopping at 200 records, and count it from the database.
- Summarise published and held records, with hold reasons, in each automated verification run.
- Validate the syntax of every GitHub Actions workflow YAML file during repository hygiene checks.
- Add a manually gated isolated PostgreSQL restore-drill workflow with explicit target confirmation and migration-history validation.
- Add scheduled CodeQL static analysis for JavaScript/TypeScript and Go on development and release branches.
- Add scheduled encrypted PostgreSQL backup and reproducible catalogue release-count workflows for v0.5.0 readiness.

### Changed
- Redesign the public site and admin console with a new dark interface and responsive navigation.
- Run database migrations once per hosted deploy, retrying short lock timeouts.

### Fixed
- Wait for the sleeping hosted instance to wake before the uptime check and automated verification, instead of failing on HTTP 429.
- Stop discovery imports from overwriting verified or attested records. A staging import had removed official sources from eight published APIs and hidden them.
- Keep the container on Node.js 24, matching `.nvmrc` and the supported engine range.
- Build discovery review pages for every lead instead of a fixed 2,500.
- Report the weekly catalogue count as a warning while it is below 1,000. The manual `enforce_1000` gate still fails.
- Let the backup workflow use the existing `DATABASE_URL` secret when dedicated backup credentials are not set.
- Accept API submissions, profile changes and API key changes from the hosted site. The same-origin check compared browsers against the server's internal address and rejected them all.
- Run browser tests again on current GitHub runners by updating Playwright, and run them for every application change.
- Update `cross-spawn` to clear its command-injection advisories.
- Let the backup workflow upload the encrypted file its container creates.
- Build the container image again. Its build context excluded a script that `npm run build` needs.

### Known limitations
- This is a 0.x prerelease, not a general-availability launch.
- Short-lived encrypted CI artifacts are staging only and do not satisfy durable off-site backup or restore-drill acceptance.
- The 1,000-API gate remains open until a generated report and human curation review prove at least 1,000 distinct eligible APIs.

## [0.4.0] - 2026-11-10

### Added
- Contributor submission and private tracking journeys, opt-in public profiles, tested privacy controls, and a more actionable moderation queue with auditable reviewer decisions.
- Resumable, bounded catalogue imports with dry-run validation, durable batch checkpoints, idempotent upserts, dataset provenance, duplicate/conflict reporting, and operator-visible recovery diagnostics.
- Operational views for moderation age, catalogue freshness, and import quality.

### Security
- Enforce administrator authorization at the Server Action mutation boundary, with browser coverage that replays an administrator mutation as a non-admin and verifies no database change.
- Restrict the authentication rate-limit test override to the isolated CI E2E environment; production throttling remains enabled.

### Quality
- Expand browser coverage for contributor submission, moderation transitions, profile privacy, and direct Server Action authorization.
- Exercise PostgreSQL importer recovery and same-run concurrency with the Go race detector.

### Known limitations
- This is a 0.x prerelease, not a production/GA launch. Hosted monitoring, external alert delivery, automated backup scheduling, and an isolated restore drill remain operational readiness work for the 0.5.0 beta gate.
- No third-party source-specific ingestion adapters ship in this milestone. The importer accepts operator-supplied manifests; the curated starter manifests use `NOASSERTION` at dataset level and do not claim redistribution rights. Imported candidates remain pending/unverified until explicit maintainer review.

## [0.3.0] - 2026-11-04

### Added
- Playground requests now expose the exact request URL, response size, and a copyable cURL command for reproducible integrations.
- Developer API reference covers pagination, combined filters, conditional requests, response metadata, error handling, rate-limit retries, and safe API-key usage with cURL, JavaScript, and Python examples.
- API-key management explains the read-only scope and shows key creation and usage metadata alongside expiry and revocation state.

### Changed
- Align the development package and OpenAPI document versions with the 0.3.0 developer-platform milestone.


All notable changes to APIVault will be documented here.

The format is based on Keep a Changelog, and this project will use Semantic Versioning for stable releases.

## [0.2.0] - 2026-11-04

### Changed
- Catalogue discovery now matches every search term across API names, providers, categories, tags, and descriptions, then ranks exact and high-signal matches ahead of broad text matches.
- Catalogue search ranking uses stable featured, verification-date, update-date, and name tie-breakers; token matches accumulate across independent metadata fields and punctuation around search terms is ignored.
- Public listings and detail lookups require HTTPS homepage and documentation URLs plus official HTTPS homepage evidence, alongside the existing verification, publication, category, and authentication prerequisites.

### Quality
- Search ranking, tokenization, whitespace normalization, and multi-filter public visibility have deterministic unit and PostgreSQL integration coverage.

## [0.1.0] - Unreleased

### Added
- Moderator inbox flags likely duplicate API submissions using normalized homepage URLs or matching provider/name pairs; hints remain advisory and never auto-reject submissions.
- API detail pages show catalogue review freshness, the next review due date, and a clear note distinguishing review metadata from live availability.
- Verification queue evidence checks now require official documentation, pricing, and authentication sources where applicable, and flag missing or older-than-180-day official source review timestamps.
- One-command local setup script that creates a local environment, generates a local-only auth secret, starts PostgreSQL, applies migrations, and seeds starter categories.
- Contributor quickstart, architecture diagrams, and a staged 0.2.0–0.5.0 delivery roadmap with explicit acceptance gates.
- Optional read-only API keys with hash-only storage, expiry, revocation, last-used tracking, and per-key throttling while preserving anonymous access.
- Private account key management, opt-in public contributor profiles, authenticated API submissions, and contributor submission history.
- Developer documentation, live API playground, and a served OpenAPI document.
- PostgreSQL backup/restore scripts, operations runbook, and scheduled/manual uptime smoke-check workflow.
- Additional curated API records supplied as a review-only dataset; imports remain pending maintainer verification.

### Security
- Add production HSTS and an initial report-only Content Security Policy for observation before enforcement.

## [0.0.1] - 2026-11-03

### Added
- PostgreSQL-backed fixed-window rate limiting for all public v1 REST endpoints, with atomic cross-instance updates, hashed client identifiers, 429 responses, retry guidance, and opportunistic bucket cleanup.
- Unit and PostgreSQL concurrency integration coverage for API rate-limit enforcement and window resets.
- Enable the initial v0.0.1 release tag to pass stable-branch ancestry validation and publish a multi-platform GHCR image.
- Add tag-driven GitHub Releases with stable-branch ancestry, package-version, and changelog validation.
- Run application, browser E2E, Docker smoke-test, and repository-hygiene workflows for pull requests targeting any branch, including stacked PR bases.
- Database-backed /api/health/ready endpoint with sanitized 200/503 responses and unit coverage for healthy and unavailable database states.
- Global baseline HTTP security headers for MIME sniffing, framing, referrer policy, and unused browser permissions, with automated configuration tests.
- OpenAPI 3.1 JSON contract for the public v1 API routes, query parameters, pagination, and error responses.
- Weekly Dependabot monitoring for npm, Go modules, Docker images, and GitHub Actions, with grouped npm update pull requests.
- Admin verifier health page with recent per-API check history, failure details, and stale-observation warnings.
- Optional Go API homepage verifier worker with authenticated internal endpoints, SSRF protections, health-check history, and Alpine container image.
- Playwright Chromium browser tests and a dedicated CI workflow for admin login, protected-route access, API creation/verification/publication, and submission moderation.
- PostgreSQL-backed integration tests for catalogue persistence, public visibility rules, submission workflows, transaction rollback, and concurrent reviewer decisions.
- Initial Next.js application scaffold, PostgreSQL / Prisma canonical catalogue, category seed, and local Docker environment.
- Public catalogue browsing, search, filtering, API detail pages, and read-only versioned REST routes.
- Better Auth administrator sign-in with public registration disabled and protected admin console.
- Admin API lifecycle, evidence-gated verification, community submission moderation, and revision history.

### Fixed
- Prevent concurrent submission reviewers from overwriting a newer moderation decision using status-conditional updates.
- Align Docker build and runtime stages with the supported Node.js 24 engine range.
- Make the PostgreSQL Compose healthcheck use configured database credentials.
- Clear the previous verification timestamp when an approved community UPDATE returns an API to pending verification.

### Changed
- Require relevant documentation updates in the same pull request as implementation changes.
- Document PostgreSQL-backed rate limiting and the trusted reverse-proxy client IP requirement.
