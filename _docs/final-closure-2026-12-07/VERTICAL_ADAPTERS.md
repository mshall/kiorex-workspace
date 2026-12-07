# Vertical marketplace acquisition adapters (ADR-110)

**Date:** 2026-12-07  
**Programme:** Final Closure  
**Push/deploy:** registration wiring + dark AA contrast fixes in flight; flags stay **OFF**

Evaluate-only scaffolds for consent-based Kiorex marketplace invitation eligibility after local registration. Flags stay **launch-locked OFF**. **Never send** WhatsApp/SMS; no MessagingHub live dispatch from these adapters.

| Vertical | Flag key | Status | Runtime wiring evidence | Notes |
|---|---|---|---|---|
| Clinic | `patients.marketplace_acquisition` | **BUILT** (evaluate + invite permission + mint-queue + fixture-dispatch) | `PatientsService` → `MarketplaceAcquisitionService.afterLocalRegistration`; `AcquisitionInviteService` enforces expiry/cancel/CAS + recipient messaging-consent revalidation on fixture-dispatch; mint embeds opaque `patientRef` | Engines 0.16.1 PMA; production mint omits raw `activationToken`; send = `INVITE_SEND_DISABLED` |
| Pharmacy | `pharmacy.marketplace_acquisition` | **BUILT** (evaluate-only on create) | `CustomerRegistryService` create path → `MarketplaceAcquisitionEvaluateService.afterLocalRegistration` | Fail-open; never sends |
| Lab | `lab.marketplace_acquisition` | **BUILT** (evaluate-only on create) | `PatientsService` create path → `MarketplaceAcquisitionEvaluateService.afterLocalRegistration` | Fail-open; never sends |
| Radiology | `radiology.marketplace_acquisition` | **BUILT** (evaluate-only on create) | `registerPatientCore` (setup.ts) → `MarketplaceAcquisitionEvaluateService.afterLocalRegistration` | Fail-open; ESM callable; vertical `RADIOLOGY` |
| Dental | `dental.marketplace_acquisition` | **BUILT** (evaluate-only on create) | `registerPatient` → `MarketplaceAcquisitionEvaluateService.afterLocalRegistration` | Fail-open; ESM callable; vertical `DENTAL`; consumes KVF 1.14.1 for dark AA |
| Nurse | (Clinic shared) | Covered by Clinic flag | Clinic patients module | No separate Nurse vertical repo adapter |

## Non-goals (this wave)

- Live invitation send / MessagingHub production templates  
- Flag enablement or counsel gate satisfaction  
- Engines pin bump for Pharmacy/Lab/Radiology/Dental beyond evaluate-only scaffolds  

## Ops companion

kx-test disk guard: `infra/tofu/deploy/scripts/kx-test-disk-guard.sh` (see `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md`).
