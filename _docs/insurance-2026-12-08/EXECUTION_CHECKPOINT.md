# Insurance programme — EXECUTION_CHECKPOINT

**Date:** 2026-12-08 (wave 2 close-out)  
**Programme folder:** `_docs/insurance-2026-12-08/`  
**Canonical engine:** E34 Insurance & Claims

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | DONE | This folder |
| 1 Shared foundation | DONE (FIXTURE_TESTED) | engines 0.17.0 adapter SDK / Curacel / RCM; `insurance-programme.test.ts` **8/8** |
| 2 Provider ops | DONE | Clinic CSV export + remittance CSV dry-run behind `clinic.payers_tpa`; engines vendored 0.17.0 on Clinic `main`/`kiorex` |
| 3 Six-vertical | DONE (IMPORT_PROVEN pin) | Pharmacy/Lab/Radiology/Dental vendored engines **0.17.0** (no flag ON) |
| 4 Kiorex patient | BUILT OFF / MERGED | `kiorex.patient_insurance` LAUNCH_LOCKED; platform PR **#16 MERGED** `44755dc3` + OpenAPI 2xx `546e4e71`; contracts **1.81.0** |
| 5 Partner readiness | PARTIAL | Curacel fixture + onboarding packs (unchanged external blockers) |
| 6 Financial/ops harden | BUILT OFF / MERGED | Ops Insurance Control Center behind `kiorex.insurance_control_center` OFF; PR **#16 MERGED** |
| 7 Qualification | PARTIAL | Unit FIXTURE_TESTED (engines 8/8, Clinic CSV 3/3, contracts insurance flags 2/2); full §60 E2E harness still OPEN |
| 8 External enablement | BLOCKED | Credentials, contracts, certification, counsel |

## Shipped this continuation

### Clinic (`clinics-management`)
- Vendor `@kiorex/engines` **0.17.0**
- `claims-file-exchange.ts` + API: `GET claims/batches/:id/export.csv`, `POST claims/remittances/preview-csv`
- Unit tests green; `[skip ci]` on `main` `4091382e` and `kiorex` `e52e24ec`

### Platform (`kiorex-platform` PR #16 `feat/insurance-programme-wave2`)
- Vendor engines **0.17.0**
- Additive migration `PatientInsuranceMembership` (last4 + hash only)
- Patient API + web page (flag OFF)
- Insurance Control Center API + ops page (flag OFF)
- Flags in platform catalogue + **contracts 1.81.0**

### Contracts (`kiorex-contracts` `591c1bb`)
- `kiorex.patient_insurance`, `kiorex.insurance_control_center` Launch-locked OFF

### Verticals
- Pharmacy `4f9d4f0`, Lab `91900f5`, Radiology `2fdca8f`, Dental `fa72440` — engines 0.17.0 pin

## Still EXTERNALLY_BLOCKED / OPEN
- Authenticated Curacel / Nextcare / MedNet / GlobeMed / UHIA
- Full 70-scenario cross-product E2E (§60)
- Platform PR #16 merged (follow-up OpenAPI 2xx on main); no flag enablement

## Non-negotiables
- No live claims; simulated ≠ approved; Clinic pushes use `[skip ci]` unless founder asks deploy
- Dr Ahmed / AWS data untouched
