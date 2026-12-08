# GitHub Actions: CI/CD map for every live AWS surface

GitHub is the deployer. Agents push to `main`; Actions build, push images, sync static, and release. Do not sit in laptop `docker build` / `deploy.sh` polls.

## Live surfaces → owning workflow

| AWS surface (today) | Repo | Trigger | Workflow | Artefacts |
|---|---|---|---|---|
| **Live Clinic** App Runner + SPA (Dr Ahmed Shall) | `clinics-management` | push `main` | **Deploy to AWS** | CDK / App Runner / S3+CF (path-scoped). Dual: **Deploy to AWS (Kiorex)** on `kiorex` |
| Platform API + jobs (`api.test.kiorex.com`) | `kiorex-platform` | CI green on `main` | **Deploy to kx-test** | ECR `kx-test/platform:<sha>` → host release |
| Patient web (`test.kiorex.com`) | `kiorex-platform` | same | **Deploy to kx-test** | S3 `kx-test-site-kiorex-marketplace-…` + CF `E2LL663XIANQEF` |
| Ops admin (`admin.test.kiorex.com`, `admin.test.kiorly.com`) | `kiorex-platform` | same | **Deploy to kx-test** | S3 kiorex-admin + kiorly-admin buckets |
| Passport (`passport.test.kiorex.com`) | `kiorex-account` | CI green on `main` | **Deploy to kx-test** | ECR `kx-test/passport:<sha>` → host release |
| Kiorly Home (`app.test.kiorly.com`) | `kiorex-account` | same | **Deploy to kx-test** | S3 `kx-test-site-kiorly-app-…` + CF `E1OVD4ZLIWAK4P` |
| Marketing (`test.kiorly.com`) | `kiorex-account` | same | **Deploy to kx-test** | S3 `kx-test-site-kiorly-marketing-…` + CF `E15BCBE1TTZP1L` |
| Pharmacy API + web | `kiorly-pharmacy` | CI green on `main` | **Deploy to kx-test** | ECR `pharmacy-api` + pharmacies CDN |
| Lab API + web | `kiorly-lab` | CI green on `main` | **Deploy to kx-test** | ECR `lab-api` + labs CDN |
| Radiology API + web | `kiorly-radiology` | CI green on `main` | **Deploy to kx-test** | ECR `radiology-api` + `radiology-web` |
| Dental API + web | `kiorly-dental` | CI green on `main` | **Deploy to kx-test** | ECR `dental-api` + `dental-web` |
| Orthanc (PACS fixture on host) | held with radiology releases | — | tag only when radiology deploy passes `--tag orthanc=…` (rare) | ECR `kx-test/orthanc` |
| Staff Expo app (`kiorly`) | `kiorly` | CI only | **CI** (no AWS host image) | Store/EAS is out of band by design |
| Workspace scripts / reusable release | `kiorex-workspace` | called by products | **kx-test release** (reusable) | `gha-kx-test-release.sh` (S3 lock → `deploy.sh` → smoke) |

OpenTofu **staging** workflows (`Deploy (OpenTofu - staging)`) stay **manual** / stacks often `enabled = false`. They are not the live test path.

## Flow (kx-test products)

1. Push / merge to product `main` (omit `[skip ci]` when you want a release).
2. Product `ci` / `CI` must finish **success** on `main`.
3. `Deploy to kx-test` starts (`workflow_run`) or use **workflow_dispatch**.
4. Job builds `linux/arm64` on `ubuntu-24.04-arm`, pushes ECR, syncs that product’s static CDNs.
5. Calls `mshall/kiorex-workspace/.github/workflows/kx-test-release.yml@main` → S3 lock → `deploy.sh test --tag …` → smoke URL.


## OIDC trust (AWS)

Role: `arn:aws:iam::990597228737:role/GitHubAction-AssumeRole`.

GitHub may emit **custom claim** subjects that include numeric owner/repo ids, e.g.

`repo:mshall@2468189/kiorly-pharmacy@1464207813:ref:refs/heads/main`

The role trust must allow both classic (`repo:mshall/<repo>:*`) and custom (`repo:mshall@*/*@*:*`) forms. A deploy that fails with `Not authorized to perform sts:AssumeRoleWithWebIdentity` usually means the trust `sub` patterns are stale.

## One-time setup (done for current products)

- Secret `AWS_DEPLOY_ROLE_ARN` = `arn:aws:iam::990597228737:role/GitHubAction-AssumeRole`
- Role trust allows `repo:mshall/<product>:*` for Clinic, Platform, Account, Workspace, Pharmacy, Lab, Radiology, Dental, staff app

