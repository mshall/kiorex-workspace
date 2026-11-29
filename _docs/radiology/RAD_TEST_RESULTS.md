# Radiology programme: test execution results

Run 30 Nov 2026 on the founder's Mac, Node 24.15, local PostgreSQL 18 on port 5433 (a throwaway database per test file, dropped afterwards; no other database touched). Command: `cd kiorly-radiology && npm test` and `npm run typecheck` (TypeScript 5.9.3, strict, clean).

| Suite | Tests | Pass | Fail |
|---|---|---|---|
| vertical-framework | 14 | 14 | 0 |
| radiology-domain | 29 | 29 | 0 |
| edge-gateway | 7 | 7 | 0 |
| interop-fhir | 6 | 6 | 0 |
| architecture fitness functions | 7 | 7 | 0 |
| radiology-api e2e (modes 7, security 15, resilience 14, http 4 including a perf probe) | 40 | 40 | 0 |
| **Total** | **103** | **103** | **0** |

The API e2e suite was run three times in a row, all green. Bugs the tests found and I fixed during the run: audit hash chain broke because Postgres reorders JSON keys (now canonical JSON); an event handler path that moved a study mismatch nowhere (new `STUDY_HOLD` state); a test helper that returned an aborted transaction to the pool (test bug).

What the tests exercise: the four operating modes end to end; referral forgery, replay, tamper and paper trust; tenant isolation by raw SQL and by id (IDOR); department scoping; token tampering and expiry; report signing authority and immutability; patient access; image-access tokens; malicious upload types; configuration guards (self-granted entitlements, locked flags, retention floor, rollback); audit immutability and chain; marketplace bypass and disconnection with in-flight bookings; concurrent booking and transition races; equipment breakdown; PACS outage, retry, duplicates, corruption and patient mismatch; Kiorex downtime with outbox retry, backoff and dead letter; payments including failure, duplicate and refunds; amendments; critical-finding escalation with provider failure; database failure and killed connections; backup and restore with `pg_dump`; the Edge Gateway queue (encryption, restart, duplicates, outage, reconciliation); FHIR mapping shape checks.

Performance probe (local, indicative only, not a capacity claim): 120 concurrent booking requests over 6 machines, pool of 10: about 100 ms total, p50 about 59 ms, p95 about 95 ms.

**Not run, and why:** regression suites of Clinic, Pharmacy, Lab, Kiorex platform and the e2e kx-test (no code of theirs was changed by this programme; running them concurrently with other sessions would share the same local databases and ports); any test against real equipment, a real PACS, a real PSP, WhatsApp or SMS, or the live kx-test environment; browser UI tests (no UI exists); DAST, SAST, container and dependency scanning; load tests beyond the probe above; disaster-recovery drills beyond the local dump and restore. Simulators prove protocol handling logic only and say nothing about real device behaviour.
