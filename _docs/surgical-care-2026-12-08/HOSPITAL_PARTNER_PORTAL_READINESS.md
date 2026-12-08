# Hospital partner portal readiness

**Status:** BUILT (scaffold) — flag `kiorex.surgical_care` Launch-locked OFF  
**Updated:** 2026-12-08

## Surfaces

| Surface | Evidence |
|---------|----------|
| `GET /api/v1/surgical-care/partners/hospital/:facilityRef/cases` | Facility-scoped case queue (no cross-facility leak) — LOCAL_E2E_TESTED via `surgical-care.int.spec.ts` |
| Facility hold / expire | `POST .../facility-hold`, `.../facility-hold/expire` + `surgicalHold` |
| Second opinion / interpreter / Clinic Operation link | Case APIs under same flag |
| SPA `/surgical-care/partners/hospital` | FeatureGate OFF; PRIVATE_SPA + url-policy noindex |

## Not claimed

White-label branded hospital product, live EHR write-back, or production enablement. Clinic Operation remains clinical SoR (`clinicOperationExternalRef` link only).
