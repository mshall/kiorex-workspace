# Backup, restore, recovery and integrity drills (independent, 9 Dec 2026)

All on a private throwaway Postgres 17 container (Apple M5 Pro laptop, 4 CPUs / 4 GB limit). Synthetic data only. These measure the **procedure on a laptop**, not the recovery objectives of any deployed environment. Harnesses: `platform/qualification/dr/`; raw output in `platform/qualification/results/`.

## 1. Migrate from scratch, dump, drop, restore
All SQL migrations of each product's `origin/main` applied to an empty database, plus a 1,000,000-row synthetic table (about 130 to 150 MB per database). Product tables themselves were empty, so this does not prove restore time at real data volume.

| Repo | SHA | Migrations | Tables | Dump | Restore | Content identical |
|---|---|---|---|---|---|---|
| clinics-management | ad3fa4a7 | 255 | 317 | 2.9 s | 8.3 s | yes |
| kiorex-platform | 39c03be5 | 126 | 305 | 3.1 s | 6.6 s | yes |
| kiorly-pharmacy | a21472e | 70 | 156 | 3.9 s | 6.7 s | yes |
| kiorly-lab | 0489a9b | 70 | 194 | 3.1 s | 4.2 s | yes |
| kiorly-radiology | 02a1dd5 | 40 | 102 | 3.5 s | 5.6 s | yes |
| kiorly-dental | 8920767 | 14 | 56 | 3.1 s | 3.8 s | yes |

`kiorex-account` was not drilled (no SQL migration files found). Migrations added since the V4.2 baseline SHAs (platform, lab, dental: one each) contain no drop, truncate, delete, type change or NOT NULL tightening.

## 2. Loss of the primary data directory (base backup + WAL archive, SIGKILL)
| archive_timeout | Measured RPO | Lost rows | Measured RTO |
|---|---|---|---|
| 10 s | 7.5 s | 31 of 195 | 5.5 s |
| 60 s | 41.8 s | 173 of 417 | 5.3 s |

Writes were about 4 per second on a tiny database; RTO grows with data and WAL volume. RPO is bounded by archive_timeout. **No deployed environment was inspected.** OpenTofu declares RDS backup retention (35 days prod, 7 staging) but those stacks are not the live Clinic; backup configuration of the live Clinic, kx-test (database in a container on one host) and its restore capability are UNVERIFIED here.

## 3. Rollback
Existing drill `platform/ops/rollback-drill.sh` and `kxtest-restore-drill.sh` were not re-run (the latter touches a deployed environment). Application rollback on a deployed environment: UNVERIFIED.

## 4. Shared outbox / inbox runtime, real database
3,000 business transactions (316 aborted on purpose), 8 parallel delivery runs, 10% receiver failures and 10% sender crashes after the effect: 2,684 committed events, 2,684 effects, **0 lost, 0 duplicated, 0 orphaned, 0 cross-organisation**; 300 redeliveries absorbed by the inbox; another organisation's dead letters could not be replayed. This tests `platform/engines` with a harness-written Postgres adapter, **not each product's own adapter**.

## 5. Audit hash chain tamper
Detected: edited row, deleted row, back-dated insert, removed middle checkpoint. **Not detected: removing the newest checkpoint together with the rows after the previous one.** That is a property of any self-contained chain; it needs an external anchor (append-only or off-database copy of the latest checkpoint). Recorded as residual risk R-QUAL-01. Whether products anchor externally: UNVERIFIED.
