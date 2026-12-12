# FHIR for e-Prescription (WP8, matrix FH-01, spec section 30)

Status 12 Dec 2026. Labels: BUILT, FIXTURE_TESTED, OFF, UNVERIFIED, NEEDS_HUMAN.

## Declared version

**FHIR R4 (4.0.1) is the only supported version.** No STU3, R4B or R5 input or output. The Clinic export mapper (`apps/api/src/fhir/fhir-r4.mapper.ts`) is already R4 and uses the namespace base `https://kiorly.com/fhir`; this module reuses that base and its conventions (relative `Type/id` references, text plus Kiorly-local code when no licensed code is held, no national id in the export). A change of version is a new major of the Kiorly profiles and needs a new ADR.

## What is built (BUILT, FIXTURE_TESTED; pure library, no flag, nothing wired)

Files in `platform/engines/`:

| File | Purpose |
|---|---|
| `fhir-erx-types.ts` | version constant, structural copy of `rx.v2` (kiorly-erx-core 0.5.0), resource list, issue types |
| `fhir-erx-terminology.ts` | code system URIs, licensing flags, shape checks, UCUM unit table, caller-supplied mapping tables |
| `fhir-erx-extensions.ts` | versioned Kiorly extensions and profile canonicals, country extension, external identifier mapping |
| `fhir-erx-mappers.ts` | pure mappers for the 17 resources |
| `fhir-erx-validate.ts` | structural validator, profile hooks, bundle validator |
| `fhir-erx-bundle.ts` | builds a deterministic `collection` or `transaction` bundle and validates it before returning |

Tests: `platform/test/fhir-erx-mappers.test.ts`, `fhir-erx-validate.test.ts` (34 tests, synthetic fixtures in `fhir-erx-fixtures.ts`).

### Resources mapped from rx.v2 and neutral event inputs
Patient, Practitioner, PractitionerRole, Organization, AllergyIntolerance, Medication and MedicationRequest (one per line), and from small input records Encounter, MedicationDispense, MedicationStatement, DetectedIssue, DocumentReference, Provenance, AuditEvent, Consent, Task, Communication.

### Rules the mappers enforce (fail closed)
- Status: only ISSUED, DISPENSING_IN_PROGRESS and PARTIALLY_DISPENSED become `active`. SIGNED but not issued is `draft`. REVOKED and REJECTED map to `cancelled`, EXPIRED and SUPERSEDED to `stopped` (with a `statusReason`). An unknown status is `unknown`, never `active`.
- A CONTROLLED line is refused (same stance as `validateRxV2`). An unknown controlled class is refused.
- Substitution: only GENERIC_PERMITTED exports `allowedBoolean: true`; DOCTOR_APPROVAL_REQUIRED and NOT_PERMITTED both export `false`. A dispense that substitutes against a prescription that does not permit it is refused.
- Data minimisation: legal identifiers only for audience `prescriber` with `includeLegalIds`; indication only when the doctor allowed disclosure to pharmacists (or audience `prescriber`).
- `DetectedIssue`: a check that could not be completed (`UNKNOWN`) is `preliminary` with no severity and a text saying so. It never reads as clear. An override needs a reason and a named practitioner, and carries its evidence reference.
- Provenance for AI-drafted lines: the AI agent is only the `enterer` of the draft (with a Kiorly `ai-drafter` role and an AI extension). A named human `author` is required; AI as author, verifier, attester or performer is refused by the mapper and flagged by the validator. A bundle with an AI-drafted order that is not a draft, and no human-authored Provenance, fails validation.
- `MedicationRequest.requester` must be a Practitioner.
- The SHA-256 of the rendered document (the value the signature binds) travels as an identifier and an extension, never in `Attachment.hash` (a SHA-1 in R4); the validator flags a SHA-256 there.

### Validator
Structural checks with every issue reported with a path (severity, code, path, message): resource type, id format, required elements, value sets for status/intent/severity, reference format and allowed target types, FHIR date and dateTime formats, code shape for ATC/ICD-10/SNOMED CT/UCUM, extension namespace and country-extension major version, medication[x] choice, dispense and DetectedIssue rules above. Bundle checks: type, duplicate ids, references that do not resolve (with an allow-list for references into another system, for example the dispensing pharmacy), transaction request elements.

**It is not the HL7 validator.** It loads no StructureDefinitions and no terminology. Passing means "structurally sane for e-Rx exchange", never "conformant to a national profile".

### Profile validation hooks
`ProfileRegistry.register(profileUrl, hook)`. Kiorly profiles (`kiorly-erx-medicationrequest|1.0.0` and others) have built-in hooks. A resource that claims a profile with no registered hook gets a `PROFILE_NOT_CHECKED` warning (an error with `strictProfiles`), so a claim is never silently accepted. A deployer can register hooks for an official Implementation Guide once one exists.

### Kiorly country extensions (versioned)
`kiorly-country-context` carries `version` (1.0.0), ISO country code, optional jurisdiction text, rx schema and version. Profile canonicals carry `|1.0.0`. Minor versions add fields; a new major is refused by this build (`EXTENSION_VERSION_UNSUPPORTED`). Carrying a country code implies nothing about that country's rules.

### External identifier mapping
`mapIdentifier` maps an external identifier type to a system URI from a deployer-supplied registry; without one it uses the Kiorly namespace `/identifier/<type>` (a local system, not an authority's). Kiorly invents no government identifier system.

### Terminology
ATC, UCUM, ICD-10/11 and SNOMED CT appear as **opaque system URI plus code**. No concept list, ATC index, ICD table or SNOMED content is committed. Deployers pass `TerminologyTables` loaded from a licensed source; rows that fail the shape check are dropped and reported. UCUM unit table covers mg, g, ug, mL, L, [IU] and count annotations (tablet, capsule and so on) only. `codedShare` reports how much of a prescription is externally coded and carries `marketCoverageClaimed: false`. **Nothing here claims coverage of the Egyptian market or any national drug list.**

Licensing flags: ATC, ICD, SNOMED CT are `LICENSED_NEEDS_AGREEMENT` (dependency register X-16, founder). UCUM is open. Do not add content for those systems to this repository (public).

## Not done and open

| Item | Label | Note |
|---|---|---|
| Clinic hook | NEEDS follow-up | the Clinic `fhir` module is not touched in this wave. Needed: a Clinic function that builds the `RxV2` view (`projectRx` plus facility and prescriber) and calls a copy or the published form of `buildErxBundle`, behind a flag (suggest `ERX_FHIR_EXPORT`, default OFF), plus a route-policy entry and a `$validate`-style endpoint returning the validator report. The engines live in the workspace, so Clinic needs them through `@kiorex/engines` (legacy package name, migration debt) or a published package. |
| rx.v2 dependency | UNVERIFIED | types are a structural copy of kiorly-erx-core 0.5.0 (PR kiorly-erx-core#1 not necessarily merged). Replace with an import when it is a workspace dependency; the structural test pins the fields read. |
| Official HL7 validator / IG | NEEDS_HUMAN | not run (Java tool and licensed IG packages are not in the repo). Add to CI when decided. |
| Terminology licences | NEEDS_HUMAN | X-16. |
| Status mapping for dispensing detail | UNVERIFIED | per-line dispensing state is not in the 15-state aggregate; MedicationRequest status uses the aggregate for every line. WP5 supplies per-line state if needed. |
| Legal | UNVERIFIED | nothing here states that an exported resource is legally valid or accepted by any authority. |
