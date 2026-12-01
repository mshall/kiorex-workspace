# Kiorly Dental: completion report (1 Dec 2026)

Scope: close every gap in `radiology/RAD_DENTAL_MOBILE_AND_GAPS.md` and the "bigger dental pieces" of the Phase 0 report that can be built in code, as a product for full rollout. Everything is pushed; **nothing is deployed, no `tofu apply` was run, no live data was touched, no secret was added.** Related: `DENTAL_PRODUCT_GUIDE.md`, `DENTAL_DIAGRAMS.md`, `DENTAL_FINAL_REPORT.md` (Phase 0), `kiorly-radiology/apps/dental-api/Docs/RUNBOOKS.md`.

## Where the work is

| Repo | Branch | Commits (all `[skip ci]`, additive migrations only) | What |
|---|---|---|---|
| kiorly-radiology | main | `a5bf9da`, `e0c0bf2` and earlier of this run | domain modules, API practice layer (migration `002_practice.sql`), web workspace, demo seed, alerts, runbooks |
| kiorex-contracts | main | `ec396a6` (tag `v1.25.0`, local, as with earlier tags) | flags: three new, two relaxed (see guide) |
| kiorly (staff app) | main | `057671a` | Dental working screens, Clinic-fronted stubs removed |
| kiorex-platform | main | `2495007` | patient dental care module, mobile screen, flag catalogue, migration `20270420090000_dental_link` |
| kiorex-v2 (workspace) | main | `bec3c21`, `8338470` | docs and registry snapshot |

Clinic (`clinics-management`) was **not** changed: no Clinic code was needed (the staff app now talks to the Dental API, and the Dental API stands alone). Clinic and Kiorex still carry the six Phase 0 dental flag definitions locally; the Kiorex copy was updated, the Clinic copy was not (follow-up: vendor contracts 1.25.0 there; it changes nothing at runtime because the flags default off).

## The gap list, one row each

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

## What was built from the brief

Odontogram with FDI, Universal and Palmer on an interactive SVG (patterns and labels, not colour alone; keyboard arrows; surfaces from the drawing or from a panel); six-site perio chart and summary; treatment plans in phases with dependencies, estimates from the clinic's fee schedule only, presentation, acceptance with a consent that must exist, belong to the patient, not be withdrawn and name this plan; procedure catalogue with Arabic names and external code mapping; fee schedule (an unpriced procedure refuses to invoice); appointments and chair scheduling (chair conflict by database exclusion constraint including turnover, dentist double booking, free slots, reschedule, no-show); sealed clinical notes with addenda; consent forms (starter wording is DRAFT and cannot be signed, approval records the legal review reference, typed or drawn signature, withdrawal); prescription records with the print notice "not an electronic prescription, no legal validity by itself"; photo, X-ray image, DICOM and STL files with type decided from the bytes and a 6 MB cap; imaging requests and linked studies through the Radiology port (simulated); dental lab work orders with the disinfection gate (existing); specialty record endpoints (endodontics, implant with lot traceability and stage machine, orthodontic case and aligners, pediatric visit with guardian, surgery with consent); invoices with gap-free numbers, payments, refunds, void rules and CSV for the accountant (no tax-authority code, ADR-011); manual insurance claims; recalls opened automatically after a completed visit; reminders (24 h and 2 h, only for patients who agreed to messages, retry and failure states); patient-app link by a one-time code; dashboard and reports with denominators shown; onboarding checklist and one-call platform onboarding; metrics, readiness probe, structured logs without PHI, alert rules and runbooks; demo seed; EN/AR with RTL, Western digits by default.

Removed "experimental" labelling: the manifest status moved from BUILD to **BETA** (not GA, because GDN1 is a human gate). `dental.lab_work_orders` and `dental.staff_app` are ordinary on-by-default capabilities; every remaining flag is for something a regulator, vendor, counsel or a human gate must provide, and the guide states exactly what.

## Tests: real numbers from the last runs (1 Dec 2026)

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

## Verified versus unverified

**Verified by tests in this repo:** every rule above through the real HTTP API against a real PostgreSQL (fresh database per file, row level security, idempotency, optimistic revisions, concurrency on chair booking); tenant isolation on all new tables including insert and delete attempts; no PHI in the outbox, metrics or request log; signed notes, consents, prescriptions and audit are never edited or deleted by the application role; the web workspace in a real browser with axe and strict CSP; Arabic and English completeness for every key and every enumerated value the server can send; the staff and patient screens in jest with mocked transports; contracts and registry drift.

**Not verified (state it plainly):** no deployment of anything; no real device, tablet, phone or simulator run of the staff or patient app (jest only); no live PACS, intraoral sensor, CBCT, DICOM viewer or Radiology adapter (ports are simulated; "open in viewer" is not built); no real messaging provider (reminders go through a simulated notifier); no Clinic eRx hand-off (the endpoint and the adapter do not exist; the flag stays off); no Kiorly Pay charge (payments are recorded by staff; the Kiorly Pay method is a label); no insurer connection; no Kiorex Passport sign-in; the real HTTP adapter of the patient app was tested only against a stub server and never against a running Dental API with a real credential (a service credential per clinic is needed because the Dental API checks the organisation in the token); attachments are stored in the database (an object-store adapter is not built); no load, soak or failover test beyond the idempotency and concurrency tests; no screen-reader test with real assistive technology beyond axe; Arabic clinical wording has not been reviewed by a native-speaking dentist; the starter consent forms contain placeholder text, not legal wording.

**Not built (said honestly):** drag-and-drop calendar (booking and rescheduling are by dialog), plan revision in the web UI (the API supports `supersedesPlanId`), a waiting list, radiograph measurement or annotation tools, equipment maintenance alerts (next service date is stored), inventory beyond implant and anaesthetic lot capture (the inventory port is still a port), consolidated multi-branch reporting, patient-app plan acceptance and online booking of dental slots, offline queueing of clinical writes in the staff app (deliberately refused offline), staff-app screens for registration, billing and form approval.

## Founder, counsel and engineering actions (none can be done by code)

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

## Honest notes on decisions

The manifest says BETA, not GA, and says why. Consent approval records a legal review reference typed by the approver; the software cannot know whether the review happened. The demo seed approves forms with the reference `DEMO-DATA-NOT-A-LEGAL-REVIEW` so a test environment can be clicked through; it refuses to run in production. The patient app shows an estimate only when every item has a price and never shows zero for an unpriced plan. A prescription record is never described as an electronic or legally valid prescription. Payments are not charges; invoices are the clinic's own record and nothing is reported to a tax authority.
