# Insurance Executive Readiness Report

**As of:** 2026-12-08  
**Verdict:** **CONDITIONAL GO** for Manual insurance management (Clinic + shared core). **NO-GO** for live partner integrations, government UHIA, and Egypt launch on electronic claims.

## Decision board

| Capability | Decision | Maturity | Blocker |
|------------|----------|----------|---------|
| Manual insurance management | CONDITIONAL GO | L3–L4 Clinic / L3 engines | Org flag gates; ops training |
| Semi-automated claims | CONDITIONAL GO (engine helpers) | L2–L3 | Product CSV templates incomplete |
| Clinic insurance | CONDITIONAL GO | L3 (CM04/CM06/MN-05) | `clinic.insurance_v2` OFF |
| Dental / Pharmacy / Lab / Radiology / Nurse insurance | CONDITIONAL GO (fixture) | L2–L3 | Vertical depth varies; REAL blocked |
| Kiorex insurance profile | NO-GO enablement | L1–L2 | Patient journeys incomplete |
| Insurance-aware marketplace | NO-GO | L1 | Search provenance not shipped |
| Split billing | CONDITIONAL GO (math) | L3 engines / L2–L3 Clinic | Ledger mapping product-specific |
| Insurance receivables | CONDITIONAL GO (engine) | L3 helpers | Dashboard UI partial |
| Remittance reconciliation | CONDITIONAL GO | L3 helpers + Clinic MN-05 | Partner formats blocked |
| Insurance Control Center | CONDITIONAL GO (scaffold OFF) | L2–L3 | Flag `kiorex.insurance_control_center` OFF |
| Kiorex insurance profile | CONDITIONAL GO (scaffold OFF) | L2–L3 | Flag `kiorex.patient_insurance` OFF |
| Semi-automated Clinic CSV | CONDITIONAL GO | L3 | Behind `clinic.payers_tpa` |
| Curacel fixture | GO (dev/test only) | L3 FIXTURE_TESTED | — |
| Curacel authenticated sandbox | NO-GO | L1 | Credentials missing |
| Nextcare / MedNet / GlobeMed | NO-GO | L0–L1 | Specs missing |
| Government UHIA/eHealth | NO-GO | L0 | Authorization missing |
| Corporate healthcare | NO-GO | L1 scaffold | Legal/commercial |
| Egypt launch (insured electronic) | NO-GO | — | External + counsel |
| Future markets (SA/UAE/EU) | NO-GO | L1 packs | Country packs only |

## What shipped this session (BUILT / FIXTURE_TESTED)

1. Insurance Adapter SDK (capabilities, routing, errors, operating modes)
2. Curacel Health fixture adapter from public OpenAPI
3. RCM helpers (ageing, remittance match, metrics, funding split, write-off gate)
4. Partner discovery registry (honest statuses)
5. Programme documentation pack

## Explicit non-claims

- Curacel does **not** equal Egypt market coverage
- No partner is LIVE electronically
- No simulated eligibility may be shown as approved coverage
