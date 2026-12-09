# Business Action Center: qualification (V4.2 FINAL, shared layer, 9 Dec 2026)

**Verdict: PARTIAL. Production NO-GO.** State machine and Postgres store are FIXTURE_TESTED (database included). No product route or screen uses them.

## Lifecycle
DETECTED → INVESTIGATING → ANALYZED → RECOMMENDED → APPROVED → ASSIGNED → EXECUTING → EXECUTED → MEASURED → VERIFIED, plus DISMISSED, COMPENSATED, reopen (back to INVESTIGATING) and escalation (a counter, never a state change). The engine executes nothing.

| Control | Enforced by | Tested |
|---|---|---|
| No skipping stages; permission per command; org and branch of actor | `fi-action-center.ts` | yes |
| Recommender cannot approve; only the assignee executes; executor cannot verify | state machine (reuses `maker-checker`); approver ≠ recommender also a DB check | yes |
| Completion needs evidence; measurement needs method, source records, same currency | state machine | yes |
| Realised value only on VERIFIED, from the measurement, never the estimate | state machine + DB check | yes |
| Reopen withdraws value and every approval; compensation recorded | state machine | yes |
| One item per finding per organisation | DB unique | yes |
| Concurrent writers: one wins | row lock + version guard | 8 parallel, real DB |
| State and history commit together | one transaction | injected failing event insert |
| History append-only | DB trigger (and grants) | update and delete refused |
| Tenant isolation | RLS with a non-superuser role | read and write refused |
| Overdue escalation once per day | `escalateOverdue` | concurrent calls, real DB |
| Recurrence with new evidence reopens a VERIFIED item | store `detect` | yes |

## Gaps and residual risks
- Dismissed or compensated findings are not reopened by new evidence; a person must reopen them.
- The history is append-only but not hash-chained or sealed; products with `auditChain` should also write an audit row per command.
- A table owner or superuser can disable the trigger and bypass RLS.
- The realised value is only as true as the measurement a person enters; the verifier must check the cited records. The engine does not recompute it.
- Escalation records a level; it notifies nobody until the product sends through MessagingHub.
- No HTTP API, UI, role mapping, migration applied anywhere, backup/restore or load test.
