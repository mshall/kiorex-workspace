# Deployment guide (kx-test only)

Date 12 Dec 2026. Spec section 53. This guide covers the **kx-test** environment through the **existing GitHub Actions**. It describes no production deployment and no laptop deploy. Authoritative map of workflows: `../../environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md`.

## Rules
- Deployment is done by Actions, not by hand. Do not run laptop `docker build` or deploy scripts and wait on them.
- Everything e-Prescription is behind flags that default OFF; a deploy does not turn a feature on.
- Providers are mock. No real credentials, no real patient data, synthetic data only.
- Migrations are additive and run with the normal release; there is no separate migration step for this programme.
- **Kiorly Clinic is special**: a push to Clinic `main` deploys the live pilot. Changes go to both `main` and `kiorex` branches. Put `[skip ci]` in the commit message unless a deploy is intended and approved. kx-test does not host Clinic.

## Steps for a product on kx-test (Platform, Pharmacy, Passport and sites)
1. Merge the pull request to the product's `main` after CI is green.
2. Wait for the product's CI on `main` to finish with success.
3. `Deploy to kx-test` starts after CI success (or run it with `workflow_dispatch`). It builds, pushes images, syncs the static sites and calls the reusable workflow in the workspace repo (`kx-test-release.yml`), which takes a lock, runs the release and smoke-checks.
4. Read the workflow run result. Record the run link as evidence (label DEPLOYED to kx-test, nothing more).
5. Check the flags page or configuration: all `erx.*` flags still OFF.
6. Run the kx-test end-to-end suite (`npm run e2e:kx-test` in the workspace) when relevant.

## Workspace repo (docs and engines)
The workspace publishes no runtime; merging docs or engines needs the `architecture` workflow green (registry, conformance, fitness, traceability, KPI baseline, brand checks). The `kx-test release` workflow is reusable and is called by products.

## Library packages (erx-core, contracts)
Libraries are vendored into products as tarballs (`pack:vendor`, smoke install before use). Publishing a registry release is deferred. Never use a bare `npm pack`: it once shipped a partial build.

## What to verify after a kx-test deploy
| Check | Expected |
|---|---|
| Health endpoints of the deployed API | OK |
| `ERX_*` flags | OFF |
| Public verify page for a synthetic prescription | shows the expected status for the fixture |
| Mock provider switches | work only outside production |
| Event outbox | no new `PrescriptionRevoked` or similar producers until their package merges |

## Rollback
Ask the person who owns the release to redeploy the previous good commit through the same Actions (see the workflow map for the dispatch inputs); flags stay OFF so behaviour does not change. Database changes are additive and are not rolled back.
