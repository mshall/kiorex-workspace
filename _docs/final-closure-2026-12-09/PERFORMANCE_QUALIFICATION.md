# Performance qualification (partial, 9 Dec 2026)

Machine: Apple M5 Pro laptop, 18 cores, 64 GB, shared with other work. **Not production capacity.** No deployed or third-party system was load tested.

## Identity matcher (`@kiorex/patient-identity` 0.2.3, single thread, 5,200 queries)
| Population | P50 | P95 | P99 | Mean candidates | Verified wrong person | Duplicate recall | Unintended review rate |
|---|---|---|---|---|---|---|---|
| 10,000 | 0.045 ms | 0.12 ms | 0.29 ms | 1.4 | 0 | 99.3% | 1.8% |
| 100,000 | 0.14 ms | 0.29 ms | 0.51 ms | 5 | 0 | 99.6% | 1.6% |
| 1,000,000 | 1.07 ms | 1.78 ms | 5.10 ms | 40 | 0 | 99.4% | 3.1% |

Candidate lookup here is the harness's own in-memory index (national ID, phone, birth date): it is **not** a product search, so these latencies exclude database, network and authorisation, and recall assumes a true duplicate shares one of those keys. The synthetic names come from a small pool and are not a calibration set. Defect D-QUAL-01 (given-name typo) explains the missed duplicates.

## Other measured
Shared outbox to inbox with real Postgres, 8 workers, 10% injected failures: about 250 events/s drain. Dump/restore times: see `RECOVERY_QUALIFICATION.md`.

## NOT RUN
Product API P50/P95/P99, throughput, lock and bottleneck analysis for any vertical (waits for the product sessions' final SHAs); AI budget atomicity; standalone continuity under outage.
