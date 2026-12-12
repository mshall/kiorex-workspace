# Kiorly Laboratory: V5 Part 6 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-lab` at `4f1a730` (origin/main when inspected). **This is a source-sampled classification, not a re-run of the test suites.** "Tests exist" means the repo's own `Docs/FEATURE_MATRIX.md` names them and the files are present; this pass did not execute the database-backed suites. Nothing here is VERIFIED_COMPLETE, because that needs an independent run.

| V5 § | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| 44 | End-to-end workflow, order to follow-up | IMPLEMENTED_UNVERIFIED | `orders`, `reception`, `specimens`, `analysis-qc`, `release`, `critical`; `golden-flow` e2e | Silent advance of invalid specimens not re-tested here |
| 45 | Sample chain of custody | IMPLEMENTED_UNVERIFIED | `specimens` (CustodyEvent, global specimen id, exception path), `preanalytics` (aliquot, storage, manifests) | Immutability of custody history relies on DB triggers; not re-checked |
| 46 | Universal Analyzer Gateway | PARTIAL | `apps/gateway` (ASTM, MLLP/HL7, POCT1-A, host query; serial, TCP, folder adapters), `analyzers` (dedupe, quarantine, device registry with honest validation status) | **No real device was ever connected** (`Docs/FEATURE_MATRIX.md`). Every adapter is fixture or simulator tested. No compatibility is claimed |
| 47 | Quality management system | IMPLEMENTED_UNVERIFIED | `analysis-qc/westgard.ts`, `quality` (lots, calibration, EQA, maintenance, NCR/CAPA, documents), `quality-ext` (audits, competency) | Staff competency and accreditation evidence are API only |
| 48 | Result validation | IMPLEMENTED_UNVERIFIED | Reference intervals by age, sex, condition; delta checks; amendments with versions; ENTERED_IN_ERROR; analytical range | Auto-verification rules exist (`AutoVerificationRule`); **no clinical review of any rule is on file, so none should be switched on** |
| 49 | Critical result escalation | IMPLEMENTED_UNVERIFIED | `critical` (ack deadline, escalation, on-call, manual escalation, outage record, failed delivery) | Delivery is not acknowledgement: kept separate in the schema |
| 50 | Turnaround time intelligence | PARTIAL | `analytics` TAT by section and breaches, `SlaAlert`, `observability` release TAT | **BUILT this pass:** rule-based at-risk and breached view (Control Tower). No prediction exists, and none should be claimed |
| 51 | Reagent and consumable management | IMPLEMENTED_UNVERIFIED | `inventory` (lots, expiry, FEFO, per-test consumption, POs, counts, opened stability, recall) | Waste and repeat-test consumption not separated from expected consumption |
| 52 | Cost per test | PARTIAL | `inventory.costPerTest` (theoretical and actual) | Labour, equipment allocation, QC and calibration allocation are not in the figure, so it is not full cost. Must be labelled partial |
| 53 | Reference laboratory management | PARTIAL | `lab-network` (partners, referral, return, B2B invoice, settlement, dispute), send-out costs | API only; no screen verified for every step |
| 54 | Analyzer optimization | PARTIAL | None before this pass | **BUILT this pass:** approval-only rebalancing suggestions with eligibility as a hard constraint. Load is results entered in a window, not queue length |
| 55 | Home collection and networks | IMPLEMENTED_UNVERIFIED | `reception` home collection and slots, `NURSE_VISIT` | Collector routing and temperature chain not found |
| 56 | Laboratory Control Tower | PARTIAL | None before this pass | **BUILT this pass:** `GET /control-tower`, read-only (see below). No screen yet |
| 12-13 | Lab playbooks and ROI | PARTIAL | Shared FI action centre in `business/fi.*` (revenue leakage detectors, one action through its whole life) | No lab-specific playbook (sample delay, analyzer link failure, reagent shortage) is registered. Not started |

## Counts
VERIFIED_COMPLETE 0 · IMPLEMENTED_UNVERIFIED 7 · PARTIAL 7 · BUILT this pass: Control Tower and analyzer suggestions (unit-tested rules, service untested against a database).

## Built this pass
`mshall/kiorly-lab` PR 15: `GET /control-tower` (`analytics.read`). Specimens and order items by status; each open test as ON_TRACK, AT_RISK (80 percent of its own target elapsed), BREACHED or NO_TARGET (never counted as on track); unacknowledged critical alerts and those past deadline; analyzer availability (inactive or open QC block) and rebalancing proposals. No tables, no writes. **8 unit tests on the pure rules. The database service has no e2e test and there is no screen.** The scan is capped at 2000 open items and reports `truncated`.

## Not done and why
- No analyzer was connected; no conformance is claimed for any device or protocol.
- No auto-verification or critical rule was enabled or reviewed.
- No lab playbook, no TAT delay prediction, no analyzer queue length (the schema does not link an open item to an instrument before a result exists).
- Cost per test was not extended: labour and equipment allocation need an approved accounting method.
- The intermittent `comms-hub.e2e` failure seen on 12 Dec was a re-run that passed. Its root cause has **not** been found or fixed.
