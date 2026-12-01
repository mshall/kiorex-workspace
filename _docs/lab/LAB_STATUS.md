# Laboratory engine: status, gaps, backlog and decisions

Honest status of the Laboratory programme. Architecture: `LAB_ENGINE.md`.

> Consolidated 1 Dec 2026 from 6 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Unified Laboratory Engine: final report (30 Nov 2026)
2. Laboratory programme: readiness matrix
3. Laboratory Engine and Diagnostics: gap analysis
4. Laboratory Engine and Diagnostics: architecture recommendation, phased backlog
5. Laboratory programme: founder decisions needed
6. Dr Ahmed Shall live Clinic: lab-order prescriber gate rollout (runbook)

---

## Unified Laboratory Engine: final report (30 Nov 2026)

_Former file: `_docs/lab/LAB_FINAL_REPORT.md`_

Status: built, tested and pushed. Nothing deployed, no tofu, no secrets, no paid resources. Real hardware, payment, WhatsApp, counsel, pathologist and regulator items are not closed.

### What exists (all pushed to `main`; Clinic on `kiorex` and `main` with [skip ci])
- Report verification v2 (ADR-064): opaque ref, short code, HMAC platform attestation (not a legal signature), uniform 404, Postgres rate limit, client SHA-256 check, one-way revocation with maker-checker.
- Lab Engine on the existing kiorly-lab domain (ADR-065): device registry, facility verification, policy layer, participation switches, Lab Network, electronic-order intake, P0 and P1 items; 13 Lab web screens (EN/AR).
- Gateway agent (`apps/gateway`), simulator and fixtures; enrol and worklist API endpoints (ADR-093).
- FHIR R4 read-only export, central procurement and consolidated accounting: flags default OFF, no certification claimed.
- Clinic electronic lab orders plus telemedicine, patient-upload and external-doctor orders, admin UI, PDF with QR (ADR-094).
- Kiorex diagnostics: wallet, lab comparison, telemedicine and external orders, lab fees by origin; new flags launch-locked.
- Staff app (`kiorly`): lab orders screen.
- Contracts 1.17.0 and 1.18.0; cross-product e2e; docs and manuals in `_docs/lab/`.

### Test results
| Suite | Result | Source |
|---|---|---|
| Lab API unit / e2e | 412 / 371 pass | session report |
| Lab web unit / Playwright | 162 pass after merge (run by me); 39 + 10 Playwright pass (FHIR, procurement, accounting screens) | run by me / session report |
| Kiorex diagnostics Playwright patient flows | 12/12 on three consecutive runs, no product bug found | session report |
| Gateway | 172/172 | re-run by me, 30 Nov |
| Cross-product e2e | 8/8 | session report |
| Kiorex API integration | Full re-run on `kiorex-platform` 1329cc8: 1684 pass, 0 fail, 1 skipped (136 of 137 suites pass, 1 skipped) | run by me, 30 Nov |
| Clinic web unit | 245 pass | private mirror |
| Clinic API unit | 1649: 1647 pass, 2 skipped | private mirror |
| Clinic API integration | 708: 707 pass, 1 skipped | private mirror |
| Clinic money-coverage / golden Playwright | 273 / 3 pass | private mirror |

Earlier in the day one eRx-owned expectation failed (RC-02, `trustLevel: "L1"`); it was fixed upstream and the full suite now passes.

### Known gaps and open items
- Added after the first report: Lab web screens for FHIR export (`/fhir-export`), central procurement (`/procurement`) and branch accounting (`/chain-accounting`); Kiorex Playwright patient flows (12 tests).
- Changes made outside lab scope: Clinic demo seed uses calendar months; `dental` module registered in `module-contexts.ts` to fix a boundary test.
- Hardware status is SIMULATED or FIXTURE_TESTED only. Needs founder or vendor: real analyzers, PSP, WhatsApp, LOINC data, legal-signature provider, counsel, pathologist and regulator review.
- Dr Ahmed gate rollout: OFF, then WARN, then ENFORCE as separate explicit steps, performed by the platform admin; see `LAB_STATUS.md`. Not yet applied.
- Egypt launch will be on Huawei; infra kept cloud-agnostic.

---

## Laboratory programme: readiness matrix

_Former file: `_docs/lab/LAB_READINESS_MATRIX.md`_

30 Nov 2026. One row per feature. **Built** = code exists in a local repo. **Tested** = automated tests ran locally on synthetic data (counts in `LAB_CONTINUATION.md`); it is never clinical, hardware or regulatory validation. **Deployed: none of this is deployed anywhere.** Needs columns name the blocking party: **F** founder decision or action, **V** vendor or paid provider, **R** regulator, counsel or professional sign-off. "UI" = browser-tested screens. Source rows: `LAB_STATUS.md` ids.

Legend: Y yes · P partial (see note) · N no · blank = not needed.

