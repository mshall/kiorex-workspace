# Six-Vertical Insurance Readiness

| Vertical | Manual | Eligibility/Preauth/Claims (shared core) | Specialty depth | Decision |
|----------|--------|------------------------------------------|-----------------|----------|
| Clinic | L3 | L3 (flags; CM06 OFF) | Encounter claims, denials | CONDITIONAL GO |
| Dental | L2–L3 | L3 fixture modules | Treatment-plan auth incomplete | CONDITIONAL GO fixture |
| Pharmacy | L2–L3 | L3 modules | Formulary/PBM EXTERNALLY_BLOCKED | CONDITIONAL GO fixture |
| Laboratory | L2–L3 | L3 modules | Panel/referral rules partial | CONDITIONAL GO fixture |
| Radiology | L2–L3 | L3 modules | Modality preauth partial | CONDITIONAL GO fixture |
| Nurse/Home | L2–L3 (Clinic edition) | L3 WC insurance | Session utilization partial | CONDITIONAL GO fixture |

Standalone operation preserved: products do not require Kiorex marketplace for local insurance recording.
