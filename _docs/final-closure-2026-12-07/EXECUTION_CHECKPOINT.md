# Execution checkpoint — Final Closure v3.0

**Started:** 2026-12-07  
**Updated:** 2026-12-07 (v3 gap closure: identity binding, create-path wiring, dark AA, FinOps reserve)  
**Current wave:** Wave 5 verification (xp-222 + Gate F executable subset)  
**Push/deploy:** Authorized this session — acquisition flags stay **OFF**

## Tip SHAs (post gap-closure)

| Repo | Branch | Tip | Notes |
|------|--------|-----|--------|
| kiorex-workspace | `main` | (this docs commit) | Handoff + VERTICAL_ADAPTERS + SHA snapshot |
| kiorex-platform | `main` | `b613f856` | Ledger merged; **PR #14** `7ae837c9` open (patientRef/revoke/PG races/FinOps) |
| clinics-management | `main` | `9b9e754e` | patientRef mint + fixture recipient revalidation + journey |
| Live Clinic AWS | App Runner | was `9e78f9f1`; Deploy `47856836091` in flight for `9b9e754e` | Distinguish GitHub tip vs image |
| kiorly-pharmacy | `main` | `4a7829a` | create-path evaluate wired |
| kiorly-lab | `main` | `905a93c` | create-path evaluate wired |
| kiorly-radiology | `main` | `38c1907` | create-path + dark AA muted; KVF 1.14.1 |
| kiorly-dental | `main` | `7e7280d` | create-path + KVF 1.14.1 pin |
| kiorex-account | `main` | `a5c72c2` | dark AA muted / IdP hints |
| kiorex-contracts | `main` | `b9a1a1b5` | 1.80.0 |

## Wave status (evidence-labelled)

| Wave | Status | Notes |
|------|--------|--------|
| 0 Discovery | DONE / FIXTURE_TESTED | Independent review still requires re-verify |
| 1 Safeguards | DONE / FIXTURE_TESTED | Redeem server-trust; Clinic invite CAS |
| 2 Functional | DONE / FIXTURE_TESTED | Ledger; invite atomic; fixture-dispatch; **patientRef + revoke on PR #14** |
| 3 Verticals | DONE / BUILT | All six (Clinic+Nurse, Ph, Lab, Rad, Dental) **create-path** wired; flags OFF |
| 4 Ops hardening | DONE / BUILT | Disk guard; FinOps dim pre-reserve on PR #14 |
| 5 Verification | PARTIAL | Unit green locally; **xp-222 OPEN**; axe CI re-run OPEN |
| 6 RC + pilot enablement | NO-GO | Gate D / PDPC / counsel / live Meta |

## Open only

1. Merge Platform PR #14 after CI; Deploy to kx-test.  
2. Confirm Clinic AWS image SHA = `9b9e754e` after Deploy succeeds.  
3. `e2e/scripts/xp-run.sh` on pinned RC SHAs (FC-VER-01).  
4. Axe CI green for rad/dental/account after contrast fixes.  
5. Founder Gate F / enablement — **do not** turn acquisition flags ON.
