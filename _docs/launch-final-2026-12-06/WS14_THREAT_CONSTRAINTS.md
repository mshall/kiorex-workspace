# WS14 — Threat / security constraints (Wave A read)

**Date:** 2026-12-06  
**Status:** Constraints **read and preserved** — not rewritten. New activation surface inherits them.

## Standing invariants (must not weaken)

1. Tenant + object-level authz on every path (API, jobs, exports, media, admin).  
2. Feature flags never disable authz, consent, audit, or clinical safety.  
3. No PHI in logs, fixtures, analytics, or invitation payloads.  
4. Providers MOCK by default; live PSP/WhatsApp/DICOM/eRx need founder + counsel.  
5. ADR-011: no tax-authority integration claimed.  
6. Egypt data residency gate: do not flip Cairo/prod Path B without documented legal sign-off.  
7. AWS Clinic pilot / Dr Ahmed Shall: incremental seed only; never wipe S3 uploads; merge not hard-delete.  
8. Phone ≠ medical identity; no auto Kiorex account on provider registration (ADR-110).

## New surface this program (activation claims)

| Threat | Mitigation |
|---|---|
| Token guessing | HMAC-SHA256 signed `kxpa1` claims; constant-time compare |
| PHI leakage in link | Payload allowlist: provider display name, branch label, opaque jti/orgRef only; `assertInvitationPayloadSafe` |
| Replay | jti audited on mint; durable single-use store still MISSING (Wave D follow-up before enablement) |
| Flag bypass | Launch-locked `kiorex.patient_acquisition_activation` + FlagGuard → 403 FEATURE_DISABLED |
| Account auto-create | `decideActivationRedeem` returns UX path only; no account create in service |

## Residual (explicit)

- Durable invitation table + redeem-once DB claim before any flag ON.  
- MessagingHub templates + counsel before live send.  
- BOLA suite for `/api/v1/patient-acquisition/activate/:token` in Wave B security tests.