| Feature | Built | Tested | UI | F | V | R | Notes |
|---|---|---|---|---|---|---|---|
| Standalone LIS (orders, specimens, QC, results, billing, inventory) | Y | Y | Y | | | | existed before the programme; Arabic RTL report template open (NH-LB-026) |
| Report verification v2 (opaque ref, code, attestation, document check, revoke) L-P0-1 | Y | Y | Y (14 Playwright) | D-L10 key custody | | legal signature N/A | HMAC with env secret; KMS key not built; no shared portal (D-L03) |
| Legal signature / organisational seal | N | N | | D-L04 | provider | Y | not started |
| Shared `verify.kiorex.com` portal | N | N | | D-L03 | | | Lab verifies on its own host |
| Report revocation with maker-checker and `LabReportRevoked` | Y | Y | Y | | | | Kiorex and Clinic consumers built and tested; real stack e2e scenario passes |
| Facility verification, accreditation record L-P0-2 | Y | Y | Y | D-L01 | | Y (document list, registry) | two-reviewer rule built; ops screen N; no registry integration |
| Policy layer (restricted tests, retention, critical window) L-P0-3 | Y | Y | Y | D-L02 | | Y | no Egyptian rules shipped by design |
| Participation switches (three) | Y | Y | Y | D-L05 confirm | | | |
| Gateway cloud side: key, rotation, dedupe, unmatched queue, device registry | Y | Y | Y | | | | no instrument ever connected |
| Gateway agent (`apps/gateway`) | Y | Y (simulated devices over sockets) | status page only | pilot PC | P (specs, licences) | | enrol and worklist endpoints N in API; query answering N; no installer or service wrapper |
| Real analyzers | N | N | | D-L11 | Y | | HARDWARE_VALIDATED: none |
| Result lifecycle: entered-in-error, measuring range, instrument intervals L-P0-8 | Y | Y | P | | | pathologist (NH-LB-054, 027) | no ranges loaded until a lab enters them; `>limit` reporting N |
| Critical result chain with fallback L-P0-5 | Y | Y | Y | D-L06 | | medical | direct patient notification N; critical alerts reach ordering doctor from escalation level 1 only (NH-LB-065); real SMS/WhatsApp mock |
| Specimen exceptions, global id L-P0-7 | Y | Y | Y | | | | never across patients |
| KPI definitions and dashboard L-P0-9 | Y | Y | Y | | | | targets are unvalidated proposals; no load test |
| Payment vs clinical separation, commission only for MARKETPLACE | Y | Y | | | | | |
| Real PSP, refunds, chargebacks | N (mock) | mock only | | D-L11 | Y | | |
| Electronic lab order, Clinic half L-P1-1 | Y | Y (unit, DB integration, 7 Playwright) | Y (web) | D-L04; flags | | counsel (referral rules) | staff-app screen N; PDF N; admin UI for gate/policy/mapping N; LOINC data N |
| Electronic order intake, Lab half, reflex authorisation | Y | Y | Y | | | | |
| External doctor intake (Kiorex) | Y | Y | N | partner keys; `kiorex.lab_order_intake` | | | no partner onboarded |
| Telemedicine-originated orders | Y | P (not run on real telemedicine booking) | N | `kiorex.lab_orders` + telemedicine flag | | | catalogue code required per test |
| Cross-product e2e (Clinic, Kiorex, Lab) | Y | Y (8 pass, local stack) | | | | | facility step ran once |
| Diagnostic Wallet (structured results, trends, shares, caregivers) L-P1-2 | Y | Y | P (web and mobile pages exist; Playwright and accessibility audit not run) | `kiorex.diagnostic_wallet` | | pathologist and counsel review of UCUM table and wording | OCR flag off, answers 503 |
| External report upload (UNVERIFIED) | Y | Y | P | | | | OCR N |
| Lab comparison, commission-blind ranking L-P1-3 | Y | Y (property test) | P | `kiorex.lab_compare`, D-L12 | | counsel (NH-LB-014) | patient ratings: honest NOT_AVAILABLE |
| Marketplace booking | Y (pre-existing) | Y | Y | D-L12, `kiorex.lab_bookings` locked | | counsel | |
| Lab Network (B2B referrals) L-P1-5 | Y | Y | Y | | PSP for settlement rail | | no payment rail; received results not merged into sender's report |
| Storefront (white label) | Y | Y | Y | | | | online payment N |
| Conversation inbox / WhatsApp | Y (model) | mock only | Y (mock) | D-L11 | WhatsApp Business, templates | | NH-LB-018, 061 |
| Inventory completion (stability, recall, returns, transfers) | Y | Y | P (empty states and validation only) | | | | Kiorly Supply RFQ N |
| Quality completion (audits, management review, competency, evidence) | Y | Y | Y | | | accreditation body | not an accreditation |
| Consolidated reporting and scheduled export | Y | Y | Y | | | | central procurement, consolidated accounting N |
| AI assist (mapping suggestions, delta/QC hints) | Y (deterministic) | Y (unit eval set) | N (no screen) | D-L08; two switches off by default | | possible device-software classification (unassessed) | no model exists; see `LAB_ENGINE.md` |
| FHIR R4 | N (mapping doc only) | N | | D-L09 | partner, validator | | `LAB_ENGINE.md` |
| Notification templates AR/EN | P | mock | | | | | `TODO_NEEDS_HUMAN` ids; Arabic machine-drafted (NH-LB-067) |
| Insurance, claims, corporate programmes, molecular, predictive maintenance | N | N | | | | | P2 |
| Deployment (kx-test or any) | N | | | go-ahead; `REPORT_ATTESTATION_KEY` | | | additive migrations; see deployment notes in `LAB_CONTINUATION.md` |

### What "Tested" does not mean
Playwright suites ran on private local stacks; the remaining Kiorex integration files (~127) were not run; no accessibility audit on wallet or comparison pages; no load or availability test; nothing against a real instrument, PSP, WhatsApp account, regulator or partner.

---

## Laboratory Engine and Diagnostics: gap analysis

_Former file: `_docs/lab/LAB_GAP_ANALYSIS.md`_

Date: 30 Nov 2026. Spec: the founder's "MASTER IMPLEMENTATION PROMPT: Unified Laboratory Engine, Diagnostics Marketplace and Laboratory Operating System" (52 sections; section numbers below are `S<n>`). Method as for eRx: read code and docs, then trace the execution path (screen, API, persistence, outbox, external system). A screen, endpoint or table alone is not counted as working. Evidence paths are relative to the workspace root `kiorex-v2/`.

Not done in this stage: Google Drive documents were not read (no Drive access used; the in-repo KX docs are the source). No live environment was touched; nothing was deployed. Rows marked "traced" were followed through code and a test; rows marked "listing" rest on file and schema listings and one targeted read, and need a deeper trace before the item starts (the backlog item says so).

### 1. Classification key

| Code | Meaning |
|---|---|
| FV | Fully implemented and verified (code plus a test that exercises it) |
| IC | Implemented but incomplete |
| NI | Implemented but not integrated (exists, no caller across products) |
| DF | Implemented but defective (a real flaw found) |
| MS | Missing |
| MK | Mocked or placeholder (works only through a mock adapter or synthetic data) |
| EC | Dependent on external credentials |
| CP | Dependent on commercial partnerships |
| RA | Dependent on regulatory approval |
| HW | Dependent on physical laboratory equipment |

A row has one primary code; a second code after a slash names the dependency (for example `IC/HW`).

### 2. What exists today (one paragraph per product)

