# Laboratory dedicated source audit — 8 Dec 2026

**Repo:** `kiorly-lab` · **SHA:** `91900f5da4cc` · **Branch:** `main`  
**Pins:** engines `0.17.0` → `0.18.0` this session  
**Prior WC gap:** Lab **absent** from 74-row `perVertical` totals — corrected by this programme.

## Posture (from LAB_STATUS + tree)

Standalone LIS breadth is **large** (orders, specimens, custody, QC/Westgard, micro/histo, inventory, billing, reports, gateway agent, FHIR export OFF). Hardware path is **SIMULATED / FIXTURE_TESTED only** — no HARDWARE_VALIDATED analyzer model.

## Depth classes (selected)

| Capability | Class |
|---|---|
| Order/accession/barcode/collection/rejection | Existing / complete (FIXTURE) |
| Westgard QC + blocks | Existing |
| Autoverification | Existing but gated (NH-LB-027) |
| HL7/ASTM parsers + gateway | Existing / fixture; not real-device certified |
| Message-level duplicate detection | Shallow (result-level only) — P0 |
| Unmatched code mapping queue | Shallow/Missing — P0 |
| Device Integration Control Center | Shallow — P0 |
| Real-time TAT command center | Shallow vs table-stakes ops boards — P1 |
| Cost-per-test profitability | Shallow/Missing — P1 |
| Clinic LabReportCorrected event | Missing consumer path G-P0-01 |

## Competitive (Clinisys Harvest, 8 Dec 2026 sources)

Table stakes cited publicly: specimen tracking, Westgard + Levey-Jennings, rules auto-verification, analyzer/EHR interfaces, analytics.  
Kiorly covers most **software** table stakes in fixture form; **real instrument certification** and **ops control-center depth** remain the material gaps.

## Maturity (provisional)

| Dimension | Level |
|---|---|
| Domain depth | L3 (breadth) / shallow in device ops |
| E2E workflows | L3 fixture |
| Safety / integrity | L3 (QC gates); professional sign-off open |
| UX | L3 UNVERIFIED timing targets |
| Integration | L2 (no model-level matrix) |
| Reliability | L2–L3 gateway buffering partial |
| Ops intelligence | L2 |
| Local market | L3 |

**Weighted estimate:** ~70/100 verified · **not** world-class L4 until device + message dedupe + ops center close.

## Top P0/P1 (safely executable, no live device)

1. Analyzer message hash uniqueness / duplicate detection — P0  
2. Unmatched specimen/result work queue — P0  
3. Device Integration Control Center UI (status, last message, mapping errors) — P0  
4. TAT breach detection wired to business-metrics issue catalogue — P1  
5. Cost-per-test completeness fields — P1  
