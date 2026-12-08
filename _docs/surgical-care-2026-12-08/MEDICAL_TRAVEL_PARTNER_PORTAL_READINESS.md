# Medical travel partner portal readiness

**Status:** BUILT (scaffold) — flag `kiorex.surgical_travel` Launch-locked OFF  
**Updated:** 2026-12-08

## Surfaces

| Surface | Evidence |
|---------|----------|
| `GET /api/v1/surgical-care/travel/partners/:partnerId/reservations` | Partner-scoped logistics queue; clinical keys stripped |
| Hold expire / confirm / extend | MANUAL mode only; expired holds refuse confirm — FIXTURE_TESTED + int |
| SPA `/surgical-care/partners/travel` | FeatureGate OFF; PRIVATE_SPA + url-policy noindex |

## Not claimed

Live hotel/transport partner APIs, scraping, or automatic medical reschedule. Disruption planning remains advisory (`planDisruption`).
