# FD05 — Financial & Executive Intelligence (qualification)

**Status:** PARTIAL — shared engine FIXTURE_TESTED; Clinic read-model mapper FIXTURE_TESTED; Control Center HTTP/UI **MISSING** (flag not yet in contracts)  
**Date:** 2026-12-08

## Verified

| Piece | Evidence |
|---|---|
| `@kiorex/engines` `businessMetrics` | `platform/test/business-metrics.test.ts`; engines ≥0.18.0 |
| Clinic pure snapshot mapper | `clinics-management` `apps/api/src/financial-intelligence/clinic-fi-snapshot.ts` + **3/3** `clinic-fi-snapshot.node.test.ts` |
| Disclaimers | `not_statutory_financial_statements`; gross ≠ net; booked ≠ cash; `autoExecute: false` on issues |

## Not yet built

- Launch-locked flag `clinic.financial_intelligence` (requires contracts catalogue + Clinic registry)
- Nest controller / RBAC owner-finance route
- Web Control Center UI + daily briefing delivery via MessagingHub
- Scenario simulation (§33)
- Other vertical adapters (Pharmacy/Lab/Rad/Dental/Nurse)
- Wire E34 remittance ageing into AR issues

## Release decision

**FI product:** NO-GO for enablement. Engineering may continue behind OFF flags once catalogue flag exists.
