# Kiorly Architecture Standards and Engineering Guardrails

Date 30 Nov 2026. Status: engineering proposal pending founder signature (ADR-074). Applies to every vertical and every AI coding agent.

## Rules (R) and how each is enforced

| Id | Rule | Enforcement today |
|---|---|---|
| R1 | Layer direction: domain engine to KVF and ports; KVF and shared engines never import a vertical | `kiorly-radiology/test/architecture.test.ts` (new packages only) |
| R2 | No cross-vertical database access; talk by versioned contracts and events | Convention; each product has its own DB (KX-08). Automated check not built (A-P0-3) |
| R3 | One authoritative implementation per shared capability | `_docs/architecture/CAPABILITY_OWNERSHIP_MATRIX.md`; review gate |
| R4 | Every vertical has a validated manifest and passes `runConformance` for all four operating modes | Fitness test plus conformance suite |
| R5 | Kiorex is optional: its outage never removes an internal capability | Conformance suite |
| R6 | Marketplace connectivity needs organization, branch, department and service switches; disabling keeps in-flight work | KVF resolver tests |
| R7 | Clinical safety: software flags, credentialed humans decide; no automatic clearance, signing or prescribing; clinical AI default DISABLED | Validator, domain tests, fitness test |
| R8 | Payment state never gates clinical state | Domain tests (`canStartExamination`) |
| R9 | No PHI in events, logs or analytics | Event builder rejects PHI keys; fitness test on contracts |
| R10 | No tax-authority integration (ADR-011) | Fitness test (new packages); existing repo tests elsewhere |
| R11 | Contracts are additive; breaking a published contract needs a founder decision | `kiorex-contracts` tests |
| R12 | Never claim device, clinical or regulatory validation not evidenced; manifests cannot set HARDWARE_VALIDATED | Validator |
| R13 | Logical layers are not services; extract by the criteria in ADR-074 only | ADR review |
| R14 | Exceptions to any rule need an ADR | Review gate (automatic ADR-missing check not built) |

## Instructions for AI coding agents
Before adding a vertical or capability: read ADR-070 to ADR-074 and `_docs/radiology/HOW_TO_ADD_A_VERTICAL.md`; scaffold with the KVF CLI; consume shared engines only through ports; never add a second payment, patient, booking, notification or marketplace implementation; run `npm test` in `kiorly-radiology` and each product's own suite; list any rule you need to break and stop for an ADR. These instructions are in `kiorly-radiology/AGENTS.md`. They are NOT yet in the workspace-root `CLAUDE.md` and `AGENTS.md` because other agents are editing them; adding a pointer is a one-line follow-up (A-P0-4).
