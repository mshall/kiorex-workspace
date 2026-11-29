# Kiorly Lab Gateway: contract and operations

30 Nov 2026. Software: `kiorly-lab/apps/gateway`. Decision: ADR-091 (cloud side ADR-081). Threat model: `LAB_GATEWAY_THREAT_MODEL.md`. Hardware status: `LAB_HARDWARE_COMPATIBILITY.md` (`HARDWARE_VALIDATED: none`). Nothing is deployed or installed anywhere; all data in tests is synthetic.

## 1. What it is
A small agent on a PC in the lab. Analyzers connect to it on the lab LAN (HL7 v2 over MLLP, ASTM E1381/E1394 over TCP), by serial cable, or by dropping files in a folder. It stores every message in an encrypted local queue, then uploads to the Lab API with a per-gateway credential. **It has no inbound port from the internet** and does not interpret clinical content.

```
analyzer --(MLLP / ASTM / serial / file)--> [listener] -> pipeline -> [AES-256-GCM queue on disk] -> uploader --HTTPS--> Lab API /analyzers/gateway/ingest
                                    ^ ACK only after the durable write                      retry, backoff, breaker, dead letters
```

## 2. Device-facing behaviour
| Situation | HL7 v2 over MLLP | ASTM (low level) | Effect |
|---|---|---|---|
| Stored durably | `MSA|AA|<control id>|stored` | ACK (frame carrying the `L` record is ACKed after the write) | queued |
| Identical message already waiting | `AA` "duplicate stored" | ACK | stored once |
| Local queue full or write error | `MSA|AE|...|retry` | NAK | device retries; nothing lost silently |
| Structurally malformed (no `MSH`, no `H` record, empty, oversize) | `MSA|AR` | NAK | not queued; an encrypted copy goes to the dead-letter store |
| Bad checksum, wrong frame number, no ENQ | n/a | NAK | device retransmits; a retransmitted accepted frame is ACKed, never appended twice |
| Line contention (ENQ while receiving) | n/a | NAK | |
| Connection lost mid-message | n/a | n/a | nothing stored; device resends |

The ACK means **stored on the gateway**. It does not mean the Lab accepted or processed it; unknown specimens, unknown codes and QC failures are handled by the Lab (unmatched queue, QC gate) and shown there.

Also supported: ASTM raw records over TCP without ENQ/STX framing (`framing: "raw"`, optional one-byte ACK/NAK reply), serial ports through the `SerialPortLike` interface (in-memory fake included, real `serialport` loaded lazily and optional), and a watched folder (polling; file removed or archived only after the durable write; malformed files removed after an encrypted copy is dead-lettered).

## 3. Cloud contract (paths under the API base URL, e.g. `https://<lab>/api/v1`)
### Existing (ADR-081)
| Endpoint | Request | Notes |
|---|---|---|
| `POST /analyzers/gateway/ingest` | headers `x-gateway-id`, `x-gateway-key`; body `{ instrumentId, protocol, payload, idempotencyKey }` | `idempotencyKey` = `kx1:` + SHA-256 hex of `instrumentId`, NUL, exact payload (68 chars; API accepts 8 to 120). Response: ingest outcome + `duplicateMessage`, `usedPreviousKey`, `unmatched`. |
| `POST /analyzers/gateway/heartbeat` | same headers | `{ ok, gatewayId, usedPreviousKey, serverTime }`. Used to tell a revoked credential from an unreachable cloud. |

Response handling by the agent:
| HTTP | Agent action |
|---|---|
| 200 | acknowledge locally (delete from queue). `duplicateMessage` is counted. A parsed status of `FAILED` is still delivered (stored in the Lab) and counted as `cloudFailedMessages`. |
| 401 `GATEWAY_KEY_EXPIRED` | state `KEY_EXPIRED`: uploads stop, data kept, status says "rotate the key". |
| 401 (generic, covers revoked, unknown id, wrong key, expired grace) | tries the staged key if any; otherwise a heartbeat. Two consecutive 401s with a failing heartbeat: state `CREDENTIAL_REJECTED` ("revoked or rejected"): uploads stop, data kept, status page says so. Resumes by itself when a new credential is stored. A 401 while the heartbeat is unreachable is **not** treated as revocation. |
| 402 / 403 (`PLAN_REQUIRED`, flag off) | state `BLOCKED`, slow retry, status shows the code. |
| 400 / 404 / 413 / 422 | permanent: that message goes to the dead-letter store, the next one continues. |
| 408 / 425 / 429 / 5xx / timeout / network | retry at the head (order kept): exponential backoff with full jitter (1 s to 5 min), `Retry-After` honoured, circuit breaker opens after 5 consecutive failures and half-opens after 30 s. |

