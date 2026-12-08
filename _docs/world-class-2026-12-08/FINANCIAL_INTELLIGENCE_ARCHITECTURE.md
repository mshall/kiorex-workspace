# Financial Intelligence Architecture — World-Class v2

**Date:** 2026-12-08  
**Status:** BUILT (shared pure engine) · product UI/adapters UNVERIFIED  
**Engines:** `@kiorex/engines` **0.18.0** `businessMetrics`  
**Evidence:** `platform/test/business-metrics.test.ts` **7/7** FIXTURE_TESTED  
**Non-goals:** second ledger; tax-authority filing; automatic money movement; mixing platform SaaS with provider revenue

## Principles

1. Authoritative money stays in product ledgers / `postRevenue` / Pay / E34 claim records.
2. FI is a **read + rules** layer: metrics, detection, recommendations, action lifecycle.
3. Metric IDs live in `FINANCIAL_METRIC_DEFINITIONS.json`; calculations in `platform/engines/business-metrics.ts`.
4. AI Business Advisor may summarize FI outputs only via allowlisted tools — never invent figures or run unrestricted SQL.

## Layers

```
Product transactional stores  →  authorized read models / aggregates
        ↓
@kiorex/engines business-metrics (+ ledger-export, inventory-core, insurance-rcm)
        ↓
KVF reporting / vertical Financial Control Center UI
        ↓
Business Action Center (issue records + workflow/task engines)
        ↓
AI Advisor (explain / prioritize) with RBAC + spend controls
```

## Shipped in 0.18.0

| Helper | Behaviour |
|---|---|
| `bookedVersusCash` | Separates booked vs collected; `mustNotEquate: true` |
| `ageReceivables` | 0–30 / 31–60 / 61–90 / 90+; refuses negative AR |
| `grossMargin` | Null margin when costs missing; confidence from completeness; labelled not net profit |
| `revenueDecline` | Threshold breach in bps |
| `detectIssue` / `transitionAction` | Closed-loop statuses; `autoExecute: false` always |
| `nearExpiryLots` / `stockoutWithSurplus` | Recommendation inputs only |
| `excludePlatformRevenue` | Drops `PLATFORM_SAAS` from provider FI |

## Not yet built (Wave 2+)

- Cash-flow scenario engine with seasonal evidence
- Materialized aggregates / freshness SLAs
- Product Financial Control Center screens (all six verticals)
- Wire to E34 remittance ageing
- AI advisor tool allowlist binding

## Vendoring policy

Insurance programme just pinned **0.17.0** across verticals (8 Dec). **0.18.0 is packed in workspace** (`kiorex-engines/kiorex-engines-0.18.0.tgz`) but **not yet vendored** into Clinic/Pharmacy/Lab/Radiology/Dental/platform to avoid colliding with E34 close-out. Founder action FA-WC-02.
