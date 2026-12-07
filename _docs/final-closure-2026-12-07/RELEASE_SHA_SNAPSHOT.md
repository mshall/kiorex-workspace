# Release SHA snapshot (engineering freeze candidate)

**As of:** 2026-12-07 (post engines lock + AA token pass)

| Product | Branch tip | Evidence | Deployed? | Enabled? |
|---|---|---|---|---|
| Clinic (GitHub) | `4937cac1` | engines 0.16.1 lock + patientRef | Deploy in flight | OFF |
| Clinic kiorex | `6c5a737f` | same | N/A | OFF |
| Clinic (AWS) | was `9e78f9f1` | verify after Deploy `47857778501` | Distinct until Deploy succeeds | OFF |
| Platform (main) | `b613f856` | ledger | pending | OFF |
| Platform PR #14 | `7ae837c9` | patientRef/revoke/PG/FinOps | Not merged | OFF |
| Pharmacy | `4a7829a` | create-path evaluate | Deploy after CI | OFF |
| Lab | `905a93c` | create-path evaluate | Deploy after CI | OFF |
| Radiology | `73dbc5e` | create-path + dark AA tokens KVF 1.14.2 | Deploy after CI | OFF |
| Dental | `f4cee67` | create-path + KVF 1.14.2 | Deploy after CI | OFF |
| Account/Passport | `a5c72c2` | dark AA muted | Deploy after CI | OFF |
| Workspace | `3f95c3c`+ | handoff / freeze docs | N/A | N/A |

**Labels:** engineering completion ≠ fixture testing ≠ CI success ≠ deployment ≠ enablement ≠ regulatory approval.
