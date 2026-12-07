# Release SHA snapshot (engineering freeze candidate)

**As of:** 2026-12-07 (local agent push)

| Product | Branch tip | Evidence | Deployed? | Enabled? |
|---|---|---|---|---|
| Clinic (GitHub) | `9b9e754e` | FIXTURE_TESTED invite/journey | Deploy to AWS pending CI | OFF |
| Clinic (AWS App Runner) | verify vs prior `9e78f9f1` | DEPLOYED earlier CAS fix | Distinct from GitHub tip until new Deploy | OFF |
| Platform (main) | `b613f856` | BUILT ledger | kx-test pending | OFF |
| Platform (PR #14) | `7ae837c9` | patientRef/revoke/FinOps | Not merged | OFF |
| Pharmacy | `4a7829a` | create-path evaluate | Deploy after CI | OFF |
| Lab | `905a93c` | create-path evaluate | Deploy after CI | OFF |
| Radiology | `38c1907` | create-path + dark AA | Deploy after CI green | OFF |
| Dental | `7e7280d` | create-path + KVF 1.14.1 | Deploy after CI green | OFF |
| Account/Passport | `a5c72c2` | dark AA muted | Deploy after CI | OFF |

**Labels:** engineering completion ≠ fixture testing ≠ CI success ≠ deployment ≠ enablement ≠ regulatory approval.
