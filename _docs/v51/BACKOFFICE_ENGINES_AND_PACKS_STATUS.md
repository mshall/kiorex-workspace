# V5.1 back-office engines and automation packs: status (Parts 13, 16, 20, 30, 35, 22-29)

Dated 12 Dec 2026. Evidence label for the new engines: **BUILT + FIXTURE_TESTED** (`platform/test/v51-backoffice.test.ts`, 14 tests, all passing). Nothing is DEPLOYED, wired to a product screen, or switched on. No provider is called, no money moves, no tax authority is contacted.

## New pure engines (additive, no new logical engine id, no ledger, no second action state machine)
| Engine (`@kiorex/engines` namespace) | V5.1 part | What it decides | Hard rules proved by tests |
|---|---|---|---|
| `procurementAuto` | 13, §69-74 | reorder quantity, supplier choice, order authority (DRAFT / NEEDS_APPROVAL / AUTO_SUBMIT / BLOCKED), three-way match with partial delivery, credit notes, duplicate invoice | automatic submission only when every §72 condition holds; unapproved, expired, foreign-currency suppliers never chosen; budget or open-order duplicate blocks; a match is never "payable" |
| `workforcePlan` | 16, §92-98 | eligible candidates, replacement, coverage gaps, draft payroll | qualification and currently valid credential are hard exclusions; no safe replacement escalates; payroll is DRAFT, executes no payment, files no payroll tax; overtime beyond the approved shift is flagged, not silently paid |
| `automationValue` | 35, §171-177 | straight-through rate, capacity released, value report | failures stay in the denominator; no baseline means no claim; capacity is never cash or headcount; overlapping benefits count once |
| `qualityMonitor` | 20, §115-119 | rule checks to findings to CAPA candidates | missing or stale evidence is never compliance; a pass says it is not proof; critical findings are never merged away |
| `internalOps` | 30, §145-152 | entitlement, overage, revenue classification, support-access guard, onboarding next step | billing never removes record access or the customer's own export; chargeable features need customer authorisation; GMV is never Kiorly revenue; support access needs purpose, a different approver and an unexpired window; licence verification is never automatic |

Existing engines reused, not duplicated: `procurement` (approval tiers), `credentialExpiry` (validity), `qualityCapa` (CAPA lifecycle), `fiRoi` (verified money and dedupe), `customerHealth`, `migrationImport`, `autopilot` (execution).

## Automation packs: honest status per product (Parts 22-29)
Sources are the V5.0 vertical reports in `_docs/v5/` and the sibling V5 sessions. This pass built shared decision engines; **no pack is wired, flagged on, or measured.**

| Pack | Existing foundation (V5.0) | Added by V5.1 back-office | Still open |
|---|---|---|---|
| Clinic | pre-arrival, waiting-room lanes behind OFF flags | workforce eligibility, internal-ops entitlement | AI scribe, waitlist recovery wiring, invoice automation wiring |
| Pharmacy | profit core (PR 18) | reorder, supplier choice, order authority, three-way match | wiring to inventory service, supplier adapters (none qualified), recall feed |
| Laboratory | Control Tower (lab PR 15), QC | quality-monitor rules for calibration/QC evidence | analyzer auto-ingest qualification, autoverification governance |
| Radiology | reading-assignment rules (rad PR 19) | quality-monitor, workforce eligibility for radiologist assignment | DICOM worklist, report-signing workflow wiring |
| Dental | chair utilisation (PR 21) | quality-monitor for sterilisation evidence, procurement for materials | treatment-plan follow-up wiring |
| Nurse | replacement ranking (clinic PR 133) | workforce plan (credentials, replacement, payroll draft) | route optimiser, visit verification, dispatch |
| Surgical | orchestration engines | none new | Autopilot adapters in the surgical session |
| Medical Travel | multicurrency rules (marketplace PR 84) | procurement three-way match for supplier invoices | itinerary and disruption automation in the surgical/travel session |

## What cannot be claimed
- Straight-through rates, hours released and savings: **NOT MEASURED** (no pilot baselines exist). See `AUTOMATION_ROI_METHODOLOGY.md` and `AUTOMATION_VALUE_MEASUREMENT_RESULTS.json`.
- Supplier, insurer, voice and communication integrations stay below SANDBOX_QUALIFIED; nothing is called live.
- Payroll draft is not payroll. Procurement AUTO_SUBMIT has no supplier adapter behind it, so in practice every order is a draft today.

## Next (not done in this pass)
1. Wire `procurementAuto` into Pharmacy inventory and Dental materials; wire `workforcePlan` into Nurse assignment and Radiology reading assignment (needs service methods, flags, OpenAPI regeneration, DB tests per product repo).
2. Register the five engines' actions in the Autopilot playbook registry (owned by the runtime session).
3. Produce measured values only from approved pilot baselines.
