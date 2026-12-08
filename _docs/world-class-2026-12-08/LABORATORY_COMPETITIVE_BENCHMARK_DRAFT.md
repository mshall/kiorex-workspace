# Laboratory competitive benchmark (draft) — World-Class v2

**Verification date:** 2026-12-08  
**Kiorly product:** Kiorly Lab (`kiorly-lab` SHA `91900f5da4cc`)  
**Note:** Prior 74-row world-class matrix **omitted Laboratory** from `totals.perVertical`. This draft starts the dedicated Lab matrix.

## Competitor sources (public)

| Product | Capability cited | Source URL | Verified |
|---|---|---|---|
| Clinisys Harvest | Specimen tracking across phases; configurable Westgard QC; Levey-Jennings; rules-based auto-verification; analyzer/EHR interfaces; analytics | https://www.clinisys.com/us/en/products/clinisys-orchard-harvest/ | 2026-12-08 |
| Clinisys Harvest (PDF) | Order→accession→QC→auto/manual approval→result delivery; send-out; data mining | https://mms.mckesson.com/content/wp-content/uploads/2024/03/orchard%EF%BE%82%EF%BD%AE-software-harvest%E9%82%83-1.pdf | 2026-12-08 |
| Clinisys insight | Autoverification setup elements: linearity, criticals, deltas, QC, instrument flags, reflex, reference ranges | https://www.clinisys.com/int/en/insight/how-to-use-autoverification-in-the-laboratory-to-improve-efficiency/ | 2026-12-08 |
| Clinisys Orchard Enterprise | High-volume enterprise LIS; HL7; specialized micro/path workflows; KPI monitoring | https://www.clinisys.com/us/en/products/clinisys-orchard-enterprise/ | 2026-12-08 |

Egyptian / regional LIS feature claims: **RESEARCH_NEEDED** (no invented competitor features).

## Table-stakes mapping (initial)

| Capability | Class | Kiorly (from LAB_STATUS / engine docs) | Depth class | Gap |
|---|---|---|---|---|
| Order → accession → barcode → collection | TABLE_STAKES | BUILT (standalone LIS) | Existing (breadth claimed) | UX timing UNVERIFIED |
| Chain of custody / rejection / recollection | TABLE_STAKES | BUILT | Existing | Ops command UX depth TBD |
| Analyzer HL7/ASTM + worklist | TABLE_STAKES | Parsers + gateway agent FIXTURE/SIMULATED | Shallow vs real devices | No HARDWARE_VALIDATED model |
| Message-level duplicate detection | COMPETITIVE_PARITY | Result-level only (LAB_STATUS L-67) | Shallow | P0 |
| Unmatched specimen / code mapping queue | COMPETITIVE_PARITY | Partial | Shallow/Missing | P0 |
| Westgard QC + blocks | TABLE_STAKES | BUILT (`westgard` tests) | Existing | Levey-Jennings viz depth TBD |
| Autoverification (qualified) | TABLE_STAKES | Rules exist; professional gate open | Existing but gated | NH-LB-027 |
| Critical value escalation | TABLE_STAKES | BUILT | Existing | — |
| Corrected / revoked reports | TABLE_STAKES | Report verification v2 | Existing | Clinic event G-P0-01 |
| Ops TAT command center | DIFFERENTIATOR | Reports exist; dedicated real-time center TBD | Shallow? | P1 |
| Cost per test / reagent profitability | STRATEGIC_ADVANTAGE | Inventory FEFO; full unit economics TBD | Missing/Shallow | P1 |
| Device Integration Control Center | COMPETITIVE_PARITY | Device registry exists; control-center depth TBD | Shallow | P0 |
| Multi-site network / referral labs | COMPETITIVE_PARITY | Lab Network programme items | Partial | External + engineering |

## Release posture (interim)

- Standalone LIS functional breadth: **strong on paper / FIXTURE_TESTED** — do not score L5.
- Real-device interoperability: **NO-GO** until model-level evidence.
- Dedicated world-class Lab rows: **in progress** (source audit agent).