### Additive headers (sent now, ignored by today's API)
`x-gateway-timestamp` (ms epoch), `x-gateway-nonce` (random), `x-gateway-signature: v1=<hex HMAC-SHA256>` over `v1\nMETHOD\npath\ntimestamp\nnonce\nsha256(body)` keyed with `sha256(gateway key)` (the value the API already stores as `keyHash`). Reference verifier with skew window and nonce cache: `src/cloud/signing.ts`. The key header remains the authentication; a database leak that exposes `keyHash` must not be enough on its own, so the API must keep requiring the key header when it starts verifying signatures.

### PROPOSED, not in the API (need an ADR-081 follow-up)
| Endpoint | Purpose |
|---|---|
| `POST /analyzers/gateway/enrol` body `{ code, agentVersion }` → `{ gatewayId, key, expiresAt, instruments[] }` | Exchange a one-time, short-lived code created in the Lab app for the per-gateway credential. 401 for unknown, used or expired code. |
| `GET /analyzers/gateway/worklist?instrumentId=` → `{ items: [{ specimenBarcode, tests[], patientRef, priority }] }` | Pending orders for host queries. `patientRef` is opaque. |
Until they exist, use `credentials set` with the id and key shown once in the Lab app. The local stub (`src/simulator/stub-cloud.ts`) implements both so the agent side is tested.

Worklist: `WorklistService` downloads through a `WorklistSource`, caches encrypted, refuses a stale cache (12 h default), and can build an ASTM `O` record; the device simulator provides an in-memory source. **Answering `Q` records or HL7 `QRY` from an analyzer is not wired.**

## 4. Credential lifecycle
1. **Enrol**: `KIORLY_GATEWAY_ENROL_CODE=... kiorly-lab-gateway enrol` (or code on stdin; never on the command line) once the API offers it; otherwise `KIORLY_GATEWAY_ID=gw-... kiorly-lab-gateway credentials set < key-file`.
2. **Rotate without downtime**: in the Lab app press rotate (old key stays valid for the grace window, default 60 min), then `kiorly-lab-gateway credentials stage < new-key` on the lab PC while the agent runs. The agent tries the new key first, falls back to the old one, promotes on first success. The status page warns "stage the new key" while the cloud reports the previous key in use.
3. **Revoke**: in the Lab app. The agent detects it within about two upload attempts, stops, keeps the data and shows it.
4. **Expire** (90 days): same as revoke, with the message "rotate".
All credential material is sealed with the queue key. Keys are never logged and never put on a command line.

## 5. Local data
`<dataDir>/queue/*.q` (sealed messages), `dead/*.dl` (sealed dead letters, reasons sealed too), `corrupt/` (files that fail authentication, counted, never silently deleted), `credentials.enc`, `worklist-*.enc`. Limits: 50 000 messages or 512 MB by default; at 80 % the status page warns; at 100 % devices get AE/NAK. Dead letters are capped (10 000) and the drops are counted. Commands: `dead` (list: seq, time, instrument, reason; no payloads), `dead requeue <seq>`.

## 6. Status page and logs
`http://127.0.0.1:8787/` and `/status.json`, `/healthz`: loopback only (non-loopback bind and non-loopback Host header refused). Counts and states: uploader state and message, circuit breaker, queue depth, bytes, pressure, dead letters, corrupt files, received/stored/duplicate/malformed/backpressure, uploaded, retries, last upload, previous-key warning, listeners. **No patient data, specimen ids, payloads or credentials.** Logs are one JSON line per event with an allow-list of primitive fields; PHI-looking strings are redacted by the logger as a second line of defence.

## 7. Updates
`kiorly-lab-gateway verify-release <dir>` checks `release.json`: Ed25519 signature by a pinned key (revocable by key id), product, not future-dated, strictly newer than the running version, minimum-current-version, every file's SHA-256 and size, and refuses paths that escape the directory. It installs nothing. Procedure: `apps/gateway/RELEASE.md`.

## 8. Test evidence (30 Nov 2026)
`npm run test -w gateway` in `kiorly-lab` (node:test, no network, loopback only). Counts are in the final hand-over report and in the commit messages of `apps/gateway`. The integration file drives simulated devices over real sockets through the whole agent into a local stub of the ADR-081 endpoints that parses with the **real** `apps/api` parsers.

## 9. What needs physical devices or other people
- A real analyzer or a vendor simulator per model; the vendor interface specification and the licence that enables host communication (see `LAB_HARDWARE_COMPATIBILITY.md`).
- Real serial hardware and the `serialport` package on the lab PC OS.
- A pilot lab PC: Windows service wrapper or Linux unit, firewall rules, time sync, disk encryption, keychain or credential-file key provisioning; endpoint security software that may scan the queue folder.
- The API follow-ups: enrol and worklist endpoints, signature verification, `\S\`-style escape decoding in units, unit-versus-analyte validation, and a way to show the gateway's reported state (heartbeat carries none yet).
- Order download to instruments (per vendor), time-zone handling of device timestamps, and microbiology structured results.
- A security review and penetration test of the agent and of the release pipeline; legal review of the data-protection position for the on-premises copy of PHI (encrypted queue).
