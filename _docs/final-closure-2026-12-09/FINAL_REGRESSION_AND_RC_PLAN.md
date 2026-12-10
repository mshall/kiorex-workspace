# Final cross-product regression and release candidate plan (V4.3 §105 to §107, wave 7)

Prepared 10 Dec 2026. **Not started.** It starts when the product sessions report done. Nothing here deploys anything or changes a flag.

## Entry criteria

1. Platform, finance, clinic, dental and client sessions have reported done and their work is merged. The Clinic's `main` / `kiorex` difference is decided (FA-03).
2. `ci` is green on each repository head. `architecture` is green, which needs FA-01 (create the CI read token and secret for the private `kiorex-erx-core`).
3. A push freeze on every repository for the length of the run. The workspace E2E jobs clone default branches, not pinned commits.

## Steps, in order

| # | Step | Command or place | Passes when |
|---|---|---|---|
| 1 | Freeze the commit set | `node platform/qualification/release-manifest.mjs <root> --ci` | manifest written, no package integrity warning printed, packages reconciled |
| 2 | Product CI on those commits | each repository's Actions | all required workflows green, skips classified |
| 3 | Workspace E2E | `gh workflow run e2e.yml -f only=all` | main job and five own-stack jobs green; every `TESTED <repo> <sha>` log line equals the manifest |
| 4 | Cross-product `test/xp` (no CI job) | `XP_REF_<REPO>=<sha> e2e/scripts/xp-run.sh` | exit 0; the run's `manifest.json` equals the release manifest |
| 5 | Architecture | `architecture.yml` | green with every repository cloned |
| 6 | Coverage | `node platform/qualification/coverage.mjs <root>` after adding what is new | every §105 and §106 row names a test that ran in steps 2 to 4, or is listed as not covered |
| 7 | Simulation and injected problems | `sim/business.mjs`, `sim/business-extra.mjs`, `sim/longitudinal.mjs`, `sim/empi.mjs` | as today, plus product detections scored with `sim/score.mjs` where a product adapter exists |
| 8 | Recovery | `dr/pg.sh up`, `restore-drill.sh`, `pitr-drill.sh`, `queue-audit-drill.mjs` | content identical, no duplicated or lost effect, loss window recorded |
| 9 | Security | `qualification/security/scan.sh` | triaged privately; nothing critical or high left in release scope |
| 10 | Latency baseline | `gh workflow run e2e.yml -f only=perf` | recorded; it is not a capacity claim |
| 11 | Maturity | evidence file keyed by capability, then `rubric/score.mjs` | scored by someone other than the implementer, from steps 2 to 10 only |
| 12 | Decide | `FINAL_GO_NO_GO_MATRIX.md` | every row has a decision; each CONDITIONAL GO fills every column |

**Invalidation:** a commit to any repository after step 1 voids the evidence of steps 2 to 6 for the products it touches, and step 3 and 4 as a whole.

## What this plan cannot qualify

- Anything deployed: no deployment is authorised, so no scope can reach L4 and no §113 post-deploy check exists.
- Live insurance, live payments, real message providers, real analyzers, imaging devices and eRx production signing: all fixture or sandbox.
- Production capacity and standalone continuity under outage: no representative environment.
- External security test, clinical safety review by a clinician, accountant review of the accounting model, legal gates.
- Real-world operation (L5) and customer value (§115): synthetic data only.
