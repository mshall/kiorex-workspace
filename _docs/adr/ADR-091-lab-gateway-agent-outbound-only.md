# ADR-091: Lab Gateway agent: outbound-only, encrypted durable queue, protocols terminated at the edge

**Status: Implemented as software in `kiorly-lab/apps/gateway` on 30 Nov 2026 (not deployed, not installed anywhere, no instrument connected).** Backlog L-P1-4. Builds on ADR-081 (cloud side: gateway credential, dedupe, unmatched queue, device registry).

## Context
Analyzers sit on a lab LAN or a serial cable and speak HL7 v2 over MLLP or ASTM E1381/E1394. The Lab API already ingests raw messages (`POST /analyzers/gateway/ingest`) and parses them. What was missing is the on-premises piece: something that terminates the device protocols, survives internet loss without losing or double-sending results, and never exposes the lab network.

## Decision
1. **A small Node/TypeScript agent with no runtime npm dependencies** (Node's built-in type stripping; `serialport` is optional and loaded lazily). It is a workspace of `kiorly-lab` (`apps/gateway`) so it reuses the same repository, CI and review path, and can import nothing from the API at runtime.
2. **Outbound only to the cloud.** The only inbound sockets are the analyzer listeners, bound to the analyzer-network address (wildcard binds are refused by the config loader) with an optional peer allow-list. The status page binds to loopback only and refuses non-loopback Host headers.
3. **Acknowledge the device only after the durable local write.** Every adapter goes through one pipeline; a positive device acknowledgement (HL7 `MSA|AA`, ASTM `ACK`) is sent only for STORED or DUPLICATE. Queue full or write error is `AE` or `NAK` so the device retries; structurally malformed input is `AR` or `NAK` and kept only encrypted in the dead-letter store. The ACK therefore means "stored on the gateway", never "processed by the Lab".
4. **Encrypted queue.** One AES-256-GCM sealed file per message (fsync, atomic rename), file name bound as AAD, ordered by sequence. Key from `KIORLY_GATEWAY_QUEUE_KEY`, a credential file, or the OS keychain; no plaintext fallback, the agent refuses to start without a key. The gateway credential and cached worklists are sealed with the same key. Logs and the status page carry counts and states only.
5. **Ordered, idempotent upload.** Head-of-queue, one at a time; the idempotency key is `kx1:` + SHA-256(instrumentId, NUL, exact payload), stable across crashes. Retryable failures stop at the head with exponential backoff and full jitter plus a circuit breaker; permanent 4xx go to the dead-letter store (requeueable). A cloud-side FAILED parse still counts as delivered (the Lab stores it).
6. **Credential lifecycle.** Enrolment by one-time code (PROPOSED endpoint, see below) or by setting the credential issued in the Lab app (works with today's API). Rotation without downtime: the operator stages the new key while the agent runs; it is tried first, the old key is the fallback, it is promoted on first success; the cloud's grace window covers the gap and `usedPreviousKey` is surfaced. After repeated 401s with a failing heartbeat the agent declares the credential revoked or rejected, stops uploading, keeps all data, says so on the status page and resumes by itself when a new credential is stored. An expired key (`GATEWAY_KEY_EXPIRED`) stops the same way with a "rotate" message.
7. **Signed requests (additive).** `x-gateway-timestamp`, `x-gateway-nonce`, `x-gateway-signature: v1=HMAC-SHA256` over method, path, timestamp, nonce and body hash, keyed with SHA-256(gateway key), the value the API already stores. The current API ignores these headers; the key header remains the authentication. The signature adds integrity, freshness and replay detection once the API verifies it.
8. **Release integrity.** An Ed25519-signed release manifest (pinned public keys, key revocation list, no downgrade, per-file SHA-256, path-escape refusal) is verified before anything is staged. The agent verifies and reports; it does not download or switch versions by itself.
9. **Stated contract gaps (PROPOSED, not built in the API):** `POST /analyzers/gateway/enrol` (one-time code exchange) and `GET /analyzers/gateway/worklist`. The local stub implements them so the agent side is tested; they need an ADR-081 follow-up in the API. Worklist answering to device host-queries is not wired.

## Alternatives rejected
- **Inbound tunnel or VPN into the lab** (rejected: widens the lab's attack surface, needs network changes at every site).
- **Posting directly from analyzers or middleware** (rejected: most devices cannot do HTTPS and cannot buffer; no ordering or dedupe).
- **SQLite/SQLCipher queue** (rejected for now: a native dependency on lab PCs; per-message sealed files are simple, crash-safe and inspectable by count).
- **Interpreting results at the edge (unit conversion, code mapping)** (rejected: clinical interpretation stays in the Lab where it is audited and governed).

## Consequences
- Nothing here is evidence that any analyzer works. Every vendor in `_docs/lab/LAB_HARDWARE_COMPATIBILITY.md` is at best FIXTURE_TESTED against synthetic messages; `HARDWARE_VALIDATED: none`.
- The agent is not yet packaged as a signed installer or Windows service; install notes use a service manager and a signed folder release.
- Found while testing against the real API parsers: the HL7 escape `\S\` in a unit (for example `x10\S\9/L`) is passed through undecoded, and the API does not validate a unit against the analyte. Both are Lab API follow-ups, not agent behaviour.
- Needs physical devices and a pilot lab before any compatibility claim: see the "what needs physical devices" section of `LAB_GATEWAY.md`.
