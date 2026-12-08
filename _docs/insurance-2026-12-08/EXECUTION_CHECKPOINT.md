# Insurance programme — EXECUTION_CHECKPOINT

**Date:** 2026-12-08  
**Programme folder:** `_docs/insurance-2026-12-08/`  
**Canonical engine:** E34 Insurance & Claims (`platform/engines/insurance-core.ts`, `claims.ts`, `provider-insurance.ts`)

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | DONE | This folder + code inventory below |
| 1 Shared foundation | DONE (FIXTURE_TESTED) | `insurance-adapter-sdk.ts`, `insurance-curacel.ts`, `insurance-rcm.ts`, `platform/test/insurance-programme.test.ts` |
| 2 Provider ops | PARTIAL | Clinic MN-05 claims + CM04/CM06 already BUILT OFF; RCM helpers added shared |
| 3 Six-vertical | PARTIAL / IMPORT_PROVEN | Existing insurance-core adoption; no new product rewrites this wave |
| 4 Kiorex patient | OPEN | Profile/search journeys documented; not newly enabled |
| 5 Partner readiness | PARTIAL | Curacel fixture adapter + partner registry; Nextcare/MedNet/GlobeMed onboarding docs |
| 6 Financial/ops harden | PARTIAL | Funding split + remittance match + ageing in engines; Control Center UI not built |
| 7 Qualification | OPEN | Unit FIXTURE_TESTED for new modules; full 70 E2E scenarios not all executed |
| 8 External enablement | BLOCKED | Credentials, contracts, certification, counsel |

## Code baseline (discovered)

- Shared: `@kiorex/engines` `insurance-core` (S06), `provider-insurance` (fixture + FHIR R4 scaffold), legacy `claims.ts`
- Clinic: `billing/claims.service.ts`, `provider-host/insurance-provider.*`, CM04 memberships, CM06 insurance_v2 (flag OFF), Nurse WC insurance
- Pharmacy/Lab/Radiology/Dental: insurance modules importing insurance-core (IMPORT_PROVEN per registry)
- Contracts 1.56.0 insurance types + `InsuranceClaimStateChanged` — enums pinned; not broken this wave

## Non-negotiables observed

- No live claims, no invented partner APIs, no Clinic `main` deploy from this programme
- REAL payers still refused by insurance-core
- Simulated never displayAsApproved
- Dr Ahmed / AWS data untouched

## Next engineering (safely executable)

1. Vendor engines bump into products after pack (optional, flags OFF)
2. Semi-automated CSV claim export templates in Clinic behind OFF flag
3. Kiorex patient insurance profile wiring behind OFF flag
4. Control Center insurance section scaffold on platform