**Kiorly Lab (`kiorly-lab`, Nest + Prisma + React, 3143-line schema, 38 migrations, 40 e2e files).** A complete standalone LIS. Patient registry with merge and consent, referrers and a doctor portal, order entry with ICD hints and revisions, appointments and queue, Code 128/QR/ZPL labels, specimens with custody events, rejection, recollection, aliquots, storage, retention, transport manifests and couriers, worklists, manual and analyzer entry, derived tests, reference intervals by age, sex and condition, delta checks, auto-verification rules, reruns, microbiology and histopathology case modules, Westgard QC with blocks, calibration, EQA, maintenance, NCR/CAPA, document control, inventory with FEFO lots and consumption rules, purchase orders, price lists, invoices, payments, refunds, cash close, expenses, payer accounts, 22 reports, report sign-off with licence number, release with consent per channel, OTP secure link, critical alerts with escalation and read-back, a mobile work app, a growth module (referral links, acquisition facts), subscription and plan prices, the reference-tests mirror (LOINC, ADR-063) and catalogue reset/import. Standalone and integrated modes are first-class (`Tenant.integrationMode`; `Docs/README.md`). All messaging, payment and storage providers run as mock adapters (`Docs/NEEDS_HUMAN.md`). One tenant is one `Tenant` with one or more `Lab` rows (sites).

**Kiorly Clinic (`clinics-management`, branch kiorex).** `ClinicalOrder` (kind LAB, items with free text name and optional code, results as JSON) is the doctor's order. `handoffToLab` emits `LabOrderPlaced` to Kiorex when the patient consented; results come back as `resultsJson` and a PDF path. No signed order document, no order immutability, no validity, no verification of the ordering doctor at order time, no catalogue-bound test selection. Nurse lab samples (`lab-sample.service.ts`) are a separate, working path (KNLAB01).

**Kiorex (`kiorex-platform`).** `lab/` module (639 lines): catalogue search, slots, quote and booking relayed to Kiorly Lab over HMAC, resubmit, ops list, nurse relay. Patient vault holds shared records (`records/`). Commissions, Pay, booking, messaging, AI gateway, reference catalogue master (ADR-063) exist. No diagnostics search across labs, no comparison, no multi-lab matching, no wallet of structured results, no lab verification state machine.

**Contracts (`kiorex-contracts`).** `LabOrderPlaced` (emitted), `LabResultReleased` and `LabReportCorrected` (v2-draft), `LabBooking*`, nurse events. No FHIR mapping, no lab order or report signature envelope, no equipment or referral events.

**Passport, Pay, infra.** Passport is the identity provider (Lab web client planned, NH-LB-029). Pay: unified payments layer, commissions, settlement in the platform (`_docs/PAYMENTS_UNIFIED_LAYER.md`). Infra has KMS for database encryption only; no report-signing key.

**eRx work to reuse.** `_docs/erx/*`: immutable snapshot, content hash, uniform throttled public verify, token revocation, prescriber-verification gate, per-version hand-off. Lab reuses the pattern and later the shared portal, not the code (no cross-product imports, KX-01).

### 3. Headline findings

1. **The Lab is far ahead of the spec's P0 list.** Most of S11, S13, S14, S16-S19, S24, S28 are built and tested standalone. The gaps are the network layers (orders from Clinic and telemedicine, diagnostics marketplace, referral network, wallet), integrity layers (report authenticity, order signature), the equipment gateway as a deployable agent, and everything that needs partners, hardware or regulators.
2. **Report verification is weak.** `GET /public/verify/:reportId` (`kiorly-lab/apps/api/src/modules/release/reports.service.ts` `verifyPublic`): the public id is the primary key itself, there is no revocation, no throttle, 404 for unknown ids with a distinct code, it exposes the lab name and a hash prefix, and there is no way for a recipient to check a copy of the PDF against the stored hash. `ReportVersion.contentHash` exists but nothing compares it (DF/IC).
3. **No platform integrity attestation, no key.** Reports carry a licence number and a sign-off identity but no cryptographic seal; the spec requires distinguishing professional approval, platform integrity protection, legal signatures and organisational seals (S20).
4. **Lab orders from doctors are not a network object.** Clinic hand-off is a one-shot event with free-text tests. No signed order, no validity, no amendment or supersession across the boundary, no external doctor channel, no order verification by the lab (S9, mode C/D/E).
5. **Analyzer path is a cloud endpoint, not a gateway.** HL7 v2 and ASTM parsing, instrument API key, simulator and QC ingestion are real (`modules/analyzers/*`), but there is no on-premises agent, no device registry with validation status, no message-level duplicate detection (only result-level), no enrolment or key rotation, no offline buffer (S15).
6. **No FHIR anywhere.** Zero hits in Lab and platform code.
7. **Egypt regulatory layer is configuration-free.** `NH-LB-024` and `NH-LB-014` are open STOP items; no country policy table exists for lab rules (restricted tests, home collection rules, retention).
8. **Entitlements exist (edition matrix, Lite/Pro/Chain) but not the spec's package names**; Kiorex booking flag `kiorex.lab_bookings` is launch-locked behind counsel (NH-LB-014).
9. **Accreditation and facility verification are not modelled.** `Lab.licenceNo` is a free string; no accreditation scope, expiry, verification state, maker-checker approval (S7; grep "accredit" returns nothing).
10. **Mocks are the default for every provider.** Honest in docs (`Docs/NEEDS_HUMAN.md`); nothing in this analysis changes that.

### 4. Capability classification

Evidence column: path or test, with `(traced)` or `(listing)`.

