# Gate F: local restore, rollback and load results (30 Nov 2026)

**What this is.** Measured on a throwaway `postgres:16-alpine` container (`kx-phase0-pg`, 127.0.0.1:55432, removed afterwards) with the **real Pharmacy schema** (41 Prisma migrations applied in about 1 s, 104 tables) and **synthetic data only**. Scripts: `platform/ops/local-db-drill.mjs`, `platform/ops/rollback-drill.sh`; raw output `platform/ops/results/`. Laptop hardware, one Postgres, no network hop, no application layer. Never touched the Clinic dev DB, Dr Ahmed's data or any live stack.

## Database tier (tenant-scoped read, idempotent write, dump/restore)
| Tier (brief section 16) | Orgs | Sales seeded | Seed | Read P50 / P95 / P99 (ms) | Reads/s | Dup-key writes: attempts, rows, duplicate postings | Write P95 (ms) | Dump | Restore | Restored data identical |
|---|---|---|---|---|---|---|---|---|---|---|
| Launch | 100 | 10,000 | 0.1 s | 4.8 / 14.0 / 270 | 5,988 | 2,500 / 500 / **0** | 32.2 | 0.23 s | 0.69 s | yes (count+sum) |
| Growth | 1,000 | 100,000 | 1.0 s | 3.6 / 13.7 / 258 | 6,431 | 2,500 / 500 / **0** | 42.0 | 0.29 s | 1.25 s | yes |
| Scale | 10,000 | 1,000,000 | 10.1 s | 5.3 / 25.6 / 291 | 5,291 | 2,500 / 500 / **0** | 33.8 | 0.99 s | 4.93 s (14 MB) | yes |

Concurrency: 80 pooled connections (Postgres default 100 max; the first attempt with 100 hit "too many clients"). The P99 tail around 260-290 ms is the same at every tier, so it is connection warm-up, not data growth (cause not profiled).

## Rollback drill
Snapshot (1.0 s) -> additive migration (new nullable column) -> old-code insert still succeeds (expand-contract holds) -> rollback by restore **5.3 s**, column gone. After restore `prisma migrate status`: schema up to date.

## What this does and does not show
- Shows: the tenant-scoped query path and the `(orgId, idempotencyKey)` unique index give **zero duplicate postings** under 5x duplicate concurrent submissions at all three tiers; dump/restore is byte-faithful on this data (counts and a sum checksum); a migration rollback by restore works and is fast at this size.
- RTO: restore of a 14 MB database takes 5 s. **This says nothing about production size, network or managed-database restore times;** RTO < 60 min and RPO < 5 min are **not demonstrated**. RPO depends on WAL archiving/point-in-time recovery configuration in the real environment (not tested).
- **Not measured:** HTTP API P95 < 300 ms (no application layer exercised), search P95 < 500 ms, 100 concurrent real users, availability 99.95%, multi-service restore consistency, Clinic and Lab databases, restore of object storage, failover. Launch-capacity load test through the real APIs on kx-test remains **open** and needs the founder's approval to run against a deployed stack.
- Gate F verdict: **still not passed.** DB-tier evidence is real; the operational tests the gate names (tested restore of a real environment, rollback of a real deploy, launch-capacity load through the API) are not done.
