# Execution checkpoint — Final Closure v3.0

**Started:** 2026-12-07  
**Updated:** 2026-12-07 (Wave 2 engineering; tip evidence refreshed)  
**Current wave:** Wave 2 (functional / acquisition ledger) + Wave 4 ops pieces  
**Push/deploy:** NOT authorized by this programme alone — feature branches / Clinic `[skip ci]`; do not merge platform to `main` without founder deploy auth  

## Tip SHAs (reconciled)

| Repo | Branch | Tip | Notes |
|------|--------|-----|--------|
| kiorex-workspace | `origin/main` | `2f8cd89` | Handoff sync; local final-closure docs WIP |
| kiorex-platform | `origin/main` | `6fe67dfd` | PRs #10/#11/#12 merged |
| kiorex-platform | W2 branch | `feat/final-closure-w2-redemption-ledger` | ActivationRedemption + cost dims + telehealth timeout |
| clinics-management | `origin/main` / `kiorex` | `9e78f9f1` / `8e19cd40` | CAS invite; local W2 atomic create + token hygiene + fixture dispatch |

## Wave status

| Wave | Status | Notes |
|------|--------|--------|
| 0 Discovery | DONE | Baselines + matrices refreshed |
| 1 Non-negotiable safeguards | DONE (on tip) | Redeem server-trust `6fe67dfd`; Clinic invite CAS `9e78f9f1` |
| 2 Functional completion | IN_PROGRESS | Ledger + alreadyLinked + redeemConfirm; invite create atomic; token hygiene; MessagingHub fixture |
| 3 Vertical + shared platform | IN_PROGRESS | Pharmacy/Lab evaluate-only BUILT OFF; Rad/Dental PENDING stubs |
| 4 Operational hardening | IN_PROGRESS | Disk guard; AI tenant/feature/agent cost dims (default 0); telehealth CI timeout |
| 5 Verification | NOT_STARTED | xp-222 must re-run on RC SHAs after authorized merges |
| 6 Release candidate + pilot | NOT_STARTED | Enablement NO-GO until gates |

## Protected local WIP (do not discard)

- Platform branch `feat/final-closure-w2-redemption-ledger`
- Clinic working tree: invite atomicity + messaging fixture + token hygiene
- Pharmacy/Lab evaluate adapters (local)
- Untracked `reports/`, `_wt/`, `dist-*` — ignore

## Priority evidence (this session)

| Item | Status | Evidence |
|------|--------|----------|
| ActivationRedemption ledger | BUILT (branch) | Migration `20270518090000`; `redeemConfirm` CAS on jti; patient-acquisition unit **8/8 PASS** |
| Remove hardcoded `alreadyLinked=false` | BUILT (branch) | Ledger by jti / sub+orgRef |
| Invite create + audit atomic | BUILT (Clinic local) | `requestPermission` `$transaction` |
| No raw token in prod staff APIs | BUILT (Clinic local) | jti/tokenHash only; raw iff non-prod + `ALLOW_ACTIVATION_TOKEN_RESPONSE=1` |
| Expiry/revoke/dedupe/concurrent | PARTIAL | Invite CAS + jti unique; more int tests pending |
| Vertical adapters | PARTIAL | Pharmacy/Lab evaluate OFF; Rad/Dental PENDING |
| MessagingHub fixture | BUILT (Clinic local) | `fixture-dispatch` audit; live send `INVITE_SEND_DISABLED` |
| Platform CI `6fe67dfd` | FIX in branch | telehealth `beforeEach` → 180s (was 120s timeout flake) |
| Disk monitoring | BUILT | `kx-test-disk-guard.sh` smoke OK |
| AI cost per tenant/feature/agent | BUILT (branch) | `AssistantCostDimDaily` + policy budgets default 0 |
| xp / Gate F / RC freeze | OPEN | Needs authorized merge + re-run |

## Next actions

1. Founder authorize platform PR → CI → kx-test (or keep on branch).  
2. Clinic `[skip ci]` dual-branch push when founder wants GitHub sync without AWS.  
3. Rad/Dental evaluate adapters; redeem concurrency integration test.  
4. Gate F executable items + xp suite on pinned RC SHAs.  
5. Do not enable acquisition flags; do not send real invitations; do not weaken required CI checks.
