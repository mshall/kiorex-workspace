# Wave A — Repository baseline snapshot

Captured 2026-12-06 (local checkouts). Prefer `git fetch` before treating as remote tip. Dirty counts exclude intentional untracked noise where noted.

| Product | Path | Branch | SHA | Ahead origin/main | Dirty | Deploy note |
|---|---|---|---|---|---|---|
| Clinic (+ Nurse) | `Work/kiorly-clinics-management` | `main` | `2b1142d6` | **6** (`[skip ci]`) | untracked noise only | Push to `main` **deploys live** unless `[skip ci]` |
| Platform | `kiorex-v2/kiorex-platform` | `main` | `d9291f15` | 0 | WIP leads/landing (unrelated) | CI gates kx-test |
| Passport / Home | `kiorex-v2/kiorex-account` | `main` | `23042cf` | 0 | clean | Home static sync is separate from git push |
| Pharmacy | `kiorex-v2/kiorly-pharmacy` | `main` | `78ac280` | 0 | `reports/` | CI |
| Lab | `kiorex-v2/kiorly-lab` | `main` | `704a6f4` | 0 | `reports/` | CI |
| Radiology + KVF | `kiorex-v2/kiorly-radiology` | `main` | `1ebd66b` | 0 | `dist-kvf/` | Private; pack KVF |
| Dental | `kiorex-v2/kiorly-dental` | `main` | `86266b2` | 0 | clean | Public; vendors KVF |
| Staff app | `kiorex-v2/kiorly` | `main` | `a8b1bff` | 0 | clean | Expo |
| Contracts | `kiorex-v2/kiorex-contracts` | `main` | `304d58d` | 0 | clean | **1.79.0** / 271 flags |
| Patient identity | `kiorex-v2/kiorex-patient-identity` | `main` | `957a246` | 0 | clean | E10 |
| Pay contract | `kiorex-v2/kiorex-pay-contract` | `main` | `578d8fb` | 0 | clean | E30 |
| eRx core | `kiorex-v2/kiorex-erx-core` | `main` | `5a36f7d` | 0 | — | Private |
| Workspace | `kiorex-v2` | `main` | `0e292e4` | 0 | docs WIP | Engines source `platform/engines` → package **0.15.0** |

## Clinic unpushed stack (local only — do not deploy)

1. `88decfb0` feat(patients): ADR-110 marketplace acquisition adapter `[skip ci]`
2. `9c9cc10e` chore(contracts): CONTRACTS_VERSION 1.79.0 `[skip ci]`
3. `aaaf38d9` fix(brand): medium grey dark `[skip ci]`
4. `73b9b5c0` fix(subscriptions): page runDaily `[skip ci]`
5. `6a2eef28` fix(test): market lifecycle reclaim codes `[skip ci]`
6. `2b1142d6` fix(test): ISO user-assigned market codes `[skip ci]`

## Shared pins (Clinic `apps/api`)

| Package | Pin |
|---|---|
| `@kiorex/engines` | `vendor/kiorex-engines-0.15.0.tgz` |
| `@kiorex/contracts` | `vendor/kiorex-contracts-1.79.0.tgz` |
| `@kiorex/patient-identity` | `0.1.1` tarball |
| `@kiorex/pay-contract` | `1.3.0` tarball |
| `@kiorex/erx-core` | `0.4.0` tarball |
| `@kiorly/vertical-framework` | `1.10.0` tarball (Clinic); Radiology/Dental ship **KVF 1.14.0** |

## Catalog sizes (code)

- Engines in `platform/traceability/engine-registry.json`: **50**
- Flags in contracts catalogue: **271** (catalogue rows; product registries may expose fewer)

## Google Drive map

Master prompt references Drive KX docs. **This session:** used repository `_docs/` + iCloud master prompt path only. Drive contents: **UNVERIFIED** (not fetched).
