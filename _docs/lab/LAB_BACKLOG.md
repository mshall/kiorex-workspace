# Laboratory Engine and Diagnostics: architecture recommendation, phased backlog

Companion to `LAB_GAP_ANALYSIS.md` (row ids L-nn). Date 30 Nov 2026. Sizes: S up to 2 days, M 3 to 5, L 1 to 2 weeks, XL over 2 weeks of one agent. Standing rules for every item: no deploy, no tofu apply, no secrets, no paid integration without the founder's go-ahead, synthetic data only, never touch Dr Ahmed Shall's live Clinic data, fail-safe defaults, never claim hardware, clinical or regulatory validation that was not done, reuse engines, existing Lab features keep working, migrations additive (expand and contract).

## 1. Architecture recommendation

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

## 2. Phased backlog

Dependencies use ids. "Owner" is the single agent allowed to edit those paths at one time.

### P0: clinical and commercial foundation (what is independently achievable now)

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

### P1: competitive differentiation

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

### P2: enterprise and regional

Insurance and claims (L-78), corporate programmes (L-79), predictive maintenance (L-70), KSA/UAE policy packs, government integrations, advanced capacity optimisation, molecular and genetics workflows (L-47), privacy-preserving aggregates, Lab-specific legal signature providers (L-61).

## 3. Critical path

`L-P0-3` (policy) and `L-P0-2` (facility verification) gate the marketplace (`L-P1-3`) and the lab network (`L-P1-5`) because "never present a lab as verified or accredited without evidence" needs a state to read. `L-P0-1` gates the wallet and the shared portal. `L-P0-4` gates the gateway. The electronic order (`L-P1-1`) is the longest chain and needs contracts, Clinic, Lab and Kiorex to move in step. External critical path: counsel memo (NH-LB-014), pathologist sign-offs (NH-LB-005/006/015/027), LOINC licence, PSP onboarding, first two analyzer models and a test instrument (NH-LB-010).

## 4. Parallel ownership map

| Stream | Repo and paths | Can run alongside |
|---|---|---|
| A Lab integrity and policy | kiorly-lab (release, admin, quality) | B, D |
| B Gateway and devices | kiorly-lab `modules/analyzers`, new `apps/gateway` | A, C |
| C Contracts | kiorex-contracts (events, FHIR schemas) | all, but it must merge first for anything cross-product |
| D Clinic orders | clinics-management `clinical/*` | A, B after C |
| E Kiorex diagnostics and wallet | kiorex-platform `lab/`, `records/` | A after C |
| F Ops and admin UI | kiorex-platform ops, kiorly admin | after A |

## 5. Tests the programme must produce, by spec section 44

Unit, integration, e2e per row; a **real** end-to-end for each of scenarios A to P is listed in the item that owns it. Tests that cannot run now and why: equipment (needs devices), payments (needs PSP sandbox credentials), WhatsApp (needs a Business account), FHIR conformance (needs a reference validator and a partner), accessibility on new screens (needs the UI items), AI evals (needs the eval set item).
