# Insurance automation qualification (V5.1 Parts 15 and 86-91), 12 Dec 2026

Insurance claims go to insurers and TPAs under their own contracts. That is a different matter from tax filing and is not prohibited, but **no live payer integration exists or is claimed.**

| Lifecycle step (Part 87) | Status |
|---|---|
| Coverage capture, eligibility, benefits, network | PREEXISTING (`insurance-core.ts`: payers, plans, eligibility, `coverageLabel` so simulated coverage is never shown as approved) |
| Pre-authorisation preparation | PREEXISTING (`newPreauth`, `movePreauth`, `preauthCovers`) |
| Claim generation and validation (scrubbing, Part 88) | **BUILT, FIXTURE_TESTED** `insurance-scrub.ts` `scrubClaim`: identity unverified, payer/plan/member missing, code missing, required document missing, currency and total mismatch, duplicate risk, plus existing pre-auth, exclusion, price and eligibility checks. It is read-only: never adds or changes a code, never edits a clinical document, never submits |
| Payer submission and status | PREEXISTING through adapters; operating modes MANUAL, SEMI_AUTOMATED, SANDBOX_INTEGRATED, PRODUCTION_INTEGRATED; Curacel is fixture-level only |
| Denial management (Part 89) | PREEXISTING work items and ageing; **BUILT** `classifyDenial` maps a payer reason to a category and suggested actions for a person; clinical and coding denials require a clinician |
| Remittance intake and matching (Part 90) | PREEXISTING (`processRemittanceLines`, durable receipts, maker-checker review) |
| Reconciliation and closure | PREEXISTING |

## Integration status (Part 91)
Manual and file-based: available. Fixture-tested: Curacel and mock adapters. Sandbox, partner-verified and authorised-live: **none**; no claim of a live payer integration may be made (existing readiness and onboarding documents under `_docs/insurance-2026-12-08` stay authoritative). An unavailable insurance integration never blocks unrelated standalone operation (manual route is built in).

## Limits
`scrubClaim` rules are generic; payer-specific code sets, document lists and filing deadlines come from each contract and are inputs. Denial text matching is keyword-based in English and Arabic and sends unknown text to a person (OTHER). Nothing was tested against a real payer. Product wiring is NOT_DONE.
