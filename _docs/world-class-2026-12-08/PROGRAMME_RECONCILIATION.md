# Programme reconciliation — World-Class v2.0

**Date:** 2026-12-08  
**Purpose:** Prevent duplicate engines and colliding sessions.

## Located artefacts (canonical)

| Prior programme | Location | Relationship to World-Class v2 |
|---|---|---|
| World-Class Vertical (4 Dec) | `_docs/verticals/WORLD_CLASS_GAP_AUDIT_2026-12-04.md`, `gap-table.json` | Reassess; do not inherit scores |
| Clinic modifications CM01–CM41 | `_docs/verticals/clinic-modifications.json` | Founder-approved; flags OFF until per-org gate |
| Phase 0 engines / gates | `_docs/phase0/` | Gate D/F/G still open; FI must not claim Gate D closed |
| Final Launch Master | `_docs/launch-final-2026-12-06/` | Release gates; use for GO/NO-GO framework |
| Final Engineering Closure v3 | `_docs/final-closure-2026-12-07/` | Active freeze — coordinate |
| Strategic Risk Mitigation | `_docs/risk-mitigation-2026-12-07/` | R01–R12; do not weaken |
| Enterprise Insurance / RCM | `_docs/insurance-2026-12-08/` | **Owns** insurance; v2 integrates only |
| Provider onboarding | `_docs/onboarding/` | **Owns** OB journeys; v2 vertical TT FV hooks only |
| Patient acquisition | `_docs/patient-acquisition/` + ADR-110 | Integrate only |
| Kiorly Pay | `_docs/payments/` | Integrate only; no second ledger |
| 50 shared engines | `platform/traceability/`, `platform/engines/` | Shared-first rule |
| Dental / Radiology / Lab product docs | `_docs/dental/`, `_docs/radiology/`, `_docs/lab/` | Source for depth reassessment |
| Founder decisions | `_docs/founder-approvals/DECISIONS.json` | Binding |
| Agent handoff | `_docs/LLM_HANDOFF.md` | Update after each closed wave |

## Ownership decisions (v2)

1. **Insurance eligibility/claims/remittance** → E34 programme only.
2. **Provider onboarding / first-value journeys** → onboarding programme + product adapters.
3. **Payments / payouts / control plane** → Kiorly Pay.
4. **Financial Intelligence metrics, cash-flow estimates, problem detection, action lifecycle, AI business advisor** → new shared capability layered on existing ledgers, `ledger-export`, KVF reporting, product revenue tables — **not** a competing ledger.
5. **Lab device gateway / QC clinical rules** → `kiorly-lab` (+ shared ports where multi-product).
6. **Radiology DICOM / Orthanc / edge** → `kiorly-radiology` (+ ImagingPort consumers).

## Conflict avoidance checklist

- [ ] Before editing `platform/engines/insurance-*` → stop; insurance owns it.
- [ ] Before Clinic push without `[skip ci]` → founder deploy authorization.
- [ ] Before enabling flags → counsel + founder.
- [ ] Before touching dirty files outside `_docs/world-class-2026-12-08/` and approved implementation paths → inspect `git status`.
