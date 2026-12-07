# Provider switching & patient first-value (specs + evidence)

## Switch to Kiorly (R03)

| Step | Status | Evidence |
|---|---|---|
| Resumable onboarding / OB flows | PARTIAL–VERIFIED | Clinic onboarding module + OB flags; many OFF |
| Role-specific sandbox | PARTIAL | Sample patient / demo paths; no fictional PHI promotion |
| CSV import dry-run + quarantine | VERIFIED | Clinic `onboarding/imports` integration tests |
| Concierge assignment UI | MISSING | Spec only this program |
| Authorized export / exit | VERIFIED | SC05 / tenant export tests |
| AR/EN walkthroughs | PARTIAL | Locales exist; KB incomplete |

**Acceptance gap:** six-vertical synthetic signup→export not fully rehearsed this session; Clinic path strongest.

## Patient first-value (R05)

Ordered useful actions (not install/login):

1. Manage booking / cancel-reschedule  
2. Secure receipt  
3. Authorized released lab/radiology result  
4. Health Passport access  
5. Medication reminder (approved scope)  
6. Family/delegated care with verified scope  

| Journey | Status |
|---|---|
| Local chart without Kiorex | VERIFIED (Clinic) |
| Decline invitation → local care | Engine + invite decline path BUILT; send blocked |
| Expiring claim → activate | Engine 0.16 + `/activate/:token` unit; flags OFF |
| Funnel privacy-safe aggregates | PARTIAL growth analytics; no PHI targeting |

## Implementation this program

- Durable invite permission API + staff card behind `patients.marketplace_acquisition` OFF.
- Send endpoint always `INVITE_SEND_DISABLED`.