## Verification status (7 Dec 2026)

| Repo | Workflow on `main` | OIDC assume | Auto path (CI → Deploy) | Notes |
|---|---|---|---|---|
| `clinics-management` | **Deploy to AWS** | OK (live) | push `main` (omit `[skip ci]`) | Live App Runner tip `9e78f9f1` (CAS); success `47736625665`. Pre-push skips local `ci:test` |
| `kiorex-platform` | **Deploy to kx-test** on `main` (`b613f856`) | OK | after `ci` green on `main` | Prior Deploy `47742930076` (`6fe67dfd`); W2 tip Deploy follows main ci |
| `kiorex-account` | **Deploy to kx-test** | OK | blocked: dark axe on IdP/register | Full release success `47700525766` (dispatch) |
| `kiorly-pharmacy` | **Deploy to kx-test** | OK | after `CI` green | Adapter tip Deploy `47836353446` success |
| `kiorly-lab` | **Deploy to kx-test** | OK | after `CI` green | Adapter tip Deploy `47803020839` success |
| `kiorly-radiology` | **Deploy to kx-test** | OK | blocked: dark axe (`#orgchip` etc.) | Adapter tip Deploy `47836359755` (dispatch) |
| `kiorly-dental` | **Deploy to kx-test** | OK | blocked: dark axe (`.org-name` etc.) | Adapter tip Deploy `47836367003` (dispatch) |
| `kiorex-workspace` | reusable **kx-test release** | via caller OIDC | called by products | S3 lock → `deploy.sh test` → smoke |
| `kiorly` (staff Expo) | CI only | n/a | n/a | No AWS host image by design |

IAM trust includes classic `repo:mshall/<repo>:*` **and** custom-claim `repo:mshall@*/*@*:*` (GitHub OIDC `sub` form observed 7 Dec).

## Agent rules

- Prefer **push to `main`** and let Actions CI + deploy; link the run, do not poll for tens of minutes in chat.
- Do **not** run a full local Orthanc / Playwright / private-stack e2e / `deploy.sh` as a default push tax on Pharmacy, Lab, Radiology, Dental, Platform, or Account — GitHub already runs those suites. Optional laptop mirror only when debugging a red Actions job (Dental: `npm run ci:test`).
- `[skip ci]` / `[ci skip]` skips CI and therefore skips auto Deploy to kx-test.
- Live Clinic remains Clinic-only (**Deploy to AWS**); never point kx-test workflows at Dr Ahmed Shall App Runner.
- Seed stays incremental; releases only flip image tags / static assets.
- If Deploy is **skipped**, product CI on `main` failed — fix CI first, or use **workflow_dispatch** for an intentional release.
- Deploy concurrency uses `cancel-in-progress: false` so a skipped `workflow_run` after red CI does not cancel an in-flight dispatch/release.
- If OIDC fails, check `AWS_DEPLOY_ROLE_ARN` and the IAM trust list above.

## Rollback (kx-test host)

```bash
DEPLOY_BUCKET=kx-test-deploy-990597228737 SSM_DOCUMENT=kx-test-deploy \
  bash infra/tofu/deploy/scripts/deploy.sh test --rollback
```

Rollback downloads a prior release artefact and re-applies it. **Do not delete** host `releases/` trees or S3 deploy artefacts when freeing disk — only unused Docker images/containers are safe to prune (see disk guard below).

## Disk guard (kx-test host, 7 Dec 2026 incident)

On **7 Dec 2026** a platform Deploy to kx-test failed mid-`docker compose pull` with `no space left on device`. The host root volume is ~29G; unused ECR-pulled tags filled it. SSM pruned ~15.6GB of unused images (root 100%→~42%), then Deploy **47742930076** succeeded.

Before large multi-product pulls, run:

```bash
# Fail if free space on / is below MIN_FREE_GIB (default 8)
bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh

# Optional: prune unused Docker images/containers, then re-check
bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh --prune-unused

**Deploy preflight (BUILT):** `gha-kx-test-release.sh` runs the same check via SSM on the kx-test host before `deploy.sh` (auto `--prune-unused` when below `MIN_FREE_GIB`, default 8). Rollback artefacts under `releases/` are never deleted.
```

- `MIN_FREE_GIB` defaults to **8**. Exit **1** when still low.
- `--prune-unused` only runs `docker container prune` / `docker image prune -af` — **never** removes named volumes, Postgres data, or **rollback release artefacts** under `releases/`.
- Prefer pruning unused images before another full multi-vertical pull rather than deleting prior release directories.
