# Six-vertical registration qualification (V4.2 Wave 1, item 6)

Updated 9 Dec 2026. Overall: **PARTIAL**. No new registration enforcement was built since Phase B.

| Vertical | Server enforcement | Status |
|---|---|---|
| Pharmacy | Dispensing guard for prescription, Rx-only and controlled items (`a21472e`, CI 48316093173). Other write paths not audited. | PARTIAL |
| Clinic / Nurse | Package 0.3.0 adopted; write paths not enforced or audited. | PARTIAL |
| Lab | Package pin only. | MISSING |
| Radiology | Web patient-match confirmation built by the Lab/Radiology session (`5b843e6`; CI 48376788548 success on `f7bf8594`, which includes it). `confirmPatientKey` server fix exists. Registration policy not enforced; `sex` required is not built and unclaimed. | PARTIAL |
| Dental | Package pin only. | MISSING |
| Surgical intake, linking, claiming | Not covered. | MISSING |

Write paths still to inventory and enforce per vertical: create, update, import, check-in, dispensing, order/exam, intake, linking, claiming.
Also outstanding from Wave 2: Health ID token journey and family delegation.
