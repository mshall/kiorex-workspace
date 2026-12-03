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

---
## Addendum, 1 Dec 2026: API-level load, Clinic and Lab database drills

### Real API under load (local, synthetic)
Pharmacy API (built `dist`, Node 26) on 127.0.0.1 against a throwaway Postgres with the seeded synthetic demo data (44 drugs, 1 tenant); k6 v2.4.0 on the same laptop; authenticated `GET /catalogue/drugs?q=` (tenant-scoped search read), 45 s each. Script: `platform/ops/api-load.k6.js`; raw: `platform/ops/results/api-load-*.json`.

| Virtual users | Requests | Throughput | P50 | P95 | P99 | Failed | Result |
|---|---|---|---|---|---|---|---|
| 100 (launch tier) | 70,231 | 1,558 req/s | 62 ms | **84 ms** | 101 ms | 0.00% | **meets** P95 < 300 ms |
| 1,000 (growth tier) | 116,449 | 2,564 req/s | 502 ms | 660 ms | 710 ms | **31.4%** | **fails** |

The 1,000-user failures are connection-level (client status 0, no HTTP response), not application errors. One Node process, one laptop that also runs the load generator, DB pool of 10. This is a single-instance, same-host result: it shows where one process saturates, not what a scaled deployment does. The growth tier needs horizontal scaling and a real environment to be tested honestly. **Estimate, not measured:** nothing here predicts production capacity.
Caveats: one read endpoint only (no writes, no search over a production-size catalogue, 44 drugs); not the Clinic API, which is the product with live data.

### Migrations from scratch + restore, Clinic and Lab (throwaway Postgres, empty schema)
Raw: `platform/ops/results/product-restore-drills.txt`; script `platform/ops/product-restore-drill.sh`.

| Product | Migrations applied | Tables | Idempotency unique indexes | Dump | Restore | Schema identical after restore |
|---|---|---|---|---|---|---|
| Lab | 50 (51 dirs; one is the lock file) | 166 | 3 | 0.13 s | 1.2 s | yes, except one CHECK constraint printed with different (equivalent) parentheses by `pg_dump` |
| Clinic | 220 | 259 | 11 | 0.13 s | 1.0 s | yes (checksum equal) |

All migrations apply cleanly on an empty database (Clinic in ~3 s, Lab ~1 s). This proves schema restore only. **No data volume was loaded into Clinic or Lab**, so there is no Clinic/Lab restore-time or duplicate-posting measurement at scale. Not run on Dr Ahmed's data or any live stack.

### Gate F after the addendum
Still **not passed**. Now measured locally: DB tier at three sizes, rollback, API at 100 users, migrations plus schema restore for all three products. Still not done: restore and rollback on a real environment (RTO/RPO), API load at growth tier on a scaled deployment, write-path and Clinic load, availability, failover.

## Addendum 2: kx-test host (1 Dec 2026, real AWS test environment, small test data)

| Check | Result | Reading |
|---|---|---|
| Restore of the pre-deploy dumps into a scratch database on the kx-test Postgres | pharmacy 3.0 s, lab 5.0 s, platform 6.3 s; zero errors; table counts match the live databases except the tables added by the migrations applied after the dump (3, 3, 1) | Proves the dumps restore; **not** an RTO or RPO for production data volumes |
| Release of platform, Pharmacy and Lab with additive migrations | applied by SSM in about a minute; all containers healthy; migrations recorded | Forward path proven on the test host |
| `deploy.sh test --rollback` | reported "deploy applied", host stayed on the new tags | **Rollback unproven**; cause not found; investigate before relying on it |
| New routes after release | 401 without a login (registered and protected) | Not exercised with a signed-in user |
| Load, failover, availability | not run on kx-test | Still open |

**Update 3 Dec 2026:** the kx-test restore, rollback and light load drills were rerun with timings in [GATE_F_KXTEST_EVIDENCE.md](GATE_F_KXTEST_EVIDENCE.md). The "rollback unproven" row above had a cause: `deploy.sh` promoted the release with `aws s3 sync`, which copied nothing. That is now fixed and verified (rollback 67 s, roll forward 68 s). Gate F is still not marked passed.
