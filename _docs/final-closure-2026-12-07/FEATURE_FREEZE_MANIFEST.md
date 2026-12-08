# Feature freeze manifest — Final Closure RC

**Status:** Engineering freeze candidate (enablement NO-GO)  
**Date:** 2026-12-08 (Round 4 continuous xp LOCAL_E2E_TESTED 222/222)

## Frozen OFF (do not enable without founder + counsel)

| Flag / capability | Default | Reason |
|---|---|---|
| `patients.marketplace_acquisition` | OFF | Counsel / Meta / residency |
| `pharmacy.marketplace_acquisition` | OFF | Launch-locked |
| `lab.marketplace_acquisition` | OFF | Launch-locked |
| `radiology.marketplace_acquisition` | OFF | Launch-locked |
| `dental.marketplace_acquisition` | OFF | Launch-locked |
| Live MessagingHub invite templates | Disabled | `INVITE_SEND_DISABLED` |
| Live Pay / PSP production | OFF | Gate D |
| Regulated clinical AI advice | Deterministic fallback | Policy |

## Allowed under freeze

- Fixture-only acquisition journeys
- Evaluate-only afterLocalRegistration hooks
- ActivationRedeem ledger writes when flag ON in non-prod tests only
- Dark-theme a11y / FinOps hardening / docs

## Evidence labels in use

BUILT · FIXTURE_TESTED · LOCAL_E2E_TESTED · CI_PENDING · DEPLOYED · ENABLED · EXTERNAL_BLOCKED · UNVERIFIED
