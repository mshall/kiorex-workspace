# Radiology engine: status, gaps, backlog, external items and test results

Honest status of the Radiology programme.

> Consolidated 1 Dec 2026 from 8 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Radiology and Dental close pass: engines, events, flows (2 Dec 2026)
2. Kiorly Radiology: completion report (1 Dec 2026)
3. Radiology (Kiorly RM) and Vertical Framework: gap analysis
4. Radiology (Kiorly RM) and Vertical Framework: architecture recommendation and phased backlog
5. Radiology: what only the founder, counsel, a vendor or a regulator can close (1 Dec 2026)
6. Radiology programme: founder decisions needed
7. Radiology programme: requirements traceability matrix
8. Radiology programme: test execution results
9. Radiology and Dental: mobile coverage and the "world class" gap list (1 Dec 2026)

---

## Radiology and Dental close pass: engines, events, flows (2 Dec 2026)

Scope: close engine and event gaps for Radiology and Dental, integrate them into the flows, prove with E2E on a private synthetic stack. **Nothing deployed, no `tofu apply`, all new behaviour OFF by default (launch-locked flags or unset environment), migrations additive (Radiology 013, Dental 007), synthetic data only, no live or shared database touched** (private Postgres on a private port, throwaway databases per run).

Commits: `kiorly-radiology` main `e0fba7e`, `c933fa0`, `deb8a7d`, `a6ee3c9`, `7a02e2c`, `868316d`, `d4e0239` (pins: contracts 1.29.0 = index, engines 0.9.0), `4a12001` (ADR-101 stage 2); `kiorex-contracts` main `1498125` (1.26.0); `kiorly` (staff app) main `3a7d876`, `176de92`.

### Test evidence (commands and real numbers)

| Suite | Result |
|---|---|
| `kiorly-radiology` `npm test` (all workspaces, `KX_CONTRACT_STRICT=1` set by the test helpers so every emitted event is validated against `@kiorex/contracts` at its emission site) | vertical-framework 21, radiology-domain 31, dental-domain 48, edge-gateway 7, interop-fhir 6, adapters 26, architecture 14 (+2 skipped baseline regenerators), **radiology-api 208/208 with Chromium and axe** (`NODE_PATH` and `AXE_CORE_PATH` pointed at the workspace tooling; without them the 22 browser tests skip), **dental-api 119 pass, 1 skipped** |
| `npm run e2e:stack` (`scripts/e2e-private-stack.ts`: both APIs as real processes on private ports, throwaway databases, a signature-verifying Kiorex stand-in, everything over HTTP) | **29/29 checks** |
| `kiorex-contracts` `npm test` at 1.26.0 | 519/519 (PHI ratchet unchanged) |
| `kiorly` staff app `npx jest`, `npx tsc --noEmit` | 603 pass, 2 skipped; clean |

Private-stack E2E checks (synthetic): Clinic referral announced through the inbox by the service identity, duplicate ignored, staff token refused, wrong consent token 422, accepted as MANUALLY_CONFIRMED, booking to signed and released report over HTTP, `RadiologyReportReleased` delivered signed and contract-valid with the patient's Kiorex reference (never the local key or report text), only report events leave, patient list and sealed document; critical finding raised, wrong clinician refused, acknowledged, never holds the report back; cancel after booking stops exam start (409 `REFERRAL_WITHDRAWN`); revoked consent stops acceptance; cross-tenant 404 and empty lists; Kiorex offline (release continues, row PENDING with retry) then back (delivered exactly once, no event id twice); standalone disconnected centre with Kiorex down completes and queues nothing; Dental exam, odontogram, two-phase plan accepted with consent, treated item, invoice, payment replay with the same Idempotency-Key charges once, controlled Rx 422, cross-tenant 404.

Screenshots (Chromium via Playwright, **not a device or simulator**): `img/console-screening-en.png` (pre-exam safety screening form, English), `img/console-technician-ar.png` (technician worklist, Arabic RTL).

### Defects found and fixed (red then green)

1. **E16 safety, Dental:** prescription records had no controlled-medicine check. Now refused by the shared rule (`@kiorex/erx-core` `isControlled`, injected as a port) plus a per-organisation ingredient list (`DentalConfig.controlledIngredients`, default empty, NEEDS_HUMAN); re-checked at issue and at eRx hand-off; 422 `CONTROLLED_NOT_PERMITTED`.
2. **`RadiologyReportReleased` broke its own contract** (no `patientRef`, `contentHash`, `releasedAt`), so Kiorex ignored every release. Fixed; `patientRef` is the patient's per-centre Kiorex reference and a patient without a Kiorex link keeps the event local.
3. **No outbound delivery existed:** the outbox had a dispatcher but nothing called it and nothing signed. Now: contract envelope, field filter, validation, Kiorly webhook HMAC, leased dispatch, 4xx and contract refusals dead at once, audited replay; worker off unless `RM_KIOREX_WEBHOOK_URL`, `RM_KIOREX_CLIENT_KEY`, `KX_SECRET_RADIOLOGY_WEBHOOK` are set.
4. **Connected organisations queued every domain event** although the Kiorex radiology source accepts only two types (403 for the rest) and there is no Dental receiver: rows would retry and dead-letter. Now only accepted types are queued; the rest are the local audit trail.
5. **Announced Clinic referrals could not be used:** `referral_intake` had no path to a bookable referral. New accept step with the patient's consent token; cancellation, supersession and consent revocation stop booking and exam start for work not started.
6. **`RM_MODE=simulated` could never confirm identity** (stub refused every proof), so no exam could start on a locally run server; both modes now use the staff ID-sighted / Passport record, and the checker is the signed-in user.
7. **Manual DICOM upload (PACS-outage fallback) never reached the exam** (stuck at ACQUIRED). Now it is ingested like a PACS study.
8. **Web console had no controls for identity, safety screening and machine placement**, and the radiologist **Refresh button had no handler** (a browser test passed only by timing). Added, wired, with a stale-load guard.

### Per-engine evidence (Radiology R, Dental D)

