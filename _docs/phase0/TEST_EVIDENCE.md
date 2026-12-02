# Test evidence, 30 Nov 2026 (this wave; local, synthetic data, nothing deployed)

| Suite | Result |
|---|---|
| `platform` (registry, fitness R1-R14, import-cycle ratchet, contracts compat, **new** tenancy structural, event inbox, extensibility) | 42/42 pass |
| `kiorex-contracts` vitest | 511/511 (29 files) |
| `kiorex-erx-core` | 51/51 |
| `kiorex-patient-identity` | 231/231 |
| `kiorex-pay-contract` | 40/40 |
| `kiorex-platform` API unit, `src/pay/` | 83/83 (7 suites) |
| `kiorly-radiology` workspace (`npm test`: framework, radiology, dental, edge gateway, FHIR, adapters, arch, both APIs) | all 9 groups pass (21, 29, 31, 7, 6, 26, 9, 84, 33 tests) |

**Not run this wave** (so no claim): Clinic, Pharmacy, Lab, Platform integration suites; e2e real-stack; load; restore; accessibility. Earlier reports (`E2E_FULL_PASS_2026-11-28.md`, `FINAL_TEST_REPORT.md`) are historical, not re-verified.

## New code and what it proves
- `platform/engines/event-inbox.ts` + `test/event-inbox.test.ts`: duplicate delivery gives one effect; out-of-order; rollback on failure; backoff with jitter; dead-letter after max attempts; tenant-scoped controlled replay; per-consumer dedupe. **Reference contract only; no product consumes it yet.**
- `platform/test/tenancy.test.ts`: every model in Clinic (247), Pharmacy (103), Lab (165) is tenant-scoped, a child of a scoped model, or on a reviewed GLOBAL list. Findings: `WhatsAppContactWindow` stores phones with no tenant column; two-party B2B tables (Referral, Lab network) are cross-tenant by design and need their own authorisation tests; `OtpChallenge` is pre-auth.
- `platform/poc/home-care.ts` + `test/extensibility.test.ts` (sixth vertical): 20 of 30 shared capabilities consumed (67%, measured); 18 lines of domain logic (coverage, assignment); product files changed 0; never available (SCAFFOLD). **The 80% reuse target is not claimed:** no UI, API or database was built for the PoC.
- Mock country ZZ: all six manifests resolve unavailable with reason `COUNTRY_NOT_SUPPORTED`; widening `countries` is data-only. The live market wizard path was proved earlier by e2e 38 (market ZY), not re-run here.
- Mock payment, notification and AI-model adapters: **not built this wave.** Existing mock providers (FD-04) and `kiorex-pay-contract` psp-vendors are the evidence of the adapter pattern; a new provider test is open.

## Estimate-only engines pass, 1-2 Dec 2026
Full detail, commands, counts, failures and skips: `ESTIMATE_PASS_RESULTS.md`. Summary: Clinic unit 1832 (1830 pass, 2 skipped) and integration 1122 (1121 pass, 1 skipped) on private Postgres; Pharmacy 394+389; Lab 464 + 472/474 (2 environment-dependent, pass with env); platform 159; contracts 513; Passport 518/519; kiorex-platform unit 2251/2252 and a 20-suite integration subset 260/261. Four defects found and fixed (E29, E13, E14, E06), one finding left open (E16 controlled-drug classification), PHI-like event fields now a ratchet.
