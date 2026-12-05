# Provider onboarding risk closure — 5 Dec 2026

**Source assessment:** `_docs/onboarding/ONBOARDING_VERIFICATION_2026-12-04.md` §4 (defects D-* and N-*).  
**Rule:** close only with code + test evidence. Residual external / counsel / founder items stay OPEN.

## Summary

| Class | Closed | Residual |
|---|---|---|
| D-0, D-1, D-3 | FIXED (already at assessment tip) | — |
| N-1 … N-4, N-6 … N-9 | **CLOSED** | — |
| N-5 | **CODE CLOSED** | Counsel content sign-off (OB-03) |
| D-2 | **OPEN** | Founder: GitHub branch protection (OB-20 documented only) |

None of the closed items was exploitable for an auto-approval (human + two-person still required). Closures remove forged/fixture advice, ungated Clinic UI, vacuous gates, and consent-free WhatsApp paths.

## Closure table

| ID | Severity | Status | Closed by | Evidence |
|---|---|---|---|---|
| D-0 | — | FIXED | dental-prod | `99d2bae` / `b213556`; fails closed without `INTEGRATION_KEK` |
| D-1 | — | FIXED | close-platform | `c550a6ca`; `wire-kyc-licence.int` → 403 `WIRING_OFF` |
| D-2 | — | **OPEN** | — | OB-20: `Docs/CI_MERGE_GATE.md` (`ba4cc8b2`); founder must require checks on `main` |
| D-3 | — | FIXED | close-platform | Kiorex-only `verification` input; `provider-policy-trust.unit.spec.ts` |
| N-1 | MEDIUM | **CLOSED** | pay-sdk (OB-07) + close-clinic (OB-22) | Engines 0.14.0: `analyseDocumentFixture` refuses unless `mode: "FIXTURE"` and non-production (`FIXTURE_REFUSED`). Clinic route behind `clinic.onboarding_provider_policy` OFF. |
| N-2 | MEDIUM | **CLOSED** | close-platform (OB-13) | `a9719ccf`: Kiorex-only `PartnerConnection.verification`; reserved readiness keys dropped at intake; ops reads advice only from the Kiorex record. |
| N-3 | MEDIUM | **CLOSED** (code) | close-platform (OB-12) | `a9719ccf`: launch-locked `kiorex.onboarding_whatsapp`, ops opt-in + evidence, APPROVED template only, never partner-supplied number; `onboarding-safety.int.spec.ts`. **Residual:** live Meta template approval UNVERIFIED (hub MOCK). |
| N-4 | MEDIUM | **CLOSED** | close-clinic (OB-22) | `96b3b39a` / kiorex `ee4c2f90`: `clinic.onboarding_provider_policy` launch-locked OFF; strip omitted and document-intelligence 403 when OFF; clinic-modifications row; `ob22-provider-policy-off.spec.ts`. |
| N-5 | MEDIUM | **CODE CLOSED** | pay-sdk (OB-03) | Engines 0.14.0 Egypt layers: per-profession syndicates, pharmacist + lab-director credentials, MOH facility for independent radiologist; every row `NEEDS_COUNSEL_REVIEW`. **Residual:** counsel content sign-off. |
| N-6 | MEDIUM | **CLOSED** | pay-sdk (OB-01) | `activationDecision` closes gates with `NO_TASKS` / status / unmet mandatory; red-then-green `provider-onboarding-engine.test.ts`. |
| N-7 | LOW | **CLOSED** | pay-sdk (OB-01) | `EXPIRED` reachable and renewable; `SANCTIONS_HIT` own BLOCK reason. |
| N-8 | LOW | **CLOSED** | pay-sdk (OB-02) + products | `providerPolicyPacks` unknown market fails closed; `adviceFor` honours market; product adapters return null / closed advice off-EG. |
| N-9 | LOW | **CLOSED** | close-platform (OB-40) | `ba4cc8b2` removed `apps/api/dist-w9a3`; `dist-w*` ignored. |

## Rule contradictions (from the assessment) — disposition

| # | Contradiction | Disposition |
|---|---|---|
| 1 | Clinic rule 16 / neutral default (N-4) | **Resolved** by OB-22 flag OFF |
| 2a | Fixture invents ACCEPT (N-1) | **Resolved** by OB-07 fence + OB-22 product gate |
| 2b | Pack content without counsel (N-5) | **Mitigated in code**; counsel still required |
| 3 | WhatsApp without opt-in (N-3) | **Resolved** in code; Meta live templates still external |
| 4 | Document-intelligence routes unflagged | **Resolved** for Clinic (OB-22); platform routes stay fixture/ops-gated per OB-07 |
| 5 | Platform CI / Dental `[skip ci]` (D-2) | **Still OPEN** for founder branch protection |

## Still not risk-closed (out of N-/D- scope or external)

- Live EMS/EDA/MOH / Commercial Registry (OB-38)
- OCR / KYC / e-sign vendors (OB-39)
- Catalog listing hide **BUILT** (MarketplaceRestriction, `3b865775`); still open: products emit credential events under their OFF flags + joint consume proof (OB-18 remainder / OB-33)
- Joint Playwright Modes A–D (OB-33)
- G-XP-01 live Radiology Passport handshake
- Provider Passport cross-org share (counsel)

## How agents should treat this

1. Prefer this file + backlog JSON statuses over the 4 Dec verification narrative for N-*/D-* state.
2. Do not reopen a CLOSED N-item without a new failing test.
3. N-5 and D-2 need founder/counsel actions before calling the whole risk set “production clear”.
