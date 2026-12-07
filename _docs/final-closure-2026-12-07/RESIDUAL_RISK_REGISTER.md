# Residual risk register — Final Closure v3.0

**Updated:** 2026-12-07 (RC engineering freeze)

| ID | Sev | Area | Finding | Status | Notes |
|----|-----|------|---------|--------|-------|
| FC-SEC-01 | P0 | Kiorex | Redeem trusted client signedIn/consent | **CLOSED** | Tip `6fe67dfd` |
| FC-SEC-02 | P0 | Kiorex | FIELD_ENCRYPTION_KEY claim fallback | **CLOSED** | Tip `6fe67dfd` |
| FC-SEC-03 | P1 | Kiorex | No ActivationRedemption ledger | **CLOSED** | Merged `b613f856` (PR #13) |
| FC-SEC-04 | P0 | Clinic | Invite race / silent audit swallow | **CLOSED** | Live AWS `9e78f9f1` |
| FC-SEC-05 | P1 | Clinic | requestPermission create+audit not atomic | **CLOSED** | `b936e9cd` / `41979f4e` |
| FC-SEC-06 | P1 | Clinic | Raw activationToken in staff mint API | **CLOSED** | `b936e9cd` |
| FC-OPS-01 | P1 | kx-test | Host disk-full blocked deploy | **CLOSED** | Guard + SSM bash preflight; proven on pharmacy/rad/dental Deploy success |
| FC-CI-01 | P1 | Platform | telehealth / SEO markup / OpenAPI drift | **CLOSED** | Fixed on PR #13 before merge |
| FC-ACQ-01 | P2 | Verticals | Rad/Dental acquisition evaluate missing | **CLOSED** | Tips DEPLOYED kx-test |
| FC-ACQ-02 | P2 | Messaging | Live invite templates / Meta | **EXTERNAL_BLOCKED** | Fixture-only path BUILT |
| FC-PAY-01 | P0 | Pay | Gate D / PSP sandboxes | **EXTERNAL_BLOCKED** | Unchanged |
| FC-REG-01 | P0 | Residency | Egypt PDPC / Path A\|B | **EXTERNAL_BLOCKED** | Unchanged |
| FC-VER-01 | P1 | QA | xp-222 not re-run on RC SHAs | **OPEN** | Wave 5 |
| FC-FIN-01 | P2 | AI cost | Tenant/feature/agent caps | **CLOSED** (pending PR #14 merge) | Dim table + atomic `reserveDim` pre-reserve when cap>0; market-day 10k EGP; dim defaults 0 |
| FC-A11Y-01 | P2 | CI | Rad/Dental/Account dark axe color-contrast | **FIX_PUSHED** | Tips `38c1907` / `7e7280d` / `a5c72c2` — awaiting CI green |
| FC-ACQ-03 | P1 | Identity | patientRef binding + revoke at redeem | **FIX_PUSHED** | Platform PR #14; Clinic mint embeds opaque patientRef |
| FC-ACQ-04 | P1 | Verticals | Evaluate helpers not on create paths | **CLOSED** | Ph/Lab/Rad/Dental create-path hooks pushed |

Enablement remains **NO-GO**. Do not turn acquisition flags ON.
