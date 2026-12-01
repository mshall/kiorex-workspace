# Phase 0 production-readiness programme (founder master prompt, 30 Nov 2026)

Status: **wave 0 (discovery and baseline) done; waves 1 to 8 not started.** No engine is marked complete and no launch verdict is given. This folder indexes the programme; it does not replace existing docs.

## Where things already are (map, do not rebuild)

| Brief deliverable | Existing home |
|---|---|
| Architecture AS-IS / TO-BE, three-layer model | `_docs/handbook/02_Architecture_and_Diagrams.md`, `02_Architecture_and_Diagrams.md`, `02_Architecture_and_Diagrams.md` |
| Capability ownership and duplication | `_docs/handbook/02_Architecture_and_Diagrams.md` (gaps G-01..G-08, ADR-096) |
| Vertical extension framework (KVF 1.2.0), template and docs | `kiorly-radiology/packages/vertical-framework`, `_docs/radiology/RAD_PRODUCT_ARCHITECTURE.md`, scaffold script, reference vertical (Home Physiotherapy SCAFFOLD) |
| Vertical registry, four-mode conformance, fitness functions R1..R14, import-cycle ratchet, contract compat gate | `platform/` (`npm test`, `node kpi/baseline.ts`) |
| Event catalogue, flags catalogue, OpenAPI | `kiorex-contracts` (events/index.json, flags/catalogue.json) |
| Operating modes (standalone, marketplace, department, multi-branch, group, hybrid) | KVF `operating-mode.ts` + registry tests |
| Security reports | `_docs/security/PENTEST_2026-11_REPORT.md`, `PHASE34_PERFORMANCE.md` |
| Lab, eRx, Radiology, Dental, Identity programmes | `_docs/lab`, `_docs/erx`, `_docs/radiology`, `_docs/dental`, `_docs/identity` |
| E2E | `e2e/test` (40+ real-stack specs), `_docs/E2E_FULL_PASS_2026-11-28.md` |
| Launch | `_docs/LAUNCH_PREPARATION_GUIDE.md` |
| Handoff | `_docs/LLM_HANDOFF.md` |

## New in this folder

- `engine-inventory.json`: machine-readable 50 engines + 5 verticals with status, estimated initial score, paths, notes.
- `MATURITY_MATRIX.md`: generated table.
- `GAP_ANALYSIS.md`: prioritised gaps with owners.
- `EXECUTION_CHECKPOINT.md`: resume point.

## Baseline evidence gathered in wave 0

- `platform` fitness and registry suite: 22 of 24 passed on arrival; **24 of 24 after repair** (`platform/test/registry.test.ts` exception list for the eight `patients.*` shared-capability flags, ADR-097; snapshot regenerated with 14 Patient* events). Reviewed diff is additive only.
- KPI baseline (measured): capability reuse Clinic 77%, Pharmacy 57%, Lab 73%, Radiology 83%, Dental 97%; duplicated shared capabilities: PSP adapters (2 impls), flag gate (3), outbox (4), audit (3), subscription adapter (2).
- File-presence scan (non-test source files): see GAP_ANALYSIS section 2. These are heuristics, not proof of correctness.

## Not done (honest list)

Waves 1 to 8: no new engine code, no Home Care proof of concept, no mock country, no load tests, no diagrams beyond existing ones, no regulatory matrix, no launch assessment. Items needing the founder: Dr Ahmed gate rollout, Passport MFA switch, real PSP/SMS/WhatsApp providers, counsel on commissions and funds flow, eRx legal confirmation, DICOM/PACS hosting.
