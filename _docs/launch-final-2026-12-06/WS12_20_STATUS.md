# WS12–WS20 status (safe progress)

**Date:** 2026-12-06

| WS | Scope | Status | Evidence / block |
|---|---|---|---|
| WS12 Security | BOLA, secrets, flags | PARTIAL | Activation claim hex length harden + security unit 2/2; full suite Wave E |
| WS13 Ops / observability | SLOs, alerts | RETAIN | Existing; no prod alert change |
| WS14 Threat model | Constraints | BUILT docs | `WS14_THREAT_CONSTRAINTS.md` |
| WS15 Mobile | Patient/staff apps | RETAIN / UNVERIFIED device | No app-store submit |
| WS16 Docs / support | Runbooks | PARTIAL | Launch folder + handoff updated |
| WS17 Compliance packet | Counsel | BLOCKED external | Gate G |
| WS18 Traceability | Checkpoint | BUILT | This folder + FEATURE_TRACEABILITY |
| WS19 Release decision | Engineering GO/NO-GO | **NO-GO enablement** for acquisition; Mode A standalone CONDITIONAL | `READINESS_REPORT.md` |
| WS20 Pilot rehearsal | Synthetic | PLANNED | No live invites |

## Release recommendation (engineering only)

- **Do not** enable `patients.marketplace_acquisition` or `kiorex.patient_acquisition_activation`.  
- **Do not** deploy Clinic without founder + `[skip ci]` policy for non-deploy pushes.  
- Mode A standalone provider products remain the pilot backbone; acquisition is opt-in later.
