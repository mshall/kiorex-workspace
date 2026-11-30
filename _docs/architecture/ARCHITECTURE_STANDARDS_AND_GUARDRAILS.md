# Kiorly Architecture Standards and Engineering Guardrails

Date 30 Nov 2026 (enforcement updated the same day by ADR-096). Status: engineering proposal pending founder signature (ADR-074, ADR-096). Applies to every vertical and every AI coding agent. Companion documents: [Strategic Platform Architecture](STRATEGIC_PLATFORM_ARCHITECTURE.md) and [Golden Path](GOLDEN_PATH.md).

Run every workspace check with `cd kiorex-v2/platform && npm test` (about 2 s, no dependencies). CI runs it as `.github/workflows/architecture.yml`.

## Rules (R) and how each is enforced

| Id | Rule | Enforcement today |
|---|---|---|
| R1 | Layer direction: domain engine to KVF and ports; KVF and shared engines never import a vertical | `kiorly-radiology/test/architecture.test.ts` (KVF and vertical packages); `platform/test/fitness.test.ts`: no relative import escapes a product repo, and cross-product imports are limited to published contract and kernel packages (all repos) |
| R2 | No cross-vertical database access; talk by versioned contracts and events | `platform/test/fitness.test.ts`: no product names another product's database, and each `.env.example` uses its own DB (all repos, mutation-checked) |
| R3 | One authoritative implementation per shared capability | `CAPABILITY_OWNERSHIP_MATRIX.md`; the KPI baseline (`platform/kpi/baseline.ts`) counts duplicate implementations. Known: G-01 (PSP vendors in 4 repos) and G-02 (ADR-096) |
| R4 | Every vertical has a validated manifest and passes `runConformance` for all four operating modes | `platform/test/registry.test.ts`: all Phase 0 verticals pass conformance (67 checks each); `fitness.test.ts`: every vertical repo has a registered manifest; drift against the flag catalogue and event index fails |
| R5 | Kiorex is optional: its outage never removes an internal capability | Conformance suite |
| R6 | Marketplace connectivity needs organization, branch, department and service switches; disabling keeps in-flight work | KVF resolver tests |
| R7 | Clinical safety: software flags, credentialed humans decide; no automatic clearance, signing or prescribing; clinical AI default DISABLED | Validator, domain tests, `fitness.test.ts` (no runtime code enables clinical AI) |
| R8 | Payment state never gates clinical state | Domain tests (`canStartExamination`) |
| R9 | No PHI in events, logs or analytics | Event builder rejects PHI keys; fitness test on contracts |
| R10 | No tax-authority integration (ADR-011) | `fitness.test.ts` scans every product's runtime source; existing per-repo `no-tax-authority` tests |
| R11 | Contracts are additive; breaking a published contract needs a founder decision | `kiorex-contracts` tests; `fitness.test.ts` keeps every product on contracts major 1. `platform/test/contracts-compat.test.ts` fails on any breaking change against the previous release tag |
| R12 | Never claim device, clinical or regulatory validation not evidenced; manifests cannot set HARDWARE_VALIDATED | Validator |
| R13 | Logical layers are not services; extract by the criteria in ADR-074 only | ADR review |
| R14 | Exceptions to any rule need an ADR | `fitness.test.ts`: ADR numbers unique; known violations are listed by gap id in the tests, so a new one fails. An automatic "significant change without an ADR" check is not built |

## Instructions for AI coding agents
Before adding a vertical or capability: read ADR-070 to ADR-074 and `_docs/radiology/HOW_TO_ADD_A_VERTICAL.md`; scaffold with the KVF CLI; consume shared engines only through ports; never add a second payment, patient, booking, notification or marketplace implementation; run `npm test` in `kiorly-radiology` and each product's own suite; list any rule you need to break and stop for an ADR. These instructions are in `kiorly-radiology/AGENTS.md`, and the workspace-root `AGENTS.md` and `CLAUDE.md` point here (A-P0-4, done 30 Nov 2026). Before finishing any change, run `cd kiorex-v2/platform && npm test`. If it fails on a rule you believe should change, stop and write an ADR (`scripts/adr-new.sh`). Never add the violation to a known-exceptions list without one.
