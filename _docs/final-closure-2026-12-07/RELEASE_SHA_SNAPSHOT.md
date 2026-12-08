# Release SHA snapshot (engineering freeze candidate)

**As of:** 2026-12-08 (Independent Audit Round 4)

| Product | Branch tip | Evidence | Deployed? | Enabled? |
|---|---|---|---|---|
| Clinic (GitHub) | `2676eea3` | engines 0.18.0 + Round 4 binding ancestry | **DEPLOYED** AWS | OFF |
| Clinic kiorex | `75fc2b36` | cherry-pick of Round 4 | N/A | OFF |
| Clinic (AWS) | `2676eea3` | Deploy `47971325631`; ready ok | Yes | OFF |
| Platform (main) | `5fa27453` | PR #14 merged | **DEPLOYED** kx-test `48016761234` | OFF |
| Pharmacy | `0471d64` | phoneVerified + REJECTION_CODE order | kx-test after CI | OFF |
| Lab | `c37db2d` | Registry DI + phoneVerified | CI green | OFF |
| Radiology | `0203ee9` | phoneVerified strict | kx-test after CI | OFF |
| Dental | `3676f70` | DomainError duck-type | kx-test after CI | OFF |
| Account/Passport | `a27fdda7` | prior tip | — | OFF |
| Workspace | `63dbe29` | Round 4 readiness / handoff | N/A | N/A |
| engines | **0.16.2** | recipientBind | vendored in Clinic + PR #14 | N/A |

**Labels:** engineering completion ≠ fixture testing ≠ CI success ≠ deployment ≠ enablement ≠ regulatory approval.

**xp evidence (subset):** `.e2e/xp-runs/critical-20261208T000104Z` — xp-05 13/13, xp-11 4/4, xp-24 4/4. Full 193-scope continuous still required for release GO.