#### A. Operating modes and architecture (S3-S5)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-01 | S3,S4A | Standalone LIS, no Kiorex dependency | FV | `Docs/README.md`; `admin-analytics.e2e` (standalone refuses partners, no outbox rows) (traced) |
| L-02 | S4B | Kiorex-connected lab: search, book, pay, order lands in Lab, release back | IC | `kiorex-platform/apps/api/src/lab/lab.service.ts`, Lab `integration/*`, `kiorex-listing.e2e`, e2e `05`. Single-lab catalogue and slots; commission and settlement of lab bookings not verified end to end here (traced partly) |
| L-03 | S4C | Clinic to lab order, results back to doctor | IC | `clinical-orders.service.ts handoffToLab`, `kcv204-lab-handoff.integration.test.ts`. Free-text items, consent-gated, no signed order, results return as JSON (traced) |
| L-04 | S4D | Telemedicine to lab order | MS | `kiorex-platform/apps/api/src/telemedicine` has no diagnostic order (listing) |
| L-05 | S4E | External doctors/clinics submit orders (API, FHIR, portal) | MS | Doctor portal is read-only for results (`registry.e2e`); no order intake API for external doctors |
| L-06 | S4F | Reference/external lab referral (B2B) | IC | `SendOutCost`, `TransportManifest` for branches and send-outs, `TestDefinition.sendOut`; no partner lab as a tenant, no quotation, no result sync, no settlement (listing) |
| L-07 | S4G | Offline, self-hosted, queued sync | MS | Staff app has `Docs/OFFLINE_SYNC.md` (Rx and sign-off online-only by design); Lab has no local buffer, no sync protocol (listing) |
| L-08 | S5 | One shared domain, explicit state machines, idempotency | IC | Order/Specimen/Result enums and DB triggers (`kx_forbid_mutation`, QC gate), `IdempotencyRecord`; payment and fulfilment states are one machine on `LabOrder`? Not separated (listing) |
| L-09 | S5 | Transactional outbox, event dedupe, correlation ids | FV | `OutboxEvent`, `outbox.service.ts`, eventId on events (traced) |
| L-10 | S5,S42 | Inbox for inbound events with dedupe | IC | `integration.controller.ts` HMAC intake with `eventId`; replay protection is an in-process nonce cache (NH go-live row) (traced) |
| L-11 | S5 | Tenant isolation | FV | `orgId` on every model, `tenancy-rbac.e2e` (traced). Row level security not used; app-level scoping only |

#### B. Verification of labs and professionals (S7)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-12 | S7 | Lab facility verification state machine (pending, verified, rejected, suspended, expired, revoked, under review) | MS | `Lab.licenceNo` free text only |
| L-13 | S7 | Accreditation scope, expiry, per-test scope | MS | grep "accredit" in Lab code: none |
| L-14 | S7 | Staff professional licence | IC | `StaffUser.signatoryLicenceNo` (signatory only); no licence authority, expiry or verification of phlebotomists and technicians |
| L-15 | S7 | Maker-checker manual approval | MS for labs | exists for catalogues (ADR-063) and eRx admin; not for lab onboarding |
| L-16 | S7 | Official registry integration | RA | no regulator API access |

#### C. Test catalogue (S8)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-17 | S8 | Lab-owned catalogue with specimen, TAT, price, methodology | FV | `TestDefinition`, `catalogue-reset-import.e2e`, `admin-analytics.e2e` (traced) |
| L-18 | S8 | LOINC mapping, reference mirror, suggest and link | IC/EC | `ReferenceLabTest`, `reference-tests.e2e`; LOINC needs the founder's licence acceptance and data import (ADR-063) |
| L-19 | S8 | Global internal test id, Arabic and English names, synonyms | IC | `nameEn/nameAr` yes; global internal id and synonym table: MS |
| L-20 | S8 | UCUM units normalisation | IC | `ucum` appears in 3 files (listing); no normalisation table for wallet comparison |
| L-21 | S8 | Panels, packages, per-branch availability and price | IC | `TestPackage`, `PriceList`, `Lab` sites; corporate, screening package types: MS |
| L-22 | S8 | Reference intervals by age, sex, condition, method | FV | `ReferenceInterval`, `pickInterval`, `analytics.e2e` (traced). Method and equipment dimension: MS. Source is synthetic (NH-LB-013) |
| L-23 | S8 | Provenance of mappings | IC | `referenceItemId`, `referenceVersionAtAdoption` on adopt (ADR-063) |

#### D. Orders (S9)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-24 | S9 | Lab-side order entry, revision, cancel with audit | FV | `OrderRevision`, `reception.e2e` (traced) |
| L-25 | S9 | Signed, immutable, versioned electronic order with validity | MS | no order document or hash on either side |
| L-26 | S9 | Ordering practitioner identity verified at order time | MS | Clinic eRx gate exists for Rx; no equivalent for orders |
| L-27 | S9 | Order supersession, additional tests, repeat, reflex | IC | `OrderRevision`, `RerunRequest`; authorised reflex rules with consent and no auto chargeable test: MS |
| L-28 | S9 | Duplicate order detection | MS | |
| L-29 | S9 | Patient-initiated vs clinician-authorised distinction; country rules for referral-only tests | MS | `LabOrder.source` enum exists (`OrderSource`); no restricted-test policy |
| L-30 | S9 | External order upload by patient | MS | |

#### E. Diagnostics marketplace (S10)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-31 | S10 | Test search and booking on Kiorex | IC | `lab/tests`, `lab/slots`, `lab/bookings` behind `kiorex.lab_bookings` (launch-locked, NH-LB-014) (traced) |
| L-32 | S10 | Multi-lab comparison (price, TAT, distance, hours, accreditation, rating) | MS | `lab.service.ts` queries one partner at a time |
| L-33 | S10 | Multi-test matching and split rules, no commission bias | MS | |
| L-34 | S10 | Verified patient ratings | MS | |
| L-35 | S10 | Insurance eligibility in booking | MS | |

#### F. Visit, home collection, specimens (S11-S13)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-36 | S11 | Walk-in, queue, appointments, pediatric/representative flows | IC | `reception.e2e`; pediatric collection and authorised-representative flow: MS in schema |
| L-37 | S11 | Payment before collection, partial completion | IC | `billing.e2e`; partial test completion at order level: IC |
| L-38 | S12 | Home collection: coverage, slots, fee, assignment, safety, offline notes | FV/IC | `FIELD_VISIT.md`, `home-collection.e2e`, `home-safety.e2e`; routing is a nearest-neighbour stub (NH-LB-031); distance-based fee, express, capacity per area: IC |
| L-39 | S12 | Collector mobile app | IC | mobile work app (`modules/mobile`), staff app screens (listing) |
| L-40 | S12 | Third-party and Kiorex-managed collection networks | MS | |
| L-41 | S12 | Temperature and time-sensitive specimens, sharps handling | IC | `temperature` in 15 api files (listing); excursion rejection reason exists; sharps/waste record: MS |
| L-42 | S13 | Specimen identity, barcode, custody events, aliquots, storage, retention, rejection | FV | `Specimen`, `CustodyEvent`, `preanalytics.e2e` (traced) |
| L-43 | S13 | No silent reassignment of specimen to another patient | IC | label match check exists (`safety`); a dedicated authorised-exception path with audit: to confirm (listing) |
| L-44 | S13 | Globally unique specimen id across tenants and branches | IC | accession unique per Lab (site) (`@@unique([orgId, code])`); global id: MS |

