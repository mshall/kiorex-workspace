# Radiology programme: test execution results

Run 30 Nov 2026 on the founder's Mac, Node 24.15, local PostgreSQL 18 on port 5433 (a throwaway database per test file, dropped afterwards; no other database touched). Command: `cd kiorly-radiology && npm test` and `npm run typecheck` (TypeScript 5.9.3, strict, clean).

| Suite | Tests | Pass | Fail |
|---|---|---|---|
| vertical-framework | 14 | 14 | 0 |
| radiology-domain | 29 | 29 | 0 |
| edge-gateway | 7 | 7 | 0 |
| interop-fhir | 6 | 6 | 0 |
| radiology-adapters (Orthanc REST, Kiorex Pay, inventory; against in-process fakes) | 4 | 4 | 0 |
| architecture fitness functions | 8 | 8 | 0 |
| radiology-api e2e (modes 7, security 15, resilience 14, http 5 including a perf probe and the web UI static route) | 41 | 41 | 0 |
| **Total** | **109** | **109** | **0** |

The API e2e suite was run three times in a row, all green. Bugs the tests found and I fixed during the run: audit hash chain broke because Postgres reorders JSON keys (now canonical JSON); an event handler path that moved a study mismatch nowhere (new `STUDY_HOLD` state); a test helper that returned an aborted transaction to the pool (test bug).

What the tests exercise: the four operating modes end to end; referral forgery, replay, tamper and paper trust; tenant isolation by raw SQL and by id (IDOR); department scoping; token tampering and expiry; report signing authority and immutability; patient access; image-access tokens; malicious upload types; configuration guards (self-granted entitlements, locked flags, retention floor, rollback); audit immutability and chain; marketplace bypass and disconnection with in-flight bookings; concurrent booking and transition races; equipment breakdown; PACS outage, retry, duplicates, corruption and patient mismatch; Kiorex downtime with outbox retry, backoff and dead letter; payments including failure, duplicate and refunds; amendments; critical-finding escalation with provider failure; database failure and killed connections; backup and restore with `pg_dump`; the Edge Gateway queue (encryption, restart, duplicates, outage, reconciliation); FHIR mapping shape checks.

Performance probe (local, indicative only, not a capacity claim): 120 concurrent booking requests over 6 machines, pool of 10: about 100 ms total, p50 about 59 ms, p95 about 95 ms.

**Not run, and why:** regression suites of Clinic, Pharmacy, Lab, Kiorex platform and the e2e kx-test (no code of theirs was changed by this programme; running them concurrently with other sessions would share the same local databases and ports); any test against real equipment, a real PACS, a real PSP, WhatsApp or SMS, or the live kx-test environment; browser UI tests (no UI exists); DAST, SAST, container and dependency scanning; load tests beyond the probe above; disaster-recovery drills beyond the local dump and restore. Simulators prove protocol handling logic only and say nothing about real device behaviour.

## Pass 2 (30 Nov 2026): adapters, UI, contracts, regression of other products

- UI smoke: served from the API and opened in the in-app browser: tabs switch, Arabic toggles `dir=rtl`, no console errors under the strict CSP. Not an accessibility audit and not tested on devices; the static-route test checks CSP, traversal refusal and that the UI never uses innerHTML.
- Adapters are verified against in-process fakes of the documented Orthanc REST and a generic Pay REST shape ONLY. Nothing here proves interoperability with a real Orthanc, a real modality or the real Kiorex Pay.
- kiorex-contracts 1.19.0 (five radiology events, additive): 493 of 493 tests pass (25 files); older version-range assertions widened to accept 1.19.
- Regression, read-only unit suites of the other products (no database, no code changed by this programme): Pharmacy API 335/335, Lab API 398/398, Clinic API 1614 pass, 1 fail, 2 not passed or failed (of 1617) (one DB-dependent test could not connect; see below). Integration/e2e suites of those products were NOT run: they share local databases with parallel sessions.
- Clinic's one failing unit test ("free-text unresolved items are flagged unavailable in checkRx") is an environment problem, not a regression: it opens a database connection and fails with "SASL: client password must be a string" because this shell has no Clinic DB password. Not investigated further; rerun it with the Clinic's own environment. Kiorex platform unit suite (jest) was started but its result was not captured, so no claim is made for it.

## Pass 4 (1 Dec 2026): PACS (DICOMweb) and Google Drive export

Command: `cd kiorly-radiology && scripts/orthanc-test-env.sh up && npm run typecheck && npm test` (Node 24.15, Postgres 16 on 5433, Orthanc 1.13.1 containers on 18042 and 18043, Chromium via Playwright 1.65, axe-core). Typecheck clean. **All suites green, 0 skipped**:

| Suite | Tests |
|---|---|
| vertical-framework | 21 |
| radiology-domain | 29 |
| dental-domain | 31 |
| edge-gateway | 7 |
| interop-fhir | 6 |
| radiology-adapters (13 real-Orthanc tests, 9 Drive-mock and protocol tests, 3 DICOM/MWL/MPPS unit tests, plus the earlier 4) | 26 |
| architecture fitness functions | 9 |
| radiology-api e2e (earlier 61 + 13 PACS/Drive e2e + 4 web static + 6 browser/axe) | 84 |
| dental-api | 33 |
| **Total** | **246** |

