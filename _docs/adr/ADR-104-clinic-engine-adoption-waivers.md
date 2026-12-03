# ADR-104: Kiorly Clinic adopts the shared inbox runner; the outbox, the E48 audit chain and the flag evaluator are recorded waivers; MedicationOrderShared is documented-future

**Status: Accepted (3 Dec 2026).** Clinic side of gaps G-P1-04 (duplicated outbox, audit and flag-gate code), G-P1-05 (uniform inbox, dead letter and controlled replay) and the Clinic row of G-P1-02 (registered events without an emission site). Code in `clinics-management` `apps/api`. Companion of ADR-103 (Kiorex).

## Context

ADR-100 moved the reusable runtime engines into `@kiorex/engines` and forbids repeating them. The Clinic already uses the engines for the comms client, request statistics, consent, policy, provider host and the push sender, and has no engine function repeated (workspace duplicate ratchet: 0 for the Clinic). Four pieces were still the Clinic's own: the inbound lab event dedupe and dead letter (E46), the transactional outbox (E39), the audit tamper evidence (E48) and the flag evaluator (E06).

## Decision

1. **Inbound inbox (E46), adopted.** The lab event inbox runs on `inboxRunner.InboxRunner` (run mode: every handler is idempotent by its natural key and owns its transaction) over a Postgres store (`InboundInboxRecord`, additive migration). A handler that claimed its natural-key row and then failed releases the claim, so the retry re-applies the event instead of answering "duplicate". Transient failure: 503 (the sender retries); after `INBOUND_INBOX_MAX_ATTEMPTS` (default 5): dead-lettered, audited, answered 200 `deadLettered`; a 4xx rejection passes through and is recorded nowhere. Replay: `/admin/inbound-events` (organisation administrators, the caller's organisation only, audited before and after), re-applied through the registered consumer. Behind `INBOUND_INBOX_RUNNER` (default off: the earlier E46 path is unchanged).
2. **Outbound outbox (E39), waiver.** There is no outbound outbox in `@kiorex/engines` to adopt. The Clinic keeps `OutboxDispatcherService` (lease claim, backoff, DEAD after 8, per-row replay, consent re-check at dispatch, identity rows held while the Kiorex target is unconfigured). Revisit when an engine outbox exists.
3. **Audit tamper evidence (E48), waiver.** The Clinic chain digests every row in (createdAt, id) order into a per-UTC-day digest; external baselines (attestations) already hold those day digests. `auditChain.sealAudit` checkpoints per organisation with a different canonical form, so switching would change every digest and make the stored baselines incomparable. The Clinic keeps its chain; a new deployment with no baseline may adopt the engine chain instead.
4. **Flag evaluator (E06), waiver under a parity test.** The Clinic evaluator adds local layers (launch locks, market packs, per-organisation overrides) on the live pilot. The shared `flagGate` runs as a second oracle on 1764 combinations (`e06-flag-parity.node.test.ts`); any disagreement fails CI. Same pattern as ADR-103 item 4.
5. **MedicationOrderShared (G-P1-02), documented-future.** The registered Clinic-produced event has no emission site because the cross-organisation doctor-to-Nurse medication order share through Kiorex is not built; the Nurse MAR administers against in-organisation doctor orders. The constant stays; it is emitted when that flow is built, with a test, or retired by a later ADR.

## Alternatives

- Replace the E48 chain now and re-attest: loses the comparability of every baseline taken so far; rejected for the pilot.
- Move the whole outbox onto the inbox runner: the runner is an inbound primitive (consumer-side dedupe), not a dispatcher; rejected.

## Consequences

- Workspace arch-baseline duplicate count for the Clinic stays 0; the three waivers are the only Clinic-local engine-shaped code and each has a parity test or a reason here.
- Enabling `INBOUND_INBOX_RUNNER` changes the answer to a dead event from 500 to 200 and to a transient failure from 500 to 503: switch it on per environment with ops watching `/admin/inbound-events`.
