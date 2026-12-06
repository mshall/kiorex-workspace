# Gate F — Resilience / restore / load (Wave B prep)

**Prior evidence:** `_docs/phase0/GATE_F_LOCAL_RESULTS.md` (local drills).  
**This program:** synthetic / local only unless founder authorizes kx-test.

## Checklist (do not mark GO without evidence)

| Item | Status | Evidence |
|---|---|---|
| Local backup/restore drill documented | PARTIAL | Prior Gate F local results |
| Outbox lag / DLQ replay smoke | UNVERIFIED this wave | Re-run in Wave E |
| Clinic App Runner rollback path known | PARTIAL | Deploy docs; no deploy in this program |
| Pay load test kx-test | DEFERRED | Founder deferred until PSP sandbox |
| Activation claim secret rotation plan | PLANNED | `PATIENT_ACQUISITION_CLAIM_SECRET` env; document before enablement |

## Blockers for production Gate F

- Founder-approved restore window on target env  
- Alert recipients + RPO/RTO sign-off (Pay DR already drafted; broader suite)  
- No production write from this program
