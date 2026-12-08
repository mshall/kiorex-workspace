# Surgical marketplace — existing code audit

**Evidence label:** BUILT (audit) · Date: 2026-12-08  
**Verdict:** There is **no** dedicated Surgical Care & Medical Travel product yet. Reusable pieces exist across Clinic Operations and the Kiorex appointment marketplace.

## What exists (reuse)

| Capability | Location | Maturity | Reuse decision |
|------------|----------|----------|----------------|
| Local surgical procedure scheduling | Clinic `Operation` (+ docs, meds, pre-op checklist, installments, revenue) | L4 in Clinic pilot for day surgery | Keep as **provider SoR** for local procedures; link from Kiorex cases via external refs later |
| Marketplace listings / slots / holds / bookings | Clinic `/marketplace/v1` + Kiorex booking | L4 appointment path | Reuse for **consultations / assessments**, not for commodity surgery checkout |
| Provider profile + verification lifecycle | `MarketplaceListing`, onboarding E09 | L3–L4 flags vary | Extend partner categories; do not self-certify verified surgical privileges |
| Credential expiry rights | `@kiorex/engines` `credential-expiry` | FIXTURE_TESTED | Extend with facility-specific procedure privileges (surgical-readiness) |
| Care pathway steps | engines `pathway` | FIXTURE_TESTED | Compose; surgical journey is **derived** multi-domain status |
| Kiorly Pay | platform pay + pay-contract | SIMULATED / Gate D OPEN | Case deposits & schedules; no second payment engine |
| Insurance E34 | engines 0.17+ / programme folder | MANUAL/MOCK CONDITIONAL | Coverage UNKNOWN until verified |
| Health Passport / identity | patient-identity + Passport | FIXTURE_TESTED | Case patient binding; no phone-only merge |
| MessagingHub | ADR-101 | BUILT OFF for many templates | Coord reminders only with consent |
| Reviews | Kiorex single source | BUILT | Service/admin categories only; not clinical superiority rankings |
| Nurse / Lab / Radiology / Pharmacy / Dental | vertical repos | Vary | Recovery / pre-op orders via existing vertical contracts |

## What is missing (gaps)

| Gap | Priority | Wave |
|-----|----------|------|
| Canonical surgical procedure catalogue (market-gated) | P0 | 1–2 |
| Surgical case + coordinator workspace | P0 | 3 |
| Package builder + immutable quotations | P0 | 2–3 |
| Clinical readiness gates (payment ≠ ready) | P0 | 1–3 |
| Facility / procedure privilege verification | P0 | 1 |
| Medical travel MANUAL gateway | P0 | 4 |
| Patient surgical journey UI | P0 | 2–3 |
| Hospital / travel partner portals | P1 | 4–6 |
| Live travel/hotel APIs | P2 | EXTERNALLY_BLOCKED |
| Commission ranking / outcome leaderboards | — | **Forbidden** |

## Duplicates / shallow / unsafe patterns to avoid

- Do **not** invent a second booking engine beside Clinic slots/holds.
- Do **not** treat Clinic `Operation` as a medical tourism package.
- Do **not** auto-merge patients on phone (existing duplicate rules stand).
- Do **not** create a shared cross-product surgical DB.
- Promotion content guards already block “surgery” marketing claims in growth copy — keep assessment-first UX.

## Repository baselines at audit

See `EXECUTION_CHECKPOINT.md`. Clinic Operations UI subtitle (“Schedule and track surgical procedures”) refers to **local** ops, not marketplace medical travel.
