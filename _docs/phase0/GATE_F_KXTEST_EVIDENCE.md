# Gate F: kx-test operations evidence (3 Dec 2026)

**Status: evidence recorded, gate NOT marked passed.** Gate F remains a founder decision.

**Scope.**
- Where: kx-test only. Host `i-0823d9ef0bcda4a52` (t4g.medium, Postgres in a container on the same host), eu-central-1.
- Release: `20261203T103729Z-772e34f6` (platform `c921f03`, pharmacy-api `067ae44`, lab-api `336f6b6`, passport `282c7928`).
- No new AWS resources and no IAM or bucket-policy changes.
- The live Clinic (`clinics.test.kiorly.com`, App Runner and RDS) was not touched and was excluded from every request.

Local and earlier results are in [GATE_F_LOCAL_RESULTS.md](GATE_F_LOCAL_RESULTS.md).

## 1. Restore drill (RTO / RPO)

**Source.** The scheduled daily logical backups `dumps/test/<db>/2026-12-03.sql.gz`, written by `kx-backup.timer` at 01:30:22 to 01:30:28 UTC to the encrypted backup bucket.

**Method.** Each dump was restored into a scratch database `drill_<db>` on the kx-test Postgres:
1. Restore as the product's own database role.
2. Bring it to the deployed schema with the product's own migration tool. That is `prisma migrate deploy` for platform, pharmacy and lab, and `migrate.ts` for passport, which is idempotent and has no ledger.
3. Compare with live: a schema checksum (`pg_dump -s`) and exact per-table row counts.
4. Drop the scratch database.

All four scratch databases were dropped (`scratch_dbs_left=0`). Only counts and timings were printed, never row contents.

- Script: `platform/ops/kxtest-restore-drill.sh`
- Raw output: `platform/ops/results/kxtest-restore-drill-2026-12-03.txt`

| Database | Dump (gzip) | Restore | Pending migrations after restore | Catch-up | `migrate status` after | Schema vs live | Tables live / restored | Rows not in the dump (written after 01:30Z) | Restore to verified (RTO) |
|---|---|---|---|---|---|---|---|---|---|
| platform | 763 KB | 6.6 s, 0 errors | 10 of 91 | 2.6 s | up to date | identical | 235 / 235 | 2,157 (2,111 are `GrowthJobRun` scheduler rows) | 15.9 s |
| passport | 265 KB | 1.0 s, 0 errors | n/a (no ledger) | 0.6 s | n/a | identical | 31 / 31 | 57 (sign-in, OTP and audit rows) | 2.4 s |
| pharmacy | 248 KB | 3.5 s, 0 errors | 5 of 52 | 3.5 s | up to date | identical | 118 / 118 | 5 | 14.7 s |
| lab | 1.4 MB | 5.3 s, 0 errors | 12 of 63 | 4.7 s | up to date | one equivalent CHECK constraint differs | 184 / 184 | 4 | 20.5 s |

**Lab schema difference.** The only line that differs is `OnCallContact_hours_chk`. It is the same boolean expression with different redundant parentheses (`(a AND b) AND c` against `a AND b AND c`). This is the same artefact the 1 Dec local drill recorded. It is not a missing migration.

**Reading.**
- **RTO (measured, kx-test size):** about 15 to 21 s per database, about 54 s for all four in sequence. That covers fetching the dump, restoring, catching up migrations and verifying. It excludes repointing the services.
  - These are small test databases (5 to 38 thousand rows), so this does not predict RTO at production volume.
  - The managed-database path (Huawei Egypt or RDS snapshot restore) was not exercised here.
- **RPO (measured):** data age at restore was 11.5 h, from the dump at 01:30Z to the restore at about 13:00Z. The rows written since the dump (table above) are what a restore from this backup would lose.
  - **The design RPO of the logical backup is up to 24 h** (one dump a day).
  - The target RPO under 5 minutes needs WAL archiving or point-in-time recovery, which kx-test does not have. Not demonstrated.
- **Finding (by design, documented here):** the host's instance role can write the backup bucket but cannot read it (HeadObject 403). A restore therefore needs operator credentials, and this drill used presigned URLs that expire after 15 minutes.
  - This is a sound ransomware-resistance property, but the runbook (`infra/tofu/deploy/host/kx-restore-drill.md` step 1) assumes the host can `aws s3 cp` the dump.
  - **Runbook needs updating** (follow-up, not changed in this pass).
- **Finding:** restoring as the `postgres` superuser leaves objects that the app role cannot migrate ("permission denied for table `_prisma_migrations`"). Restores must create the database owned by the app role and load as that role. The drill script does this; the runbook does not say so yet.

## 2. Rollback drill (real deploy tooling)

kx-test was idle before the drill: no SSM activity for over 2 h, load average 0.06, and no other session had a kx-test deploy pending.

