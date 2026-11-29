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

## Clinic stream (L-P1-1 electronic lab order, Clinic half; 30 Nov 2026)
Built in `clinics-management` (branch `kiorex`, merged to `main` with [skip ci]); details in `clinics-management/Docs/LAB_ORDERS_CLINIC.md`, decision in `_docs/adr/ADR-086-clinic-electronic-lab-order.md`, human items NH-LBO-1..7 in `Docs/KIORLY_NEEDS_HUMAN.md`. Contracts 1.17.0 vendored (tarball in `vendor/`, schemas and examples in `apps/api/openapi/events/`).
- Done: immutable versioned `LabOrderSnapshot` (canonical JSON, SHA-256, validity from policy with 30 day fail-safe, prescriber identity and licence, PLATFORM_ATTESTED); catalogue search with nullable LOINC/lab-code mapping and provenance, free text flagged unmapped; fail-closed prescriber gate (own setting, default ENFORCE), consent token, restricted-test policy table; cancel, amend with supersession, repeat, duplicate detection; real token revocation and public check page; `LabOrderIssued/Cancelled/Superseded` via the outbox; inbound signed route for `LabOrderStatusChanged`, `LabResultReleased`, `LabStructuredResultsShared`, `LabCriticalEscalated`, `LabReportRevoked`; doctor UI (composer, orders list, detail, trend like-with-like, critical acknowledgement, follow-up link, withdrawn notice), EN/AR, RTL, light/dark.
- What the other streams must do: Lab/Kiorex send `sourceRef = Clinic order id` in `LabOrderStatusChanged`, post events to `/marketplace/v1/lab-order-documents/events` and the lab feed to `/directory`; Lab verifies the order (digest, validity, cancel/supersede) before accepting; a contract event for the critical acknowledgement is missing.
- Tests executed (local, synthetic, DB `kiorly_lab_orders_test` :5433 and `kiorly_e2e_lab`): API unit 1616 pass 0 fail (19 new: snapshot, validity, policy, trend, contract 1.17.0 validation incl. the 8 contract examples); API integration against the real DB 24 new pass (gate OFF/WARN/ENFORCE paths, consent, policy, duplicates, amend/cancel/repeat, 10-way concurrent issue and cancel, parallel amends, immutability and tamper, uniform 404, cross-tenant, inbound events, withdrawal, critical ack, follow-up) plus all 42 existing clinical and nurse-lab integration tests pass (66 total); web unit 239 pass (3 new, EN/AR parity); Playwright on a private stack 7 of 7 pass (unverified doctor blocked, verified doctor issues, status, results, trend, withdrawal, critical ack, follow-up, cancel revokes the check page, Arabic RTL dark, axe clean on the list). `tsc` clean in api and web, eslint clean on new files, migration applies on a fresh database and Prisma reports no drift.
- Not done: staff app screen (Clinic orders screen does not exist in `kiorly`), telemedicine orders, patient external-order upload, external-doctor intake API, admin UI for gate/policy/mapping, LOINC data, legal signature, order PDF. Nothing deployed or pushed.

---
## Progress log: Lab programme, stage 2 (kiorly-lab session, 30 Nov 2026)
All in `kiorly-lab` (main), committed, not pushed, not deployed. Suites last run after the compliance commit: API unit 369 pass, API e2e 307 pass, 0 fail (baseline 351 / 269). Playwright `/verify` spec: 14 pass on a private stack.
| Item | Status | Where |
|---|---|---|
| Contracts 1.17.0 vendored | done | `kiorly-lab/vendor` |
| 1a LabReportRevoked via outbox, closed reason | done | ADR-080 |
| 1b maker-checker on revoke (+ policy default, exception flag) | done | ADR-080 |
| 1c LabStructuredResultsShared on consented vault release | done (needs the vault's consent reference, `vaultConsentToken`) | ADR-080 |
| 1d Playwright `/verify` spec (found and fixed two 360 px overflows) | done | `apps/web/e2e/verify.spec.ts` |
| L-P0-4 gateway credential, rotation, expiry, dedupe, unmatched queue, device registry | done (no real device was connected; nothing is HARDWARE_VALIDATED) | ADR-081 |
| L-P0-6 payment/clinical separation and commission tests | done | `payment-clinical-separation.e2e.test.ts` |
| L-P0-8 ENTERED_IN_ERROR, measuring range, instrument intervals | done (qualified `>limit` reporting not built) | ADR-082 |
| L-P0-5 critical fallback | done | ADR-083 |
| L-P0-7 specimen exception path, global id | done | ADR-084 |
| L-P0-9 SLI endpoint and KPI definitions | done; targets are unvalidated proposals | ADR-085, `Docs/KPI_DEFINITIONS.md` |
| L-P0-2, L-P0-3, D-L05 facility verification, policy layer, switches, scenario N | done; platform reviewer screens are not in this repo | ADR-087 |
Defaults applied from LAB_FOUNDER_DECISIONS: D-L01 (nothing verified without evidence), D-L02 (restricted tests need a referral once a rule exists; no list shipped), D-L05 (three switches, off for standalone), D-L06 (existing critical chain unchanged), D-L10 (HMAC attestation, unchanged).