Workspace `platform` fitness suite: 24 of 24 (registry snapshot updated for the two new launch-locked flags, reviewed). With the Orthanc container stopped the Orthanc-dependent tests skip (11 pass, 2 skip in the API file; 2 pass, 11 skip in the adapter file) and `KX_REQUIRE_ORTHANC=1` turns that into a failure for a release gate. Browser tests skip without Playwright and `KX_REQUIRE_BROWSER=1` makes that a failure.

What the new tests exercise and what they found: see `RAD_PACS_DRIVE_INTEGRATION.md` section 7. Defects found and fixed while testing: pacs error classification was logged only for network failures, not for HTTP 401/404/5xx; a constructor that let `undefined` options override defaults (the Drive client then had no `fetch`); a mock fault path that did not finalise a file when the answer was lost; the existing header language button had an accessible name that did not match its visible text (axe `label-content-name-mismatch` in Arabic); an input `pattern` that is an invalid regular expression under the browser's `v` flag.

Not run: any real vendor PACS, a real modality, real Google OAuth and Drive, other products' suites (no code of theirs changed).


## Cross-product regression and end-to-end pass (30 Nov to 1 Dec 2026)
Run locally on Node 24 with the local Postgres on 5433. Synthetic data only. No deploy, no tofu, no live data.

| Suite | Result |
|---|---|
| Clinic mirror, main (07005486) and kiorex (+ seed fix f9a82859) | web 253/253, API unit 1720 pass + 2 skipped, integration 748 pass + 1 skipped, money 273/273, golden E2E green |
| Pharmacy | unit 360, DB e2e 329 (incl. new expiry-day test), web 112; Playwright 145 default-run pass; catalogue, golden, staff specs pass on a clean DB; reference-list 11/11 with its own config |
| Lab | API unit 434, DB e2e 385, web 162, gateway 172; Playwright 213 pass on a seeded DB; reference-tests 11/11, signin 31/31 with their own configs |
| Kiorex platform | integration 1684 pass + 1 skipped (136 suites); web 454, ops 460, widget 13, mobile 352 |
| Contracts | 505/505 |
| Radiology (all packages incl. dental API) | 201/201 |
| Cross-service e2e (private stack, cloned DBs, 60 files) | 558 pass, 0 fail, 55 skipped; 10-resilience 2/2 on the private stack |

Findings and fixes
- Pharmacy web expiry dashboard counted lots expiring today as expired (mobile and sweep did not). Fixed in kiorly-pharmacy 7c25348 with a regression test that fails without the fix.
- e2e D5 (refund after release) asserted an absolute balance on a long-lived dev clinic; it now measures after the release. A historical 24 Nov dev booking (forfeited and also refunded, HELD -20000) remains in the dev ledger; the ledger is append-only and was not edited. Whether the underlying double debit is already fixed in the product has not been confirmed.
- Pharmacy Playwright: the catalogue reset limit (3 per hour by design) is raised for the e2e API server only (a111d52).
- Environment causes, not code: vendored @kiorex/patient-identity not installed and Prisma clients stale after pulling; shared dev DBs polluted by earlier runs; specs that need their own config, private DB or stack.

Not run
- Kiorex platform web Playwright (needs its own real stack on :3000), lab-orders, nurse and security stack variants.
- Real equipment, PACS, clinical, regulatory validation (external).


## Schedule tab and report layouts (1 Dec 2026)

Commit `a587dca` in kiorly-radiology. New read-only `GET /v1/schedule?date=YYYY-MM-DD` (permission `radiology.view`, department-scoped, returns opaque ids and times only, no patient data), a Schedule tab and empty-heading report layouts in the web app.

| Check | Result |
|---|---|
| API: ordered day rows, other day empty, other organisation sees nothing, no patient key in the body, bad date 400, no token 401 | 2/2 pass |
| Browser: day grid, empty day, Arabic switch (RTL), layout adds headings only and no findings text, no CSP violation | pass |
| axe-core WCAG 2.1 A/AA + best practice on the Schedule and Radiologist tabs: light EN, dark EN, light AR, dark AR, 375px phone | 5/5, zero violations, no horizontal scroll |
| Radiology repo, all 9 packages (typecheck + tests) | all pass, 0 skipped |

Nurse (5/5) and lab-orders (8/8) cross-service stack variants also pass. Not covered: drag-to-reschedule calendar, embedded OHIF pane in the editor, real devices.

## 1 Dec 2026 (RIS completion)

See `RAD_COMPLETION_REPORT.md`: kiorly-radiology 290 tests (289 pass, 1 skipped when the runbook is not checked out beside the repo, passes with `RAD_RUNBOOKS_PATH`), staff app 589 Jest tests, all green; browser and axe tests ran (none skipped).
