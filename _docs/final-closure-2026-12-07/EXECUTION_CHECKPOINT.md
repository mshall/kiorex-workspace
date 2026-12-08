# Execution checkpoint — Final Closure v3.0

**Started:** 2026-12-07  
**Updated:** 2026-12-08 (Independent Audit Round 4 remediation)  
**Current wave:** Wave 5→6 verification (PR #14 merge + full xp continuous)  
**Push/deploy:** Authorized this session — acquisition flags stay **OFF**

## Tip SHAs (Round 4)

| Repo | Branch | Tip | Notes |
|------|--------|-----|--------|
| kiorex-workspace | `main` | `63dbe29` | Round 4 readiness + handoff |
| kiorex-platform | PR #14 `fix/closure-v3-patientref-finops` | tip after intake-reset retry (was `f2946423`) | Merge when required `api` SUCCESS — no bypass |
| kiorex-platform | `main` | `d3d9bce8` | Landing redesign; PR #14 not merged |
| clinics-management | `main` / `kiorex` | `e371a16d` / `75fc2b36` | recipientBind + revoke `[skip ci]` |
| Live Clinic AWS | App Runner | `9e78f9f1` | Distinct from GitHub tip until Deploy without skip |
| kiorly-pharmacy | `main` | `0471d64` | phoneVerified strict + insurance code order |
| kiorly-lab | `main` | `c37db2d` | Registry DI + phoneVerified |
| kiorly-radiology | `main` | `0203ee9` | phoneVerified strict |
| kiorly-dental | `main` | `3676f70` | DomainError duck-type CI fix |
| kiorex-account | `main` | `a27fdda7` | prior tip |
| kiorex-contracts | `main` | `b9a1a1b5` | 1.80.0 |
| engines | workspace | **0.16.2** | recipientBind |

## Wave status (evidence-labelled)

| Wave | Status | Notes |
|------|--------|--------|
| 0 Discovery | DONE / FIXTURE_TESTED | |
| 1 Safeguards | DONE / FIXTURE_TESTED | Redeem server-trust; Clinic invite CAS |
| 2 Functional | DONE / FIXTURE_TESTED | Ledger; invite atomic; fixture-dispatch; patientRef + recipientBind + revoke on PR #14 |
| 3 Verticals | DONE / BUILT | Six create-paths; Dental effectiveFlags; phoneVerified strict; Lab DI |
| 4 Ops hardening | DONE / FIXTURE_TESTED | FinOps reserve→settle→release (+ compensate) |
| 5 Verification | PARTIAL | xp-05/11/24 LOCAL_E2E_TESTED; full xp-193 continuous UNVERIFIED; PR #14 `api` flake retry in flight |
| 6 RC + pilot enablement | NO-GO | Flags OFF; Gate D / PDPC / counsel / live Meta |

## Open only

1. Merge Platform PR #14 after green required `api` (intake PG-pool retry pushed).  
2. Continuous `e2e/scripts/xp-run.sh` on pinned RC SHAs (xp-28 after full pay chain).  
3. Founder Gate F / enablement — **do not** turn acquisition flags ON.
