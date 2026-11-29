# ADR-081: Lab gateway hardening (credential, dedupe, unmatched queue) and device compatibility registry

**Status: Implemented in kiorly-lab on 30 Nov 2026 (not deployed).** Backlog L-P0-4. The outbound-only gateway *agent* is a separate stream (`kiorly-lab/apps/gateway`); this ADR is the cloud side it talks to.

## Decision
1. **Gateway credential** (`LabGateway`): per site, `x-gateway-id` + `x-gateway-key` (`kxg_` + 256 random bits), only a SHA-256 hash stored, shown once, expiry 90 days, rotation that keeps the previous key valid for a grace window (default 60 min, 0 to 1440), immediate revocation. One generic 401 for unknown id, wrong key and revoked; `GATEWAY_KEY_EXPIRED` is the only distinguishable failure so the right holder can renew. A gateway can post only for instruments of its own site. Endpoint `POST /analyzers/gateway/ingest` (plus `gateway/heartbeat`) uses the same ingest path, flag `lab.analyzer_interfaces` and entitlement as the per-instrument key route, which is unchanged.
2. **Message-level dedupe**: `AnalyzerMessage.rawHash` (SHA-256 of the exact bytes) with a unique index per instrument, and an optional gateway idempotency key with its own unique index. A duplicate is acknowledged positively, counted on the first message and never processed again; racing identical messages are resolved by the unique index.
3. **Unmatched-specimen queue** (`UnmatchedResult`): an observation whose barcode matches no specimen is stored with its values instead of being only an error string. A person with `analyzers.ingest` assigns it to a specimen of the same organisation (the normal result path then applies: specimen state, dual control, QC gate) or dismisses it with a reason. Both audited. Nothing is released or validated by this path.
4. **Device compatibility registry** (`DeviceModel`): status `SIMULATED` (default), `PROTOCOL_TESTED`, `HARDWARE_VALIDATED`. Raising needs an evidence reference; the validator is the signed-in person; `HARDWARE_VALIDATED` needs owner or director and the database refuses it without evidence, validator and date. Lowering needs a note and takes effect everywhere. An instrument with no registry entry is shown as "not registered: no validation claimed". Nothing in the product marks a model validated by itself.

## Contract for the gateway agent (hand-over)
Headers `x-gateway-id`, `x-gateway-key`; body `{ instrumentId, protocol?, payload, idempotencyKey? }` (use a stable key per buffered message, e.g. a UUID written when the message is queued). Response is the ingest outcome plus `duplicateMessage` and `usedPreviousKey` (the agent should warn the operator to update its configuration when true). 401 `GATEWAY_KEY_EXPIRED` means rotate in the Lab web app.

## Honest limits
No real instrument was connected in this stage; `HARDWARE_VALIDATED` has never been set by engineering. The agent, its encrypted buffer and serial/MLLP termination are not part of this change.