#### G. Processing, QC, results (S14, S16-S19)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-45 | S14 | Department worklists, manual and analyzer entry, reruns, dilution, reflex, partial | FV | `analytics.e2e`, `analysis.e2e` (traced) |
| L-46 | S14 | Microbiology, histopathology, cytology modules | IC/RA | modules exist; breakpoints not built in (NH-LB-041); professional validation needed |
| L-47 | S14 | Molecular, genetics workflows | MS | |
| L-48 | S16 | IQC, Westgard, lots, calibration, EQA, maintenance, NCR/CAPA, SOPs | FV | `quality.e2e`, `westgard.node.test` (traced). Sign-off of rule set open (NH-LB-005) |
| L-49 | S16 | Internal audits, management review, competency, accreditation evidence | MS | |
| L-50 | S16 | Traceability reagent lot to run to result | IC | consumption rules link lots to runs (`consumeForRun`); lot recorded on each Result: to confirm |
| L-51 | S17 | Structured results with units, interval, flags, source, reviewers | FV | `Result` model, `analytics.e2e` |
| L-52 | S17 | Result lifecycle states (preliminary, awaiting validation, amended, corrected, entered in error) | IC | `ResultStatus`; "entered in error" and "preliminary release": confirm |
| L-53 | S17 | Corrections preserve the original and notify | FV | `correct`, `ReportVersion` append-only trigger, `LabReportCorrected` event (traced) |
| L-54 | S18 | Technical and clinical validation, QC dependency, delta, AMR, auto-verification | IC | all but analytical measurement range check; validated-by-professional gate open (NH-LB-027) |
| L-55 | S19 | Critical result escalation, acknowledgement, read-back, chain, audit | IC | `critical.service.ts`, `safety-stop-ship.e2e` (traced). Telephone fallback, outage procedure, direct patient notification, on-call contact table: MS. Templates are TODO_NEEDS_HUMAN |

#### H. Reports and verification (S20)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-56 | S20 | Signed immutable report versions, PDF, bilingual, QR | FV | `reports.service.sign`, `reporting.e2e` (traced). Arabic RTL layout full template open (NH-LB-026) |
| L-57 | S20 | Opaque verification reference separate from the record id | **DF** | `/verify/:reportId` uses the primary key (traced). **First P0 slice, see LAB_BACKLOG L-P0-1** |
| L-58 | S20 | Public verify: uniform errors, throttle, revoked, superseded | **DF** | verifyPublic: no throttle, no revocation, hash prefix exposed (traced) |
| L-59 | S20 | Tamper check of a presented document against the stored hash | MS | `contentHash` stored, never compared |
| L-60 | S20 | Platform integrity attestation, labelled as not a legal signature | MS | |
| L-61 | S20 | Legally recognised signature or organisational seal | RA/EC | needs licensed provider per country |
| L-62 | S20 | Shared portal `verify.kiorex.com` for Rx and lab reports | MS | the hostname appears only in eRx docs; not in code or DNS config (grep). Domain strategy: ADR-059 |
| L-63 | S20 | Secure share grants (expiry, revoke) | FV | `ReportShareLink`, OTP, `reporting.e2e` (traced) |

#### I. Equipment gateway and assets (S15, S26)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-64 | S15 | HL7 v2 and ASTM parsing, ack, instrument auth, simulator | IC/HW | `analyzers/parsers.ts`, `parsers.node.test`, `analysis.e2e`; never run against a device |
| L-65 | S15 | Local gateway agent (outbound connection, buffering, serial/TCP bridge, signed updates) | MS | `ANALYZER_MODE=real` row in `NEEDS_HUMAN.md`: bridge not built |
| L-66 | S15 | Device compatibility registry with validation status | MS | `Instrument.model` free text |
| L-67 | S15 | Message-level duplicate detection, unmatched specimen queue, test and unit mapping tables | IC | `AnalyzerMessage` stores raw; result-level duplicates counted; analyzer codes on `Analyte`; no message hash unique, no unmatched queue (traced) |
| L-68 | S15 | Device enrolment, key rotation, revocation | IC | per-instrument API key hash; no rotation endpoint, no expiry (traced) |
| L-69 | S26 | Asset register, maintenance, calibration, out-of-service blocking | IC | `MaintenanceSchedule/Log`, `CalibrationRecord`; "out of service blocks assignment": confirm; warranty, service contract, downtime, spare parts: MS |
| L-70 | S26 | Predictive maintenance | MS | needs data (P2) |

#### J. Inventory, procurement, finance (S24-S29)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-71 | S24 | Lots, FEFO, consumption, counts, cost per test | FV | `inventory.e2e` (traced) |
| L-72 | S24 | Opened-reagent stability, quarantine, recall, supplier returns, transfers between branches | IC | quarantine states exist; opened stability, recall, returns, transfer: MS (listing) |
| L-73 | S25 | Procurement: suppliers, POs, goods receipt | FV | `createPo`, `receive` (traced) |
| L-74 | S25 | Kiorly Supply (RFQ, catalogues, supplier verification, scoring) | MS | pharmacy supply domain is "proposed" only |
| L-75 | S27 | Pay engine: cards, wallets, links, refunds, reconciliation | MK/EC | Lab `PayLink`, mock PSP; platform Pay exists; real PSP needs onboarding (NH-LB-004) |
| L-76 | S27,S28 | Standalone has no marketplace commission | IC | commission code is on the Kiorex side; Lab `KiorexCommissionRateView`; test that a standalone/storefront order cannot accrue commission: partly (`commission-rate.e2e`) |
| L-77 | S28 | POS, invoices, receipts, AR aging, expenses, cash close, P&L by branch | IC | `finance.e2e`; P&L statement and cash-flow report, AP: MS |
| L-78 | S29 | Insurance eligibility, prior auth, claims | MS | payer accounts only (`B2bAccount`) |
| L-79 | S29 | Corporate programmes, employer result protection | MS | |

