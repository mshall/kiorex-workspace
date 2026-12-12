# Kiorly Radiology: V5 Part 7 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-radiology` at `a5cf010` (origin/main when inspected). **Source-sampled classification; the suites were not run end to end in this pass** (the local dependency tree was older than the repo's contracts pin, so one pin test failed locally for that reason alone). The repo's own module registry (`packages/radiology-domain/src/engine-modules.ts`) lags the code: it still lists DICOM and equipment as PLANNED while `pacs-integration.ts` and `equipment.ts` exist. This table follows the code.

| V5 § | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| 59 | Workflow depth, referral to release | IMPLEMENTED_UNVERIFIED | `referrer.ts`, `ris.ts`, `screening.ts`, `holds.ts`, five state machines in `radiology-domain`, `reporting.ts` | End-to-end journey not re-run here |
| 60 | Imaging interoperability | PARTIAL | `pacs-integration.ts` (connections, studies, DICOMweb proxy, viewer launch, attach report), `packages/interop-fhir`, `edge-gateway` | **No DICOM conformance and no real PACS or modality tested**; flags `radiology.provider_pacs`, `radiology.edge_gateway` launch-locked |
| 61 | Study identity reconciliation | IMPLEMENTED_UNVERIFIED | `pacs-integration.ts` held and unmatched studies, `studyCandidates`, `studyLink`, `rejectStudy`; `study-reconciliation.e2e`, `reconciliation.e2e` | Name or phone alone must not link: not re-tested here |
| 62 | Structured reporting | IMPLEMENTED_UNVERIFIED | `structured.ts`, `reporting.ts` (versions, signing, addenda), `forms.ts`, `protocols.ts` | Dictation and AI are flag-gated and unreviewed |
| 63 | Prior study access | IMPLEMENTED_UNVERIFIED | `priors.ts`, `outside-import.ts` | Consent boundary for unrelated records not re-checked |
| 64 | Critical findings | IMPLEMENTED_UNVERIFIED | `critical_findings` with `acknowledged` (Command Center counts unacknowledged) | Escalation path timing not verified |
| 65 | Modality utilisation | IMPLEMENTED_UNVERIFIED | `equipment.ts` utilisation, `finance-intelligence.ts` `equipment.utilisation` (booked over available minutes, labelled ESTIMATED) | Denominator is stated in the metric; clinical-safety caveat (100 percent is not desirable) not shown |
| 66 | Equipment downtime | IMPLEMENTED_UNVERIFIED | `equipment.ts` downtime minutes and `downtimeCost` | Cost is an estimate and must stay labelled so |
| 67 | Radiologist workload | PARTIAL | `credentials.ts` register decides who may sign; `radiologist-worklist` module was PLANNED | **BUILT this pass:** `reading-assignment.ts` rules (eligibility first, then queue length, proposal only). No queue, no route, no screen |
| 68 | Referring doctor portal | IMPLEMENTED_UNVERIFIED | `referrer.ts` | Per-referrer access limits not re-tested |
| 69 | Teleradiology | MISSING | Registry says PLANNED; flag `radiology.teleradiology` launch-locked and off | Stays off: needs legal and clinical authorisation |
| 70 | Imaging AI gateway | MISSING | Flag `radiology.ai` only | P2; stays off |
| 71 | Equipment profitability and twin | PARTIAL | Margin after consumables, labelled "Not profit" in `finance-intelligence.ts` | Reading fees, staff, equipment cost not recorded; no scenario simulation |
| 12-13 | Radiology playbooks | PARTIAL | 3 files mention playbooks; shared FI action centre | No radiology playbook registered (delayed report, downtime, unmatched study). Not started |

## Counts
VERIFIED_COMPLETE 0 · IMPLEMENTED_UNVERIFIED 8 · PARTIAL 4 · MISSING 2 · BUILT this pass: reading-assignment rules.

## Built this pass
`mshall/kiorly-radiology` PR 19: `packages/radiology-domain/src/reading-assignment.ts`. The report-signing right, modality qualification, required specialty and availability are hard constraints; queue length only orders the eligible; ties break by id; the answer is a proposal that needs a person, and with nobody eligible the exam stays unassigned. 6 unit tests. The registry entry moved from PLANNED to PARTIAL with the honest description.

## Not done and why
- No DICOM or PACS conformance claim; nothing connected to a real device.
- Teleradiology and imaging AI stay off.
- No route or screen uses the new rules yet.
- Radiology playbooks and the equipment scenario simulation were not started.
