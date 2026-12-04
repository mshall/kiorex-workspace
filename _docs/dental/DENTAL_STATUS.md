# Kiorly Dental: status, gaps and completion

> **4 Dec 2026: Kiorly Dental now lives in its own repository, `mshall/kiorly-dental` (ADR-107).** Paths below that say `kiorly-radiology/packages/dental-domain` or `kiorly-radiology/apps/dental-*` are the history before the move; the same paths now live in `kiorly-dental`.

Dental is GA (founder decision 4 Dec 2026, kiorly-dental 1079229): base capabilities are on by default, including the waiting-room queue. Each practice opens for patient and clinical work once a Kiorly admin records gate GDN1 (a credentialed dentist's clinical safety review) through `POST /v1/admin/organizations/:id/activation`; until then it shows "pending clinical safety review". Vendor-, counsel- and regulator-dependent flags stay off and launch-locked.

> Consolidated 1 Dec 2026 from 3 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Dental close pass (2 Dec 2026)
2. Kiorly Dental: completion report (1 Dec 2026)
3. Kiorly Dental Management (Kiorly DM): Phase 0 final report (30 Nov 2026)
4. Kiorly Dental: gap analysis (discovery, 30 Nov 2026)

---

## Dental close pass (2 Dec 2026)

Full evidence table, defects and open items are in `_docs/radiology/RAD_STATUS.md`, section 1 (one repository, one pass). Dental-specific results:

- **E16 fixed:** controlled medicines are never drafted, issued or handed to eRx (shared `@kiorex/erx-core` rule injected as a port, plus `DentalConfig.controlledIngredients`, default empty and NEEDS_HUMAN; 422 `CONTROLLED_NOT_PERMITTED`). Red-then-green: 6 domain tests, 1 API test, 1 private-stack check.
- **Events:** the 11 Dental events are registered in `@kiorex/contracts` 1.26.0 under their existing names (privacy class and scope in `events/classification.json`); every emission site is validated against the contract in the test suite. No Kiorex receiver accepts Dental events, so they stay local (they were left PENDING for connected practices before).
- **Inbox:** uniform inbound inbox on the shared engine (dedupe, retry, dead letter, audited replay); `PatientConsentRevoked` revokes the Kiorex patient-app link (marketing and analytics purposes change nothing). Off unless `dental.marketplace` is on and the platform service identity delivers.
- **Private-stack E2E:** visit, odontogram, two-phase plan with consent, treatment, invoice, idempotent payment replay, controlled Rx refused, cross-tenant 404 (all pass). dental-api suite 119 pass, 1 skipped.
- **ADR-101 stage 2 (flag OFF):** reminders and recalls through the Kiorex MessagingHub (`dental.comms_via_hub`, launch-locked; `commsHubMode` shadow or primary; queued in the reminder's own transaction; `dental.messaging` still gates messaging; unlinked patients SKIPPED `HUB_UNREACHABLE`; signed status callback). 5 tests.
- **Not closed:** prosthetic work orders are deliberately not Kiorly Lab orders (biopsies use `PathologyOrderPort`, no Lab adapter yet); no Dental webhook source in Kiorex; no device or simulator run.

---

## Kiorly Dental: completion report (1 Dec 2026)

_Former file: `_docs/dental/DENTAL_COMPLETION_REPORT.md`_

Scope: close every gap in `radiology/RAD_STATUS.md` and the "bigger dental pieces" of the Phase 0 report that can be built in code, as a product for full rollout. Everything is pushed; **nothing is deployed, no `tofu apply` was run, no live data was touched, no secret was added.** Related: `DENTAL_PRODUCT_GUIDE.md`, `DENTAL_PRODUCT_GUIDE.md`, `DENTAL_STATUS.md` (Phase 0), `kiorly-radiology/apps/dental-api/Docs/RUNBOOKS.md`.

### Where the work is

| Repo | Branch | Commits (all `[skip ci]`, additive migrations only) | What |
|---|---|---|---|
| kiorly-radiology | main | `a5bf9da`, `e0c0bf2` and earlier of this run | domain modules, API practice layer (migration `002_practice.sql`), web workspace, demo seed, alerts, runbooks |
| kiorex-contracts | main | `ec396a6` (tag `v1.25.0`, local, as with earlier tags) | flags: three new, two relaxed (see guide) |
| kiorly (staff app) | main | `057671a` | Dental working screens, Clinic-fronted stubs removed |
| kiorex-platform | main | `2495007` | patient dental care module, mobile screen, flag catalogue, migration `20270420090000_dental_link` |
| kiorex-v2 (workspace) | main | `bec3c21`, `8338470` | docs and registry snapshot |

Clinic (`clinics-management`) was **not** changed: no Clinic code was needed (the staff app now talks to the Dental API, and the Dental API stands alone). Clinic and Kiorex still carry the six Phase 0 dental flag definitions locally; the Kiorex copy was updated, the Clinic copy was not (follow-up: vendor contracts 1.25.0 there; it changes nothing at runtime because the flags default off).

### The gap list, one row each

| # | Gap (1 Dec list) | Result | Evidence | Caveat |
|---|---|---|---|---|
| 1 | Re-point staff-app dental to the Dental API; add perio and plan screens | **Done** | staff app jest 581 pass (68 suites), 33 of them new dental-work tests; `tsc` clean | Not run in Expo web or a simulator. Phone gum entry is probing depth only; full six-site grid with bleeding and plaque is on the web. |
| 2 | Dental web workspace with axe tests in EN/AR | **Done** | Playwright + axe: 22 screens x EN/AR x light/dark x desktop/phone, zero violations; odontogram, keyboard, plan, billing, sign-in flows | Chromium only. Fonts are system fonts (no web font is loaded under the strict CSP). |
| 4 | Patient app: dental listing, plan view, booking | **Done for plan, visits, recalls and "ask for a visit"**; listing was already in Kiorex search (`dental.marketplace`) | platform API integration 6 pass; mobile jest 375 pass (13 new) | The app does not book a slot itself or accept a plan; the clinic books after the request. Real adapter tested only against a stub. Flag OFF. |
| 6 | Production auth (Passport OIDC) | **Blocked, unchanged** | | Needs the Passport client. Dev sign-in is never mounted in production. |
| 7 | NestJS and Prisma | **Not done, by decision** | | Same position as the gap list: large, no user-visible gain. |
| 8 | Real equipment, PACS, sensors, clinical review | **External** | | See "Founder and counsel actions". |
| 9 | Insurance engine | **Manual claim tracking built** (coverage, claim states, partial approval, denial reason, settlement within approval, item insurance states follow) | billing e2e | Nothing is sent to an insurer. The engine is Phase 1. |

Items 3 and 5 of the list are Radiology and were not touched.

### What was built from the brief

Odontogram with FDI, Universal and Palmer on an interactive SVG (patterns and labels, not colour alone; keyboard arrows; surfaces from the drawing or from a panel); six-site perio chart and summary; treatment plans in phases with dependencies, estimates from the clinic's fee schedule only, presentation, acceptance with a consent that must exist, belong to the patient, not be withdrawn and name this plan; procedure catalogue with Arabic names and external code mapping; fee schedule (an unpriced procedure refuses to invoice); appointments and chair scheduling (chair conflict by database exclusion constraint including turnover, dentist double booking, free slots, reschedule, no-show); sealed clinical notes with addenda; consent forms (starter wording is DRAFT and cannot be signed, approval records the legal review reference, typed or drawn signature, withdrawal); prescription records with the print notice "not an electronic prescription, no legal validity by itself"; photo, X-ray image, DICOM and STL files with type decided from the bytes and a 6 MB cap; imaging requests and linked studies through the Radiology port (simulated); dental lab work orders with the disinfection gate (existing); specialty record endpoints (endodontics, implant with lot traceability and stage machine, orthodontic case and aligners, pediatric visit with guardian, surgery with consent); invoices with gap-free numbers, payments, refunds, void rules and CSV for the accountant (no tax-authority code, ADR-011); manual insurance claims; recalls opened automatically after a completed visit; reminders (24 h and 2 h, only for patients who agreed to messages, retry and failure states); patient-app link by a one-time code; dashboard and reports with denominators shown; onboarding checklist and one-call platform onboarding; metrics, readiness probe, structured logs without PHI, alert rules and runbooks; demo seed; EN/AR with RTL, Western digits by default.

Removed "experimental" labelling: the manifest status moved from BUILD to **BETA** (not GA, because GDN1 is a human gate). `dental.lab_work_orders` and `dental.staff_app` are ordinary on-by-default capabilities; every remaining flag is for something a regulator, vendor, counsel or a human gate must provide, and the guide states exactly what.

### Tests: real numbers from the last runs (1 Dec 2026)

| Suite | Result |
|---|---|
| kiorly-radiology whole repo (`npm run typecheck && npm test`) | typecheck clean. KVF 21 pass, radiology domain 29, **dental domain 42**, edge gateway 7, FHIR 6, adapters 26, architecture 10 (1 skipped), radiology API 101 pass (22 skipped: browser tests could not find Playwright from the worktree path; they are Radiology's), **dental API 66 pass, 1 skipped** (the opt-in screenshot task). 0 failures. |
| Dental API breakdown (new) | practice e2e 7, billing and money and onboarding and tenant isolation and patient plane and operations e2e 7, web static checks 3 (script syntax, no inline style or markup injection, i18n coverage both languages including dynamic key families), web browser e2e 14 (axe matrix 8, odontogram flow, Arabic and digits, plan and billing flows), ops 2 (alert rules vs `/metrics`, demo seed run twice), plus the 36 earlier tests adapted for the new rules (consent must exist, flags with defaults). |
| kiorex-contracts | 511 pass (`vitest`), build clean |
| Staff app (`jest`) | 581 pass, 2 skipped, 68 suites; `tsc` clean |
| Patient mobile app (`jest`) | 375 pass, 43 suites; `tsc` clean |
| Kiorex platform API | dental care integration 6 pass; flag-off contract 46 pass; unit suites pass except two (see below) |
| Workspace governance (`platform`, `npm test`) | 46 pass (manifest drift, flag drift, fitness; snapshot updated after review) |

Known failures that are not from this work: `url-policy.unit.spec` fails in the untouched main checkout too (already in the Phase 0 report); `public-site.int.spec` fails in the untouched main checkout; `patient-identity-events.unit.spec` failed only in my worktree, where `node_modules` was linked from a checkout that has contracts 1.18.0 installed (not investigated further); `growth-cohorts` failed once in a long multi-suite run and passed alone and in the main checkout (flaky).

### Verified versus unverified

**Verified by tests in this repo:** every rule above through the real HTTP API against a real PostgreSQL (fresh database per file, row level security, idempotency, optimistic revisions, concurrency on chair booking); tenant isolation on all new tables including insert and delete attempts; no PHI in the outbox, metrics or request log; signed notes, consents, prescriptions and audit are never edited or deleted by the application role; the web workspace in a real browser with axe and strict CSP; Arabic and English completeness for every key and every enumerated value the server can send; the staff and patient screens in jest with mocked transports; contracts and registry drift.

**Not verified (state it plainly):** no deployment of anything; no real device, tablet, phone or simulator run of the staff or patient app (jest only); no live PACS, intraoral sensor, CBCT, DICOM viewer or Radiology adapter (ports are simulated; "open in viewer" is not built); no real messaging provider (reminders go through a simulated notifier); no Clinic eRx hand-off (the endpoint and the adapter do not exist; the flag stays off); no Kiorly Pay charge (payments are recorded by staff; the Kiorly Pay method is a label); no insurer connection; no Kiorex Passport sign-in; the real HTTP adapter of the patient app was tested only against a stub server and never against a running Dental API with a real credential (a service credential per clinic is needed because the Dental API checks the organisation in the token); attachments are stored in the database (an object-store adapter is not built); no load, soak or failover test beyond the idempotency and concurrency tests; no screen-reader test with real assistive technology beyond axe; Arabic clinical wording has not been reviewed by a native-speaking dentist; the starter consent forms contain placeholder text, not legal wording.

**Not built (said honestly):** drag-and-drop calendar (booking and rescheduling are by dialog), plan revision in the web UI (the API supports `supersedesPlanId`), a waiting list, radiograph measurement or annotation tools, equipment maintenance alerts (next service date is stored), inventory beyond implant and anaesthetic lot capture (the inventory port is still a port), consolidated multi-branch reporting, patient-app plan acceptance and online booking of dental slots, offline queueing of clinical writes in the staff app (deliberately refused offline), staff-app screens for registration, billing and form approval.

### Founder, counsel and engineering actions (none can be done by code)

| # | Action | Owner |
|---|---|---|
| 1 | GDN1: clinical safety review of the product by a credentialed dentist; record the gate in the control plane (only then may `dental.enabled` be switched on) | Founder, dental lead |
| 2 | Legal wording for every consent form kind (general treatment, treatment plan, extraction and surgery, anaesthesia, imaging, data processing, implant, orthodontic, photo use, procedure), approved per clinic with the review reference; guardian-consent age; patient record retention and deletion rules; whether sharing records with the patient app is allowed (gate for `dental.patient_app`) | Counsel |
| 3 | GDN2 for the marketplace category; dental board position | Counsel, founder |
| 4 | Prices and the add-on price; the clinic's fee schedule is the clinic's own | Founder, each clinic |
| 5 | Perio thresholds and the oldest acceptable image (defaults are cautious placeholders); the infection-control policy of each clinic | Dental lead, infection-control officer |
| 6 | Register the Kiorex Passport client; decide how a per-clinic service credential for the patient-app plane is issued; then production sign-in replaces the HMAC token | Founder, Passport owner |
| 7 | Choose and contract a messaging provider and templates (`dental.messaging`); write the real notifier adapter | Founder, KX-24 owner |
| 8 | Decide and build the Clinic eRx hand-off endpoint and adapter, with counsel on the prescriber's legal framework (`dental.erx_handoff`) | Clinic eRx team, counsel |
| 9 | Radiology: a real `ImagingPort` adapter, validated devices and a viewer link (`dental.imaging`) | Radiology team |
| 10 | Hosting: the deployment topology in the diagrams, an object store for attachments, backups, a scheduler for `/v1/reminders/run`, Prometheus scrape; run the deploy workflows (founder) | Deploy session, founder |
| 11 | Native-speaker clinical review of the Arabic strings and the starter form text | Dental lead |
| 12 | Vendor contracts 1.25.0 into Clinic and decide the Clinic-side dental flags | Clinic team |

### Honest notes on decisions

The manifest says GA (4 Dec 2026); GDN1 is enforced per practice instead of by a product label, and only a Kiorly admin can record it. Consent approval records a legal review reference typed by the approver; the software cannot know whether the review happened. The demo seed approves forms with the reference `DEMO-DATA-NOT-A-LEGAL-REVIEW` so a test environment can be clicked through; it refuses to run in production. The patient app shows an estimate only when every item has a price and never shows zero for an unpriced plan. A prescription record is never described as an electronic or legally valid prescription. Payments are not charges; invoices are the clinic's own record and nothing is reported to a tax authority.

---

## Kiorly Dental Management (Kiorly DM): Phase 0 final report (30 Nov 2026)

_Former file: `_docs/dental/DENTAL_FINAL_REPORT.md`_

Kiorly DM is the fifth Phase 0 vertical, built as one Kiorly Dental Engine (KDE) on the three-layer model.

**Update 1 Dec 2026:** the follow-ups below were built; see `DENTAL_STATUS.md`, `DENTAL_PRODUCT_GUIDE.md` and `DENTAL_PRODUCT_GUIDE.md`. This report stays as the record of Phase 0.

Related documents: [Gap analysis](DENTAL_STATUS.md), [Golden-path metrics](DENTAL_PRODUCT_GUIDE.md), and ADR-095 (placement and KVF 1.2.0).

### Status legend

Every row below carries exactly one status.

| Status | Meaning |
|---|---|
| **TESTED** | Built, with automated tests passing locally. |
| **SIMULATED** | Works against a fake or mock (port, provider or device). |
| **FLAGGED** | Built, but behind a `dental.*` flag that defaults off and is launch-locked. |
| **PLANNED** | Not built; described. |
| **BLOCKED** | Needs a human or an outside action. The blocker is named. |

Nothing is deployed. Nothing claims clinical, device or regulatory validation. Clinical AI is disabled.

### Commits

| Repository | Branch | Commit | What |
|---|---|---|---|
| kiorly-radiology | main | `7010894` | KDE domain core (`packages/dental-domain`), KVF 1.2.0, workspace dependency fix |
| kiorly-radiology | main | `d2143f1` | `apps/dental-api` Postgres slice and README |
| kiorex-contracts | main | `564d0b8` | 1.20.0: six `dental.*` flags, gates GDN1 and GDN2. The `v1.20.0` tag is local only, as with 1.19.0. |
| clinics-management | kiorex | `6feae872` | KDE bridge (`apps/api/src/dental/kde-bridge.ts`) and `dental.*` flag keys, all off |
| clinics-management | main | `4952e0fa` | The same change (`[skip ci]`, 7 files, no infra) |
| kiorex-platform | main | `a9cdf67` | Kiorex Dental category behind `dental.marketplace`, as a view over existing dentistry listings |
| kiorex-account | main | `bc24575` | test.kiorly.com source: Kiorly Dental product card (EN and AR, "Coming soon (pilot)", no price) |
| kiorly (staff app) | main | `0a05f50` | Dental module behind `dental.staff_app` |
| kiorex-v2 | main | this docs commit | ADR-095 and `_docs/dental/*`. The workspace registry entry was added by the architecture session in `cb78944`. |

### Test evidence (run locally, 30 Nov 2026)

| Suite | Tests | Result |
|---|---|---|
| kiorly-radiology whole repo (`npm run typecheck && npm test`) | 181 | Pass. This is KVF 21, radiology domain 29, dental domain 31, edge gateway 7, FHIR 6, adapters 4, architecture 9, radiology API 41, dental API 33. |
| Dental API e2e (http 9, modes 7, security 10, resilience 7) | 33 | Pass. The resilience file was run three times and was stable. No test databases were left behind. |
| kiorex-contracts (`vitest`) | 498 | Pass |
| Clinic bridge plus feature-flag node tests | 178 | Pass; `tsc` clean |
| kiorex-platform dental unit (4) and integration (2) | 6 | Pass. The wider integration run (107) passes. The full API unit run has 1 failure, `url-policy.unit.spec` (robots rule for an SPA route in `App.tsx`). The dental commit does not touch the files that test checks; I did not confirm whether the failure predates it. |
| kiorly-site | 63 | Pass |
| Staff app (`jest`, 26 of them dental) | 543 | Pass; `tsc` clean. Not run in Expo web or a simulator. |
| Workspace registry (`platform`, `npm test`) | 19 | Pass, including the dental manifest, flag drift and fitness rules |

### Traceability matrix (brief scope to evidence)

| # | Brief requirement | Implementation | Evidence | Status |
|---|---|---|---|---|
| 1 | Dedicated KDE on the three-layer model | `packages/dental-domain`; imports only KVF and node builtins | `test/architecture.test.ts` (fitness), `test/registry.test.ts` | TESTED |
| 2 | Odontogram numbering: FDI, Universal, Palmer | `numbering.ts` | Round-trip for all 52 teeth and anchor values (domain tests) | TESTED |
| 3 | Dentition: permanent, primary, mixed | `numbering.ts`, `odontogram.ts` (successor rule, dentition change) | Mixed-dentition test | TESTED |
| 4 | Surfaces M, D, B, L, P, O, I | `validSurfaces`, finding validation | Odontogram rules test (12 invalid cases) | TESTED |
| 5 | Versioned exam snapshots and comparison | KVF `charting.ts` (sealed, immutable after signature, amendment with reason) and `compareExams` | Snapshot and comparison tests; API exam compare e2e | TESTED |
| 6 | Interactive odontogram UI | Staff app read-only viewer with numbering toggle | Staff app tests | TESTED (read-only). Interactive charting web UI: PLANNED |
| 7 | Six-site periodontal charting | `perio.ts`: PD, recession, CAL, BOP, plaque, mobility, furcation, summary and change; no staging | Perio test; API e2e | TESTED |
| 8 | Treatment planning, clinical status separate from payment and insurance | `treatment-plan.ts`: three machines; consent, guardian, dependencies, imaging and tooth gates; estimates from the organisation's prices only | "never by payment or insurance" test; API e2e where insurance is DENIED and the work still completes | TESTED |
| 9 | Specialty workflows (8) | `specialties.ts`, `procedures.ts`, `specialty-records.ts` (endo canals, implant lot and stages, ortho case and aligners, pediatric Frankl, surgery ASA, anaesthesia lots) | Specialty tests | TESTED (domain). API endpoints for specialty records: PLANNED |
| 10 | Dental imaging reuses Radiology, PACS and edge gateway | `imaging.ts` (DICOM mapping, justification, pregnancy decision, device and licence check), `ImagingPort` | Imaging test; API e2e with a fake port, including port down | SIMULATED, FLAGGED (`dental.imaging`) |
| 11 | Dental lab work orders, not pathology specimens | `lab-work-orders.ts` on the KVF external-work-order lifecycle; disinfection before sending; remake loop; overdue | Work-order test; API e2e | TESTED, FLAGGED (`dental.lab_work_orders`) |
| 12 | eRx, Lab and Clinic referral through existing contracts | `PrescriptionPort`, `PathologyOrderPort` (biopsies only), `ReferralPort`, all mapped to the existing contracts | Ports table test | PLANNED (ports defined, adapters not wired) |
| 13 | Kiorly Pay reuse | `PayPort` (`@kiorex/pay-contract`); payment machine per item | Payment machine tests | SIMULATED (no charge call wired) |
| 14 | Inventory | `InventoryPort` (EXTEND); implant and anaesthesia lot capture | Lot recall test | PLANNED (port only) |
| 15 | Chairs and equipment | `resources.ts` (turnover, status, service due, radiation licence recorded); DB exclusion constraint | Chair tests; API concurrency e2e | TESTED |
| 16 | Sterilization records | `sterilization.ts` (policy-driven release, no default policy, pack traceability, BI recall); API blocks recalled packs | Sterilization tests; API e2e | TESTED (safety control, never a flag) |
| 17 | Staff app module | `kiorly` Dental module (chairs, odontogram viewer, pack check with no override) | 26 tests | FLAGGED (`dental.staff_app`). Its backend `/dental/*` endpoints in Clinic and the bootstrap `flags`/`entitlements` fields: PLANNED |
| 18 | Kiorex dental category, no duplicate dentist listings | `marketplace.ts` (`planDentalListings`); Kiorex category is a view over existing DENTISTRY listings | Domain de-duplication test; platform integration test (a dentist appears exactly once) | TESTED, FLAGGED (`dental.marketplace`) |
| 19 | test.kiorly.com and test.kiorex.com updated | Kiorly site card committed; Kiorex shows nothing while the flag is off | Local preview of the Kiorly site in EN and AR | BLOCKED. Both repos deploy only by manual `workflow_dispatch` ("Deploy (OpenTofu - staging)") with AWS credentials. The founder runs it. Live hosts were not verified. |
| 20 | Super-admin configuration | `config.ts` (layered global, market, org; validation; restrictive defaults; no prices); API config history and rollback | Config tests; API e2e | TESTED. The values themselves are NEEDS_HUMAN (see below). |
| 21 | Egypt localization | `localization.ts` (Arabic names for all 52 teeth, surfaces, conditions and specialties; Arabic-Indic digits; EGP; FDI default) | Localization test; staff app AR tests; site AR preview | TESTED |
| 22 | Four operating modes | `runConformance` (67 checks); API modes e2e (7); workspace hospital mixed-connectivity test | Conformance and modes tests | TESTED |
| 23 | Security tests | API security e2e: 401, 403, cross-tenant 404, RLS without context, flags off, entitlement, signed-immutable, unknown flag, SQL-injection strings, no PHI in the outbox | 10 tests | TESTED |
| 24 | Resilience tests | Idempotent replay, version conflict, imaging port down, database connection drop, double booking under concurrency | 7 tests | TESTED |
| 25 | Regression | Whole kiorly-radiology repo (Radiology unchanged and green), contracts, Clinic flags, platform, site, staff app suites | See test evidence | TESTED, except the one platform failure noted above |
| 26 | Flags in the `dental.` namespace, additive in the contracts catalogue, minor bump | contracts 1.20.0 | `test/dental-1.20.test.ts` | TESTED. Clinic and platform still vendor 1.18.0 and use local definitions (PLANNED: vendor the 1.20.0 tarball). |
| 27 | Repo decision ADR | ADR-095 | Doc | Done (Proposed, founder signature pending) |
| 28 | KVF extended only for reusable needs | KVF 1.2.0: charting, multi-session plans, external work orders, state machine, plus the scaffold fix | 4 new KVF tests | TESTED |
| 29 | Honest golden-path metrics | `DENTAL_PRODUCT_GUIDE.md` | Doc | Done |
| 30 | Documentation and Google Drive sync | `_docs/dental/*`, ADR-095, Clinic `Docs/DENTAL_KDE_INTEGRATION.md`, how-to update | See the Drive row below | See below |
| 31 | Clinical AI disabled | `dental.ai` off; the API refuses to enable it (`CLINICAL_AI_LOCKED`) | Manifest and API tests | TESTED |

### NEEDS_HUMAN (never decided by code)

- **Gates:** GDN1 (dental clinical safety review by a credentialed dentist) and GDN2 (marketplace: counsel and dental board). The API accepts any non-empty gate-evidence reference to unlock a launch-locked flag locally. Real gate evidence comes from the Kiorex control plane (ADR-024).
- **Prices:** prices and the add-on price for dental.
- **Clinical and safety thresholds:**
  - minor age for guardian consent (counsel; the default 21 is the restrictive choice);
  - perio flag thresholds and the maximum imaging age (dental lead);
  - the sterilization policy (each organisation's infection-control officer; until it is configured, nothing is released).
- **Staff app role names:** `DENTIST` and `DENTAL_ASSISTANT` must be confirmed against Clinic roles.
- **Website deploys:** running the staging deploy workflows for both test sites.

### Follow-ups (not done here)

1. Vendor contracts 1.20.0 into Clinic and Kiorex Platform and drop their local `dental.*` definitions.
2. Clinic endpoints for the staff app (`/dental/chairs/today`, `/dental/patients/:id/odontogram`, `/dental/sterilization/packs/:id/check`), bootstrap `flags`/`entitlements`, and a Clinic web charting UI.
3. Real adapters: Radiology `ImagingPort`, Kiorly Pay charge, Clinic appointments and AppointmentSeries, eRx, pathology order, inventory; an outbox dispatcher; imaging calls moved to a worker.
4. API endpoints for the specialty records.
5. Radiology adopts the KVF 1.2 state machine (removes the duplicate; separate approval).
6. Extract Dental into `kiorly-dental` when an extraction criterion in ADR-095 is met.

### Google Drive

On 30 Nov 2026 these four documents were uploaded to the Drive folder "Kiorex v2", subfolder "Kiorly Dental (Phase 0, 30 Nov 2026)" (id `16AQVuxz6-SvK59aglINxlYKFZ9F8-GVg`), converted to Google Docs:

- this report
- the gap analysis
- the golden-path metrics
- ADR-095

The markdown in `_docs/dental/` and `_docs/adr/` remains the source of truth. No PDF rebuild of the KX volumes was done: KX-01 and KX-22 need the ADR-095 and repository-map entries at the next rebuild.

---

## Kiorly Dental: gap analysis (discovery, 30 Nov 2026)

_Former file: `_docs/dental/DENTAL_GAP_ANALYSIS.md`_

Scope: the founder's master Dental brief (fifth Phase 0 vertical). Sources read: `AGENTS.md`, `CLAUDE.md`, `_docs/LLM_HANDOFF.md`, ADR-070 to ADR-074, `_docs/architecture/*`, `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md`, the KVF 1.1.0 source (`kiorly-radiology` at `18cccc3`), Clinic on branch `kiorex`, the `kiorex-contracts` 1.19.0 flag catalogue, and both test websites in the built-in browser.

Process note: the findings below were collected before any code was written. This file was typed up while the domain core was being built, so it is not a pre-dated document.

### 1. What already exists

| Area | Where | What it does | Gap against the brief |
|---|---|---|---|
| Dentist profession | Clinic `User.profession = DENTIST` (PRSOP01), specialty `DENTISTRY`, verification rules (Dentists Syndicate and MoH licence) | Scope of practice; the DENTISTRY profession gets the `dental_chart` template | None for identity. Reuse as is. |
| Dental chart | Clinic CL-07 `DentalChartTooth` (`schema.prisma`), `GET/PUT /clinical/patients/:id/dental-chart`, `pack_dental` entitlement (off on all plans) | One status string per FDI tooth (11 to 48, 51 to 85), a plan note and a fee | No surfaces, no versions, no signature, no comparison, no Universal or Palmer, no mixed-dentition rules, and the fee sits on the chart (it mixes clinical and money). Kept read-only; the new engine imports it without guessing. |
| Dental form template | Clinic `clinical-default-form-templates.ts` (dental examination and treatment-plan sections) | Free-form SOAP-style template | Not structured; stays for clinics that do not enable KDE. |
| Specialty template flag | `clinic.specialty_templates.<code>` (launch-locked, gate NH010/GPR2) | Per-specialty template switch | Template-level only; it does not switch an engine. `dental.*` keys are new. |
| Dental imaging department type | Radiology manifest `departmentTypes: [..., "dental-imaging"]` | Radiology knows dental imaging as a department | Reused: dental imaging goes through the Radiology engine. |
| Appointments, patients, invoices, Pay | Clinic (ADR-005), Kiorly Pay | System of record | Reused through ports; KDE owns no appointment. |
| eRx, lab orders, referrals | Clinic eRx (`PrescriptionIssued`), electronic lab orders (`LabOrderIssued`, contracts 1.17.0), referrals | Existing contracts | Reused through ports. Dental lab work is a different thing (see section 3). |
| Inventory, equipment | Lab and Pharmacy inventory engines (lots, FEFO), Lab analyzer and quality pattern | Product-specific | No dental materials or implant-lot traceability; port defined (EXISTS_EXTEND). |
| Kiorex marketplace | Dentists listed as Clinic doctors with specialty DENTISTRY | Search by specialty | No dental category. Risk: a naive category would list a dentist twice. |
| Flags catalogue | `kiorex-contracts/flags/catalogue.json` (104 keys) | Control plane | No `dental.*` keys and no Radiology keys. |
| KVF | `kiorly-radiology/packages/vertical-framework` 1.1.0 | Manifest, validation, registry, four-mode resolver, scaffold, conformance | No charting, multi-session plan or external work-order primitives. Scaffold bug found: see the metrics file. |
| Websites | test.kiorly.com (static Kiorly site), test.kiorex.com (Kiorex patient web) | Products: Clinic, Pharmacy, Lab, Nurse, staff app, hospitals | Neither mentions dental. |
| Staff app | `kiorly` (Expo), modules Clinic, Nurse, Pharmacy, Lab | Module pattern | No Dental module. |

### 2. Missing entirely (built in this run)

- Surface-level odontogram with FDI, Universal and Palmer numbering; permanent, primary and mixed dentition; surfaces M, D, B, L, P, O, I; versioned, sealed exam snapshots; comparison.
- Six-site periodontal chart (PD, recession, CAL, BOP, plaque, suppuration, mobility, furcation) with summary and change detection. It does not stage or grade; the dentist decides.
- A treatment-planning engine with clinical, payment and insurance status as three separate machines; consent and guardian rules; dependencies; multi-session items; estimates from the organisation's own prices only.
- Specialty workflows and records for general, ortho, endo, perio, implant, prostho, pediatric and oral surgery.
- Dental lab work orders (prosthetic work, not pathology specimens).
- Sterilization cycles, instrument packs, patient traceability and biological-indicator recall.
- Chairs and equipment with turnover and radiation-licence recording.
- Kiorex dental listing de-duplication, Egypt localization and layered super-admin configuration.

### 3. Design decisions forced by the gaps

1. **Dental lab work order is not a lab order.** Kiorly Lab orders are diagnostic specimens with results. A crown is a manufactured item with a vendor, due date, try-in and remake. Mixing them would send crowns into an LIS. Hence the KVF external-work-order lifecycle; biopsies alone use the existing lab order.
2. **The chart records state; the plan records intent.** CL-07 put a fee on the chart. KDE keeps money out of clinical records.
3. **Engine placement:** see ADR-095 (inside the `kiorly-radiology` workspace for Phase 0; Clinic stays the system of record).
4. **Safety controls are not flags:** sterilization release, disinfection before sending, consent, guardian and pregnancy screening.

### 4. Out of scope or blocked (recorded honestly)

| Item | Status | Why |
|---|---|---|
| Real intraoral sensor, OPG or CBCT device | NOT_VALIDATED | No hardware; the Radiology simulator only. |
| Real dental-lab portal | SIMULATED | No vendor integration chosen. |
| Insurance engine | Port only | It is not built anywhere (Phase 1). |
| Diagnostic dental AI | Not built, `dental.ai` off | Clinical AI stays disabled. |
| Prices, add-on price for dental | NEEDS_HUMAN | The founder sets prices. |
| Minor age for consent; perio and imaging thresholds; sterilization policy | NEEDS_HUMAN | Counsel, dental lead and the organisation's infection-control officer. |
| Gates GDN1 (clinical safety review) and GDN2 (marketplace) | NEEDS_HUMAN | Never recorded by code (ADR-024). |
