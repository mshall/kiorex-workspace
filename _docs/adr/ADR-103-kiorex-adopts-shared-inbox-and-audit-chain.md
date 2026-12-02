# ADR-103: Kiorex adopts the shared inbox runner and audit chain; the flag control plane keeps its evaluator under a parity test

**Status: Accepted (2 Dec 2026).** Kiorex side of gaps G-P1-04 (duplicated outbox, audit and flag-gate code) and G-P1-05 (uniform inbox, dead letter and controlled replay). Code in `kiorex-platform` `apps/api`.

## Context

ADR-100 moved the reusable runtime engines into `@kiorex/engines` and forbids repeating them. Kiorex's inbound webhook route de-duplicated on the event id (`WebhookReceipt`) but had no attempt count, no dead letter and no operator replay: a poison event was retried by the sender forever, or lost when the sender gave up. The Kiorex `AuditLog` had no tamper evidence. Kiorex is also the flag control plane: it stores values, gate evidence, cohorts and emergency overrides and serves signed snapshots that every product evaluates with the shared `flagGate`.

## Decision

1. **Inbound inbox (E46):** the webhook route runs through `inboxRunner.InboxRunner` over a Postgres store (`InboundEventInbox`, envelope AES-GCM encrypted because lab values can travel). The receipt keeps de-duplicating; the runner counts attempts across the sender's retries; after `KX_INBOUND_MAX_ATTEMPTS` (default 5) or a permanent 4xx rejection the event is dead-lettered, audited, and answered `200 DEAD_LETTERED` so the sender stops. Replay is controlled: `POST /webhooks/inbox/replay` (super admin only, reason required, audited) names the **sender scope** (`kiorly`, `pharmacy:<registration>`, `lab:<registration>`, `radiology:<registration>`) and up to 50 event ids; only DEAD rows of that scope are reset and re-applied through the same route (every effect is idempotent by its natural key). `GET /webhooks/inbox` lists ids, types, attempts and errors, never the envelope. Behind `KX_INBOUND_DLQ_ENABLED` (default off: the receipt-only behaviour is unchanged).
2. **Outbound outbox:** stays the Kiorex `OutboxService` (it already has attempts, DEAD after 8 and a per-row replay). There is no outbound outbox in `@kiorex/engines` to adopt; the INTERNAL contract events added for G-P1-02 use it with a record-only handler.
3. **Audit chain (E48):** `auditChain.sealAudit` and `verifyAudit` over `AuditLog` with a checkpoint table (`AuditChainCheckpoint`); `POST /admin/audit-integrity/seal` (super admin, audited) and `GET /admin/audit-integrity/verify` (ops). Only the storage port is product code.
4. **Flag gate (E06):** the control plane keeps its own evaluator, because it evaluates the persisted source of truth (including cohorts and gate evidence) and the shared `flagGate` evaluates the snapshot it produces. A parity test evaluates every flag of every product snapshot with both, at global, market and organisation scope and after OFF at each layer, and must find no disagreement. This is a recorded waiver, not a copy: a divergence fails CI.

## Alternatives

- Replace the control plane's evaluator with `flagGate`: it would need the snapshot as its input, losing cohorts and gate evidence that the snapshot expands or summarises. Rejected.
- A dead letter without the encrypted envelope: replay would then need the sender to resend, which the sender may no longer be able to do. Rejected.

## Consequences

- An operator can recover a poison event after a fix without a database edit, and only within one sender's scope.
- The audit log proves integrity only up to the last seal; sealing on a schedule (job or cron) and storing checkpoints outside the database are follow-ups.
- Enabling `KX_INBOUND_DLQ_ENABLED` changes the answer to a dead event from 500 to 200, so the sender stops retrying: switch on per environment with ops watching `GET /webhooks/inbox`.
