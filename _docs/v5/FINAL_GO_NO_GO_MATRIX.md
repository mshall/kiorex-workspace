# V5 final GO/NO-GO matrix (first version, 12 Dec 2026)

Assembled by v5-experience. A row says NOT YET ASSESSED when no V5 sibling evidence exists for it; that is not a hidden GO. Rows carrying a status come from `_docs/qualification-2026-12-11/` and `qualification/programmes/gonogo.py` (earlier programme), which still stand because no deployed-behaviour evidence has been added since.

Meaning of CONDITIONAL GO: kx-test with synthetic data only, flags set only there, no real patient, provider, money, message or booking data. No row is an unconditional GO. No capability has release-qualified (L4) evidence.

| Decision (Part 281) | Status | Basis | Disabled or blocked |
|---|---|---|---|
| Test deployment | CONDITIONAL GO | Main CI green and kx-test deploys succeeded for all seven deployable repositories on 12 Dec 2026 (GitHub run status, brand lead and coordinator checks) | behaviour behind flags not exercised there |
| Restricted pilot | NO-GO | No organization recruited, no consent, no pilot environment decision (`PILOT_QUALIFICATION_AND_MEASUREMENT_PLAN.md`) | all |
| General commercial launch | NO-GO | Restricted pilot evidence comes first | all |
| Live payments | NO-GO | No PSP contract or credentials | all live payments |
| Live insurance | NO-GO | No payer contract or live integration evidence | all |
| Kiorly Clinic | NOT YET ASSESSED | awaiting v5-clinic-nurse | |
| Clinic Specialty Packs | NOT YET ASSESSED | awaiting v5-clinic-nurse; unreviewed clinical rules must stay OFF | |
| Kiorly Pharmacy / procurement / forecasting | NOT YET ASSESSED | awaiting v5-pharm-dental | |
| Kiorly Laboratory / analyzers / QMS | NOT YET ASSESSED | awaiting v5-lab-rad | no analyzer compatibility claimed without evidence |
| Kiorly Radiology / PACS / teleradiology | NOT YET ASSESSED | awaiting v5-lab-rad | no DICOM conformance claimed |
| Kiorly Dental / advanced workflows | NOT YET ASSESSED | awaiting v5-pharm-dental | |
| Kiorly Nurse / field / offline | NOT YET ASSESSED | awaiting v5-clinic-nurse | offline scope stays notes, vitals, signing |
| Surgical Care / hospital partners | CONDITIONAL GO (earlier programme) | surgical GO/NO-GO of 11 Dec; Surgeon Portal screens NO-GO | real bookings, fees, partners |
| Medical Travel / Medical Tourism marketplace | CONDITIONAL GO for agency software; NO-GO for international and concierge (earlier programme) | same file | licensing, counsel |
| Business Autopilot / Provider Success / ROI | NOT YET ASSESSED | awaiting v5-surg-travel-auto and v5-shared-services | ROI claims need verified baselines |
| Benchmark Intelligence | NO-GO | real cross-organization benchmarking needs privacy, competition and statistical gates (Part 158) | all real activation |
| Integration Hub / Quality and Compliance / Migration / Egyptian tax | NOT YET ASSESSED | awaiting v5-shared-services | no fiscal submissions |
| Financial Intelligence / Business Digital Twin | NOT YET ASSESSED | awaiting v5-shared-services | |
| Patient AI / Business AI | NOT YET ASSESSED | no V5 evaluation results yet | |
| Patient experience | PARTIAL, first-pass only | `PATIENT_EXPERIENCE_DEPTH_REPORT.md` | chronic care, preventive reminders, document extraction, wearables not built |
| Kiorly mobile / Kiorly for Business mobile | NOT YET ASSESSED | store builds and devices out of scope for this pass | |
