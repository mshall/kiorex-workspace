# Insurance Target Architecture

## Layers (implemented / mapped)

```
A. Domain Core          → @kiorex/engines insurance-core (+ claims.ts legacy)
B. Orchestrator         → insurance-adapter-sdk (routeInsurance, capabilities)
C. Adapter SDK          → insurance-adapter-sdk + provider-insurance family
D. Product adapters     → Clinic provider-host / Pharmacy|Lab|Rad|Dental insurance modules
E. Ops Control Center   → NOT BUILT (planned on kiorex-platform ops)
F. Financial            → insurance-rcm + Kiorly Pay (patient share only) + product ledgers
```

## Boundaries

- No shared cross-product database
- Insurance claims are not PSP payment authorizations
- Aggregators optional; never mandatory
- Manual mode is a first-class production path
- REAL/LIVE requires sandbox evidence + founder approval (rule 2)

## Events

Reuse `InsuranceClaimStateChanged` (contracts). Do not duplicate event names for the same outcome.
Additional domain events listed in mandate remain v2-draft until additive contracts bump.
