# Gate F — Resilience / restore / load (Wave B prep)

**Prior evidence:** `_docs/phase0/GATE_F_LOCAL_RESULTS.md` (local drills).  
**This program:** synthetic / local only unless founder authorizes kx-test.

## Checklist (do not mark GO without evidence)

| Item | Status | Evidence |
|---|---|---|
| Local backup/restore drill documented | PARTIAL | Prior Gate F local results + `_docs/phase0/GATE_F_KXTEST_EVIDENCE.md` |
| Outbox lag / DLQ replay smoke | UNVERIFIED this wave | Re-run in Wave E |
| Clinic App Runner rollback path known | PARTIAL | Deploy docs; AWS Clinic path unchanged this programme |
| Pay load test kx-test | DEFERRED | Founder deferred until PSP sandbox |
| Activation claim secret rotation plan | **DOCUMENTED** | See below — rotate before flag ON; no live redeem yet |
| kx-test disk capacity preflight | **BUILT + PROVEN** | `kx-test-disk-guard.sh` + SSM bash/base64 preflight in `gha-kx-test-release.sh`; pharmacy/rad/dental Deploy success 7 Dec after dash fix |

## Activation claim secret rotation (before enablement)

Env: `PATIENT_ACQUISITION_CLAIM_SECRET` (dedicated claim HMAC; not the general JWT secret).

1. Generate a new secret (≥32 random bytes, hex or base64url) in Secrets Manager / host env for the target cell only.
2. Deploy API with the new secret **after** draining outstanding invite TTLs (or accept that in-flight activation links signed with the old secret fail verify → staff re-invite).
3. Do **not** dual-read old+new in production without an explicit dual-key design — current code uses a single secret.
4. Record rotation time + operator in the audit / ops log; leave acquisition flags OFF until Gate D / counsel gates clear.
5. Never put the claim secret in client bundles, share shells, or staff API responses.

## Blockers for production Gate F

- Founder-approved restore window on target env  
- Alert recipients + RPO/RTO sign-off (Pay DR already drafted; broader suite)  
- No production write from this program
