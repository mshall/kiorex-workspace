# Laboratory Engine and Diagnostics: gap analysis

Date: 30 Nov 2026. Spec: the founder's "MASTER IMPLEMENTATION PROMPT: Unified Laboratory Engine, Diagnostics Marketplace and Laboratory Operating System" (52 sections; section numbers below are `S<n>`). Method as for eRx: read code and docs, then trace the execution path (screen, API, persistence, outbox, external system). A screen, endpoint or table alone is not counted as working. Evidence paths are relative to the workspace root `kiorex-v2/`.

Not done in this stage: Google Drive documents were not read (no Drive access used; the in-repo KX docs are the source). No live environment was touched; nothing was deployed. Rows marked "traced" were followed through code and a test; rows marked "listing" rest on file and schema listings and one targeted read, and need a deeper trace before the item starts (the backlog item says so).

## 1. Classification key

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

## 2. What exists today (one paragraph per product)

**Kiorly Lab (`kiorly-lab`, Nest + Prisma + React, 3143-line schema, 38 migrations, 40 e2e files).** A complete standalone LIS. Patient registry with merge and consent, referrers and a doctor portal, order entry with ICD hints and revisions, appointments and queue, Code 128/QR/ZPL labels, specimens with custody events, rejection, recollection, aliquots, storage, retention, transport manifests and couriers, worklists, manual and analyzer entry, derived tests, reference intervals by age, sex and condition, delta checks, auto-verification rules, reruns, microbiology and histopathology case modules, Westgard QC with blocks, calibration, EQA, maintenance, NCR/CAPA, document control, inventory with FEFO lots and consumption rules, purchase orders, price lists, invoices, payments, refunds, cash close, expenses, payer accounts, 22 reports, report sign-off with licence number, release with consent per channel, OTP secure link, critical alerts with escalation and read-back, a mobile work app, a growth module (referral links, acquisition facts), subscription and plan prices, the reference-tests mirror (LOINC, ADR-063) and catalogue reset/import. Standalone and integrated modes are first-class (`Tenant.integrationMode`; `Docs/README.md`). All messaging, payment and storage providers run as mock adapters (`Docs/NEEDS_HUMAN.md`). One tenant is one `Tenant` with one or more `Lab` rows (sites).

**Kiorly Clinic (`clinics-management`, branch kiorex).** `ClinicalOrder` (kind LAB, items with free text name and optional code, results as JSON) is the doctor's order. `handoffToLab` emits `LabOrderPlaced` to Kiorex when the patient consented; results come back as `resultsJson` and a PDF path. No signed order document, no order immutability, no validity, no verification of the ordering doctor at order time, no catalogue-bound test selection. Nurse lab samples (`lab-sample.service.ts`) are a separate, working path (KNLAB01).

**Kiorex (`kiorex-platform`).** `lab/` module (639 lines): catalogue search, slots, quote and booking relayed to Kiorly Lab over HMAC, resubmit, ops list, nurse relay. Patient vault holds shared records (`records/`). Commissions, Pay, booking, messaging, AI gateway, reference catalogue master (ADR-063) exist. No diagnostics search across labs, no comparison, no multi-lab matching, no wallet of structured results, no lab verification state machine.

**Contracts (`kiorex-contracts`).** `LabOrderPlaced` (emitted), `LabResultReleased` and `LabReportCorrected` (v2-draft), `LabBooking*`, nurse events. No FHIR mapping, no lab order or report signature envelope, no equipment or referral events.

**Passport, Pay, infra.** Passport is the identity provider (Lab web client planned, NH-LB-029). Pay: unified payments layer, commissions, settlement in the platform (`_docs/PAYMENTS_UNIFIED_LAYER.md`). Infra has KMS for database encryption only; no report-signing key.

**eRx work to reuse.** `_docs/erx/*`: immutable snapshot, content hash, uniform throttled public verify, token revocation, prescriber-verification gate, per-version hand-off. Lab reuses the pattern and later the shared portal, not the code (no cross-product imports, KX-01).

## 3. Headline findings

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

## 4. Capability classification

Evidence column: path or test, with `(traced)` or `(listing)`.

### A. Operating modes and architecture (S3-S5)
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

### B. Verification of labs and professionals (S7)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-12 | S7 | Lab facility verification state machine (pending, verified, rejected, suspended, expired, revoked, under review) | MS | `Lab.licenceNo` free text only |
| L-13 | S7 | Accreditation scope, expiry, per-test scope | MS | grep "accredit" in Lab code: none |
| L-14 | S7 | Staff professional licence | IC | `StaffUser.signatoryLicenceNo` (signatory only); no licence authority, expiry or verification of phlebotomists and technicians |
| L-15 | S7 | Maker-checker manual approval | MS for labs | exists for catalogues (ADR-063) and eRx admin; not for lab onboarding |
| L-16 | S7 | Official registry integration | RA | no regulator API access |

