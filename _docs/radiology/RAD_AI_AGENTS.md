# Radiology AI agents: roadmap mapping (status: design only, nothing built, everything DISABLED)

Rules (enforced where noted): clinical AI default DISABLED (manifest validator, ADR-070); `radiology.ai` flag is launch-locked and needs gate evidence (tested); AI-assisted report text cannot be signed until the signing radiologist confirms review (tested); AI and service identities can never sign (tested); no autonomous diagnosis, signing or prescribing; every call goes through the existing per-product AI gateway (consent, quota, redaction, audit; KX-11); no patient data to a model without a recorded data-processing basis. Model names below are candidates for FD (budget and local-versus-cloud decision), not commitments.

| Agent | Kind | Phase | Candidate approach | Human control |
|---|---|---|---|---|
| Referral Validation Assistant | operational | 1 | rules plus small LLM to flag missing fields | suggestions only; verification stays cryptographic |
| Radiology Operations, Scheduling Optimization, Equipment Utilization, Workload Optimization | operational | 1 | rules and optimisation over aggregates, LLM for explanations | planner approves |
| Predictive Maintenance, Inventory Forecasting, Revenue Optimization | operational | 2 | statistics on aggregates | manager approves |
| Patient Preparation Assistant | patient-facing | 1 | templated instructions, LLM for plain language, clinician-approved templates | no clinical advice |
| Reporting Assistant, Structured Report Extraction, Report Translation, Previous Study Comparison (text) | clinical-adjacent | 1 | LLM over the radiologist's own text and prior reports | radiologist edits and signs; AI review confirmation required |
| Medical Dictation | clinical-adjacent | 1 | Arabic and English STT (provider decision) | radiologist reviews |
| Critical Findings Communication Assistant | clinical-adjacent | 1 | drafts the call script and tracks acknowledgements; never the only channel | escalation chain stays deterministic code |
| Patient-Friendly Report Explanation | patient-facing | 2 | LLM over released reports only | labelled as explanation, not diagnosis |
| Insurance Documentation Assistant | operational | 2 | after the insurance engine exists | staff approves |
| Image Quality Assistance, abnormality, fracture, nodule, mammography, measurement, segmentation, longitudinal comparison (pixels) | diagnostic imaging AI | 2, validated only | validated, regulator-cleared models only | **Disabled until validated, authorized and compliant; not built** |