#### K. Channels and growth (S22, S30-S33)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-80 | S22 | Diagnostic Wallet on Kiorex (longitudinal, trends, family, share) | MS | vault stores shared records; no structured results (`records/`) |
| L-81 | S22 | Upload external reports labelled unverified, OCR not proof | MS | |
| L-82 | S30 | White-label storefront | MS | Lab has public pay and secure links only; no storefront |
| L-83 | S31 | WhatsApp lab commerce | MK/EC | mock messaging; Communication Engine of the platform exists; no lab conversation inbox |
| L-84 | S32 | CRM and retention | IC | patient profiles, referrers, growth links; segmentation, feedback, loyalty: MS |
| L-85 | S33 | Business intelligence | IC | 22 reports; documented metric definitions, scheduled reports: MS |
| L-86 | S34 | Multi-branch chain, hub-and-spoke | IC | `Lab` sites, `TransportManifest` between branches, Chain edition; consolidated accounting and central procurement: MS |

#### L. Platform concerns (S23, S35-S43)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-87 | S23 | AI copilot | MS | KX-11 lists "Lab delta checks and QC anomaly hints (P2)" only; no lab agent in code |
| L-88 | S35 | FHIR, HL7 v2 orders, LOINC, UCUM | IC | HL7 v2 results parsing and LOINC field exist; no FHIR, no order messages |
| L-89 | S36 | Country policy layer | MS | no lab policy table; defaults are in code |
| L-90 | S37 | Super admin configuration with maker-checker, versioning, rollback | IC | reference catalogues and eRx have it; lab config does not |
| L-91 | S38 | Notification templates AR/EN, events | IC/MK | `TODO_NEEDS_HUMAN_*` ids; mock adapter |
| L-92 | S39 | UI in AR/EN, light/dark, RTL, accessibility | FV/IC | existing design system and Playwright axe checks on some flows (listing) |
| L-93 | S40 | AuthN/Z: Passport OIDC, MFA, RBAC, audit append-only | IC | RBAC 9 roles, append-only `AuditLog`, OIDC wired but client not created (NH-LB-029); object-level checks tested (`tenancy-rbac.e2e`) |
| L-94 | S40 | Malware scanning, secure uploads | MK | provider go-live row |
| L-95 | S41 | Regional data residency | IC | `platform/data-cells.json`; Lab per-market data cell (listing) |
| L-96 | S43 | Observability, SLO catalogue | IC | health routes, audit; metrics and SLO definitions for lab: MS |
| L-97 | S45 | Migration safety for existing data | FV so far | all migrations additive; the P0 slice continues this rule |
| L-98 | S47 | Packaging and entitlements | IC | edition matrix Lite/Pro/Chain; names are provisional and need reconciling (decision D-L07) |

### 5. Counts
98 rows, primary class: FV 18, IC 41, MS 32, DF 2, MK 3, RA 2. NI 0, EC/CP/HW appear only as second codes (L-02 etc.). Counted by a script over the row ids in section 4. These are my classifications from the evidence cited, not a measure of spec coverage: one row can stand for a large feature.

### 6. Strengths to keep
Append-only ledgers and report versions enforced in the database; consent-gated release; QC gate that DB re-checks; synthetic-only catalogue; standalone mode that produces no outbox traffic; reference catalogue mirror that is read-only in the database; per-product HMAC integration.

---

## Laboratory Engine and Diagnostics: architecture recommendation, phased backlog

_Former file: `_docs/lab/LAB_BACKLOG.md`_

Companion to `LAB_STATUS.md` (row ids L-nn). Date 30 Nov 2026. Sizes: S up to 2 days, M 3 to 5, L 1 to 2 weeks, XL over 2 weeks of one agent. Standing rules for every item: no deploy, no tofu apply, no secrets, no paid integration without the founder's go-ahead, synthetic data only, never touch Dr Ahmed Shall's live Clinic data, fail-safe defaults, never claim hardware, clinical or regulatory validation that was not done, reuse engines, existing Lab features keep working, migrations additive (expand and contract).

### 1. Architecture recommendation

1. **The Laboratory Engine is the existing `kiorly-lab` domain.** It already is one logical domain for standalone and connected modes (`Tenant.integrationMode`). Do not create a new service. Extend `kiorly-lab` by module, as the Pharmacy engine was (ADR-065).
2. **Kiorex stays an optional channel**, via the existing HMAC integration plus the outbox. Participation switches (marketplace, verification network, B2B referral) become three independent per-tenant flags in Lab (D-L05), never one switch.
3. **Authority table**
   | Object | Authority | Copies |
   |---|---|---|
   | Patient, order (lab-side), specimen, result, report version | The Lab tenant | Kiorex wallet gets released, versioned copies only |
   | Electronic lab order issued by a doctor | The issuing Clinic or Kiorex telemedicine (signed snapshot) | Lab working copy; Kiorex registry holds status only (same split as eRx 1.2) |
   | Report authenticity and revocation | The issuing Lab; the shared portal reads a status feed | Public verify shows status only |
   | Payment and commission | Kiorex Pay for marketplace orders; Lab invoices for standalone | Lab sees a settlement statement |
   | Device message | Lab Gateway buffer until acknowledged by the cloud | Cloud keeps raw message hash |
