# Digital Health ID and QR Security

**Reuse:** Platform Health Passport + engine `tokens.ts` (`kxhp1`)  
**Do not rebuild.**

## Token properties (already enforced in engine)

- Short-lived (default 120s, max 600s)
- Opaque subject reference only — **no** demographics / national ID in QR
- HMAC-SHA256 or ES256; key id for rotation; constant-time compare
- Caller supplies replay hooks (`isJtiUsed`, `isNonceUsed`, `revokedKids`)

## Provider redeem

1. Provider session initiates / scans token  
2. Backend verifies token, audience, expiry, jti  
3. Patient approves grant (fields minimized; NID last4 default)  
4. Pairwise `kiorexPatientRef` returned  
5. Provider match/link is **staff-confirmed**; never auto clinical merge  
6. Audit without PHI values  

## Adversarial cases (must remain green)

Expired / revoked / replayed token; forwarded screenshot without live approval; wrong provider session; concurrent redemption; wrong dependant profile; post-account-recovery step-up before sensitive link.

## Enablement

Flag `kiorex.health_passport` — **NO-GO** until secrets + counsel + per-org gate.