### C. Test catalogue (S8)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-17 | S8 | Lab-owned catalogue with specimen, TAT, price, methodology | FV | `TestDefinition`, `catalogue-reset-import.e2e`, `admin-analytics.e2e` (traced) |
| L-18 | S8 | LOINC mapping, reference mirror, suggest and link | IC/EC | `ReferenceLabTest`, `reference-tests.e2e`; LOINC needs the founder's licence acceptance and data import (ADR-063) |
| L-19 | S8 | Global internal test id, Arabic and English names, synonyms | IC | `nameEn/nameAr` yes; global internal id and synonym table: MS |
| L-20 | S8 | UCUM units normalisation | IC | `ucum` appears in 3 files (listing); no normalisation table for wallet comparison |
| L-21 | S8 | Panels, packages, per-branch availability and price | IC | `TestPackage`, `PriceList`, `Lab` sites; corporate, screening package types: MS |
| L-22 | S8 | Reference intervals by age, sex, condition, method | FV | `ReferenceInterval`, `pickInterval`, `analytics.e2e` (traced). Method and equipment dimension: MS. Source is synthetic (NH-LB-013) |
| L-23 | S8 | Provenance of mappings | IC | `referenceItemId`, `referenceVersionAtAdoption` on adopt (ADR-063) |

### D. Orders (S9)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-24 | S9 | Lab-side order entry, revision, cancel with audit | FV | `OrderRevision`, `reception.e2e` (traced) |
| L-25 | S9 | Signed, immutable, versioned electronic order with validity | MS | no order document or hash on either side |
| L-26 | S9 | Ordering practitioner identity verified at order time | MS | Clinic eRx gate exists for Rx; no equivalent for orders |
| L-27 | S9 | Order supersession, additional tests, repeat, reflex | IC | `OrderRevision`, `RerunRequest`; authorised reflex rules with consent and no auto chargeable test: MS |
| L-28 | S9 | Duplicate order detection | MS | |
| L-29 | S9 | Patient-initiated vs clinician-authorised distinction; country rules for referral-only tests | MS | `LabOrder.source` enum exists (`OrderSource`); no restricted-test policy |
| L-30 | S9 | External order upload by patient | MS | |

### E. Diagnostics marketplace (S10)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-31 | S10 | Test search and booking on Kiorex | IC | `lab/tests`, `lab/slots`, `lab/bookings` behind `kiorex.lab_bookings` (launch-locked, NH-LB-014) (traced) |
| L-32 | S10 | Multi-lab comparison (price, TAT, distance, hours, accreditation, rating) | MS | `lab.service.ts` queries one partner at a time |
| L-33 | S10 | Multi-test matching and split rules, no commission bias | MS | |
| L-34 | S10 | Verified patient ratings | MS | |
| L-35 | S10 | Insurance eligibility in booking | MS | |

### F. Visit, home collection, specimens (S11-S13)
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

### G. Processing, QC, results (S14, S16-S19)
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

### H. Reports and verification (S20)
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

### I. Equipment gateway and assets (S15, S26)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-64 | S15 | HL7 v2 and ASTM parsing, ack, instrument auth, simulator | IC/HW | `analyzers/parsers.ts`, `parsers.node.test`, `analysis.e2e`; never run against a device |
| L-65 | S15 | Local gateway agent (outbound connection, buffering, serial/TCP bridge, signed updates) | MS | `ANALYZER_MODE=real` row in `NEEDS_HUMAN.md`: bridge not built |
| L-66 | S15 | Device compatibility registry with validation status | MS | `Instrument.model` free text |
| L-67 | S15 | Message-level duplicate detection, unmatched specimen queue, test and unit mapping tables | IC | `AnalyzerMessage` stores raw; result-level duplicates counted; analyzer codes on `Analyte`; no message hash unique, no unmatched queue (traced) |
| L-68 | S15 | Device enrolment, key rotation, revocation | IC | per-instrument API key hash; no rotation endpoint, no expiry (traced) |
| L-69 | S26 | Asset register, maintenance, calibration, out-of-service blocking | IC | `MaintenanceSchedule/Log`, `CalibrationRecord`; "out of service blocks assignment": confirm; warranty, service contract, downtime, spare parts: MS |
| L-70 | S26 | Predictive maintenance | MS | needs data (P2) |

### J. Inventory, procurement, finance (S24-S29)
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

### K. Channels and growth (S22, S30-S33)
| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| L-80 | S22 | Diagnostic Wallet on Kiorex (longitudinal, trends, family, share) | MS | vault stores shared records; no structured results (`records/`) |
| L-81 | S22 | Upload external reports labelled unverified, OCR not proof | MS | |
| L-82 | S30 | White-label storefront | MS | Lab has public pay and secure links only; no storefront |
| L-83 | S31 | WhatsApp lab commerce | MK/EC | mock messaging; Communication Engine of the platform exists; no lab conversation inbox |
| L-84 | S32 | CRM and retention | IC | patient profiles, referrers, growth links; segmentation, feedback, loyalty: MS |
| L-85 | S33 | Business intelligence | IC | 22 reports; documented metric definitions, scheduled reports: MS |
| L-86 | S34 | Multi-branch chain, hub-and-spoke | IC | `Lab` sites, `TransportManifest` between branches, Chain edition; consolidated accounting and central procurement: MS |

### L. Platform concerns (S23, S35-S43)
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

## 5. Counts
98 rows, primary class: FV 18, IC 41, MS 32, DF 2, MK 3, RA 2. NI 0, EC/CP/HW appear only as second codes (L-02 etc.). Counted by a script over the row ids in section 4. These are my classifications from the evidence cited, not a measure of spec coverage: one row can stand for a large feature.

## 6. Strengths to keep
Append-only ledgers and report versions enforced in the database; consent-gated release; QC gate that DB re-checks; synthetic-only catalogue; standalone mode that produces no outbox traffic; reference catalogue mirror that is read-only in the database; per-product HMAC integration.
