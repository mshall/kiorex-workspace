# EMPI final qualification (V4.2 Wave 1, items 4-5)

Updated 9 Dec 2026. Source: kiorex-platform `39c03be5` (CI run 48367448127, queued when written). Overall: **PARTIAL** (only VERIFIED_COMPLETE counts as closed).

## Built (LOCAL_E2E_TESTED: real PostgreSQL locally; unit 2568 passed, 3 skipped; EMPI, role-matrix, OpenAPI and flag-off integration subset 121 passed)
- Authenticated operator API under `/api/v1/admin/empi`: create master, assess, record and revoke evidence, bind document, link, unlink, resolve, merge/unmerge proposals, approve, reject.
- No search by name, phone or demographics.
- Assurance is derived only from stored evidence. Verifier is the authenticated subject, time is the server clock, source must be registered, validity is capped at 365 days.
- Revocation downgrades and revokes IA3-dependent document bindings. Bind and revoke are serialised per identity by a database advisory lock.
- Maker-checker: proposer cannot decide (service and DB constraint); approval needs super_admin and step-up; two racing checkers apply one merge.
- Migration `20270522090000_empi_service` (additive).

## Not done
| Item | Status |
|---|---|
| Vertical (machine-to-machine) routes with provider scoping | MISSING |
| Verifier source registration route (rows must be inserted by an operator or migration; none are seeded, so no evidence can be recorded in a deployed environment) | MISSING |
| Patient-mediated linking, challenge issue and rate limits, consent withdrawal | MISSING |
| Conflict flagging, suspend, duplicate review queue, events, reconciliation | MISSING |
| Subject recovery and scheduled reverification | MISSING |
| Identity Resolution Center UI | MISSING |
| Crash/kill-mid-transaction tests | MISSING. A merge or its audit row can be separated by a crash; a proposal claimed as APPROVED can be left without a merge. |
| Evidence insert, audit and binding revocation in one transaction | MISSING. The advisory lock serialises them but does not make them atomic. |
| Load behaviour of the advisory lock (it holds one pool connection while work uses others) | UNVERIFIED |
| Tests written before the code (red-then-green) | NOT DONE for this slice |

## Deployment
Platform `main` auto-deploys to kx-test after CI succeeds. This session dispatched no deploy.
