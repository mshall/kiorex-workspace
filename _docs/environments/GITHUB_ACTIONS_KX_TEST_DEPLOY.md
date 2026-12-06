# GitHub Actions: Deploy to kx-test

Clinic already auto-deploys the live pilot on push to `main` (`Deploy to AWS`, App Runner). Every other product that runs on **kx-test** (shared EC2 host) now has the same shape: **CI green on `main` → build/push arm64 image(s) → host release → smoke**.

## What this is (and is not)

| Path | Used for | Auto on push to `main`? |
|---|---|---|
| Clinic `Deploy to AWS` | Live pilot (Dr Ahmed Shall), App Runner + RDS | Yes |
| Product `Deploy to kx-test` | Shared kx-test host (`api.test.kiorex.com`, pharmacies/labs/radiology/dental test hosts) | Yes, after CI succeeds |
| Product `Deploy (OpenTofu - staging)` | Future per-product App Runner stacks in account `599243104052` | **No** — stacks are `enabled = false` / not wired; leave manual |

Do **not** enable OpenTofu staging push triggers until those stacks are intentionally brought up. kx-test is the live test environment agents and founders use today.

## Flow

1. Push (or merge) to product `main` runs the product `ci` / `CI` workflow.
2. On CI **success**, `Deploy to kx-test` starts (`workflow_run`). Manual `workflow_dispatch` is also available.
3. Job builds `linux/arm64` image(s) on `ubuntu-24.04-arm`, pushes to `990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test/<image>:<shortsha>`.
4. Calls reusable workflow `mshall/kiorex-workspace/.github/workflows/kx-test-release.yml` which runs `infra/tofu/deploy/scripts/gha-kx-test-release.sh` (S3 lock → `deploy.sh test --tag …` → smoke URL).
5. Commit messages with `[skip ci]` / `[ci skip]` skip both CI and deploy (GitHub default).

## Products

| Repo | CI workflow name | ECR image(s) | Smoke |
|---|---|---|---|
| `kiorex-platform` | `ci` | `platform` (+ patient-web static sync) | `https://api.test.kiorex.com/api/v1/health/ready` |
| `kiorex-account` | `ci` | `passport` (+ Home static sync) | `https://passport.test.kiorex.com/.well-known/openid-configuration` |
| `kiorly-pharmacy` | `CI` | `pharmacy-api` (+ pharmacies web sync) | `https://pharmacies.test.kiorly.com/api/v1/health/ready` |
| `kiorly-lab` | `CI` | `lab-api` (+ labs web sync) | `https://labs.test.kiorly.com/api/v1/health/ready` |
| `kiorly-radiology` | `ci` | `radiology-api`, `radiology-web` | `https://radiology.test.kiorly.com/app/` |
| `kiorly-dental` | `ci` | `dental-api`, `dental-web` | `https://dental.test.kiorly.com/app/` |

## One-time repo setup

Each product repo needs the same OIDC role Clinic already uses (trust is `repo:mshall/*`):

- **Secret** `AWS_DEPLOY_ROLE_ARN` = `arn:aws:iam::990597228737:role/GitHubAction-AssumeRole`

Optional repository variables (defaults are hard-coded in the workflows when unset):

- `KX_ECR_REGISTRY` = `990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test`

## Agent rules

- Prefer **push to `main`** (CI + Deploy to kx-test) over local `docker build` + `deploy.sh` long waits.
- Do not poll GitHub Actions for tens of minutes in chat; link the run and continue other work.
- Live Clinic remains Clinic-only; never point these workflows at Dr Ahmed Shall / App Runner.
- Seed stays incremental; these releases only flip image tags / static assets.

## Rollback

```bash
DEPLOY_BUCKET=kx-test-deploy-990597228737 SSM_DOCUMENT=kx-test-deploy \
  bash infra/tofu/deploy/scripts/deploy.sh test --rollback
```
