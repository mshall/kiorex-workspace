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
All in `kiorly-lab` (main), committed in small commits, not pushed, not deployed. Docs: `kiorly-lab/Docs/LAB_ENGINE.md`, `KPI_DEFINITIONS.md`, `FEATURE_MATRIX.md` section 11, `NEEDS_HUMAN.md` NH-LB-053..062, `openapi.json` (499 paths). ADRs 080 to 090 in `_docs/adr` (allocated with `scripts/adr-new.sh`).

## Test results (executed 30 Nov 2026, local, synthetic data)
| Suite | Result (baseline) |
|---|---|
| API unit (`npm run test:unit`) | 388 pass, 0 fail (351) |
| API e2e (`npm run test:e2e`) | 342 pass, 0 fail (269) |
| Web unit (`npm test`) | 101 pass (101) |
| Playwright `/verify` (private stack, 14 tests: valid, superseded, revoked, unknown, typed code, document check, EN/AR, light/dark, 360 and 1280 px, axe) | 14 pass |
| Typecheck (api, web), eslint on changed web files, `docs:check`, fresh-database migration chain plus schema diff | clean (only the pre-existing `ReferenceLabTest.searchText` index shows in the diff) |

| Item | Status | ADR |
|---|---|---|
| Contracts 1.17.0 vendored | done | |
| 1a to 1d revoke event, maker-checker, structured results, `/verify` browser spec (two real 360 px overflows found and fixed) | done | 080 |
| L-P0-4 gateway credential, rotation, expiry, message dedupe, unmatched queue, device registry | done, no real device | 081 |
| L-P0-6 payment/clinical separation, commission eligibility | done (tests) | |
| L-P0-8 ENTERED_IN_ERROR, measuring range, instrument intervals | done | 082 |
| L-P0-5 critical fallback | done | 083 |
| L-P0-7 specimen exceptions, global id | done | 084 |
| L-P0-9 indicators and KPI definitions | done, targets unvalidated | 085 |
| L-P0-2, L-P0-3, D-L05 facility verification, policy layer, three switches, scenario N | done | 087 |
| Electronic lab order intake (lab half), reflex authorisation | done | 088 |
| L-P1-5 Lab Network | done | 089 |
| Inventory, quality, deterministic AI assist (+ eval set), consolidated reporting, scheduled export, storefront, inbox model | done (API only) | 090 |

## Pending, and exactly why
- **Web screens** for network, facility, policy, on-call, storefront, inbox, audits, inventory additions: not built (API and tests only; one release-channel option and locale keys were added).
- **Other repositories** (not touched): Kiorex vault and Clinic must consume `LabReportRevoked`, issue the vault consent reference, send electronic orders; kiorex-platform ops needs the facility reviewer screens; the shared verify portal (D-L03).
- **Needs people or paid services**: real analyzer validation and a test instrument (D-L11, NH-LB-053); counsel and QA for verification documents, Egypt rule lists, retention, critical window (D-L01, D-L02, NH-LB-056); pathologist sign-off on measuring ranges and `<`/`>` reporting (NH-LB-054); the critical-result chain (D-L06); models and an AI evaluation set for any model-based assist (D-L08); WhatsApp Business and templates (D-L11); PSP and an inter-lab payment rail (L-P1-7); FHIR mapping layer (L-P1-13, D-L09) not started; central procurement and consolidated accounting (second half of L-P1-11) not started.
- **Not claimed anywhere**: hardware, clinical or regulatory validation, availability or scalability figures, accreditation, legal signature.
- Known limit: the sending lab's patient report does not merge received results (they are viewable and verifiable, read-only).

## Deployment note for whoever deploys Lab next
Everything from stage 1 still applies (`REPORT_ATTESTATION_KEY`). New migrations are additive (see `LAB_ENGINE.md`); the old API ignores them. `AI_ASSIST_ENABLED` stays unset. Do not deploy without the founder's go-ahead.


---
## Integration stream (30 Nov 2026, integration owner; nothing pushed, nothing deployed)
Closes the cross-stream gaps the four Wave 1 streams listed. Decision record: `_docs/adr/ADR-092-lab-integration-1180-kiorex-relay-and-gap-closure.md`. Contracts 1.18.0 (additive; tag `v1.18.0`; registry publish deferred) is vendored by kiorly-lab, kiorex-platform and clinics-management. kiorly-pharmacy still vendors 1.16.0 (it consumes no lab event; left alone).

