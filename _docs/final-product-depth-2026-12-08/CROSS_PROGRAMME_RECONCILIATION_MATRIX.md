# Cross-Programme Reconciliation Matrix

**Programme:** Final Product Depth v1.0  
**Date:** 2026-12-08  
**Purpose:** One authoritative mapping of prior programmes into this programme’s FD workstreams. Prevents competing sources of truth.

## Authority order

1. Founder instruction in the same message / `DECISIONS.json`  
2. Code at recorded SHA  
3. This folder’s `CONSOLIDATED_LAUNCH_REQUIREMENT_REGISTRY.json`  
4. Prior programme folders (evidence only; do not invent a second maturity scorecard)

Where handoff and code disagree → **code**. Where handoff and founder disagree → **founder**.

## Prior programmes → FD mapping

| Prior programme | Canonical location | Maps into | Ownership / disposition |
|---|---|---|---|
| Final Product Launch Master | `_docs/launch-final-2026-12-06/` | Waves 6–9, Part XVII–XVIII | GO/NO-GO + pilot structure; do not restart Wave A from scratch |
| Strategic Risk Mitigation | `_docs/risk-mitigation-2026-12-07/` | FD03, Part XIV, R01–R12 | Binding residual risks; enablement NO-GO |
| Final Engineering Closure v3 + Round 4 | `_docs/final-closure-2026-12-07/`, `reports/FINAL_CLOSURE_V3_ROUND4_READINESS.md` | FD03 identity, AI FinOps, xp regression | RC freeze; recipientBind / FinOps settle landed; flags OFF |
| World-Class Vertical Excellence (4 Dec) | `_docs/verticals/gap-table.json` | FD07–FD10, Part XIII | Reassess; FIXTURE_TESTED ≠ L4/L5; Lab was omitted |
| World-Class Vertical Excellence v2.0 | `_docs/world-class-2026-12-08/` | FD04–FD05, FD10 | Absorbed: FI `business-metrics` 0.18.0; scorecards seed; Lab/Rad audits |
| Enterprise Insurance & RCM | `_docs/insurance-2026-12-08/` | FD01 §11, FD02 insurance journey, FD05 | **Owns** E34; manual CONDITIONAL GO; electronic NO-GO |
| Surgical Care & Medical Travel | `_docs/surgical-care-2026-12-08/` | FD02 surgical, Part XVII §80 | Eng Waves 0–8 closed; enablement NO-GO |
| Automated Provider Onboarding | `_docs/onboarding/` | FD06 §37–§41 | **Owns** OB; Mode A/B/C/D |
| Automated Patient Acquisition | `_docs/patient-acquisition/`, ADR-110 | FD03 §23, FD06 | Evaluate adapters OFF; counsel before ON |
| Kiorly Pay | `_docs/payments/` | FD05, FD08, Gate D | Orchestration only; 0/3 sandboxes |
| MessagingHub | ADR-101, contracts comms | FD04, FD09 | Sole external messaging path |
| Shared Engines E01–E50 | `platform/traceability/engine-registry.json` | All FD | Shared-first; no new logical engine numbers without ADR |
| AI Strategy / Governance | contracts ASSISTANT_POLICY, platform AI | FD04 §30, FD01 §14 | FinOps settle/release verified Round 4; clinical AI stays OFF |
| Competitive assessments | `_docs/verticals/`, WC v2 Lab draft | Part XIII §65 | Evidence-backed differentiation only |
| Founder decisions | `_docs/founder-approvals/DECISIONS.json` | All | CM01–CM41 approved OFF; 88 approvals; no silent enablement |
| Phase 0 | `_docs/phase0/` | Part XIV, Gate D/F/G | Unconditional baseline NO-GO remains |

## Historical identifier reconciliation

| Legacy ID family | Status | Notes |
|---|---|---|
| C01–C24 closure workstreams | SUPERSEDED by Final Closure v3 folder | Use closure checkpoint + Round 4 readiness; do not reopen C-IDs as primary |
| D01–D28 launch differentiation | PARTIAL → registry `LD-*` aliases | Map into FD01–FD10 requirement IDs; keep aliases for traceability |
| R01–R12 strategic risks | ACTIVE | Remain in residual risk register; do not weaken |
| E01–E50 logical engines | ACTIVE | Registry ownership unchanged; Surgical Care is **not** a new E-number (product domain + engines helpers) |
| CM01–CM41 Clinic modifications | APPROVED, flags OFF | Per-org gate before Dr Ahmed enablement |
| OB-10…OB-36 onboarding | Mostly DONE FIXTURE OFF | Human gates remain (gov APIs, Meta WA, counsel) |
| WC gap-table rows (74) | INPUT ONLY | Lab missing historically; v2 scorecards replace inherited % claims |
| xp-222 cross-product suite | ACTIVE evidence | Latest continuous run `.e2e/xp-runs/20261208T014301Z` **222/222**; re-run required after RC SHA freeze |

## Duplicate / conflict prevention

| Capability | Single owner | Forbidden |
|---|---|---|
| Insurance eligibility/claims/remittance | E34 / insurance programme | Second claims engine in verticals |
| Payments / payouts / control plane | Kiorly Pay + pay-contract | Product-local money movement |
| Provider onboarding | E09 composition + onboarding docs | Parallel “Connect 2.0” |
| Patient acquisition invites | ADR-110 + platform ActivationRedemption | Clinical access via redeem alone |
| Messaging | MessagingHub | Product SMS/WhatsApp SDKs |
| Financial Intelligence metrics | `@kiorex/engines` `business-metrics` (+ product Control Centers) | Second ledger / “statutory P&L” claims |
| Surgical care journey | platform surgical domain + engines 0.19.x | Clinic Operation as marketplace SoR |
| Clinical AI diagnosis/prescribe | **Disabled** | Autonomous clinical approval |

## Maturity reporting rule

- **One** product-level scorecard set for launch qualification: this folder’s `PRODUCT_LEVEL_READINESS_SCORECARDS.json` (seeded from WC v2, then re-verified in Wave 3).  
- WC v2 / Phase 0 / Pay / Surgical scorecards remain historical evidence, not competing launch truth.  
- Verified maturity and evidence coverage are reported **separately**. Never drop unverified requirements from the denominator.
