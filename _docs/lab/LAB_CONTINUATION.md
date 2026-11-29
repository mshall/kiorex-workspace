# Laboratory programme: continuation file

Last updated 30 Nov 2026 (stage 1). Read this first when resuming. Source spec: the founder's "MASTER IMPLEMENTATION PROMPT" (transcript `4b62abbd-15dd-4d07-9114-584bae6ad2ed.jsonl` of the originating session, last user message starting with that title).

## Documents (all under `_docs/lab/` unless noted)
`LAB_GAP_ANALYSIS.md` (98 rows) · `LAB_BACKLOG.md` (architecture, P0/P1/P2, critical path, ownership) · `LAB_FOUNDER_DECISIONS.md` (D-L01..D-L12) · `_docs/adr/ADR-064-lab-report-verification-v2.md` · `_docs/adr/ADR-065-laboratory-engine-extends-kiorly-lab.md` · `kiorly-lab/Docs/REPORT_VERIFICATION.md`.

## Completed in stage 1
- Discovery, gap matrix, architecture recommendation, backlog, founder decisions.
- **L-P0-1 Report verification v2** in `kiorly-lab` (see ADR-064): migration `20270326090000_report_verification_v2`, `modules/release/report-verification.ts`, `reports.service.ts` (sign, verifyByRef, checkDocument, verifyPublic, verificationOf, revoke, release/delivery guards), `release.controller.ts` routes with Postgres throttle, `report-pdf.ts` prints the code, `config/app-config.ts` key and keyring, web `/verify` page EN/AR, openapi regenerated, docs, NEEDS_HUMAN NH-LB-050..052.

## Test results (executed 30 Nov 2026, local, synthetic data, test database on :5433)
| Suite | Command (in `kiorly-lab/apps/api`) | Result |
|---|---|---|
| API unit | `npm run test:unit` | 351 pass, 0 fail (includes 4 new) |
| API e2e | `npm run test:e2e` | 269 pass, 0 fail (includes 10 new in `report-verification.e2e.test.ts`) |
| Web unit | `npm test` in `apps/web` | 101 pass |
| Typecheck, lint | `tsc --noEmit` (api), `tsc -b --noEmit` and eslint on the changed page (web) | clean |
| Docs | `npm run docs:check` | ok |
Not run: Playwright (needs the private stack), a real browser check of the verify page, mobile, accessibility on the new page, the other repos' suites (nothing else was changed).
Environment note: the local test database had been migrated from an earlier edit of the catalogue migration and lacked `CatalogueArchiveBatch.detail`, which made 3 existing catalogue tests fail with 500 before any change of mine. I added the column to the local test DB only (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS "detail" JSONB`). A fresh database from the committed migrations has it; no repo file was changed for this.

## Known issues and limits
See "Known limits" in `REPORT_VERIFICATION.md`: revocation does not reach Kiorex or Clinic copies, no maker-checker on revoke, no shared portal, UI not browser-tested. Gap rows are classifications from evidence cited in the matrix; rows marked "listing" need a deeper trace before their item starts. Google Drive documents were not reviewed.

## Not done (everything else in the backlog)
Next by dependency: L-P0-4 (gateway hardening: message dedupe, unmatched queue, key rotation, device registry; no dependency), L-P0-6 (payment/clinical separation and commission tests), L-P0-7 (specimen exception path), then L-P0-2 and L-P0-3 once D-L01 and D-L02 are answered.

## Repos and state
`kiorly-lab` (main): changes committed in one commit (see git log). `kiorex-v2` root (main): `_docs/lab/*`, ADR-064/065, handoff pointer. Nothing deployed, no tofu apply, no secrets, no push. Unrelated untracked items left alone: `kiorly-lab/apps/web/e2e/screenshots/`, `kiorex-account/.../12-reduced-motion.spec.ts`, `test-results/`, `clinics-management` pay screenshots.

## Deployment note for whoever deploys Lab next
Set `REPORT_ATTESTATION_KEY` (32+ chars, from the secrets manager) and optionally `REPORT_ATTESTATION_KID` first; run `prisma migrate deploy` (additive: one table, one enum, one trigger function). Rollback: the old API ignores the table; the migration is safe to leave in place. Do not deploy without the founder's go-ahead.


## Kiorex stream (30 Nov 2026, kiorex-platform, not pushed, not deployed)

Built (commits in kiorex-platform `main`): contracts 1.17.0 vendored; consumers of `LabStructuredResultsShared` and `LabReportRevoked`; Diagnostic Wallet (unit families, trends, family and caregiver access, secure share, PDF, UNVERIFIED uploads, OCR flag off); lab comparison with commission-blind ranking and verified-only accreditation; electronic lab orders (Kiorex telemedicine via Clinic, external doctor intake, claim code); lab fee by origin and settlement lines; web, mobile (EN/AR) and a read-only ops facility queue. Five launch-locked flags, `kiorex.lab_bookings` untouched. Docs: `kiorex-platform/Docs/DIAGNOSTICS_AND_WALLET.md`; ADR-076..079.

Needs from other streams: (1) Kiorly Lab to post facility verification state to `POST /lab/facility-records` (product key `kiorly-lab`; fields in the doc) once L-P0-2 exists; (2) Lab contract addition to `InboundLabOrder`: optional `electronicOrder {labOrderId, version, digestSha256}` so the Lab can verify an order; (3) Lab to send `LabStructuredResultsShared` only with consent evidence, `performingLab`, `method`, `ucumUnit`; (4) optional `turnaroundHours` and `coordinatedWith` per test in the Lab test listing; (5) Clinic to call the telemedicine order endpoint with a verified prescriber.
