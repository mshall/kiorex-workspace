# WS03 — Engine maturity re-baseline (Wave A)

**Date:** 2026-12-06  
**Sources:** `platform/traceability/engine-readiness-matrix.json` (50 engines), `_docs/phase0/FINAL_ENGINE_SCORES.md` (mean **70.8**), `@kiorex/engines` **0.16.0** (this programme).  
**Rule:** scores move only with executed evidence; no inventing engines; release-required engines for pilot scope must be ≥L4 **or explicitly excluded**.

## Summary

| Metric | Value | Evidence |
|---|---|---|
| Catalogued capability engines | 50 (E01–E50) | matrix + FINAL_ENGINE_SCORES |
| Historic mean score | ~70.8 | FINAL_ENGINE_SCORES (1 Dec 2026) |
| New shared module this wave | `patientMarketplaceAcquisition` | engines **0.15.0** eligibility/FSM; **0.16.0** activation claim mint/verify + landing/redeem helpers — FIXTURE_TESTED 12/12 |
| Pilot release gate | External Gate G + founder | Counsel/PSP/WhatsApp not engineering-closable |

## Release-critical engines for authorised pilot scope

| Engine | Snapshot maturity (matrix) | Pilot posture | Gap |
|---|---|---|---|
| E01 Identity | 72 | REQUIRED | MFA policy founder-only |
| E02 Authorization | 68 | REQUIRED | Shared ABAC still partial |
| E03 Multi-tenancy | 72 | REQUIRED | Cross-product isolation suite |
| E06 Feature flags | 74 | REQUIRED | Launch-locked OFF contract holds |
| E10 Patient identity | 80 | REQUIRED | Phone≠identity; no auto Kiorex account |
| E19 Consent | 76 | REQUIRED | Marketplace purposes reuse |
| E29 Billing (export) | 72 | REQUIRED | ADR-011 no tax authority |
| E30 Kiorly Pay | 74 | EXCLUDE live PSP | Mock only until founder |
| Messaging / ADR-101 | — | EXCLUDE live send | Hub flags OFF |
| patientMarketplaceAcquisition | n/a (new ADR-110) | EXCLUDE enablement | Flags OFF; landing BUILT gated |

## Explicit exclusions (do not block Mode A standalone GO)

- Live WhatsApp / SMS acquisition invites  
- Live PSP / Paymob / Fawry  
- Live DICOM / analyzer gateways  
- Cairo cell / Path B production residency flip  
- Auto Kiorex account creation on Kiorly registration (**FORBIDDEN**)

## Wave A action taken

1. Re-read matrix + FINAL_ENGINE_SCORES (no score inflation without new suite runs).  
2. Extended acquisition engine with activation claims (**0.16.0**); platform unit + engine fixture tests green.  
3. Full 50-engine score rewrite deferred until Wave E evidence freeze (re-run adopted product suites).

## Next (Wave E)

Regenerate adoption map after product suite re-runs; attach SHAs and test counts per evidence label.