### Gaps closed
| Gap (from the stream notes) | Where it is closed |
|---|---|
| Lab cannot verify an order | `electronicOrder {labOrderId, version, digestSha256}` on `InboundLabOrder`; Lab refuses fail closed: not received, digest or version differs, expired, cancelled, superseded, rejected, already used, tests not ordered. Kiorex hands the lab the issuer's own envelope when the patient books, and refunds on refusal. |
| Status events lack the Clinic order id | `labOrderId` on `LabOrderStatusChanged`; sent for desk-accepted and booked electronic orders; Kiorex rewrites `sourceRef` to the Clinic order id on the way to the Clinic; the Clinic also matches on `labOrderId`. |
| Lab results to Kiorex lacked consent evidence | `consentEvidence` on `LabStructuredResultsShared`; the Lab sends values only with it, with `performingLab`, `method` (instrument) and a `ucumUnit` from an allow-list (unknown = omitted). Found by the e2e: Kiorex never sent the vault consent reference, so values never flowed; `vaultConsentToken` added to the inbound order and sent by Kiorex. |
| `turnaroundHours`, `coordinatedWith` | On `GET /tests` (turnaround from the lab's TAT; coordinated tests declared by the lab, new column). |
| No critical acknowledgement event or route | Event `LabCriticalAcknowledged` (Clinic, on acknowledgement, in the same transaction, no values or note); Kiorex relays it; Lab `POST /integration/v1/critical-acknowledgements` acknowledges only a matching alert of the same organisation (else 404 and escalation continues). |
| Lab never posted facility state | Lab outbox event on every decision, delivered to `POST /lab/facility-records` with the product key (retried, never dropped); Kiorex route already existed. A same-millisecond event-id collision that could lose the newer state was found and fixed. |
| Clinic order events did not reach Kiorex, Lab events did not reach the Clinic | Kiorex stores a Clinic order for a LINKED patient (flag on), forwards lab events to the issuing Clinic's `/marketplace/v1/lab-order-documents/events` without the Kiorex subject, never for an external doctor's order. |
| Telemedicine endpoint unused | The Clinic calls it for a visit that came from a Kiorex telemedicine booking, with its own order id and the prescriber it verified (best effort, audited; the event path remains the fallback). |
| Ops facility queue read-only | Maker-checker proposals: one ops user proposes, a different one confirms, the Lab decides (ADR-087) and its refusal is recorded. API only. |

### Test counts (executed 30 Nov 2026, local, synthetic data; baseline -> after)
| Repo | Suite | Baseline | After |
|---|---|---|---|
| kiorex-contracts | `npm test` | 482 | 489 (7 new in `lab-1.18.test.ts`; version-range assertions widened), lint and build clean |
| kiorly-lab/apps/api | unit | 388 | 398 |
| | e2e (real database) | 342 (341 on the first baseline run: one pre-existing flake in `tenancy-rbac` audit test, a random id matching `/85/`; green on rerun) | 350 (8 new in `integration-contract-1180.e2e.test.ts`) |
| | tsc, `docs:check`, openapi regenerated (500 paths) | clean | clean |
| kiorex-platform/apps/api | unit | 2099 pass, 2 fail on the first run | 2110 pass, 1 fail: `url-policy` (web routes `/:cc/preferences`, `/:cc/invite/:code` added by another stream's uncommitted web work; not this change). The other failure was my own import-boundary violation, fixed. |
| | integration, narrowed to lab, nurse-lab, diagnostics-orders, webhooks, flag-off contract and the new spec | | 6 suites, 92 pass (10 new in `lab-integration-1180.int.spec.ts`). The other ~127 integration files were NOT run: one file takes minutes on this machine. `diagnostics-wallet.int.spec.ts` has a pre-existing flake (`not.toMatch(/90/)` on base64 ciphertext). |
| clinics-management/apps/api | unit | 1616 | 1621 (4 new in `kiorex-lab-order-sync.node.test.ts`) |
| | integration (real DB `kiorly_lab_orders_test`): lab orders, KCV204 hand-off and related | 24 in `lab-orders.integration.test.ts` | 25 there (ack event, `labOrderId` matching), 28 across the three files run |
| e2e (real Clinic + Kiorex + Lab over HTTP, own databases) | `test/41-lab-orders-cross-product.e2e.ts` | n/a | 8 pass. The first seven steps passed on two consecutive runs; the facility step was added after and has run once (it is one-shot per database); earlier runs failed on test-script mistakes only (demo password, identity verification step, wallet field names), not on product code |

### What the e2e covers (spec scenarios B, C, H, I, N where the stack allows)
Doctor issues in the Clinic; Kiorex stores it for the linked patient; the patient books exactly the ordered test; the Lab verifies and links it and the Clinic learns the lab order id; collection, result, validation, release to KIOREX_VAULT; values in the wallet, PHI-free link in the vault, report and values at the ordering doctor; critical result escalated, acknowledged by the doctor, acknowledged at the lab as `issuer:...` (no value or note in the lab audit); revocation withdraws the wallet record and the Clinic copy; the lab's facility state reaches Kiorex over the signed product-key route (VERIFIED then REVOKED, shown as not verified); a STANDALONE lab writes no outbox rows and resumes when INTEGRATED. Run: `npm run test:lab-orders` in `e2e` (needs Passport: `scripts/up.sh --only=passport`).

### Gaps left, and why
- **Ops facility decision with two real ops identities** is tested with fakes (2 of the 10 Kiorex integration tests) but not on the real stack: the dev IdP has one ops user. No ops screen exists.
- **Critical alerts reach the ordering doctor only at escalation level 1** (contract minimum); a level-0 event is a safety decision (NH-LB-065).
- **`kiorex.lab_orders` depends on `kiorex.telemedicine`**, so Clinic-issued orders need both flags (founder decision, ADR-092).
- **A Clinic order for a patient without a LINKED Kiorex account is not stored in Kiorex** and cannot be booked through Kiorex; the doctor's route for such a patient is the paper or link flow. **A doctor's order reaches a lab only through the patient's booking**: a lab-direct hand-over from the Clinic does not exist.
- **Telemedicine sync** needs a catalogue code on every test (free text tests are not sent that way) and the Clinic's control-plane credentials; not run against the real stack (the e2e visit is not a telemedicine booking).
- **Product key for the Lab** must be provisioned (NH-LB-063). **Web screens** for Lab facility, the ops queue and the doctor's critical inbox are not built by this stream. The remaining ~127 Kiorex integration files, Playwright, real devices, real SMS or WhatsApp, a real PSP: not run. Nothing here is clinical, legal or regulatory validation.

### Repos and commits (local only)
kiorex-contracts `e575525` (tag `v1.18.0`); kiorly-lab `35b5a19`, `044100b`; kiorex-platform `68c7b95`; clinics-management branch `kiorex` `7eb97c29`, merged into `main` `1861857a` with [skip ci] (not pushed); root: ADR-092, e2e stack script and test, this section. Untouched on purpose: the founder's own Clinic checkout and data, `kiorly-lab/apps/web`, `apps/gateway`, other sessions' uncommitted work in kiorex-platform.

---
## Web screens for the Lab programme (kiorly-lab/apps/web, 30 Nov 2026)
Built in `kiorly-lab/apps/web/src/features/lx` (commits `6ec76a2`, `f64373f`, `9475f47`, `9146106`, local only, not pushed, not deployed). Manual: `kiorly-lab/Docs/LAB_STAFF_SCREENS.md`. Screens: facility verification and accreditation, policy rules, participation switches, Lab Network (partners, offers, quotes, referrals with custody, received results read-only, B2B invoices, disputes, settlement), critical fallback (on-call, outage, manual escalation, delivery problems), devices (gateway keys, device registry with a validation badge that never overstates, unmatched results), electronic order intake with reflex authorisation, report revocations, specimen exceptions, KPI dashboard, storefront (settings, public page `/s/<name>`, bookings), inbox (mock), multi-branch reports and scheduled exports, stock safety, audits and competency. EN and AR (Arabic machine-drafted, NH-LB-067), light and dark, 360 to 1280 px, nav gated by permission.

Tests run (30 Nov 2026, local, synthetic data): web unit 136 pass (baseline 101, 35 new); `tsc -b` clean; eslint clean on all changed web files; production `vite build` ok; Playwright `playwright.lx.config.ts` on a private stack (database `lab_lx_e2e`, API 3296, web 5296) 39 of 39 pass: facility 7, Lab Network 7, critical fallback 5, devices 5, electronic order intake 6, misc (KPI, storefront with a public booking, inbox, revocation with two signatories, specimen exceptions, consolidated and scheduled, audits and evidence, stock safety, layout) 9. Every layout test covers EN and AR (RTL), light and dark, 360 and 1280 px, axe serious and critical = 0 and no horizontal scroll. Facility approval goes through the real signed platform route. Browser testing found and fixed real mismatches (outage and KPI definition response shapes, dispute roles).

Not done or not covered: no real analyzer, WhatsApp account, payment rail or accreditation exists, so none is claimed; stock safety has only empty-state and validation browser tests (no lots created in the browser); management review form, competency record and the inbox 24 hour window have no browser test; the platform reviewer screens (NH-LB-057) are elsewhere; the Arabic needs a native review.

### Web needs from API
Small additions that would make the screens complete, for the integration session (the web files do not depend on them; each degrades as noted):
1. `GET /network/invoices` should include each invoice's `payments` (`id, amount, method, reference, confirmedAt`). Today the issuing lab has no way to learn a payment id, so the Confirm payment button appears only if the field is present. Without it a reported payment cannot be confirmed from the screen.
2. `GET /network/disputes` rows have `invoiceId` only. Please add `invoiceNumber`, `currency` and `role` (ISSUER or PAYER). The screen now joins with `/network/invoices` and infers the role from `raisedByOrgId`.
3. `POST /analyzers/unmatched/:id/assign` takes an internal `specimenId`. A staff member has the barcode, not the id: accept `specimenBarcode` or add `GET /specimens/lookup?barcode=`.
4. `GET /staff/lookup` needs `collection.manage` and `GET /staff` needs `staff.manage`; people with `specimens.exception` or `quality.manage` need a list of active staff for witness, auditor and competency pickers. Please allow `specimens.exception` and `quality.manage` on `/staff/lookup`. The screens fall back to typing a staff id.
5. `GET /ops/sli/definitions` titles, definitions and targets are English only. Add `titleAr`, `definitionAr` (or a key) so the KPI screen can show Arabic.
6. `GET /instruments` should include `deviceModelId` and the validation status, so the device registry does not call `/analyzers/instruments/:id/validation` once per instrument.
7. `GET /critical/delivery-issues` rows have `alertId` and a masked recipient only: add the order number and analyte name so staff know which alert a failure belongs to.
8. `GET /policy/rules` and `GET /critical/on-call` show creators and staff by id only: add `createdByName` so the maker-checker screens can say who proposed.
9. `GET /facility` does not say who submitted (`submittedBy`) or give the reviewers' references; only the history does. A `submittedByName` would help the "who is waiting for whom" text.
10. `PUT /storefront` rejects going live without terms and tests (`STOREFRONT_INCOMPLETE`). The screen now checks this before sending; keep the code stable.


---
## Section 48 documentation set (30 Nov 2026, docs only)
Written from code and the notes above; nothing deployed, no claim of hardware, clinical or regulatory validation.
- `LAB_ARCHITECTURE.md` (Mermaid diagrams) · `LAB_OWNERSHIP_AUTHORITY.md` · `LAB_FHIR_MAPPING.md` (mapping only) · `LAB_REGULATORY_ARCHITECTURE.md` (platform attestation vs legal signature) · `LAB_HARDWARE_MATRIX.md` (SIMULATED only; detail in `LAB_HARDWARE_COMPATIBILITY.md`) · `LAB_READINESS_MATRIX.md` · `LAB_AI_ROADMAP.md`
- Manuals (EN): `manuals/README.md`, `manuals/STAFF.md`, `manuals/DOCTORS.md`, `manuals/PATIENTS.md`, `manuals/ADMINS.md`


---
## Staff app: electronic lab orders screen (30 Nov 2026, local only, not pushed, no native build)
App: `kiorly/` (plain "Kiorly", `com.kiorly.app`). Screen `app/(tabs)/(more)/clinic/lab-orders.tsx` (route `/clinic/lab-orders?patientId=`), opened from a new "Lab orders" button on the patient page (doctor roles only). Logic in `src/modules/clinic/labOrders.ts`, strings in `src/i18n/modules/clinic-lab-orders.ts` (EN/AR, Western digits, RTL and light/dark through the app's existing theme and components).
- **Real Clinic routes used (no invented endpoints):** `GET /clinical/lab-orders?patientId=`, `GET /clinical/lab-orders/:id` (versions, results, critical alerts), `GET /clinical/lab-orders/critical?status=OPEN`, `GET /clinical/lab-orders/catalogue?q=`, `POST /clinical/lab-orders` (draft), `PATCH /:id`, `POST /:id/issue`, `/:id/amend`, `/:id/cancel`, `/:id/repeat`, `POST /critical/:id/acknowledge`, `GET /clinics` (clinic id fallback; patient `homeBranchId` and the user's `branchId` come first).
- **Statuses:** draft, ordered, sent to lab (lab `AWAITING_COLLECTION`), in progress, resulted, critical (open critical alert, listed first), cancelled. Actions mirror the server rules: edit/issue a draft; amend/cancel only while no results; repeat once issued.
- **Gates shown, not hidden:** `PRACTITIONER_NOT_VERIFIED` (403) gets its own banner and the saved draft is kept (retry only re-issues, never re-creates); `LAB_TEST_RESTRICTED` (422) lists the blocked tests with classification and reason; `LAB_ORDER_DUPLICATE` offers "Issue anyway" which resends with `acknowledgeDuplicates`; consent missing, feature flag off, results already released, not the owner each have a message. Error codes are read from the body `errorCode` (the API does not map it to `code`).
- **Fail closed:** writes use `api.*` directly, never the offline queue (`mutate`/`enqueue`). Offline disables every write and says nothing was sent or saved; a lost answer says the outcome is unknown and to check the list (issue is idempotent server-side). Reads keep the app's cached copy with a stale marker.
- **Tests (local, synthetic):** new `lab-orders-logic.test.ts` and `lab-orders-screen.test.tsx`: 49 tests pass (screen 13, logic and strings the rest). Whole app suite 63 suites, 517 tests pass. `tsc --noEmit` clean.
- **Not covered:** not run on a device or simulator (no visual check of the sheets in RTL/dark beyond component tests); no encounter linkage (orders are created at patient level, `encounterId` omitted); result trend/analyte history endpoints (`/patients/:id/analytes`, `/trend`) and follow-up linking are not surfaced yet; a nurse role sees the list read-only; the doctor-role gate uses the existing `canSignClinical` roles and the server scope `orders.lab_radiology` stays authoritative.

---
## Gateway enrolment and worklist, FHIR R4 export, central procurement (kiorly-lab/apps/api, 30 Nov 2026)
Decision record: ADR-093. Local only, not pushed, not deployed, synthetic data. FHIR mapping: `kiorly-lab/Docs/FHIR_MAPPING.md`. Open items: NH-LB-068 to NH-LB-072.

**1. Gateway endpoints the agent already called (L-P0-4 follow-up).** `POST /analyzers/gateway/enrol` (one-time code, single conditional update, new key, instruments of the site returned, one generic 401 for every failure, refused before consumption when the flag is off) and `GET /analyzers/gateway/worklist?instrumentId=` (received specimens at the gateway's site with tests still to run, analyzer codes, opaque patient reference, section filter, 500 cap). Staff side: `POST/GET /analyzers/gateways/:id/enrolment-codes`, `POST .../:codeId/revoke`; revoking a gateway revokes its pending codes. Response shapes match `apps/gateway/src/cloud/client.ts` and its stub.
`test/gateway-agent.e2e.test.ts` (5 tests) includes the **real gateway agent against the real API** (child process importing `apps/gateway`, no stub): enrol, worklist, simulated device over MLLP, queue, upload, result row in the database, order leaves the worklist.

**2. L-P1-13 FHIR R4 read-only export.** Patient, ServiceRequest, Specimen, Observation, DiagnosticReport, `GET` only, per-organisation switch default OFF (`/fhir-export/settings`), `fhir.read`, tenant and branch scoped, audited by count, released results only, withdrawn results `entered-in-error` without values, no UCUM or profile claim. **Mapping only: not validated, not conformance tested, not certified.**

**3. L-P1-11 second half.** Central procurement (`/procurement/requests`, approve with maker-checker, `/procurement/consolidated`, `/procurement/order` creating one draft purchase order per supplier through the existing inventory service in one transaction) and `GET /reports/accounting-consolidated` (reuses `FinanceService.summary` per branch and total, reconciliation block, unallocated send-out and commission, purchase orders as commitments). Switch default OFF (`/chain-management/settings`). New permissions `procurement.approve` (OWNER, LAB_DIRECTOR, FINANCE) and `fhir.read`.

### Tests run (30 Nov 2026, local database `kiorly_lab_test`)
| Suite | Result |
|---|---|
| `npm run typecheck` (apps/api, after `prisma generate`) | clean |
| API unit (`test:unit`) | 412 pass, 0 fail (14 new: FHIR mapping 7, procurement rules 5, worklist 2) |
| API e2e (`test:e2e`, real PostgreSQL, whole suite) | 371 pass, 0 fail, 66 suites (21 new: gateway enrolment, worklist and real agent 5, FHIR 8, central procurement and accounting 8) |
`apps/gateway` tests and typecheck were not re-run and no gateway file was changed by this work (its `src/main.ts` mode change was already there). The web app, the Clinic and Kiorex were not touched.

### Not done or not verified
- The agent's request signature headers are sent but not verified by the API (NH-LB-072); no rate limit on the public enrol route.
- FHIR never went through the HL7 validator or a partner (NH-LB-068); units without UCUM, specimen types without SNOMED (NH-LB-069).
- No web screens for enrolment codes, procurement, the two switches or the accounting summary; no browser test. No automatic distribution to branches after receipt (existing transfers only); no spending limit on approval (NH-LB-070); the accounting summary is not an audited statement (NH-LB-071).
- A branch-restricted user was tested for procurement and accounting only; FHIR branch scoping is by the same `labIds` filter but has no restricted-user test.
- `apps/gateway/src/cloud/client.ts` still labels enrol and worklist "PROPOSED" in comments (and ADR-091 item 9 and `LAB_GATEWAY.md` say the same): update those words when the gateway stream next edits them.

### Web needs from API (for the web session)
1. Gateway screen: button "Create enrolment code" (`POST /analyzers/gateways/:id/enrolment-codes`, show `code` once with `expiresAt`), list and revoke codes.
2. Settings: two switches, `/fhir-export/settings` and `/chain-management/settings` (GET `dashboard.read`, PUT `settings.manage`).
3. Procurement screens: requests (create, submit, cancel), approval queue, consolidated view, "order" button; accounting consolidated report.
4. Error codes to translate: `ENROL_CODE_INVALID`, `CENTRAL_PROCUREMENT_DISABLED`, `SELF_APPROVAL_NOT_ALLOWED`, `ITEM_HAS_NO_SUPPLIER` (carries `items`), `REQUESTS_NOT_APPROVED`, `NOTHING_TO_ORDER`, `PROCUREMENT_ILLEGAL_TRANSITION`, `PROCUREMENT_REQUEST_NOT_FOUND`, `GATEWAY_REVOKED`, `ENROL_CODE_USED`.

### Commits (local only)
kiorly-lab: see `git log` (message "feat(lab): gateway enrolment and worklist endpoints ... "); root: ADR-093 and this section.

---
## Clinic follow-ups (30 Nov 2026, clinics-management, nothing deployed)
Closes the five Clinic items the L-P1-1 section listed as not done. Decision: `_docs/adr/ADR-094-clinic-lab-order-followups-telemedicine-outside-orders-pdf.md`. Manual: `clinics-management/Docs/LAB_ORDERS_CLINIC.md` ("Follow-ups"). Human items NH-LBO-8 to 12.

| Item | Where | Result |
|---|---|---|
| 1 Telemedicine lab orders | `POST /clinical/lab-orders/telehealth/:appointmentId`; plain draft route tagged and checked the same way; `lab-telehealth.ts` | same snapshot, gate, consent, policy, duplicates; only the visit's doctor or a supervisor; live or 72 h after an attended visit; snapshot `visit` key only for these orders |
| 2 Patient external-order upload | signed marketplace `POST /marketplace/v1/lab-order-documents/external-uploads`; staff list, document, reject, adopt | stored UNVERIFIED (DB CHECK); no snapshot, token or outbox event; reaches a lab only when a verified Clinic doctor adopts it into a normal draft |
| 3 External-doctor intake API | `POST /api/v1/public/lab-order-intake/orders`; `LAB_INTAKE_PARTNERS` | HMAC over the raw body, one-time nonce, 5 min skew, per-address failure budget (10 per 10 min), 60 per key per minute, one uniform 401, one-time patient code with one uniform 404, doctor name and licence required and never verified; replay by idempotency key |
| 4 Admin UI for policy and restricted tests | `/lab-orders/policy`; `GET/POST/DELETE /clinical/lab-orders/policy` | EN/AR, RTL, light/dark, 360 px, axe clean; gate mode shown (platform-set); loosening needs the organisation owner and a reason, audited |
| 5 Order PDF | `GET /clinical/lab-orders/:id/pdf`; button on the order page | issued snapshot, full SHA-256, version, QR to the check page; token revoked by cancel and amend; never worded as a legal signature; no secret = no PDF |

Deployment notes: additive migration `20270312090000_lab_orders_origin_external_intake` (enums, `ExternalLabOrder`, `ExternalLabClaimCode`, three nullable `ClinicalOrder` columns, one CHECK). New env: `LAB_INTAKE_PARTNERS` (`keyId:secret:tenantId,...`, from the secrets manager), `LAB_PDF_TOKEN_SECRET` (32+ characters; `JWT_SECRET` is the fallback). The upload route has its own 8 MB JSON limit. Rollback: the old API ignores the new tables and columns.

Tests executed (30 Nov 2026, local, synthetic data, private Postgres :5441): new API unit 19 pass; new API integration 28 pass (real DB, repeated 3 times); existing lab and nurse-lab integration 36 pass; web unit string parity 4 pass (1 new); new Playwright spec 4 pass and existing lab spec 7 pass on a private stack; live HTTP smoke 12 checks pass. Full private CI mirror on merged `main` 81ed3c8d (identical tree pushed): web unit 245 pass; API unit 1673 tests, 1671 pass, 0 fail, 2 skipped; API integration 708 tests, 707 pass, 0 fail, 1 skipped; money-coverage 273 pass; golden Playwright 3 pass; typecheck clean; openapi export current. The mirror's first runs found two real problems that were fixed: free-form bodies needed `BoundedObjectPipe`, and `origin/main` 4952e0fa (dental) failed `module-boundaries` until `dental` was registered in `platform/module-contexts.ts` (added in the same push).

Pushed: clinics-management `kiorex` f25291c2, `main` 81ed3c8d (`[skip ci]`).

Interpretation to confirm: "routed to a lab only through the existing external-order path" is implemented as adoption into the normal issue path (the Clinic has no other external path); Kiorex's partner intake is untouched.


---
## Web screens: FHIR export, central procurement, branch accounting (kiorly-lab/apps/web, 30 Nov 2026)
Local commit only, not pushed, not deployed, synthetic data. Screens (all on the real routes of ADR-093, nothing invented): **FHIR export** `/fhir-export` (switch status and toggle with confirmation, FHIR version and resource list, per-resource search request with patient/count/page, bundle summary, JSON preview, download, read by id, capability statement, mapping notes, permanent "mapping only, not validated, not certified, no profile" wording; permission `fhir.read`); **Central procurement** `/procurement` (requests with create/submit/cancel, approval queue with maker-checker and reject reason, consolidated view with per-branch split, supplier totals, estimated cost, "create draft purchase orders" with the `ITEM_HAS_NO_SUPPLIER` message; approver tabs need `procurement.approve`); **Branch accounting** `/chain-accounting` (per-branch rows, total, unallocated send-out and commissions, reconciliation, "not an audited statement", date range; `billing.read`). Files: `src/features/lx/{FhirPage,ProcurementPage,ChainAccountingPage,SwitchCard,chain-pure}`.

Nav rule: each module needs its permission AND its per-organisation switch ON; while OFF it is hidden except for people with `settings.manage` (they need the screen to turn it on; the page then explains it is off and disables everything). EN/AR with RTL, light/dark, 360 to 1280 px, loading, empty and error states, new error codes translated.

Tests (30 Nov 2026): web unit **156 pass** (baseline 136, 20 new); `tsc -b` clean; eslint (whole web, max-warnings 0) clean; `vite build` ok; Playwright `playwright.chain.config.ts` on a private stack (database `lab_chain_e2e`, API 3297, web 5297) **10 of 10 pass**: FHIR 3 (off by default and hidden for others; on, export, download, read by id, metadata, validation, withdrawn-free released Observation; off again plus layout matrix), procurement 5 (switch, branch-manager create/validate/submit, maker-checker and reject reason, consolidated and no-supplier stop then draft purchase order, layout and switch-off), accounting 2 (off/on rows, total, reconciliation, range check, permission; branch-restricted user sees one branch, layout matrix). Layout matrix is EN and AR, light and dark, 360 and 1280, axe serious/critical = 0, no horizontal scroll.

Not done or not covered: FHIR paging past page 1 and a restricted-user FHIR scope have no browser test; the accounting test used expenses only (no invoices, so revenue is zero in the browser; revenue maths is covered by the API e2e); enrolment-code screens for the gateway are still missing (item 1 of "Web needs from API" above); Arabic is machine-drafted and needs native review; the FHIR page cannot show a real partner test because none exists (NH-LB-068). Note: `seedLab` in `e2e/lx-helpers.ts` gained an optional `edition` argument (default unchanged).


---
## Diagnostics marketplace: Playwright patient flows (kiorex-platform, 30 Nov 2026)
Local commit `1329cc8` in `kiorex-platform` (not pushed, not deployed, synthetic data). New: `apps/web/playwright.dx.config.ts`, `apps/web/e2e/dx/` (`stack.mjs`, `diagnostics.spec.ts`, `dx-helpers.ts`, `sync-providers.cjs`), `apps/api/test/dx-fakes.ts` (fake Clinic and fake Lab on ephemeral ports, the same contract-faithful fakes the API tests use). Run: `node e2e/dx/stack.mjs up && npx playwright test -c playwright.dx.config.ts; node e2e/dx/stack.mjs down` from `apps/web` (Node 26).

Private stack: databases `dx_kiorex` and `dx_account` (a clone of the dev Passport database), Passport :4930, Kiorex API :4933 (built to `e2e/dx/.api-dist`), web :5930. Nothing on the shared stack is touched. The launch-locked flags are switched with TEST-FIXTURE gate rows on the throwaway database only (OFF also removes the dev seed's own `DEV-ONLY` rows there).

**12 tests, 12 pass, three runs in a row (12, 12, 12) on one stack** (runs are re-runnable: the spec resets the facility record and counts relative to existing orders). Covered: flag OFF (API answers 403 `FEATURE_DISABLED`, not 404, on compare, wallet, orders and the external intake; every screen shows the unavailable state); the same OFF check again after the gates are removed at runtime; browse and compare (complete coverage first, partial lab lists what is missing, "not verified" until the Lab feeds a VERIFIED unexpired facility record, order unchanged by accreditation); choose a lab from the comparison, book the exact tests with home collection, pay with the Kiorex Pay sandbox fake checkout (returns to the booking), result released, structured values with a CRITICAL_HIGH potassium shown with original value, unit and method, PDF download, trends tab, secure share link; a second booking cancelled before payment; telemedicine order (signed Clinic call) listed, one tap to compare exactly those tests, nothing booked; external doctor order using the code the patient generates in the app (a raw account id is refused 400); withdrawn report shows the banner and no values; EN and AR (RTL) at 375 and 1280 px, no horizontal scroll, on `/lab`, `/lab/compare`, `/lab/orders`, `/wallet` and the report.

Checks: `tsc -b` clean in `apps/web` (and `tsc --noEmit` clean in `apps/api` with the new fake launcher), eslint clean on the new files. No product bug was found in lab or diagnostics code, so no product fix was needed. Two honest limits: "order with wallet" is interpreted as the Diagnostic Wallet (results); labs have no stored-value payment method, so the only payment path tested is Pay sandbox. Not covered: axe accessibility on these pages, real PSP, real Lab and Clinic (fakes), real devices, mobile app (Expo) screens.

Environment note: the shared `node_modules` was missing `@kiorex/patient-identity` (a later `npm install` by another session had dropped it) so the API would not compile; it was restored by unpacking the vendored `vendor/kiorex-patient-identity-0.1.1.tgz` into `node_modules/@kiorex/`. The unrelated eRx test `test/records.int.spec.ts` RC-02 was not touched or run.
