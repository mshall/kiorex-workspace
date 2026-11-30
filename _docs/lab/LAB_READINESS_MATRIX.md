# Laboratory programme: readiness matrix

30 Nov 2026. One row per feature. **Built** = code exists in a local repo. **Tested** = automated tests ran locally on synthetic data (counts in `LAB_CONTINUATION.md`); it is never clinical, hardware or regulatory validation. **Deployed: none of this is deployed anywhere.** Needs columns name the blocking party: **F** founder decision or action, **V** vendor or paid provider, **R** regulator, counsel or professional sign-off. "UI" = browser-tested screens. Source rows: `LAB_GAP_ANALYSIS.md` ids.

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
| AI assist (mapping suggestions, delta/QC hints) | Y (deterministic) | Y (unit eval set) | N (no screen) | D-L08; two switches off by default | | possible device-software classification (unassessed) | no model exists; see `LAB_AI_ROADMAP.md` |
| FHIR R4 | N (mapping doc only) | N | | D-L09 | partner, validator | | `LAB_FHIR_MAPPING.md` |
| Notification templates AR/EN | P | mock | | | | | `TODO_NEEDS_HUMAN` ids; Arabic machine-drafted (NH-LB-067) |
| Insurance, claims, corporate programmes, molecular, predictive maintenance | N | N | | | | | P2 |
| Deployment (kx-test or any) | N | | | go-ahead; `REPORT_ATTESTATION_KEY` | | | additive migrations; see deployment notes in `LAB_CONTINUATION.md` |

## What "Tested" does not mean
Playwright suites ran on private local stacks; the remaining Kiorex integration files (~127) were not run; no accessibility audit on wallet or comparison pages; no load or availability test; nothing against a real instrument, PSP, WhatsApp account, regulator or partner.