| Step | Command | Result | Time |
|---|---|---|---|
| Rollback, first attempt (script as it was) | `deploy.sh test --rollback` | Printed "deploy applied", but the host **stayed on 772e34f6**; only Caddy was recreated. Same symptom as the 1 Dec drill. | 44 s |
| Root cause | | Promotion used `aws s3 sync`, which skips a file when sizes are equal and the local copy is not newer. All release files have the same byte length from release to release, and the downloaded `previous` copy is 1 s older than `current`, so nothing was copied. The host then force-reapplied the unchanged release, and the script reported success without checking which release ran. | |
| Fix (this commit, `infra/tofu/deploy/scripts/deploy.sh`) | | 1. Uploads use `aws s3 cp --recursive` (always overwrites), then `aws s3 sync --delete` (removes extra keys only). 2. `trigger` now checks the host's `state/<env>/applied` marker against the intended release id and fails if they differ. 3. Guard tests (`test-deploy-guards.sh`) pass. | |
| Rollback with the fixed script | `deploy.sh test --rollback` | `deploy applied (20261201T105028Z-f8426288)`; host images platform `e81ec4f`, passport `65305c1c`, pharmacy-api `47d2696`, lab-api `dafeba0`; all containers healthy | **67 s** to applied, **73 s** to smoke-verified |
| Smoke after rollback | `platform/ops/kxtest-smoke.sh` | 19 of 19 checks 200: health live and ready on 3 APIs, Passport discovery, `/` and `/login` on 5 web hosts, Kiorly site in ar and en | 2 s |
| Roll forward | Restore the saved `772e34f6` bundle to `releases/current` (and `f8426288` to `releases/previous`), apply with the same SSM document, check the applied marker | Host reports `20261203T103729Z-772e34f6`; images back to `c921f03`, `282c7928`, `067ae44`, `336f6b6`; all healthy | **68 s** to applied, **74 s** to smoke-verified |
| Smoke after roll forward | same | 19 of 19 checks 200 | 2 s |
| Migration ledgers after the round trip | | platform 91, pharmacy 52, lab 63 applied, 0 unfinished | |

**What this shows.**
- The older code (1 Dec) runs healthily on the newer schema (3 Dec migrations are additive), so expand-and-contract held for this pair of releases.
- A full application rollback, and the roll forward again, each take a little over a minute on this host.
- The deploy tool now refuses to report success for a release that is not the one running.

**What it does not show.**
- Static web front ends (S3 and CloudFront) are not part of a host release and were not rolled back. Their rollback is a re-sync of the previous build (not drilled).
- A rollback across a destructive (contract) migration was not drilled; the database is not rolled back by `--rollback`.
- `deploy.sh` has no "roll forward to release X" command. The roll forward used the same mechanism by hand (restore the saved bundle, then trigger the apply). Follow-up: add `--release <id>` or keep a release history.
- The Huawei (`obsutil sync`) branch of `sync_up` was not changed or tested. It may have the same size-and-time behaviour (follow-up).

## 3. Capacity check (light, read-only)

**Setup.**
- 10 concurrent clients for 180 s, no think time, run from a laptop. CloudFront served the requests from its Berlin edge, so each one crossed the internet to the edge first.
- Read-only, unauthenticated URLs only:
  - health `ready` and `live` on the platform, pharmacy and lab APIs;
  - Passport OIDC discovery;
  - `/` and `/login` on the web hosts and the Kiorly site in ar and en.
- Health and discovery are CloudFront misses (`x-cache: Miss`), so they reach the host.
- Safety stop if errors went above 5% (not triggered).
- Script: `platform/ops/kxtest-read-load.mjs`. Raw output: `platform/ops/results/kxtest-read-load-2026-12-03.txt`. Host samples: `...-host-2026-12-03.txt`.

| Group | Requests | P50 ms | P95 ms | P99 ms | Max ms | Errors |
|---|---|---|---|---|---|---|
| API health (origin: platform, pharmacy, lab) | 20,079 | 27 | 52 | 95 | 425 | 0.00% |
| Passport discovery (origin) | 5,017 | 25 | 45 | 92 | 423 | 0.00% |
| Public pages (CDN) | 30,122 | 22 | 95 | 136 | 525 | 0.00% |
| **All** | **55,218** | **25** | **85** | **130** | **525** | **0.00%** |

**Load and host.**
- 307 requests/s in total, of which about 140/s reached the host. All 55,218 responses were HTTP 200.
- Host during the run: load average at most 1.7, under 25% CPU per container, about 2.2 GB memory available, 34 Postgres connections.

**Reading.** The edge, Caddy and the three APIs serve light read traffic at about 140 requests/s with P95 around 50 ms and no errors, with large headroom left on a t4g.medium.

**Not a launch-capacity test:**
- Health and discovery endpoints do almost no database work.
- No authenticated, search or write paths were exercised.
- One client location only.
- The "100 concurrent users, P95 under 300 ms" target through real API paths is still open on kx-test. It needs test logins, and the founder decides whether to run it.

## Gate F after this evidence

| Gate F item | Evidence now | Open |
|---|---|---|
| Tested restore of a real environment | Done on kx-test: all four databases restored, caught up and verified, with RTO about 15 to 21 s each at test size | Production-volume restore; managed-database snapshot or point-in-time recovery restore; object-storage restore |
| RPO | Measured 11.5 h data age; design RPO up to 24 h (daily logical dump) | RPO under 5 min needs WAL or point-in-time recovery (not on kx-test) |
| Rollback of a real deploy | Done after fixing `deploy.sh`: rollback 67 s, roll forward 68 s, smoke green both ways | Static front-end rollback; rollback across contract migrations; roll-forward command |
| Launch-capacity load through the API | Light read-only check only (section 3) | Authenticated, write-path and growth-tier load on a scaled deployment; failover; availability |

Verdict: **not marked passed.** This is the founder's decision.