4. **Report authenticity (L-P0-1, ADR-064).** Opaque verification reference, per-version row, platform integrity attestation (HMAC today, KMS-signed later behind the same interface), public verify with uniform errors and throttle, document check by SHA-256, revocation. Honest labelling: platform integrity, not a legal signature.
5. **Electronic lab order (L-P1-1).** Reuse the eRx snapshot, hash, revocation and prescriber gate pattern in Clinic; contract event versioned in `kiorex-contracts`; Lab verifies the order before accepting it; no auto-initiated chargeable test.
6. **Lab Gateway (L-P1-4).** A small outbound-only agent (Node, no inbound port) that terminates serial or TCP/MLLP, buffers in an encrypted local queue, and posts to the existing ingest endpoint with a per-gateway credential. Reuse `parsers.ts`. Device registry in the cloud with validation status (SIMULATED, PROTOCOL_TESTED, HARDWARE_VALIDATED).
7. **Diagnostic Wallet (L-P1-2).** Extend the Kiorex vault with a structured result record (value, original unit, original interval, performing lab, method, provenance) using released `LabResultReleased` data; comparability requires same method and unit family.
8. **Alternatives rejected.** A separate lab microservice (no-new-service direction, fourth database); one global "verification service" before two products use it (build in Lab first, federate behind `verify.kiorex.com` when the portal item runs, D-L03).

### 2. Phased backlog

Dependencies use ids. "Owner" is the single agent allowed to edit those paths at one time.

#### P0: clinical and commercial foundation (what is independently achievable now)

| Id | Item | Rows | Size | Depends | Owner | Status |
|---|---|---|---|---|---|---|
| L-P0-1 | **Report verification v2**: opaque ref, human code, integrity attestation, uniform throttled public verify, document hash check, revocation, legacy honesty, UI | L-57..L-60, L-63 | M | none | kiorly-lab | **Built and tested locally 30 Nov 2026** (not deployed, UI not browser-tested; see LAB_CONTINUATION) |
| L-P0-2 | Facility and accreditation model: Lab verification state machine, accreditation scope with expiry, licence authority, staff licence expiry, maker-checker approval in Kiorly admin; marketplace and verified badge gated on state | L-12..L-15 | L | D-L01 | kiorly-lab, then kiorex-platform ops | Not started |
| L-P0-3 | Lab policy layer: country rules table (restricted tests, home collection allowed list, retention, critical-communication window), versioned, effective-dated, maker-checker, fail-safe defaults (restricted tests blocked unless authorised) | L-29, L-89, L-90 | L | D-L02 | kiorly-lab + contracts | Not started |
| L-P0-4 | Message-level dedupe, unmatched-specimen queue, device key rotation and expiry, device compatibility registry (status honest) | L-64, L-66..L-68 | M | none | kiorly-lab | Not started |
| L-P0-5 | Critical result fallback: on-call contact table, outage procedure record, manual escalation, failed-delivery handling independent of AI and marketing; no payment gate | L-55 | M | D-L06 | kiorly-lab | Not started |
| L-P0-6 | Payment vs clinical state separation audit: prove with tests that payment confirmation never marks a test performed; commission never accrues on standalone or storefront orders | L-08, L-76 | S | none | kiorly-lab + platform | Not started |
| L-P0-7 | Specimen exception path: authorised, audited reassignment/relabel; global specimen id | L-43, L-44 | S | none | kiorly-lab | Not started |
| L-P0-8 | Result lifecycle completion: ENTERED_IN_ERROR, analytical measurement range check, method and equipment on reference intervals | L-52, L-54, L-22 | M | NH-LB-005/027 for defaults | kiorly-lab | Not started |
| L-P0-9 | Observability: metrics and SLI definitions for the S43 list; documented KPI definitions | L-85, L-96 | M | none | kiorly-lab | Not started |

#### P1: competitive differentiation

| Id | Item | Rows | Size | Depends |
|---|---|---|---|---|
| L-P1-1 | Electronic lab order: Clinic snapshot, hash, revocation, doctor gate, contract `LabOrderIssued` 1.x, Lab intake verification, amend/supersede, duplicate detection, external doctor intake API | L-03..L-05, L-25..L-30 | XL | L-P0-3, D-L04 |
| L-P1-2 | Diagnostic Wallet: structured results, unit normalisation table (UCUM), trends only when comparable, external upload labelled unverified | L-20, L-80, L-81 | XL | L-P0-1, contracts |
| L-P1-3 | Multi-lab search, comparison and matching (cost, TAT, distance, hours, accreditation); no commission bias test | L-32..L-35 | L | L-P0-2, kiorex.lab_bookings unlock (NH-LB-014) |
| L-P1-4 | Lab Gateway agent and simulator, fixtures, outbound auth, encrypted buffer | L-65, L-07 | XL | L-P0-4 |
| L-P1-5 | Lab Network: partner labs as tenants, quotation, referral order, manifests, result sync with performing-lab attribution, B2B invoice and settlement | L-06 | XL | L-P0-2 |
| L-P1-6 | Shared `verify.kiorex.com`: federated status for Rx and lab reports | L-62 | M | D-L03, eRx portal item |
| L-P1-7 | Pay integration: lab invoices to Kiorex Pay for connected orders, refunds, chargebacks, home-collection and reference-lab settlement lines | L-75, L-76 | L | PSP onboarding (EC) |
| L-P1-8 | AI copilot first agents (deterministic first): mapping suggestions, delta/QC anomaly hints, result explanation draft for clinician only; safety eval set | L-87 | L | D-L08 |
| L-P1-9 | Storefront and WhatsApp commerce on existing Communication Engine | L-82, L-83 | XL | EC (WhatsApp Business) |
| L-P1-10 | Inventory completion: opened stability, recall, returns, branch transfer; Kiorly Supply reuse for RFQ | L-72, L-74 | L | pharmacy supply decision |
| L-P1-11 | Chain management: consolidated accounting, central procurement | L-86, L-77 | L | |
| L-P1-12 | Quality completion: audits, management review, competency, accreditation evidence | L-49 | L | |
| L-P1-13 | FHIR R4 mapping layer (ServiceRequest, Specimen, Observation, DiagnosticReport) and conformance tests | L-88 | L | D-L09 |

#### P2: enterprise and regional

Insurance and claims (L-78), corporate programmes (L-79), predictive maintenance (L-70), KSA/UAE policy packs, government integrations, advanced capacity optimisation, molecular and genetics workflows (L-47), privacy-preserving aggregates, Lab-specific legal signature providers (L-61).

### 3. Critical path

