# Vertical marketplace acquisition adapters (ADR-110)

**Date:** 2026-12-07  
**Programme:** Final Closure  
**Push/deploy:** not authorized by this doc alone  

Evaluate-only scaffolds for consent-based Kiorex marketplace invitation eligibility after local registration. Flags stay **launch-locked OFF**. **Never send** WhatsApp/SMS; no MessagingHub live dispatch from these adapters.

| Vertical | Flag key | Status | Evidence | Notes |
|---|---|---|---|---|
| Clinic | `patients.marketplace_acquisition` | **BUILT** (evaluate + invite permission + mint-queue + fixture-dispatch) | Clinic `MarketplaceAcquisitionService` + `AcquisitionInviteService`; fixture audit `marketplace.acquisition.fixture_dispatch`; send = `INVITE_SEND_DISABLED` | Engines 0.16 PMA; production mint omits raw `activationToken` |
| Pharmacy | `pharmacy.marketplace_acquisition` | **BUILT** (evaluate-only) | `kiorly-pharmacy` `MarketplaceAcquisitionEvaluateService` + unit tests | Fail-open; engines PMA used when pin ≥ 0.15, else not-eligible scaffold when ON |
| Lab | `lab.marketplace_acquisition` | **BUILT** (evaluate-only) | `kiorly-lab` `MarketplaceAcquisitionEvaluateService` + unit tests; flag in `PENDING_CATALOGUE_FLAGS` | Fail-open; same engines note as Pharmacy |
| Radiology | `radiology.marketplace_acquisition` | **PENDING** | Stub `apps/api/src/marketplace-acquisition/evaluate-stub.ts` | Deferred — flatter ESM API; full Nest-style wire is heavier |
| Dental | `dental.marketplace_acquisition` | **PENDING** | Stub `apps/api/src/marketplace-acquisition/evaluate-stub.ts` | Deferred — same as Radiology |
| Nurse | (Clinic shared) | Covered by Clinic flag | Clinic patients module | No separate Nurse vertical repo adapter |

## Non-goals (this wave)

- Live invitation send / MessagingHub production templates  
- Flag enablement or counsel gate satisfaction  
- Engines pin bump for Pharmacy/Lab (documented follow-up)  
- Radiology/Dental full evaluate wiring  

## Ops companion

kx-test disk guard: `infra/tofu/deploy/scripts/kx-test-disk-guard.sh` (see `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md` — 7 Dec disk-full incident).
