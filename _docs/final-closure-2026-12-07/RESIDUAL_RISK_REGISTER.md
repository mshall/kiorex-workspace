# Residual risk register — Final Closure v3.0

**Updated:** 2026-12-07  

| ID | Sev | Area | Finding | Status | Notes |
|----|-----|------|---------|--------|-------|
| FC-SEC-01 | P0 | Kiorex | Redeem trusted client signedIn/consent | **CLOSED** | Tip `6fe67dfd` |
| FC-SEC-02 | P0 | Kiorex | FIELD_ENCRYPTION_KEY claim fallback | **CLOSED** | Tip `6fe67dfd` |
| FC-SEC-03 | P1 | Kiorex | No ActivationRedemption ledger | **REMEDIATED_BRANCH** | W2 branch; unit 8/8; awaiting authorized merge |
| FC-SEC-04 | P0 | Clinic | Invite race / silent audit swallow | **CLOSED** | Tip `9e78f9f1` |
| FC-SEC-05 | P1 | Clinic | requestPermission create+audit not atomic | **REMEDIATED_LOCAL** | W2 `$transaction` |
| FC-SEC-06 | P1 | Clinic | Raw activationToken in staff mint API | **REMEDIATED_LOCAL** | Prod omits raw token |
| FC-OPS-01 | P1 | kx-test | Host disk-full blocked deploy | **MITIGATED** | Prune proven; `kx-test-disk-guard.sh` BUILT |
| FC-CI-01 | P1 | Platform | `api` CI fail on `6fe67dfd` telehealth hook 120s | **REMEDIATED_BRANCH** | beforeEach 180s on W2 |
| FC-ACQ-01 | P2 | Verticals | Rad/Dental acquisition evaluate missing | **OPEN** | Pharmacy/Lab BUILT OFF |
| FC-ACQ-02 | P2 | Messaging | Live invite templates / Meta | **EXTERNAL_BLOCKED** | Fixture-only path BUILT |
| FC-PAY-01 | P0 | Pay | Gate D / PSP sandboxes | **EXTERNAL_BLOCKED** | Unchanged |
| FC-REG-01 | P0 | Residency | Egypt PDPC / Path A|B | **EXTERNAL_BLOCKED** | Unchanged |
| FC-VER-01 | P1 | QA | xp-222 not re-run on RC SHAs | **OPEN** | Wave 5 |
| FC-FIN-01 | P2 | AI cost | Tenant/feature/agent caps | **REMEDIATED_BRANCH** | Dim table + budgets default 0 |

Enablement remains **NO-GO**. Do not turn acquisition flags ON.