| Engine | What changed | Evidence | Status |
|---|---|---|---|
| E16 eRx safety | D controlled block (port to erx-core) | `controlled-rx.test.ts` (6), `practice.e2e` E16 test, stack check | FIXTURE_TESTED, LOCAL_E2E_TESTED |
| E18 Referral | R accept intake with consent token; cancel/supersede/consent races | `referral-intake-flow.e2e` (4), domain (2), stack checks | LOCAL_E2E_TESTED |
| E19 Consent | R and D consumers of `PatientConsentRevoked` (R: intake tombstone, shares to others revoked; D: patient-app link revoked; marketing/analytics ignored; fail closed on unknown purposes) | inbox tests, stack check | LOCAL_E2E_TESTED (producer side G-P0-02 is Clinic's) |
| E46 Outbox/inbox | Shared `SqlInboxStore` on `@kiorex/engines` inboxRunner for R and D; signed outbound; DLQ list and audited replay both directions | `outbound-wire.e2e` (5), D `inbox.e2e` (5), stack checks | LOCAL_E2E_TESTED |
| E45 Integration / contracts | 24 events registered (1.26.0); pin moved to the current index; strict contract check at every emission site in tests | contracts test (6), every R/D e2e test | FIXTURE_TESTED |
| E13/E15 Scheduling, orders | Pre-exam steps reachable from the console and staff app | browser test, Jest | LOCAL_E2E_TESTED (browser) |
| E38 Notification (ADR-101 stage 2) | Radiology notifications and Dental reminders routed through the Kiorex MessagingHub by `commsClient` with a durable `comms_outbox` (flags `radiology.comms_via_hub`, `dental.comms_via_hub` declared, launch-locked, OFF; mode shadow or primary); signed status callback; critical findings local first, a queued safety alert never counts as delivered; an unreachable level shows "phone now" at once | `comms-hub.e2e` R (6, incl. hub down during a critical finding) and D (5) | FIXTURE_TESTED (no hub ingress exists yet to test against) |
| E38/E34/E47/E45 providers | Already wired through `ProviderHost` with flags OFF (R: pacs, malware_scan, insurance, push; D: malware_scan, insurance) | `provider-wiring.e2e` (R, D) | FIXTURE_TESTED |

### What cannot be closed here, and why

- **Kiorex receiver accepts only `RadiologyReportReleased` and `RadiologyCriticalFindingEscalated`** from the radiology source and matches a release by Passport `sub`, while Radiology (correctly) knows only the per-centre pseudonym. Kiorex must resolve the pseudonym (it can recompute `kiorexPatientRef` for its open bookings) and decide which of the seven CROSS_PRODUCT events (`events/classification.json`) it consumes. Owner: kiorex-platform (other session; not edited here).
- **No Dental webhook source in Kiorex:** Dental events stay local until one exists (owner: platform).
- **Kiorex imaging port is a mock** (no partner booking API on the radiology side for `port.book/slots`); the marketplace booking path therefore ends at the platform. Building the partner API needs the platform adapter at the same time.
- **Clinic does not emit `PatientConsentRevoked` yet** (G-P0-02 producer); the consumers here are ready and tested with synthetic events.
- **ADR-101:** stage 2 done with flags OFF (above). Not built: the recipient-lookup and reply endpoints (Radiology and Dental hold no patient phone or e-mail; patients are reached only through their Kiorex link, staff through registered devices); shadow parity counting (`shadowDiff`) and cut-over need the hub ingress (platform stage 1). The legacy webhook notifier and the ProviderHost push family stay until cut-over (stage 6).
- **Dental prosthetic work orders are not Kiorly Lab orders** (domain decision in `lab-work-orders.ts`: a crown is not a pathology specimen); biopsies go through `PathologyOrderPort`, which has no adapter to Kiorly Lab yet.
- **Not verified:** any real PACS, modality, Drive account, notification or push provider, Passport sign-in, a real device or simulator run of the staff app (Jest and Chromium only), Arabic wording by a native clinical reviewer, controlled-ingredient list for Egypt (founder/regulator).

---

## Kiorly Radiology: completion report (1 Dec 2026)

_Former file: `_docs/radiology/RAD_COMPLETION_REPORT.md`_

Scope: close every gap in `RAD_STATUS.md` and `RAD_STATUS.md` that can be closed in code, make Radiology a production-shaped product, and be honest about what cannot be closed in code. Companion documents: `RAD_PRODUCT_ARCHITECTURE.md` (six diagram types, API table, patient-app specification), `RAD_STATUS.md` (founder, counsel, vendor, regulator actions), `RAD_RUNBOOKS.md`.

**Nothing was deployed, no `tofu apply` was run, no live data (Dr Ahmed's Clinic data included) was read or changed, migrations are additive (005 only adds), no secrets were created.** Commits: `kiorly-radiology` main e103502 (backend), b5c55aa (web console), fb3b760, d2093df (production mode, seed, alerts); `kiorly` (staff app) main 7d0672c; `kiorex-workspace` main (this report and the other documents). All with `[skip ci]`.

### Test results (real numbers, run in this session)

| Suite | Result |
|---|---|
| `kiorly-radiology` `npm test` (9 workspaces) | **290 tests: 289 pass, 0 fail, 1 skipped** (the skipped one is the alert-runbook anchor check when the workspace repo is not checked out next to the repo; run with `RAD_RUNBOOKS_PATH` it passes, 2/2) |
| of which `radiology-api` (HTTP, RLS, security, resilience, browser) | **123 pass, 0 skipped**: includes 10 new real-browser Playwright tests for the console (4 end-to-end flows, 5 axe-core runs over all workspaces in light English, dark English, light Arabic RTL, dark Arabic RTL and a 375px phone, and the public pages in both languages and schemes) next to the existing Schedule and Integrations browser tests |
| `radiology-domain` | 29 pass (event contract list now 15, manifest agrees) |
| `kiorly` staff app, full Jest | **589 pass, 69 suites, 0 fail** (21 new tests for Radiology actions and screens) |
| `npm run typecheck` (radiology) and `tsc --noEmit` (staff app) | clean |
| Browser tooling | Chromium via Playwright, axe-core 4 (from the sibling repos); Postgres 16 on 5433 (throwaway databases per test file) |

### Gap list: status

| # | Gap (from the Radiology and Vertical Framework session) | Status |
|---|---|---|
| 3 | Patient app: released reports and images | **Radiology side BUILT and tested** (list, report, printable document, image token when the centre allows, patient share, notification on release). **Platform proxy and app screens NOT BUILT**: specification in `RAD_PRODUCT_ARCHITECTURE.md` section 8; a follow-up session proposal accompanies this report. |
| 5 | Drag-to-reschedule calendar | **BUILT** (day grid per machine in the centre's time zone, drop handler, keyboard move with the same server checks, auto-confirm of the new booking). A native mouse drag was not started by headless Chromium here, so the drop is tested by dispatching the browser's drag events (E-14). |
| 5 | Per-centre report templates | **BUILT** (versioned, EN/AR, apply into an open draft only, built-in neutral set at onboarding) |
| 5 | Peer review | **BUILT** (gate enforced in the database check at sign time, self review refused, return with comment, queue, reassignment) |
| 5 | Sealed PDF with public verification | **BUILT**: sealed document (printable HTML, EN/AR RTL) and a Latin-text PDF; public code check shows no content; amendments mark the old code superseded; tamper test. Arabic server-side PDF needs a shaped font (E-13), the HTML print path covers it. |
| 5 | Embedded OHIF pane in the report editor | **Partly**: "Open images" launches the proxied viewer from the editor in a new tab. Embedding in an iframe is deliberately not done (the console's CSP is `frame-ancestors 'none'` and `default-src 'none'`); the viewer remains labelled for review, not primary diagnosis (E-2). Dictation: not built (needs a speech provider and a decision on clinical use). |
| 6 | Production auth (Passport OIDC) | **BLOCKED** on the Passport client (E-5). `RM_MODE=production` exists, has no dev sign-in and fails closed. |
| 7 | NestJS and Prisma | Not done, unchanged decision (ADR-075 deviation: large, regression risk, no user-visible gain). The HTTP layer is a thin router over an application facade, so controllers can wrap it later. |
| 8 | Real equipment, PACS, sensors | External (E-1, E-3) |

### Everything in the brief, item by item

| Brief item | Status |
|---|---|
| Worklist, scheduling, modality worklist | BUILT: technician and radiologist worklists with actions, day calendar, reschedule, MWL per machine (DICOM items, stable Study UID per accession, AE title), MPPS handler that can never start an exam past the gates. Network DICOM listener: not built (E-3). |
| Study and report workflow, addendum, critical results | BUILT: draft, peer review, sign, release, addendum and amendment (new versions, supersede), critical results with escalation worker, phone fallback, acknowledgement screen, KPIs. |
| Templates | BUILT |
| RIS billing hooks | BUILT: one charge per completed exam (idempotent, never gates care), void with reason, invoices with sequential numbers, accounting CSV without patient names. Insurance claims: not built (E-7). |
| Patient and referrer sharing | BUILT: consent basis, expiry (1 to 168 hours), revoke, access count and audit trail, patient self-service share, public share page (secret kept out of the address bar). |
| PACS and Drive to production grade | Unchanged from the earlier session (FIXTURE_TESTED); production mode fails closed when no PACS is configured. Vendor and Google verification are E-1 and E-9. |
| Audit, RBAC, tenant isolation, consent | BUILT and tested: every new action audited; RLS on every new table; department scope on reads; new service-only permission `radiology.gateway`; consent required to share. |
| Notifications | BUILT: transactional queue, worker with backoff and dead letter, appointment reminders, per-centre opt-out, status endpoint. Provider: E-6. |
| NestJS controllers that remain | Not done (see gap 7). |
| Ops console pages | BUILT inside the Radiology web console (Overview KPIs, Bookings, Technician, Reporting, Critical, Billing, Configuration with templates, policy, machines, onboarding). The Kiorex ops console (`kiorex-platform/apps/ops`) is a different repository and was not changed. |
| Staff-app screens (full, not read only) | BUILT: technician actions, report editor, critical results with acknowledge, reception booking actions, EN/AR, 589 tests green. Not run on a device or simulator in this session. |
| EN/AR with RTL, accessibility, empty, error, loading states | BUILT and axe-checked on the console; every refusal code the API raises for these flows has an English and Arabic message. |
| Onboarding of a radiology org through super-admin | BUILT as `POST /v1/admin/onboard` and a console form (Kiorly administrators); everything starts OFF. The Kiorex ops console entry for it is not built. |
| Seed and demo data | BUILT: `scripts/seed-demo.ts`, tested through the public API. |
| Runbooks, monitoring | BUILT: 17 runbook sections, `/healthz`, `/readyz`, token-protected `/metrics` (no PHI, no tenant labels), 10 Prometheus alert rules checked against the metrics the API exposes. Not exercised in a drill, not connected to any Prometheus. |
| Remove "experimental" labelling | DONE: the preview badge is gone from the console header; the one remaining notice (viewer for review, not primary diagnosis) is regulator-dependent and stays (E-2). Flags that remain: PACS DICOMweb, Drive, marketplace and the master switch (launch-locked, gate evidence). |
| Documentation with diagrams | `RAD_PRODUCT_ARCHITECTURE.md`: architecture, order-to-report sequence, exam and report state machines, ER, deployment, swimlane (Mermaid). |

### Defects found and fixed on the way

1. Re-submitting a report for review after it was returned did nothing (the transition key was reused). Fixed in the domain with a regression test.
2. The previous web "claim a referral" form sent `proof` where the API reads `patientProof`; the draft form sent `{text}` where the API needs `{language, technique, findings, impression}`. Both replaced.
3. Rescheduling creates a new booking in REQUESTED; the calendar now confirms it, otherwise a moved appointment silently lost its confirmation.
4. Day views addressed the day in UTC; they now use the centre's time zone (`organizations.timezone`, default Africa/Cairo) and the staff app shows the centre's clock.
5. A route registered after the generic booking event route would have been unreachable; ordering fixed and covered by the browser test.

### Verified versus unverified

**Verified by tests in this session:** everything in the test table above, including a real Chromium for the web console and public pages, axe-core for WCAG 2.1 A/AA and best practice in the five modes, tenant isolation, sealed report tamper detection, consent and revocation of sharing, billing idempotency, MPPS safety, notification retry and dead letter, demo seed through the API, production adapters failing closed.

**Not verified (do not claim):** any real PACS, modality, Google account, notification or payment provider, Passport sign-in; the Android and iOS builds of the staff app (Jest only); the native pointer drag; load, soak, backup and restore drills; accessibility with a screen reader (axe is automated only); the Arabic wording by a native clinical reviewer; the legal status of the seal (E-4); clinical content of templates (E-10).

### Founder and counsel actions

See `RAD_STATUS.md` (E-1 to E-14). Highest value first: E-5 (Passport client), E-6 (notification provider), E-4 (counsel on the e-signature), E-2 (viewer classification), E-1 and E-3 (a vendor PACS and one real modality for a joint test day), E-8 (a platform session for the patient app).

---

## Radiology (Kiorly RM) and Vertical Framework: gap analysis

_Former file: `_docs/radiology/RAD_GAP_ANALYSIS.md`_

Date 30 Nov 2026. Spec: the founder's MASTER ENGINEERING PROMPT (32 sections) plus the Radiology Engine addendum (18 domain modules, 14 shared-engine ports). Method: read-only survey of `_docs`, `clinics-management` (kiorex), `kiorex-platform`, `kiorly-lab`, `kiorly-pharmacy`, `kiorex-contracts`, `kiorex-pay-contract`; evidence is a path under `kiorex-v2/`. Not inspected in depth (rows say so): Clinic booking internals, subscription kernel internals, Kiorex AI gateway internals, staff app, infra modules. Google Drive was not touched (see RAD_CONTINUATION, blocker B-1).

Classification: FV fully implemented and verified, IC implemented but incomplete, MS missing, MK mocked, EX external dependency, NV not verified by me (exists per docs, not read in code).

### 1. What exists today

- **Radiology is almost absent.** Only: `ClinicalOrderKind.IMAGING` and `ClinicalOrder` with `resultsJson`/`resultsPdfRelativePath` (`clinics-management/apps/api/prisma/schema.prisma` ~2321), `EncounterDocumentKind.RADIOLOGY`, a `RADIOLOGY` clinical specialty value, and web document categories. A doctor can record an imaging order and attach a PDF result in the Clinic. No referral object, no verification, no DICOM, no PACS, no report versions, no radiology tenant. (`grep -ril "dicom"` over code: no hits; docs only mention it in the Clinic PRD.)
- **The vertical pattern is "one product repo per vertical".** `kiorly-lab` and `kiorly-pharmacy` are separate NestJS and Prisma apps with their own database, a `BOUNDED_CONTEXTS` module list (`kiorly-lab/apps/api/src/modules/modules.registry.ts`), a kernel adapter for entitlements (`apps/api/src/kernel-adapter`), flag service (`apps/api/src/feature-flags`), an outbox, and a Kiorex integration module (`apps/api/src/integration`). Contracts come from the vendored `@kiorex/contracts` tarball. That is the closest thing to a framework today, but it is copy-pasted per product, not a shared package.
- **Standalone versus connected exists in Lab and Pharmacy**: `Tenant.integrationMode` is `STANDALONE | INTEGRATED` (`kiorly-lab/apps/api/prisma/schema.prisma` line 40); Pharmacy answers 403 `STANDALONE_MODE` on the e-Rx webhook. The word INTEGRATED there means "connected to Kiorex", NOT "department inside a hospital". The second dimension (independent organisation versus integrated department) is not modelled anywhere.
- **No department entity.** Pharmacy has `Branch`; Clinic uses `Clinic` as the branch; Lab has no branch model. A hospital with clinic, pharmacy, lab and radiology as departments of one organisation does not exist as a concept (`Organization.edition = CLINIC | NURSE` is the only variant mechanism, ADR-031).
- **Shared engines that exist**: Kiorex Pay (`kiorex-platform/apps/api/src/pay`, `@kiorex/pay-contract`), notifications and messaging adapters (KX-24, mocked), Passport identity (`kiorex-account`), AI gateway per product (`kiorex-platform/apps/api/src/ai-gateway`, KX-11), document storage and retention (KX-25), eRx referral pattern (snapshot, hash, revocation, prescriber gate; `_docs/erx/*`), Lab report verification v2 (ADR-064), Pharmacy engine (ADR-065), reference catalogues (ADR-063), Kiorex marketplace patterns for pharmacy and lab orders (`kiorex-platform/apps/api/src/pharmacy`, `.../lab`).

### 2. Gap table (spec section to state)

| Id | Spec | Target | Today | Class |
|---|---|---|---|---|
| G-01 | 3.1 | Kiorly independent of Kiorex | Lab and Pharmacy independent by `integrationMode`; Clinic independent | IC (pattern good, no shared enforcement test) |
| G-02 | 3.2 | One engine per vertical | Clinic, Pharmacy, Lab yes; Radiology none | MS |
| G-03 | 3.3 | Two dimensions, four combinations | Connectivity dimension in Lab/Pharmacy only; structure dimension missing | IC |
| G-04 | 3.4 | Group, organisation, branch, department, service unit hierarchy | Branch in Pharmacy only; no department; no group | MS |
| G-05 | 4.1 | Vertical registry and manifest | Lab `BOUNDED_CONTEXTS` is module metadata inside one app, not a vertical manifest | **FV (new, this stage)**: `kiorly-radiology/packages/vertical-framework`, 14 tests |
| G-06 | 4.2 | Capability catalogue | None | **FV (new)**: 25 capabilities mapped to the engine that owns each |
| G-07 | 4.3 | Shared platform engines | See 3 below | IC |
| G-08 | 4.4 | SDK and scaffold, sample vertical, conformance tests | None | **FV (new)**: generator CLI, reference scaffold vertical (status SCAFFOLD, never available), `runConformance` |
| G-09 | 5, 6 | Radiology Information System | None beyond Clinic imaging order | MS (domain core FV for state, referral, screening, scheduling checks, reporting; no persistence, API or UI) |
| G-10 | 7 | Digital referral with verification, tamper evidence, replay protection | eRx pattern exists in Clinic; nothing for imaging | **FV (domain)**: `referral.ts` with tamper, replay, forged-reference, cross-organisation and paper-trust tests; no API or DB |
| G-11 | 8 | Separate state machines, idempotent, concurrency-safe | None for radiology | **FV (domain)**: five machines, replay, version conflict |
| G-12 | 9 | PACS and DICOM abstraction (Orthanc, OHIF candidates) | None | IC: vendor-neutral port plus simulator only; no real DICOM; ADR-073 |
| G-13 | 10 | Edge Gateway | None; Lab gateway planned as L-P1-4 | MS; coordinate with Lab gateway (shared agent core, backlog R-P1-1) |
| G-14 | 11 | Cloud-agnostic imaging infra, tiering, residency | Region cells exist (`platform/data-cells.json` in Lab/Pharmacy); no imaging storage | MS, EX (cost decision) |
| G-15 | 12 | Radiologist workspace, viewer, dictation | None | MS |
| G-16 | 13 | Cross-vertical flows | Clinic `ClinicalOrder` LAB/IMAGING; Lab handoff exists; radiology side none | MS |
| G-17 | 14 | Marketplace vertical | Kiorex has pharmacy and lab modules (`kiorex-platform/apps/api/src/pharmacy`, `lab`); lab bookings still launch-locked (`kiorex.lab_bookings`) | MS; marketplace switch resolver FV (framework) |
| G-18 | 15 | Pay reuse | Pay engine and contract exist | NV for the radiology charge line; port defined (`PayPort`) |
| G-19 | 16 | Inventory, equipment | Lab/Pharmacy inventory and Lab quality/maintenance exist; radiology equipment availability rules FV (`scheduling.ts`) | IC |
| G-20 | 17 | AI agents, disabled clinical AI | KX-11 gateway; clinical AI disabled by rule | IC: manifest enforces `clinicalAiDefault: DISABLED` and `radiology.ai` flag; agents not built |
| G-21 | 18 | Premium capabilities flagged | None | Flags declared (launch-locked, default off) |
| G-22 | 19 | UI, RTL, design system | Design system exists (`_docs/design/DESIGN_SYSTEM.md`) | MS for radiology screens |
| G-23 | 20 | Super Admin vertical config with versioning, rollback, approval | Flag control plane exists (ADR-023/024); no vertical-level config with maker-checker | IC |
| G-24 | 21 | FHIR R4 interoperability | Docs only; Lab D-L09 recommends R4 mapping | MS |
| G-25 | 22 | Security tests listed | Per-product patterns; radiology none | MS (domain tests cover referral tamper, replay, forged reference, unauthorised sign, cross-org claim) |
| G-26 | 23, 24 | Scale, observability | Per-product | MS for radiology |
| G-27 | 26 | E2E across modes | `e2e/` exists for kx-test | MS for radiology |
| G-28 | 29 | Drive documentation sync | No Drive write done | Blocker B-1 |

### 3. Shared-engine reuse map (addendum section 3)

Defined as versioned ports in `kiorly-radiology/packages/radiology-domain/src/ports.ts` (`SHARED_ENGINE_PORTS`, 14 entries, each with where it lives today). Summary: Identity, Referral pattern, Workflow (typed machines), Pay, Notification, Document, AI reuse existing code; Patient, Organization, Booking, Inventory, Equipment, Analytics exist per product and need extension or a shared contract; **Insurance has no implementation anywhere** (port defined, Phase 1). No new engine is created for any of these.

### 4. Traced execution paths (what actually happens today)

1. *Doctor orders an MRI in the Clinic*: `ClinicalOrder(kind=IMAGING)` row, status DRAFT to ORDERED to RESULTS_READY set manually; result is a JSON blob and a PDF path. Nothing leaves the Clinic: no patient choice of provider, no external centre, no verification, no signed content. The order can be edited after the fact (same defect class as the eRx finding 2).
2. *Patient wants a scan in the marketplace*: Kiorex has no imaging service type or provider type. Pharmacy and lab marketplace flows are the templates.
3. *Paper referral at a radiology centre*: no product exists for the centre.

### 5. Duplicated or inconsistent implementations found

- "INTEGRATED" means two different things (connected to Kiorex in Lab/Pharmacy; department-in-hospital in the spec). The framework renames them: `structure` and `kiorex` (ADR-070). Existing enum values are not changed.
- Each product re-implements flag gate, kernel adapter, outbox, audit and integration auth. A shared package would remove that, but extracting it from Lab and Pharmacy is a refactor of live products; it is NOT done here (backlog R-P1-9, founder decision FD-R09).
- Report/referral verification is being built three times (eRx, Lab v2, radiology). The radiology implementation reuses the same design (opaque reference stored hashed, uniform public failure, attestor interface, revocation) but is code-independent today; convergence goes through the planned shared `verify.kiorex.com` (Lab D-L03).

### 6. Risks and constraints that shape the design

Regulatory: radiology reports, DICOM storage and imaging viewers in Egypt, UAE and KSA are device and licensing questions; nothing here claims validation. Orthanc is GPL (service boundary required); OHIF is MIT but states it is not FDA cleared or CE marked, so diagnostic use needs a validated viewer decision (ADR-073, FD-R04). No tax-authority reporting (ADR-011) applies to radiology billing exactly as everywhere.

---

## Radiology (Kiorly RM) and Vertical Framework: architecture recommendation and phased backlog

_Former file: `_docs/radiology/RAD_BACKLOG.md`_

Companion to `RAD_STATUS.md` (rows G-nn). Date 30 Nov 2026. Sizes: S up to 2 days, M 3 to 5, L 1 to 2 weeks, XL over 2 weeks of one agent. Standing rules for every item: no deploy, no tofu apply, no secrets, no paid cloud or external integration without the founder's go-ahead, synthetic or de-identified data only, never touch Dr Ahmed Shall's live Clinic data, fail-safe defaults, clinical AI stays disabled, never claim device, clinical or regulatory validation that was not done, reuse engines, existing tests keep passing, migrations additive.

### 1. Architecture recommendation

1. **Radiology is its own product repo, `kiorly-radiology`**, same stack and pattern as Lab and Pharmacy (NestJS 12, Prisma 7, PostgreSQL, own database, HMAC REST plus outbox to Kiorex). It holds **one Radiology Engine (KRE)**; standalone, integrated-department and connected modes are configuration (ADR-070, ADR-071). Local git repo created; **not pushed to GitHub** (needs the founder: FD-R01).
2. **The Vertical Framework (KVF) is a pure TypeScript package** `@kiorly/vertical-framework`: manifest types and validator, controlled registry with dependency order, capability catalogue, operating-mode resolver, marketplace switch resolver with a fixed in-flight policy, scaffold generator, conformance suite. No database, no network, no framework dependency, so Clinic, Lab and Pharmacy can adopt it later by vendored tarball exactly like `@kiorex/contracts`. It is not a microservice (ADR-070).
3. **Two dimensions, one resolver.** `structure` (INDEPENDENT_ORGANIZATION | INTEGRATED_DEPARTMENT) and `kiorex` (CONNECTED | DISCONNECTED) are inputs to `resolveOperatingMode`; there is no per-mode code path. A department is not a tenant: an integrated department shares the host organisation's patient registry, administration and consolidated billing but keeps department-level permissions and reporting.
4. **Five separate state machines** (referral, booking, examination, report version, payment) with idempotency keys and optimistic versions; cross-machine rules live in explicit guards, and the payment state is never a clinical gate (ADR-072).
5. **Referral trust levels**: DIGITAL_ATTESTED (Kiorly-issued, verified credential), MANUALLY_CONFIRMED (staff checked, recorded method), UNVERIFIED_EXTERNAL (paper). A QR is an opaque reference stored hashed; it proves nothing alone: disclosure needs patient identity proof and binds to one centre.
6. **Imaging data plane separate from the transactional plane (ADR-073).** Vendor-neutral `PacsAdapter` port; Orthanc is the leading Kiorly-managed candidate and OHIF the leading viewer candidate, both subject to the checks in the ADR; provider-managed PACS and manual upload are adapters of the same port. Binaries never enter PostgreSQL. DICOM never exposed to the internet; access through the Edge Gateway (outbound only) or a private endpoint.
7. **Edge Gateway shares an agent core with the Lab Gateway (Lab L-P1-4)** rather than a second agent; compatibility matrix with validation status SIMULATED, PROTOCOL_TESTED, HARDWARE_VALIDATED; no remote control of devices (ADR-069).
8. **Alternatives rejected**: separate microservice per capability (violates no-new-service direction); radiology inside Clinic (Clinic is the appointment system of record for clinics, a standalone centre is a different tenant type); building a DICOM server (spec forbids); one generic status enum (spec forbids).

### 2. Phased backlog

Dependencies use ids. Owner means the single agent allowed to edit those paths at one time.

#### Phase 0: independently achievable foundation (before any real device or provider)

| Id | Item | Gaps | Size | Depends | Owner | Status |
|---|---|---|---|---|---|---|
| R-P0-0 | Gap analysis, ADRs 070 to 073, backlog, founder decisions | all | M | none | docs | **Done 30 Nov 2026** |
| R-P0-1 | Vertical Framework: registry, manifest validator, capability catalogue, operating modes, marketplace switches, scaffold CLI, conformance, reference scaffold vertical | G-05..G-08, G-03 | L | none | kiorly-radiology | **Built and tested (14 tests)** |
| R-P0-1b | Radiology domain core: state machines, modalities, referral verification, screening, equipment slot rules, report versioning and signing, critical findings, guards, event contracts, PACS port plus simulator, manifest | G-09..G-11, G-19 | L | R-P0-1 | kiorly-radiology | **Built and tested (29 tests)** |
| R-P0-2 | Persistence and API: tenant and org/branch/department model, referral and exam services, RBAC, audit, outbox, idempotency, Postgres exclusion constraint for equipment slots | G-04, G-09, G-10 | XL | R-P0-1b, FD-R01 | kiorly-radiology | **Built and tested locally (40 e2e tests, ADR-075)**; remaining: R-P0-2b NestJS controllers and Prisma mapping, OpenAPI export, Passport auth, healthcare group level |
| R-P0-3 | Reporting service: worklists, versions persisted, sealed PDF with verification (reuse Lab v2 design), critical-finding escalation worker with non-push fallback | G-15 | L | R-P0-2 | kiorly-radiology | **Partly built**: versions, signing, release, amendment, critical findings with escalation worker and fallback, patient access (tested); remaining: sealed PDF with public verification, per-centre custom templates (built-in empty-heading layouts exist), peer review, dictation |
| R-P0-4 | Booking and resources on the existing Booking engine contracts; equipment status feeds; Clinic referral contract `RadiologyReferralIssued` (new event in `kiorex-contracts`, additive minor version) and Clinic issue side reusing the eRx snapshot/prescriber gate | G-16 | L | R-P0-2, FD-R02 | clinics-management + contracts + kiorly-radiology | Not started |
| R-P0-5 | **1 Dec 2026: DICOMweb adapter (QIDO/WADO/STOW), per-tenant config by secret reference, TLS/mTLS, viewer launch with read-only proxy, report attach-back as DICOM SR, MWL item builder and MPPS mapping, tested against a real local Orthanc 1.13.1 and OHIF (ADR-098, `RAD_PRODUCT_ARCHITECTURE.md`).** Earlier: PACS (port, ingest, reconcile, manual upload **built and tested with a simulator**); remaining (superseded where marked): Orthanc adapter against a LOCAL containerised Orthanc with public test datasets only (re-verify version, licence, CVEs first); manual upload; accession and reconcile service; integrity and duplicate handling | G-12 | L | R-P0-2, FD-R04 | kiorly-radiology | Not started |
| R-P0-6 | Radiologist workspace (web): worklists, viewer embed (OHIF behind a flag, labelled "not for diagnostic use" until FD-R04), report editor, AR/EN RTL | G-15, G-22 | XL | R-P0-3, R-P0-5 | kiorly-radiology web | **Partly built (1 Dec 2026)**: bookings, patients with Passport, technician and radiologist worklists, report draft/sign/release, viewer launch and PACS/Drive workspace (all EN/AR RTL, axe-clean); new: read-only day Schedule by equipment (`GET /v1/schedule`), empty-heading report layouts. Remaining: drag-to-reschedule calendar, embedded OHIF pane in the report editor, per-centre custom layouts |
| R-P0-7 | Reception, technician and manager screens, queue, screening UI, QC workflow | G-09 | L | R-P0-2 | kiorly-radiology web | Not started |
| R-P0-8 | Pay: payment mirror, cash, online via `PayPort`, deposit, refunds, failure; payment never gates clinical state | G-18 | M | R-P0-2 | kiorly-radiology | **Built and tested against a fake Pay port**; remaining: real Kiorex Pay adapter, reconciliation, commission and settlement, invoices |
| R-P0-9 | Analytics and KPIs: volume, TAT, utilisation, critical acknowledgement time; definitions doc | G-26 | M | R-P0-3 | kiorly-radiology | Partly: `financeSummary` only |
| R-P0-10 | Kiorex marketplace: imaging service type, provider verification, listing gated on the framework switches (org, branch, department, service), launch-locked flag `kiorex.radiology_bookings` | G-17 | L | R-P0-4, FD-R05 | kiorex-platform | **Built behind the launch-locked flag against a MOCKED adapter** (30 Nov 2026; `kiorex-platform/Docs/IMAGING.md`: verification maker-checker, switch-gated listing, referral-only booking, 1.19.0 referral events); remaining: real adapter and signed radiology webhook source, UI, payment and commission (FD-R05), vendor contracts 1.19+ |
| R-P0-11 | Super Admin vertical config: versioned configuration, maker-checker, rollback | G-23 | L | R-P0-2 | kiorex-platform ops | Not started |
| R-P0-12 | Security test pack: cross-tenant, IDOR, shared links, unauthorised image and report access, upload malware handling | G-25 | M | R-P0-2.. | kiorly-radiology | **Built (15 tests)**; remaining: scanning tools, threat model, pen test |
| R-P0-13 | E2E for the four operating modes and the clinical flow list (spec 26), regression of Clinic, Pharmacy, Lab | G-27 | L | R-P0-2..8 | e2e | Not started |

#### Phase 1

| Id | Item | Size | Depends |
|---|---|---|---|
| R-P1-1 | Edge Gateway: **core library built and tested (encrypted queue, dedupe, retry, reconcile, no device control, compatibility matrix)**; remaining: agent shell, DICOM listener, store-and-forward, mTLS, compatibility matrix | XL | R-P0-5, FD-R06 |
| R-P1-2 | Teleradiology marketplace and second opinions, peer review | XL | R-P0-3, FD-R07 |
| R-P1-3 | Insurance engine port implementation, claims | XL | FD-R08 |
| R-P1-4 | FHIR R4: **mapping for 4 resources built (shape-checked only)**; remaining: other resources and conformance tests (ImagingStudy, DiagnosticReport, ServiceRequest, ...), HL7 v2 ORM/ORU adapter | L | R-P0-3 |
| R-P1-5 | Portable and home imaging via the home-visit orchestration | L | R-P0-4 |
| R-P1-6 | DICOM Modality Worklist and MPPS, expanded connectors. **Pure parts done 1 Dec 2026** (worklist item builder verified by a real C-FIND against Orthanc's worklist SCP; MPPS-to-exam-event mapping); the network SCPs and a real modality remain | L | R-P1-1 |
| R-P1-7 | Lab and Pharmacy cross-vertical links (lab results for contrast screening as references only, prescription requests via the eRx path) | M | R-P0-4 |
| R-P1-8 | Radiology capacity marketplace, enterprise imaging foundations | L | R-P0-10 |
| R-P1-9 | Extract the repeated per-product plumbing (flag gate, kernel adapter, outbox, integration auth) into a shared vendored package; adopt KVF in Clinic, Lab, Pharmacy manifests | XL | FD-R09 |

#### Phase 2 (validated capabilities only)

Diagnostic imaging AI behind validation and regulator approval (R-P2-1), enterprise imaging networks and federated search (R-P2-2), predictive equipment analytics (R-P2-3), research datasets on de-identified data (R-P2-4), regional model deployment (R-P2-5).

### 3. Critical path and parallel ownership

Critical path: R-P0-2 (persistence and API) then R-P0-3 and R-P0-5 in parallel, then R-P0-6 and R-P0-10, then R-P0-13. The founder decisions FD-R01 (repo and GitHub), FD-R04 (viewer and PACS licensing posture) and FD-R05 (marketplace policy) gate the first real deliverables.

| Area | Single owner while in flight | Must coordinate with |
|---|---|---|
| `kiorly-radiology/**` | the radiology agent | none |
| `kiorex-contracts` radiology events | the radiology agent, one minor release | Lab session and eRx P1 agent (same repo, additive only; pull and rebase) |
| Clinic referral issue side | the radiology agent, after eRx P1 merges (shares the snapshot/prescriber gate code) | eRx P1 agent |
| Lab gateway agent core | Laboratory session | Radiology Edge Gateway (R-P1-1) reuses it; do not fork |
| `kiorex-platform` marketplace and ops | radiology agent, one PR at a time | Lab marketplace unlock work |
| `_docs/radiology/**` | the radiology agent | none |

Capacity assumption (labelled estimate, not a measurement): a typical imaging study is tens to hundreds of megabytes; storage cost and the Egyptian and Gulf residency position are inputs to FD-R10, so no capacity numbers are asserted here.

### 4. Platform (three-layer) programme, from the founder's standardization brief (30 Nov 2026)

Gap summary against the brief (detail in ADR-074 and `_docs/architecture/`): Layer 1 engines exist for Clinics, Pharmacy and Lab, radiology domain core started; Layer 2 KVF built as a package, adopted by no existing vertical yet; Layer 3 capabilities exist per product with the duplication shown in the ownership matrix. Not touched on purpose: working Clinic, Pharmacy, Lab and Kiorex code.

| Id | Item | Size | Depends |
|---|---|---|---|
| A-P0-1 | ADR-074, ownership matrix, standards document | S | none | **Done** |
| A-P0-2 | Architecture fitness functions for the new packages (7 tests, mutation-checked) | S | none | **Done** |
| A-P0-3 | Extend fitness functions to Clinic, Lab, Pharmacy, Kiorex (module boundaries, no cross-product DB or import, contract and event schema compatibility, tenant-isolation and authorization test presence, ADR-presence check) as CI checks | L | none (read-only) | **Done** 30 Nov (ADR-096, `platform/test/fitness.test.ts`, CI `architecture.yml`). A-P0-3b done the same day: contract compatibility gate and import-cycle ratchet |
| A-P0-4 | Add the guardrail pointer to workspace `CLAUDE.md` and `AGENTS.md` and each product's agent file | S | none | **Done** 30 Nov for the workspace root (inherited by every product directory under it) |
| A-P0-5 | KPI baseline measurement script (see below) | M | none | **Done** 30 Nov: `node platform/kpi/baseline.ts` |
| A-P1-1 | Author KVF manifests for Clinics, Pharmacy and Lab (descriptive, no behaviour change), run conformance against them, map `IntegrationMode` to `kiorex` connectivity | M | FD-R09 for moving them into product repos | **Done (workspace registry)** 30 Nov: `platform/registry/manifests`, facts read from product sources, KVF 1.1 flag bindings. Moving them into the product repos still needs FD-R09 |
| A-P1-2 | One marketplace integration contract shape across Lab, Pharmacy, Radiology (provider onboarding, publication, availability, settlement) | XL | R-P0-10 |
| A-P1-3 | Shared inventory and equipment contracts; evaluate consolidating the two inventory implementations | XL | A-P1-1 |
| A-P1-4 | Configuration control plane: versioned config, maker-checker, rollback, audit in Kiorex ops | L | R-P0-11 |
| A-P1-5 | Shared app shell and dynamic vertical navigation in the staff app | L | A-P1-1 |
| A-P2-1 | Final independent architecture review after implementation (complexity, SPOFs, cost) | M | all | First pass 30 Nov in `02_Architecture_and_Diagrams.md` section 12 |
| A-P1-6 | G-01: extract the Paymob and Fawry vendor kit into one Pay-owned package (Lab and Pharmacy copies are byte-identical), no behaviour change | M | FD-R09  **Step 1 done** 30 Nov for Lab and Pharmacy (pay-contract 0.2.0). Step 2 Clinic and Kiorex open |
| A-P1-8 | G-01b: messaging vendor kit (WhatsApp, SES, Twilio, push, AWS signer) is byte-identical in Lab and Pharmacy; move it to a Notification-engine package | M | none |
| A-P1-9 | Break the 69-file import cycle in `kiorex-platform` (fitness ratchet baseline) | M | none |
| A-P1-7 | Extract KVF from `kiorly-radiology` into its own repo and package (Radiology, Dental and the workspace registry depend on it) | M | Dental KVF 1.2 settled |

**KPI baseline measured so far (30 Nov 2026, only what is evidenced):** verticals with a KVF manifest: 1 real (radiology, BUILD) plus 1 reference (SCAFFOLD), 0 of 3 existing products; architecture rule violations in the new packages: 0 (7 fitness tests); duplicated plumbing per product (non-test lines, Lab / Pharmacy): flags 270 / 237, kernel adapter 180 / 234, outbox 176 / 136, audit 80 / 76; existing modules modified to register the reference vertical: 0 (conformance and registry tests); generated scaffold: 57 lines in 4 files. Not measured and therefore blank: infrastructure cost per organization or vertical, deployment lead time, regression rate, reliability, time to integrate with the marketplace.

### 5. Integrations added 1 Dec 2026

| Id | Item | Status |
|---|---|---|
| R-INT-1 | Google Drive export to the tenant's own Drive (consent, `drive.file`, encrypted token by reference, resumable upload, retry, dead-letter, disconnect) | **Built against a mock server and clicked through in a real browser.** Needs the founder's OAuth client id and secret, redirect URI, a real test account run |
| R-INT-2 | Real vendor PACS qualification (dcm4chee, Sectra, PostDICOM, Huawei/on-premise) | Needs vendor endpoints; DICOMweb is proven against Orthanc only |
| R-INT-3 | Streaming WADO and ZIP for large studies; Google Picker for choosing an existing folder; sealed-PDF attach-back | Not started |
| R-INT-4 | KMS-backed `SecretStore` (AWS KMS on test, Huawei DEW in Egypt) | Not started; interface and Postgres store done |

---

## Radiology: what only the founder, counsel, a vendor or a regulator can close (1 Dec 2026)

_Former file: `_docs/radiology/RAD_EXTERNAL_ITEMS.md`_

Everything buildable in code for Kiorly Radiology is built (see `RAD_STATUS.md`). The items below cannot be closed by more code. None of them is claimed as verified. Flags stay only where one of these is behind them.

| # | Item | Why code cannot close it | What exactly is needed | Flag or mode that keeps it honest |
|---|---|---|---|---|
| E-1 | **Real PACS vendor** | The DICOMweb client (QIDO/WADO/STOW, TLS and mTLS, secret references) is tested against a local Orthanc only. Vendor quirks (auth style, character sets, rendered image support) show up only against the vendor's server. | A vendor test endpoint with a read/write test account, its server CA, and a day of joint testing; the vendor's licence terms for their server and viewer. | `radiology.pacs.dicomweb` (per organisation, launch-locked, needs gate evidence) |
| E-2 | **Diagnostic image viewer** | The viewer launched from the report editor is OHIF behind a read-only proxy. Using any viewer for primary diagnosis is a regulatory classification question (medical device software) in Egypt and in any export market. | A regulator or counsel decision on which viewer a centre may use for diagnosis, and the centre's own cleared diagnostic workstation for primary reads. | The API answers `notForDiagnosticUse: true` on viewer launch and the UI says the viewer is for review and comparison. This stays until E-2 is decided. |
| E-3 | **Modalities and the Edge Gateway DICOM listener** | The worklist (MWL) data, DICOM worklist items and the MPPS handling are built (an earlier session checked the worklist item builder with a real C-FIND against Orthanc's worklist server; this session added the API that serves the day's items per machine and the MPPS handler, tested in code only); the gateway process that speaks DICOM to a real CT, MR or X-ray unit is not built or run here. | A real modality (or the vendor's simulator) on a test network, the gateway shell on a centre PC, and a validation record per model (SIMULATED, PROTOCOL_TESTED, HARDWARE_VALIDATED). Nothing is called HARDWARE_VALIDATED until then. | Compatibility matrix status per model |
| E-4 | **Legal e-signature** | Reports are sealed with a SHA-256 hash and verifiable by a public code. That proves integrity and the identity of the logged-in credentialed radiologist inside Kiorly. It is not a qualified electronic signature under Egyptian e-signature law (Law 15 of 2004 and its executive regulation) and is not a licensed signing provider. | Counsel's opinion on whether the seal suffices for reports given to patients and insurers; if not, an integration with a licensed e-signature service provider (ITIDA) and its certificate handling. | None built; the sealed document says "electronically sealed", never "digitally signed" |
| E-5 | **Kiorex Passport sign-in for staff and patients** | The API accepts a signed token carrying the same principal shape; the dev sign-in is not mounted in production. Passport OIDC client registration is a Kiorex platform action. | A registered RADIOLOGY partner client (id and secret) and the redirect URIs. | `RM_MODE=production` has no dev sign-in |
| E-6 | **Notification provider** | The queue, retry and dead-letter are built and tested; the provider contract is not. `RM_NOTIFY_URL` posts a signed webhook; the receiver must exist. | Kiorex messaging (or another provider) endpoint, the shared signing secret, approved templates (SMS needs sender registration in Egypt). | Without it nothing counts as delivered, so critical results show the phone fallback |
| E-7 | **Payments and insurance** | Cash and a payment mirror are built. Online payment needs the Kiorex Pay adapter and a funds-flow decision. Insurance claims need payer contracts and the insurance engine (not built). | Founder and counsel decision on funds flow and commission (FD-R05); payer contracts; the Pay adapter keys. | Online payment answers `PAY_NOT_CONFIGURED` |
| E-8 | **Patient app: released reports and images** | **Partly closed 1 Dec 2026.** BUILT: the Kiorex platform read-through proxy (`GET /me/imaging/reports`, `.../:facilityId/:reportId`, `POST .../images`, `POST .../share`, nothing stored) and the patient app screens (results list, report with verification code, viewer link, share sheet, EN/AR RTL); tested with a MOCK port only. Still needs: a real `ImagingPort` adapter (per-centre patient token through Passport, E-5), routing of `RadiologyReportReleased` from a signed Radiology source (the platform webhook deliberately refuses it today), notification de-duplication between the two products, vendored contracts 1.20+. | Passport client (E-5), a partner registration for the webhook source, a decision on which product sends the push | `kiorex.radiology_bookings` (launch-locked; reading own results is not behind it, but a patient only has a centre once a booking was made) |
| E-9 | **Google Drive** | Verified against a mock OAuth and Drive server only. | A Google Cloud OAuth client (consent screen, `drive.file` scope verification), redirect URI, and a real test account. | `radiology.drive_sync`, `RM_DRIVE_MODE` |
| E-10 | **Clinical content** | Report templates are neutral starting points, not a clinical standard. Screening rules and critical-result policies are configuration. | Review by the centre's lead radiologist and the medical director before first use; local critical-result list. | Templates are editable and versioned; AI is disabled |
| E-11 | **Data residency, KMS, backups** | Secrets are held as references; the production secret store, KMS key and backup policy are infrastructure. | Provider choice (AWS test, Huawei Egypt for production data: founder decision), KMS key, `RM_SECRETS_KEY`, PITR backups and a restore drill. | `RM_MODE=production` refuses to start without the secret key |
| E-12 | **Penetration test and clinical safety case** | Code-level security tests exist (tenant isolation, IDOR, tamper, rate limits, CSP). An independent test and a clinical safety review are human work. | A tester and a clinical safety officer. | None |
| E-13 | **Arabic report PDF** | The server PDF writer has no shaped Arabic font. Arabic reports are printed from the sealed HTML document (browser print to PDF), which shapes Arabic correctly. | Optionally an OFL Arabic font (for example Noto Naskh) and a text shaper if server-side Arabic PDF is wanted. | The PDF endpoint answers `PDF_FONT_REQUIRED` for Arabic |
| E-14 | **Real pointer drag in the calendar** | The drop handler and the keyboard path are tested in a real browser; a native mouse drag was not started by headless Chromium in this environment. | A person (or a headed browser run) trying the drag on a laptop and a touch screen. | None: the keyboard move is always available |

Nothing in this list was touched with live data. Dr Ahmed's live Clinic data was not read or changed.

---

## Radiology programme: founder decisions needed

_Former file: `_docs/radiology/RAD_FOUNDER_DECISIONS.md`_

Date 30 Nov 2026. Each item says what blocks and the fail-safe default engineering uses if you do not decide. Nothing here has been decided by engineering.

| Id | Decision | Blocks | Default until decided |
|---|---|---|---|
| FD-R01 | Create the GitHub repository `kiorly-radiology` (private) under the existing account and add it to the workspace map and CI. The local repo exists and is not pushed. | R-P0-2 onward, deploy path | Local only; nothing pushed |
| FD-R02 | Referral trust: is a platform-attested radiology referral enough, or does Egypt require the doctor's own signature (same question as eRx and Lab D-L04)? | Clinic issue side, marketing wording | Platform-attested, labelled "platform integrity, not a legal signature" |
| FD-R03 | Self-booking policy per modality in Egypt (which scans a patient may book without a doctor's referral; ionizing modalities especially) | marketplace booking flow | Self-booking blocked for every modality (catalogue literal `false`) |
| FD-R04 | Imaging software posture: Orthanc is GPL (run as a separate service, do not link); OHIF is MIT but not cleared or CE marked. Decide: (a) non-diagnostic viewer only, (b) buy or certify a diagnostic viewer, (c) a commercial PACS partner. Counsel and a clinical safety officer needed. | R-P0-5, R-P0-6 | Viewer shown as "not for diagnostic use"; diagnosis from the centre's own approved viewer |
| FD-R05 | Marketplace: which imaging services are listable, price display rules, commission model for imaging (same funds-flow gate as other verticals) | R-P0-10 | Flag launch-locked; no listing |
| FD-R06 | Edge Gateway: Windows, Linux or both; who deploys on site; a test modality or a vendor simulator licence | R-P1-1 | Simulator only; matrix status SIMULATED |
| FD-R07 | Teleradiology: radiologist licensing across jurisdictions, per-report payment, liability | R-P1-2 | Not built; flag locked |
| FD-R08 | Insurance: which insurers and which interchange format (no engine exists anywhere in the platform) | R-P1-3 | Cash and corporate account only |
| FD-R09 | Approve extracting shared plumbing from Lab and Pharmacy into one package (touches live products) | R-P1-9 | No change to Lab or Pharmacy |
| FD-R10 | Imaging storage: region and provider per market (Egypt on Huawei Cloud, UAE on AWS), retention beyond the 10-year floor, cost ceiling. Cross-border transfer of images stays off. | R-P0-5 production, data residency | Data pinned to country region; 10-year retention floor; no hard delete; no paid storage provisioned |
| FD-R11 | Critical findings: who is on the escalation chain per organisation, acknowledgement window per finding class, telephone fallback owner | R-P0-3 go-live | 30 minute levels, clinician then director then owner, manual phone fallback required (mirrors Lab D-L06) |
| FD-R12 | Radiology release policy: may a centre hold results until payment? | R-P0-8 | Never holds by default; critical findings are never held |
| FD-R13 | Package names and prices for radiology plans | subscription | No plans; entitlement keys only |
| FD-R14 | Google Drive: grant write access, or confirm the repo copy is the source until a human syncs it | spec section 29 | Docs stay in the repo; nothing claimed as published |

### Update 30 Nov 2026: decisions taken on the founder's instruction

The founder instructed engineering to proceed on every item with the recommended fail-safe default. That is recorded here as **defaults adopted for engineering, not as legal, clinical or commercial sign-off**. What this unblocked and what it did not:

| Id | Adopted default | Effect today | Still needs a human |
|---|---|---|---|
| FD-R01 | Create the private repo | Done: `mshall/kiorly-radiology` (private) | CI and deploy path |
| FD-R02 | Platform-attested referral, labelled as platform integrity | Implemented in referral code and docs | Counsel on whether Egypt requires the doctor's own signature |
| FD-R03 | Self-booking blocked for every modality; walk-in only through a country-policy list set by a Kiorly admin | Implemented and tested | The actual Egyptian allow-list (regulatory input) |
| FD-R04 | Viewer "not for diagnostic use"; Orthanc and OHIF candidates only | ADR-073; no Orthanc container was pulled or run | Licensing and clinical-safety decision; choice of viewer and PACS |
| FD-R05 | Marketplace flag launch-locked, no listing | Switches and gating implemented | Marketplace policy, commission and funds flow (counsel gate) |
| FD-R06 | Simulator only | Edge Gateway core tested with simulators | Test modality, deployment model |
| FD-R07, FD-R08 | Teleradiology and insurance not built | Ports and flags only | Licensing, insurers |
| FD-R09 | Do not touch live products | Fitness functions only on the new packages | Approval to extend them to Clinic, Lab, Pharmacy |
| FD-R10 | Region-pinned data, 10 year retention floor, no hard delete, no paid storage | Retention floor enforced in configuration | Provider, region, cost per market |
| FD-R11 | 30 minute levels with manual phone fallback | Implemented and tested | Named people per organisation |
| FD-R12 | Reports never held for payment by default | Implemented and tested (policy optional, never for critical findings) | |
| FD-R13 | No plans or prices | Entitlement keys only | Commercial packages |
| FD-R14 | Docs live in the repo | No Drive write attempted | Drive access, or a human sync |

---

## Radiology programme: requirements traceability matrix

_Former file: `_docs/radiology/RAD_TRACEABILITY.md`_

Updated 30 Nov 2026. Status vocabulary: **DONE-LOCAL** = implemented and covered by passing automated tests in `kiorly-radiology` against local Postgres or pure code (not deployed, not clinically validated); **PARTIAL** = some of it; **NOT STARTED**; **EXTERNAL** = blocked by something outside engineering (equipment, partner, regulator, founder access). Nothing is "production ready": no deploy happened and no clinical, device or regulatory validation exists. Test files are under `kiorly-radiology/apps/api/test` (`modes`, `security`, `resilience`, `http` `.e2e.test.ts`) and `packages/*/test`.

| Spec | Requirement | Implementation | Tests | Status | Remaining |
|---|---|---|---|---|---|
| 3.1 | Kiorly independent of Kiorex | `vertical-framework/operating-mode.ts`; outbox keeps events local when DISCONNECTED (`apps/api/src/outbox.ts`) | conformance suite; modes e2e (4 modes); resilience "Kiorex downtime" | DONE-LOCAL (radiology only) | Same proof for Clinic, Lab, Pharmacy (A-P1-1) |
| 3.2 | One engine per vertical | `radiology-domain` + `apps/api` (KRE) | all | DONE-LOCAL | Engine modules still PLANNED: worklist UI service, DICOM/DICOMweb, equipment integration, teleradiology, analytics (see `engine-modules.ts`) |
| 3.3 | Four operating combinations | `resolveOperatingMode`, per-tenant `structure` and `kiorex` | modes e2e runs the full referral-to-report flow in all four | DONE-LOCAL | Real Kiorex marketplace side not built |
| 3.4 | Group, organisation, branch, department, service hierarchy | tables `organizations, branches, departments, services, equipment`; no "group" level | modes e2e (hospital with two departments, selective connection) | PARTIAL | Healthcare group level, service units, department-level consolidated reporting beyond `financeSummary` |
| 4.1 | Vertical registry and manifest | `vertical-framework` | 14 framework tests | DONE-LOCAL | Control plane UI; adoption by Clinic, Lab, Pharmacy |
| 4.2 | Capability catalogue | `capabilities.ts` | framework | DONE-LOCAL | |
| 4.4 | SDK, scaffold, reference vertical, conformance | `scaffold.ts`, `scripts/scaffold.ts`, `reference/`, `conformance.ts` | framework; architecture fitness | DONE-LOCAL | UI component kit, API client generator |
| 5, 6 | RIS: patients, exams, queues | `setup.ts` patients with duplicate detection; `clinical.ts` bookings, exams, worklists | resilience duplicate test; modes | PARTIAL | History and allergy capture, guardians and dependents, questionnaires, checklists, reception queue and estimated waits, QC workflows beyond pass/fail, technician assignment |
| 6 | Configurable, clinician-approved screening | `screening.ts`, `/screen` | domain + e2e (physician required, never auto-cleared) | DONE-LOCAL | Clinically reviewed rule content (EXTERNAL: clinical review) |
| 7 | Digital referral, verification, replay protection, paper distinguished | `referral.ts`, referral routes, public verify with limiter | domain (tamper, replay, paper) + security e2e (forgery, replay by other centre, DB tampering, foreign cancel) | DONE-LOCAL | Clinic issue side and `RadiologyReferralIssued` contract (R-P0-4); QR rendering |
| 8 | Lifecycle, separate machines, exceptions | `machines.ts`, `guards.ts`, DB-backed transitions with row locks | domain; resilience (races, out-of-order, breakdown, transfer failure, mismatch) | DONE-LOCAL | Insurance rejection flow, duplicate-exam detection by rule, repeat-exam billing |
| 9 | PACS and DICOM | vendor-neutral `pacs.ts` + simulator, accession, reconcile, manual upload with type allow-list | domain + resilience PACS test | PARTIAL (simulator only) | Real Orthanc adapter, C-STORE/C-FIND/MWL/MPPS, DICOMweb, viewer: EXTERNAL (FD-R04, equipment); not started |
| 10 | Edge Gateway | `packages/edge-gateway`: encrypted queue, dedupe, backoff, reconciliation, no device control, compatibility matrix | 7 gateway tests | PARTIAL (core library; simulator only) | DICOM listener, mTLS, signed updates, installers, Windows/Linux packaging, real devices (EXTERNAL) |
| 11 | Cloud-agnostic imaging infra | none (object storage never used; archive behind port) | none | NOT STARTED | Needs FD-R10 and cost approval; no provisioning done |
| 12 | Radiologist workspace | API worklist, report versions, sign, amend, critical findings | e2e | PARTIAL (API only) | Web UI, viewer embed, dictation, comparison, templates, peer review, second opinion |
| 13 | Cross-vertical flows | ports defined (`ports.ts`); Lab results only as references in screening decisions | domain | PARTIAL | Clinic, Lab and Pharmacy adapters; none built (touch other products) |
| 14 | Marketplace vertical | framework switches at four levels, in-flight policy, channel KIOREX bookings gated | framework + security e2e + resilience | PARTIAL | Kiorex side (service type, provider verification, search, reviews) NOT STARTED; funds flow gate |
| 15 | Pay reuse | `PayPort`; payment mirror machine; cash, online, deposit, refund, failure | resilience payments | PARTIAL | Real Kiorex Pay adapter, reconciliation, commission and settlement (EXTERNAL: counsel gate); insurance |
| 16 | Inventory and equipment | equipment status, maintenance windows, breakdown handling, slot constraint | resilience | PARTIAL | Inventory (contrast, consumables), maintenance calendars, calibration, radiation exposure records |
| 17 | AI agents | catalogue and rules in `RAD_PRODUCT_ARCHITECTURE.md`; manifest forces clinical AI DISABLED; AI-assisted text needs human review before sign | framework + e2e | PARTIAL (rules only; no agents) | Agents NOT STARTED (FD-R pending model and budget decision) |
| 18 | Premium capabilities | feature flags declared, locked | framework | DONE-LOCAL (flags only) | Not built |
| 19 | UI/UX | none | none | NOT STARTED | All screens |
| 20 | Super Admin config, versioning, rollback, approvals | `setConfig`, history, rollback, entitlement and flag guards | security e2e | PARTIAL | Ops console UI; maker-checker approvals; Kiorex control plane link |
| 21 | FHIR R4, HL7 v2 | `packages/interop-fhir` mapping for ServiceRequest, Appointment, ImagingStudy, DiagnosticReport, Bundle | 6 mapping tests | PARTIAL (mapping, not conformance tested) | Patient, Practitioner, Location, Consent, Provenance, AuditEvent, Coverage, Claim; HL7 v2; partner testing (EXTERNAL) |
| 22 | Security tests | RLS, token service, upload checks, tamper-evident audit, image tokens | security e2e (15 tests) | PARTIAL | SAST/DAST/SCA/secret/container scanning, threat model, pen test, KMS keys, mTLS; privacy and medical-device assessment (EXTERNAL) |
| 23, 24 | Scale and observability | outbox/inbox, idempotency, retries, dead letter, DB constraints; local perf probe | resilience; perf probe (120 bookings, p95 about 100 ms local, indicative only) | PARTIAL | Tracing, metrics, dashboards, SLOs, capacity plan, load tests on realistic infra |
| 26 | E2E, resilience, security, regression | see `RAD_STATUS.md` | 103 tests | PARTIAL | Regression runs of Clinic, Pharmacy, Lab, Kiorex not executed by this programme (no code of theirs changed; parallel sessions use the same local databases); real-device and clinical acceptance (EXTERNAL) |
| 27 | Future vertical validation | reference vertical, scaffold generator | framework | DONE-LOCAL | Measured reuse numbers: see HOW_TO_ADD_A_VERTICAL |
| 28 | Documentation | `_docs/radiology`, `_docs/architecture`, ADR-069..075 | n/a | PARTIAL | C4 diagrams, ERD diagram, sequence diagrams, device integration guide, full runbooks |
| 29 | Drive sync | none | n/a | EXTERNAL | No Drive write was attempted or made |
| 3-20 (addendum) | Three-layer architecture, fitness functions | ADR-074, ownership matrix, `test/architecture.test.ts` | 7 fitness tests (mutation-checked) | PARTIAL | Extend to live products (FD-R09) |

---

## Radiology programme: test execution results

_Former file: `_docs/radiology/RAD_TEST_RESULTS.md`_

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

### Pass 2 (30 Nov 2026): adapters, UI, contracts, regression of other products

- UI smoke: served from the API and opened in the in-app browser: tabs switch, Arabic toggles `dir=rtl`, no console errors under the strict CSP. Not an accessibility audit and not tested on devices; the static-route test checks CSP, traversal refusal and that the UI never uses innerHTML.
- Adapters are verified against in-process fakes of the documented Orthanc REST and a generic Pay REST shape ONLY. Nothing here proves interoperability with a real Orthanc, a real modality or the real Kiorex Pay.
- kiorex-contracts 1.19.0 (five radiology events, additive): 493 of 493 tests pass (25 files); older version-range assertions widened to accept 1.19.
- Regression, read-only unit suites of the other products (no database, no code changed by this programme): Pharmacy API 335/335, Lab API 398/398, Clinic API 1614 pass, 1 fail, 2 not passed or failed (of 1617) (one DB-dependent test could not connect; see below). Integration/e2e suites of those products were NOT run: they share local databases with parallel sessions.
- Clinic's one failing unit test ("free-text unresolved items are flagged unavailable in checkRx") is an environment problem, not a regression: it opens a database connection and fails with "SASL: client password must be a string" because this shell has no Clinic DB password. Not investigated further; rerun it with the Clinic's own environment. Kiorex platform unit suite (jest) was started but its result was not captured, so no claim is made for it.

### Pass 4 (1 Dec 2026): PACS (DICOMweb) and Google Drive export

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

What the new tests exercise and what they found: see `RAD_PRODUCT_ARCHITECTURE.md` section 7. Defects found and fixed while testing: pacs error classification was logged only for network failures, not for HTTP 401/404/5xx; a constructor that let `undefined` options override defaults (the Drive client then had no `fetch`); a mock fault path that did not finalise a file when the answer was lost; the existing header language button had an accessible name that did not match its visible text (axe `label-content-name-mismatch` in Arabic); an input `pattern` that is an invalid regular expression under the browser's `v` flag.

Not run: any real vendor PACS, a real modality, real Google OAuth and Drive, other products' suites (no code of theirs changed).


### Cross-product regression and end-to-end pass (30 Nov to 1 Dec 2026)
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


### Schedule tab and report layouts (1 Dec 2026)

Commit `a587dca` in kiorly-radiology. New read-only `GET /v1/schedule?date=YYYY-MM-DD` (permission `radiology.view`, department-scoped, returns opaque ids and times only, no patient data), a Schedule tab and empty-heading report layouts in the web app.

| Check | Result |
|---|---|
| API: ordered day rows, other day empty, other organisation sees nothing, no patient key in the body, bad date 400, no token 401 | 2/2 pass |
| Browser: day grid, empty day, Arabic switch (RTL), layout adds headings only and no findings text, no CSP violation | pass |
| axe-core WCAG 2.1 A/AA + best practice on the Schedule and Radiologist tabs: light EN, dark EN, light AR, dark AR, 375px phone | 5/5, zero violations, no horizontal scroll |
| Radiology repo, all 9 packages (typecheck + tests) | all pass, 0 skipped |

Nurse (5/5) and lab-orders (8/8) cross-service stack variants also pass. Not covered: drag-to-reschedule calendar, embedded OHIF pane in the editor, real devices.

### 1 Dec 2026 (RIS completion)

See `RAD_STATUS.md`: kiorly-radiology 290 tests (289 pass, 1 skipped when the runbook is not checked out beside the repo, passes with `RAD_RUNBOOKS_PATH`), staff app 589 Jest tests, all green; browser and axe tests ran (none skipped).

---

## Radiology and Dental: mobile coverage and the "world class" gap list (1 Dec 2026)

_Former file: `_docs/radiology/RAD_DENTAL_MOBILE_AND_GAPS.md`_

> **Update 1 Dec 2026 (completion pass).** Superseded where it disagrees: the patient app now has Radiology results (list, report, verification code, viewer link, share, EN/AR RTL) on a read-through platform proxy, tested with a mock port (jest 382 in the patient app, 27 platform tests for imaging). The Dental patient plan, visits, recalls and "ask for a visit" screens were built by the Dental completion (`../dental/DENTAL_STATUS.md`). The staff app's Dental screens were re-pointed to the Dental API. Both apps were run on the iOS simulator against the local Radiology and Dental APIs (staff) and in fixture mode (patient): `../mobile/MOBILE_STATUS_AND_TESTING.md`. The rows below are the 1 Dec morning state.


Honest status. BUILT means code and tests exist in the repo; nothing here is deployed, and nothing has been validated with real devices, real PACS or real clinicians.

### Mobile coverage today

| App | Radiology | Dental |
|---|---|---|
| **Staff app (`kiorly`, `com.kiorly.app`)** | **BUILT (1 Dec):** own product (dev sign-in), bootstrap-driven tiles, day schedule per equipment with reception actions, technician actions, report editor (save, peer review, sign, release), critical results with acknowledge, EN/AR, 28 Radiology tests (Jest only, not run on a device). Earlier: Clinic radiology referrals (issue, amend, cancel). | **BUILT (1 Dec):** own product (dev sign-in), bootstrap-driven tile, lab work orders list (read only), EN/AR, 5 tests. Earlier (Clinic-fronted, fixture-tested only): chairs, odontogram, sterilization pack check. |
| **Patient app (`kiorex-platform/apps/mobile`)** | BUILT earlier: referrals, verified-centre marketplace, bookings, cancel (flag `kiorex.radiology_bookings`, launch-locked). **Missing:** released reports and images for the patient. | **Missing entirely:** no dental listing, no plan view, no booking category. |

Backend for both: `GET /v1/mobile/bootstrap` (modules from permissions, flags and entitlements; everything off until the vertical is enabled), and a dev-only `POST /v1/auth/dev-login` that is not mounted when `NODE_ENV=production`. Production sign-in is Kiorex Passport OIDC (not integrated yet: needs the Passport client).

### Defects found

1. **The staff app's existing dental screens call `/dental/...` on the Clinic API, which has no such routes** (grep of `clinics-management/apps/api/src`). They are fixture-tested only and cannot work against a real backend. Fix: re-point them to the Dental API (product `dental`) with the matching response shapes.
2. The Dental API has no web workspace at all (Radiology has one). Dentists and assistants have no UI except the three Clinic-fronted screens above.

### Gap list (to make both verticals world class)

| # | Item | Vertical | Status |
|---|---|---|---|
| 1 | Re-point staff-app dental chart, chairs and pack check to the Dental API; add periodontal chart and treatment plan screens | Dental | Not built |
| 2 | Dental web workspace (exams and odontogram, perio, plans with consent, chairs, sterilization, lab orders, imaging requests) with axe tests in EN/AR | Dental | Not built |
| 3 | Patient app: released radiology reports and image access (needs a platform proxy of released reports and a contract event) | Radiology | Radiology API **BUILT 1 Dec** (`/v1/me/reports*`, image token, notifications); platform proxy and app screens not built (`RAD_PRODUCT_ARCHITECTURE.md` section 8) |
| 4 | Patient app and marketplace: dental listing, plan view, booking | Dental | Not built (marketplace de-duplication rule exists in the domain) |
| 5 | Radiology web: drag-to-reschedule calendar, embedded OHIF pane in the report editor, per-centre report templates, peer review, dictation, sealed PDF with public verification | Radiology | **BUILT 1 Dec** except an embedded viewer pane and dictation (see `RAD_STATUS.md`) |
| 6 | Production auth: Kiorex Passport OIDC for both APIs and the staff app | Both | Blocked: Passport client |
| 7 | Replace the Node HTTP servers with NestJS and Prisma (ADR-075 deviation) | Both | Decision needed: large, regression risk, no user-visible gain |
| 8 | Real equipment, PACS, dental sensors, clinical review of screening and perio thresholds, counsel on consent | Both | External |
| 9 | Insurance engine for dental plans | Dental | Phase 1 port only |