`L-P0-3` (policy) and `L-P0-2` (facility verification) gate the marketplace (`L-P1-3`) and the lab network (`L-P1-5`) because "never present a lab as verified or accredited without evidence" needs a state to read. `L-P0-1` gates the wallet and the shared portal. `L-P0-4` gates the gateway. The electronic order (`L-P1-1`) is the longest chain and needs contracts, Clinic, Lab and Kiorex to move in step. External critical path: counsel memo (NH-LB-014), pathologist sign-offs (NH-LB-005/006/015/027), LOINC licence, PSP onboarding, first two analyzer models and a test instrument (NH-LB-010).

### 4. Parallel ownership map

| Stream | Repo and paths | Can run alongside |
|---|---|---|
| A Lab integrity and policy | kiorly-lab (release, admin, quality) | B, D |
| B Gateway and devices | kiorly-lab `modules/analyzers`, new `apps/gateway` | A, C |
| C Contracts | kiorex-contracts (events, FHIR schemas) | all, but it must merge first for anything cross-product |
| D Clinic orders | clinics-management `clinical/*` | A, B after C |
| E Kiorex diagnostics and wallet | kiorex-platform `lab/`, `records/` | A after C |
| F Ops and admin UI | kiorex-platform ops, kiorly admin | after A |

### 5. Tests the programme must produce, by spec section 44

Unit, integration, e2e per row; a **real** end-to-end for each of scenarios A to P is listed in the item that owns it. Tests that cannot run now and why: equipment (needs devices), payments (needs PSP sandbox credentials), WhatsApp (needs a Business account), FHIR conformance (needs a reference validator and a partner), accessibility on new screens (needs the UI items), AI evals (needs the eval set item).

---

## Laboratory programme: founder decisions needed

_Former file: `_docs/lab/LAB_FOUNDER_DECISIONS.md`_

Date 30 Nov 2026. Each item says what blocks, my fail-safe default if you do not decide, and who else is needed. Nothing here has been decided by engineering.

| Id | Decision | Blocks | Default until decided |
|---|---|---|---|
| D-L01 | Lab verification policy for Egypt: which documents prove a lab (commercial register, MoH facility licence, accreditation body, director licence) and who approves. Counsel and QA input (NH-LB-024). | L-P0-2, marketplace listing | Nothing shows as "verified" or "accredited"; the field is free text labelled "claimed by the lab" |
| D-L02 | Egypt rules: tests that need a doctor's referral, whether patients may self-book them, home collection allowed list, retention periods, critical-result communication window | L-P0-3 | Restricted tests blocked for patient self-booking; home collection only for tests the lab marks eligible; retention keeps everything |
| D-L03 | Shared `verify.kiorex.com` for Rx and lab reports (host, DNS under ADR-059, who owns the status feed) | L-P1-6 | Lab verifies on its own host (`lab.kiorly.com/verify`); no shared portal |
| D-L04 | Does a lab order need a doctor signature from Egypt's licensed provider, or is a platform-attested order enough (same question as eRx trust levels) | L-P1-1 | Platform-attested, labelled as such, same as eRx |
| D-L05 | Participation switches: three independent per-tenant switches (marketplace, verification network, B2B referral). Confirm. | L-P0-3, L-P1-5 | Three switches, all off for new standalone tenants |
| D-L06 | Critical results: who is on the escalation chain, the acknowledgement window per test, telephone fallback owner (NH-LB-006) | L-P0-5 | Existing defaults (30 min, clinician then director then owner) stay; no change |
| D-L07 | Package names (Essentials, Professional, Enterprise vs the existing Lite, Pro, Chain) | L-98 | Keep Lite, Pro, Chain; nothing renamed |
| D-L08 | AI: which models and budget for lab agents; local-first or cloud | L-P1-8 | No AI feature enabled; deterministic rules only |
| D-L09 | FHIR version (R4 recommended for Egypt and GCC interoperability) and whether a partner exists to test with | L-P1-13 | R4 mapping documented, claimed as "mapping only, not conformance tested" |
| D-L10 | Report attestation key: approve a per-market signing key in KMS (cost: one KMS key per market, small) and rotation policy, replacing the HMAC secret | L-P0-1 hardening | HMAC with an environment secret; in production without the secret, reports are marked "hash only" and no attestation is claimed |
| D-L11 | Real PSP, WhatsApp Business and SMS providers for labs (go-live), analyzer models and a test instrument (NH-LB-010) | payments, WhatsApp, gateway validation | Mocks stay; nothing real is switched on |
| D-L12 | Counsel memo (NH-LB-014) so `kiorex.lab_bookings` can be unlocked | marketplace go-live | Flag stays launch-locked |

---

## Dr Ahmed Shall live Clinic: lab-order prescriber gate rollout (runbook)

_Former file: `_docs/lab/LAB_DR_AHMED_GATE_ROLLOUT.md`_

Setting: `lab_orders.require_verified_prescriber` (`Tenant.labOrderRequireVerifiedPrescriber`), values OFF, WARN, ENFORCE. Code default for any tenant is ENFORCE (fail-closed). Changed by the platform admin only (the lab policy screen shows `changedBy: PLATFORM`); the change is audited.

Why not an agent step: it needs a platform-super-admin sign-in with a password on the live organisation. Agents do not enter passwords or write live data, so the founder (or the platform admin) performs each step below.

### Sequence
1. **OFF (before the Clinic version with lab orders is in use on the live organisation).** No check. Orders still record the doctor's verification status in the immutable snapshot. Use only until step 2; never as an end state.
2. **WARN (when lab orders are first used).** Orders go through; an unverified doctor gets a warning, audit event `LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN`, and the order PDF shows an unverified notice. Run for a short, fixed period (suggest 14 days).
3. **ENFORCE.** Move when every active prescriber is verified and the WARN event count for the last 7 days is zero. Unverified doctors are refused with `PRACTITIONER_NOT_VERIFIED`.

### Checks between steps
- Audit log: count of `LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN` per prescriber in the period.
- Clinician verification status of every doctor who orders (verified, profession matches).
- Rollback is the same setting set back; no data changes.

### Data
Issued orders are immutable snapshots recording the verification string at issue time; they are not altered or invalidated when the mode changes. Audit events and verification records are kept. The setting change itself is audited (actor, from, to).
