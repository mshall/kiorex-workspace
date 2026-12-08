# Patient Identity — Existing Code Audit (Wave 0)

**Date:** 2026-12-08  
**Method:** Source inspection of local checkouts + prior `_docs/identity/PATIENT_IDENTITY.md`  
**Labels:** BUILT / FIXTURE_TESTED / DEPLOYED / OFF / UNVERIFIED as applicable  
**Live PHI:** not inspected

## 1. Repository baselines (local tips at Wave 0 start)

| Component | Path | Tip / version |
|-----------|------|----------------|
| Patient identity engine | `kiorex-v2/kiorex-patient-identity` | `104865c` → **0.2.0** this programme |
| Clinic | `kiorly-clinics-management` | `f72b5d07` main; pin **0.1.1** |
| Platform | `kiorex-platform` | `761279cf` |
| Passport (account) | `kiorex-account` | `2ef4671` |
| Pharmacy | `kiorly-pharmacy` | `a8647ed`; pin **0.1.1** |
| Lab | `kiorly-lab` | `e921922` |
| Radiology | `kiorly-radiology` | `2289f44` |
| Dental | `kiorly-dental` | `e522bdd`; pin **0.1.2** |
| Staff app | `kiorly` | `a034bfd` |

## 2. Canonical engine (`@kiorex/patient-identity`)

**Mature (FIXTURE_TESTED):** Arabic normalization, EG NID *format* decode (check digit NOT verified), explainable matcher with hard rule that name+DOB+phone never yield `VERIFIED_EXISTING`, blind indexes, L1–L4 completeness, `kxhp1`/`kxrg1` tokens, import planner, relationship scopes, minimal-PII events, synthetic bench (0 false merges on prior 50k set).

**Gaps vs EMPI programme (before 0.2.0):** no named KUPID; no IA levels; match outcomes not mapped to linking authorization states; modes A–G not explicit; dental/nurse policies missing; no provider-link type contracts.

**0.2.0 closes** those foundation gaps in the pure library (see changelog). Persistence/UI remain product work.

## 3. Identity concepts already separated (good)

| Concept | Existing home |
|---------|----------------|
| User account | Passport / `kiorex-account` |
| Patient demographics (marketplace) | Platform `PatientProfile` / `Dependant` |
| Pairwise provider patient ref | `kiorexPatientRef` (`kxpr_`) in `passport-core.ts` |
| Local clinical patient | Each vertical DB |
| Health Passport QR | Platform passport module + engine tokens |
| Acquisition invite binding | `recipientBind` / ActivationRedemption (Final Closure) |

## 4. Clinic adoption (deepest)

Module: `apps/api/src/patient-identity/` — match, national-id guard, registration links/submissions, relationships, identity events, kiosk/offline/emergency (per prior delivery report).  
Web registration wizard + match panel.  
**Pin lag:** still `vendor/kiorex-patient-identity-0.1.1.tgz`.

Phone: patient phone is **not** a global unique patient key; shared-phone confirmation paths exist. (A `@@unique([phoneNumberId, phone])` exists on a non-patient messaging model — not Patient uniqueness.)

## 5. Other verticals (summary)

| Vertical | Engine pin | Notes |
|----------|------------|-------|
| Dental | 0.1.2 | `apps/dental-api/src/identity.ts` + e2e |
| Pharmacy | 0.1.1 | Match API; OTC without patient via policy |
| Lab | (check pin) | Match + safe upsert; scored duplicates |
| Radiology | (check pin) | Match + study/patient association guards |
| Nurse | Clinic edition | Uses Clinic identity surfaces |

## 6. Platform Health Passport

- Short-lived QR, single-use, no demographics in token  
- Patient approve + field grants; NID last4 default  
- Distinct `kxpr_` per provider (no cross-provider correlation)  
- Flag `kiorex.health_passport` — treat as OFF for enablement  

## 7. Prior audit findings (acquisition / linking) — still binding

Do not regress: intended patient binding, forwarded invitation refusal, concurrent redemption CAS, revoke propagation, consent withdrawal ≠ auto clinical access, shared family phones, phoneVerified desk honesty.

## 8. Competing engines?

**None found.** Do not create a second identity package. Extend E10 only.

## 9. Highest-priority engineering gaps (post-foundation)

1. Vendor **0.2.0** everywhere; wire `assessRegistrationMode` + linking gate in product match/link APIs.  
2. Shared registration UI kit / field catalogue consumption.  
3. Identity Resolution Center (ops) for conflicts/merges — flag OFF.  
4. Calibrated matching evaluation datasets (synthetic labelled) + publish accuracy JSON.  
5. External eKYC registry = DISABLED stubs only.  
6. Counsel / PDPC / residency gates for cross-provider EG production.
