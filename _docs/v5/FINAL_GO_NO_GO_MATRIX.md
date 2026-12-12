# V5 final GO/NO-GO matrix (third version, 12 Dec 2026)

Assembled by v5-experience. A row says NOT YET ASSESSED when no V5 sibling evidence exists for it; that is not a hidden GO. Rows carrying a status come from `_docs/qualification-2026-12-11/` and `qualification/programmes/gonogo.py` (earlier programme), which still stand because no deployed-behaviour evidence has been added since.

Meaning of CONDITIONAL GO: kx-test with synthetic data only, flags set only there, no real patient, provider, money, message or booking data. No row is an unconditional GO. No capability has release-qualified (L4) evidence.

| Decision (Part 281) | Status | Basis | Disabled or blocked |
|---|---|---|---|
| Test deployment | CONDITIONAL GO | Main CI green and kx-test deploys succeeded for all seven deployable repositories on 12 Dec 2026 (GitHub run status, brand lead and coordinator checks) | behaviour behind flags not exercised there |
| Restricted pilot | NO-GO | No organization recruited, no consent, no pilot environment decision (`PILOT_QUALIFICATION_AND_MEASUREMENT_PLAN.md`) | all |
| General commercial launch | NO-GO | Restricted pilot evidence comes first | all |
| Live payments | NO-GO | No PSP contract or credentials | all live payments |
| Live insurance | NO-GO | No payer contract or live integration evidence | all |
| Kiorly Clinic | CONDITIONAL GO (kx-test, synthetic data only) | Wave 0 report: 12 requirement rows, 0 verified complete, 3 implemented-unverified, 7 partial, 2 missing; source-sampled, not an audit | real clinical use; live pilot untouched |
| Clinic Specialty Packs | NO-GO beyond reviewed templates | 11 launch specialties have reviewed form templates; no governed versioned framework, no growth charts or body mapping, diabetes and endocrinology missing | any unreviewed clinical rule stays OFF |
| Kiorly Pharmacy / procurement / forecasting | CONDITIONAL GO (kx-test, synthetic) for the core; NO-GO for forecasting | 17 rows: 0 verified complete, 8 implemented-unverified, 8 partial, 1 missing | real dispensing, real supplier orders |
| Kiorly Laboratory / analyzers / QMS | CONDITIONAL GO (kx-test, synthetic) | 14 rows: 0 verified complete, 7 implemented-unverified, 7 partial | no analyzer compatibility claimed; autoverification OFF |
| Kiorly Radiology / PACS / teleradiology | CONDITIONAL GO (kx-test, synthetic); NO-GO teleradiology and imaging AI | 14 rows: 0 verified complete, 8 implemented-unverified, 4 partial, 2 missing | no DICOM conformance claimed |
| Kiorly Dental / advanced workflows | CONDITIONAL GO (kx-test, synthetic) | 12 rows: 0 verified complete, 6 implemented-unverified, 4 partial, 1 missing, 1 not applicable; odontogram symbols need clinical review | real treatment records |
| Kiorly Nurse / field / offline | NO-GO for field use; CONDITIONAL GO for office scheduling on kx-test | 11 rows: 0 verified complete, 2 implemented-unverified, 6 partial, 1 scaffold only, 2 missing | offline scope stays notes, vitals, signing |
| Surgical Care / hospital partners | CONDITIONAL GO (kx-test, synthetic) | V5 report: 10 rows, 0 verified complete, 4 implemented-unverified, 4 partial, 2 missing; Surgeon Portal screens NO-GO; fee split, implant traceability and outcome registry not built | real bookings, fees, partners |
| Medical Travel / Medical Tourism marketplace | CONDITIONAL GO for agency software; NO-GO for international and concierge (earlier programme) | same file | licensing, counsel |
| Business Autopilot | NO-GO for customer use; framework only | engine and 9 tests exist; registry lists 66 planned playbooks, 11 with an existing detector, 0 registered, 0 execution adapters | any automated action beyond recommend |
| Provider Success / ROI | NO-GO for customer use | `fi-roi` and `customer-health` engines FIXTURE_TESTED (7 and 5 tests, synthetic), not wired to any product or screen; no real baselines | any ROI claim to a customer |
| Benchmark Intelligence | NO-GO | engine exists gated OFF, FIXTURE_TESTED (6 tests); real cross-organization benchmarking needs privacy, competition and statistical gates (Part 158) | all real activation |
| Integration Hub | NO-GO for live integrations | engine FIXTURE_TESTED (4 tests); adapter registry lists every adapter as DISCOVERED; device compatibility matrix all UNVERIFIED | any live connection or compatibility claim |
| Quality and Compliance (CAPA) | CONDITIONAL GO (kx-test, synthetic) | `quality-capa` FIXTURE_TESTED (6 tests), not wired to a product | real quality records |
| Migration and onboarding import | CONDITIONAL GO (kx-test, synthetic) | `migration-import` FIXTURE_TESTED (4 tests), not wired | real customer data import |
| Egyptian tax / ETA e-invoicing | NO-GO | status DISCOVERED only; phase dates unconfirmed; ADR-011 stands (providers file their own taxes) | any fiscal submission |
| Financial Intelligence / Business Digital Twin | CONDITIONAL GO (kx-test, synthetic) | `fi-twin-multi` FIXTURE_TESTED (6 tests); deeper cash-flow, supplier and branch metrics not started | real financial decisions |
| Patient AI / Business AI | NO-GO for any unapproved clinical AI | `ai-eval` harness FIXTURE_TESTED (5 tests); no model evaluation results; shared harness `qualification/v5/eval.mjs` available | any model-driven output to real users |
| Patient experience | PARTIAL, first-pass only | `PATIENT_EXPERIENCE_DEPTH_REPORT.md` | chronic care, preventive reminders, document extraction, wearables not built |
| Kiorly mobile / Kiorly for Business mobile | NOT YET ASSESSED | store builds and devices out of scope for this pass | |
