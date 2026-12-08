# Insurance programme — EXECUTION_CHECKPOINT

**Date:** 2026-12-08 (wave 2 continuation)  
**Programme folder:** `_docs/insurance-2026-12-08/`  
**Canonical engine:** E34 Insurance & Claims

## Wave status

| Wave | Status | Evidence |
|------|--------|----------|
| 0 Discovery | DONE | This folder |
| 1 Shared foundation | DONE (FIXTURE_TESTED) | engines 0.17.0 adapter SDK / Curacel / RCM; `insurance-programme.test.ts` 7/7 |
| 2 Provider ops | DONE (PARTIAL product UI) | Clinic CSV export + remittance CSV dry-run behind `clinic.payers_tpa`; engines vendored 0.17.0 |
| 3 Six-vertical | PARTIAL / IMPORT_PROVEN | Readiness docs; no vertical rewrites this wave |
| 4 Kiorex patient | BUILT OFF | `kiorex.patient_insurance` LAUNCH_LOCKED; `/me/insurance/*` + `/account/insurance` page |
| 5 Partner readiness | PARTIAL | Curacel fixture + onboarding packs (unchanged external blockers) |
| 6 Financial/ops harden | BUILT OFF | Ops Insurance Control Center `/insurance-control` + `/admin/insurance-control/*` behind `kiorex.insurance_control_center` |
| 7 Qualification | PARTIAL | Unit FIXTURE_TESTED; full §60 E2E harness still OPEN |
| 8 External enablement | BLOCKED | Credentials, contracts, certification, counsel |

## Shipped this continuation

### Clinic (`clinics-management`)
- Vendor `@kiorex/engines` **0.17.0**
- `claims-file-exchange.ts` + API: `GET claims/batches/:id/export.csv`, `POST claims/remittances/preview-csv`
- Unit tests green (api unit suite)

### Platform (`kiorex-platform` branch `feat/insurance-programme-wave2`)
- Vendor engines **0.17.0**
- Additive migration `PatientInsuranceMembership` (last4 + hash only)
- Patient API + web page (flag OFF)
- Insurance Control Center API + ops page (flag OFF)
- Flags in platform catalogue (TODO contracts bump)

## Still EXTERNALLY_BLOCKED / OPEN
- Authenticated Curacel / Nextcare / MedNet / GlobeMed / UHIA
- Contracts catalogue bump for new flags
- Full 70-scenario cross-product E2E
- Vendor 0.17.0 into Pharmacy/Lab/Radiology/Dental (optional; IMPORT_PROVEN already)

## Non-negotiables
- No live claims; simulated ≠ approved; Clinic pushes use `[skip ci]` unless founder asks deploy
- Dr Ahmed / AWS data untouched
