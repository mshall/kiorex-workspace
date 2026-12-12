# Automation orchestration architecture (V5.1 Part 5, 22-28)

Status: BUILT, FIXTURE_TESTED (engine level, in memory). Not wired to a product, not deployed, no persistent store yet (see gap analysis).

## One runtime, not two
The V5.0 Autopilot (`platform/engines/autopilot.ts`, playbooks, adapters, kill switches) and the Business Action Center (`fi-action-center.ts`) stay authoritative for *people-facing action items*. The V5.1 workflow runtime (`workflow-runtime.ts`) adds what V5.0 did not have: durable multi-step executions, timers, approval waits, version pinning, loop and budget limits, unknown-outcome reconciliation and compensation. It reuses `provider-idempotency` (idempotency), `withTimeout` from `autopilot.ts`, and the same A-levels. It is not a source of truth for clinical, inventory or financial records: every effect goes through a registered domain action handler owned by the product.

```
event / schedule -> start() [kill switch, duplicate trigger, loop/causation depth, cooldown, tenant concurrency]
 -> advance() step by step, cursor persisted after each step
      branch | wait_timer | wait_external | wait_approval(exact-parameter hash, expiry, not the starter)
      action -> mustGet(registry) -> input validation -> authorize(actor, tenant, product, action) NOW
             -> approval hash check -> cost reservation (atomic) -> idempotency begin
             -> handler.execute with timeout -> effect ref recorded | timeout => UNKNOWN_OUTCOME
 -> reconcileUnknown() asks the authoritative system before any repeat
 -> cancel / failure => compensate effects in reverse order
 -> every step emits an audit event (workflow version, actor, tenant)
```

## Modules (all in `platform/engines/`)
| Module | Role |
|---|---|
| `automation-policy.ts` | A0-A5, R0-R4, action registry, input validation, provider-tax prohibition |
| `workflow-runtime.ts` | durable executions, approvals, timers, recovery, compensation, switches |
| `automation-schedule.ts` | business-timezone scheduling (Intl, DST-aware), standalone event buffer |
| `automation-finops.ts` | atomic cost reservation, settlement, billable vs non-billable |
| `digital-workforce.ts` | agent registrations, server-side tool authorization, delegation that only narrows |
| `exception-center.ts` | taxonomy, routing, de-duplication, exception-first workspace |
| `process-mining.ts` | privacy-safe discovery, bottlenecks, conformance, pack suggestions |
| `self-healing.ts` | approved recovery per failure kind, verification, pause safety |
| `automation-studio.ts` | template catalogue and lifecycle, configuration limits, org and platform centre read models |

## Persistence contract
`ExecutionStore` is a port (`get/put/list`). The in-memory store serialises to JSON so only serialisable state survives a restart, as a database would. The database-backed store, the outbox/inbox wiring and the scheduler process are the next unit (not built).

## Boundaries enforced in code
- No arbitrary code, shell, raw SQL or arbitrary HTTP action can be registered (`FORBIDDEN_CAPABILITY`).
- Provider tax submission, filing, payment, portal access and signing cannot be registered, placed in a workflow definition, given to an agent, or run (`isProhibitedProviderTaxAction`, checked at registration, definition validation and every call). Exports, tax calculation, reference recording and internal invoices remain available by exact id.
