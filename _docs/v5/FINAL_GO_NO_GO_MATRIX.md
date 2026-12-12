# V5 final GO/NO-GO matrix (second version, 12 Dec 2026)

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
| Provider Success / ROI | NOT YET ASSESSED | shared-services PR not merged when this was written | ROI claims need verified baselines |
| Benchmark Intelligence | NO-GO | real cross-organization benchmarking needs privacy, competition and statistical gates (Part 158) | all real activation |
| Integration Hub / Quality and Compliance / Migration / Egyptian tax | NOT YET ASSESSED | awaiting v5-shared-services | no fiscal submissions |
| Financial Intelligence / Business Digital Twin | NOT YET ASSESSED | awaiting v5-shared-services | |
| Patient AI / Business AI | NOT YET ASSESSED | no V5 evaluation results yet | |
| Patient experience | PARTIAL, first-pass only | `PATIENT_EXPERIENCE_DEPTH_REPORT.md` | chronic care, preventive reminders, document extraction, wearables not built |
| Kiorly mobile / Kiorly for Business mobile | NOT YET ASSESSED | store builds and devices out of scope for this pass | |
