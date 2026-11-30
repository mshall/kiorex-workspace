# Patient Identity and Onboarding: audit and gap assessment (30 Nov 2026)

Status labels follow the master prompt: **Verified** (built and tested), **Incomplete**, **Not integrated**, **Missing**, **Refactor**, **External config**. Only what was read in code on 30 Nov 2026 is listed. Paths are relative to `kiorex-v2/`.

## 1. Constraint that shapes the design

KX-01/KX-08 bind every product to its own database, and products never import each other's source; they talk over signed REST plus outbox events through `@kiorex/contracts`. A single shared identity *service* with one patient table would break that rule and Mode A (each Kiorly vertical must work without Kiorex). So the engine is built the same way as `@kiorex/erx-core`:

- **`@kiorex/patient-identity`** (new repo `kiorex-patient-identity/`): pure TypeScript, no I/O, vendored as a tarball. Holds the rules every product must apply identically: normalisation, country adapters, matching, completeness, tokens, extraction, migration planning, minimal-PII events.
- **Each product keeps its own registry** (Clinic `Patient`, Pharmacy/Lab `PatientRef`, Radiology `patients`, Kiorex `PatientProfile`) and calls the engine. The Master Patient Index is per tenant (organisation); cross-organisation linking only happens through a patient-approved Kiorex Passport token, never by matching.

## 2. What exists today

| Capability | Where | Status | Note |
|---|---|---|---|
| Patient registry, MRN per tenant | Clinic `Patient` (`clinics-management/apps/api/prisma/schema.prisma`), unique (tenantId, mrn), (tenantId, nationalId) | Verified | MRN `MRN-<time36>-<rand>` |
| Registration wizard (web) | Clinic `apps/web/src/features/patients/patient-register-wizard.tsx` | Verified | Manual only; no OCR/voice |
| Provisional (quick-book) patient | Clinic `patients/provisional-patient.service.ts`, `profileComplete=false` | Verified | Blocks check-in until finished; no emergency variant |
| Phone duplicate review + safe merge | Clinic `patients/patient-360.service.ts`, `duplicate-patients-page.tsx`, `patient-merge-wizard.tsx`, `double-linked-patients.ts` | Incomplete | Clusters by phone only; no name/DOB/NID scoring, no explanation, no unmerge |
| Phone conflict lock on create | Clinic `patient-create-phone-lock.node.test.ts` | Verified | Concurrency guard exists |
| Family links | Clinic `PatientFamilyLink`; Kiorex `Dependant` (guardianSub, expiresAt) | Incomplete | No delegated scopes, no caregiver/collector roles, no permission expiry in Clinic |
| Bulk import CSV with dry run | Clinic `onboarding/imports/*` (market NID regex, in-file duplicates) | Incomplete | No column-mapping suggestion, no possible-match review, no rollback |
| Consents | Clinic `PatientDataProtectionConsent`, `PatientConsent`, `MessagingConsent`, `PatientRecordShareConsent`; Lab `PatientConsent`; Pharmacy booleans | Verified (Clinic) | Different shapes per product |
| National ID handling | Clinic stores **plaintext** `nationalId`; Pharmacy/Lab store hash + last4; Kiorex `nationalIdEnc` + hash | Refactor | Clinic needs blind index + masking |
| Egyptian NID validation | Clinic import uses a regex per market | Incomplete | No century/date/governorate/sex decoding anywhere |
| Arabic name normalisation, transliteration | none | Missing | |
| Kiorex booking intake | Clinic `marketplace/marketplace-patient-intake.service.ts` | **Refactor (safety)** | Reuses ANY patient with the same phone (line ~71). A child booked from a parent's phone lands on the parent's chart. |
| Pharmacy / Lab patient registry | `PatientRef` with merge (`mergedIntoId`) | Incomplete | Search by phone/name substring; no matcher |
| Radiology patient | `kiorly-radiology` `patients(patient_key, dob, phone_hash)` | Incomplete | Key-based; no matcher |
| Kiorex patient profile, dependants | `kiorex-platform` `PatientProfile`, `Dependant` | Incomplete | No Digital Health Passport token |
| Speech to text | Clinic `clinic-ai/scribe-stt.provider.ts` (stub, scribe only) | Not integrated | Not used for registration; no structured extraction |
| OCR (any document) | none | Missing | |
| QR self-registration, kiosk, WhatsApp onboarding links | none | Missing | Messaging engine exists (mock adapters) |
| Insurance card | none | Missing | |
| FHIR Patient / $match | Lab has read-only FHIR export; Radiology `packages/interop-fhir` | Not integrated | Not for identity |
| Identity events | none of PatientRegistration*/PatientIdentity* in contracts | Missing | |
| Onboarding analytics | none | Missing | |
| Offline drafts | Kiorly staff app has none for registration | Missing | |

## 3. Plan of record (what this programme builds, in order)

1. `@kiorex/patient-identity` 0.1.0: normalisation, EG adapter (NID decode, mobile, governorates, passport), SA/AE scaffolds, explainable matcher with hard rule "never VERIFIED on name/DOB/phone alone", FHIR mapping, blind index and masking, completeness levels per vertical and workflow, deterministic speech/OCR/insurance text extraction (no model, no invented values), `kxhp1` passport and `kxrg1` registration tokens (signed, scoped, short-lived, replay-protected), migration mapping and dry-run planner, minimal-PII event builders with `assertNoPii`, relationships and delegated scopes. Synthetic benchmark with ground truth.
2. Clinic (first consumer, `kiorex` branch then `main`): fix the Kiorex intake phone-only reuse; identity match endpoint; NID decode on registration; draft-from-voice-text and draft-from-ID-OCR-text endpoints that never commit without staff confirmation; registration QR (branch permanent + session) with public form, rate limits and reception review; Passport token redeem.
3. Pharmacy, Lab, Radiology: same matcher for `PatientRef` search and intake.
4. Kiorex platform: issue `kxhp1` passport tokens for the patient or a dependant; redeem route for connected providers.
5. Contracts: identity event schemas (minor version, additive).

## 4. Activation requirements that cannot be closed by engineering

- OCR engine choice and hosting (PaddleOCR vs Tesseract) needs a benchmark on **synthetic** Egyptian ID images; no real ID images may be used. Until then the OCR step accepts text lines from any adapter and the extraction plus validation is real.
- Egyptian Arabic speech model (Whisper variant) hosting on Huawei Cloud Egypt; until then the transcript step is the existing stub, the extraction is real.
- Government identity verification: none assumed. Format validation is labelled as such everywhere.
- Insurance eligibility: adapter interface only; no insurer has an agreement.
- WhatsApp/SMS: mock adapters per founder rule (19 Nov 2026).
- Counsel: PDPL (Law 151/2020) review of NID processing, health data, cross-border hosting, retention of ID images (default: not retained), patient notices. Not claimed compliant.
