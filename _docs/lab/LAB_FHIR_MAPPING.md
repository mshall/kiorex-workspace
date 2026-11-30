# Laboratory programme: FHIR R4 mapping summary

30 Nov 2026. **Mapping only. No FHIR server, no FHIR resource is produced by running code, and no conformance validator was run** (decision D-L09 default; backlog L-P1-13 not started). Grep of the code finds FHIR only in comments and an API summary string in `kiorex-platform/apps/api/src/diagnostics/{lab-orders.service.ts,diagnostics.controller.ts}`. What exists today is HL7 v2 result parsing (ORU^R01) and ASTM in `kiorly-lab/apps/api/src/modules/analyzers/parsers.ts`, and a LOINC field on catalogue items. Version recommended: R4 (Egypt and GCC interoperability), unconfirmed with any partner.

## 1. Electronic order to ServiceRequest (source: `kiorex-platform/Docs/DIAGNOSTICS_AND_WALLET.md`; snapshot in `clinics-management/Docs/LAB_ORDERS_CLINIC.md`)
| Our field | FHIR R4 | Note |
|---|---|---|
| `labOrderId` (`<id>:vN` for versions) | `ServiceRequest.identifier` | version N+1 `replaces` N |
| ISSUED / CANCELLED / SUPERSEDED | `status` active / revoked / revoked + `replaces` | |
| (constant) | `intent = order` | |
| priority ROUTINE/URGENT/STAT | `priority` routine/urgent/stat | |
| test code (+ LOINC when mapped) | `code` (coding) | free text tests are unmapped and flagged |
| patient claim | `subject` | no Kiorex identifier leaves to the Clinic |
| prescriber, licence | `requester` (licence as identifier) | `PLATFORM_ATTESTED`, not a legal signature |
| `issuedAt`, `validUntil` | `authoredOn`, `occurrenceDateTime` (upper bound) | validity from policy, 30 day fail-safe |
| clinical info | `note` | |
| specimen type | `specimen.type` | |
| fasting | `patientInstruction` | |

## 2. Results to Observation / DiagnosticReport (wallet record fields)
| Our field | FHIR R4 |
|---|---|
| analyte value, original unit | `Observation.valueQuantity` (value, unit) |
| UCUM unit (allow-list; unknown omitted) | `valueQuantity.system = http://unitsofmeasure.org`, `code` |
| original interval | `Observation.referenceRange` |
| method (instrument) | `Observation.method` |
| performing lab, branch | `Observation.performer` |
| collected / released | `effectiveDateTime`, `issued` |
| flags | `interpretation` (as the lab's own flag, not a clinical reading) |
| report version, `verifyRef` | `DiagnosticReport.identifier`, `result[]` |
| status VERIFIED / UNVERIFIED / WITHDRAWN | `final` / (not mapped: external uploads are not lab-issued) / `entered-in-error` |
| specimen, custody | `Specimen` (accession = global specimen id) |

## 3. Gaps and rules
- Not mapped: Task, Provenance, ImagingStudy, microbiology organism/antibiotic structure (generic OBX path does not interpret it), `DiagnosticReport` signature element (no legal signature exists).
- Unit comparison follows the wallet's unit families; trends need same method and same family, otherwise separate series.
- Needs before any claim: a reference validator run, a partner to test with, the founder's D-L09 answer, LOINC licence acceptance and data import.
- Do not describe the platform as "FHIR compliant" or "FHIR certified" anywhere.
