# ADR-106: Lab Device Gateway for real analyzers (outbound-only, preliminary results, per-device mapping)

**Status: Accepted (3 Dec 2026), founder decision: integrate the Lab with real analyzers following the recommended approach.** Implemented in `kiorly-lab` as software. Nothing is deployed or installed, and no analyzer is connected; every protocol path is tested against simulators only (`HARDWARE_VALIDATED: none`). The new flag `lab.device_gateway` is launch-locked and OFF by default (contracts 1.41.0). This ADR extends ADR-081 (gateway credential, dedupe, unmatched queue, device registry) and ADR-091 (the outbound-only agent with an encrypted queue). It supersedes ADR-091 item 9, the "worklist answering is not wired" gap.

## Context
The Lab already had two pieces:
- **An agent.** `apps/gateway` terminates HL7 over MLLP and ASTM E1381/E1394. It stores every message encrypted on the lab PC before acknowledging the device, then uploads in order with an idempotency key.
- **The API side.** The API parses ASTM and HL7 ORU, deduplicates messages, and queues observations that match no specimen.

For real analyzers that was not enough. Six things were missing:
- **Orders could not go down to the analyzer.** There was no host query and no OML.
- **File-exporting analyzers and POCT devices had no path in.**
- **Code mapping was laboratory-wide.** There was no per-device mapping with a unit and a measuring range.
- **Device registration lived only in the PC's config file.**
- **The request signature was sent but never verified.**
- **Nothing kept device results preliminary.** An auto-verification rule could technically validate them without a person.

## Decision
1. **One Lab Device Gateway per lab site, on the lab's network, outbound only.**
   - The lab API never connects into the lab network.
   - The only inbound sockets are the analyzer listeners, bound to the analyzer-network address. Wildcard binds are refused by both the agent and the admin.
   - The durable local queue is unchanged (AES-256-GCM, one file per message, ACK only after the durable write). The lab keeps receiving results while its internet line is down, and the agent catches up in order.
2. **Signed channel, now verified.** Every gateway runtime request (ingest, heartbeat, worklist, devices) must carry the ADR-091 signature:
   - HMAC-SHA256 over `v1, METHOD, path, timestamp, nonce, sha256(body)`, keyed with the stored key hash;
   - a 5-minute window;
   - a single-use nonce (table `GatewayRequestNonce`).

   Stable 401 codes: `GATEWAY_SIGNATURE_REQUIRED`, `_STALE`, `_INVALID`, `GATEWAY_NONCE_REPLAY`. Mutual TLS remains a deployment option at the TLS terminator; the application-level signature works with or without it.
3. **Protocols, all behind one adapter pipeline.**
   - ASTM E1381/E1394 over TCP or serial.
   - HL7 v2.5.1 ORU^R01 over MLLP.
   - Result-file drop, in the documented generic CSV or XML layout.
   - POCT1-A (OBS.R01; hello, observation and end-of-topic handling), **optional and fixture-tested only**.

   The Lab API parses all of them (`AnalyzerProtocol` gains `FILE_CSV`, `FILE_XML` and `POCT1A`; `ResultSource` gains `ANALYZER_FILE` and `ANALYZER_POCT`). XML with a DOCTYPE or ENTITY is refused, so no external entity is ever resolved. NUL bytes never reach the Lab.
4. **Host query, by specimen barcode, answered from the gateway's encrypted local worklist.**
   - **ASTM:** a `Q` record gets the host's H/P/O/L answer, with the gateway acting as the E1381 sender. A NAKed frame is retransmitted up to 6 times, and `L|1|I` means no information.
   - **HL7:** `QBP^Q11` (and legacy `QRY^Q02`) gets `RSP^K11`, with QAK `OK` or `NF`.
   - **Pushing orders:** for analyzers that accept unsolicited orders, the gateway pushes `OML^O21` and reports `AA`, `AE`, `AR` or no reply, never assuming delivery.
   - **Offline:** the worklist is refreshed every 60 seconds, and a cached worklist is served for up to 12 hours while the cloud is unreachable.
   - **Privacy:** the worklist carries test codes, priority and an opaque patient reference only. A query is never queued or uploaded.
5. **Results arrive PRELIMINARY.** A result that comes through a gateway is stored as ENTERED, and **auto-verification rules are not applied to it**. A technologist validates it in Lab web. Medical validation, signature and release stay with people, unchanged. Device data alone never releases anything (founder rule).
6. **Per-device test-code mapping in the Lab admin** (`InstrumentTestMapping`). Each mapping records the device code, the analyte, the expected unit and the measuring range (low and high).
   - When an instrument has active mappings, only they resolve its codes.
   - Three cases are held for a person in the unmatched queue, with the reason, and never posted: an unmapped code (`UNKNOWN_TEST_CODE`), a different unit (`UNIT_MISMATCH`), and a value outside the measuring range (`OUTSIDE_MEASURING_RANGE`). The person assigns the observation, optionally naming the analyte, or dismisses it. Both actions are audited.
   - The worklist sends each mapped instrument its own codes.
   - Reference intervals, delta checks and critical flags are applied by the Lab exactly as for manual entry.
   - Every mapping change is audited with its before and after.
7. **Device registration in the Lab admin** (`Instrument.connection`, `Instrument.credentialRef`). It records transport (TCP listen or connect, serial, folder), address or port, serial path and speed, folder, ASTM framing and host-query mode.
   - A device-side credential is stored **only as a reference** (`env://`, `file://`, `keychain://`, `vault://`) that the gateway resolves on the lab PC. A value is refused by the API (`CREDENTIAL_MUST_BE_REFERENCE`) and by a database CHECK.
   - The gateway downloads its site's devices through `GET /analyzers/gateway/devices`.
8. **Flag.** `lab.device_gateway` (launch-locked, depends on `lab.analyzer_interfaces`) gates every gateway runtime route: ingest, heartbeat, enrolment, worklist and devices. Configuration (registration and mapping) is allowed while the flag is off, so a pilot can be prepared. The per-instrument bridge (`POST /analyzers/ingest`) and the simulator stay under `lab.analyzer_interfaces` as before.

## Alternatives
- **Inbound VPN or tunnel into the lab.** Rejected: it widens the lab's attack surface and needs network changes at every site (as ADR-091).
- **Auto-verifying device results when a rule exists.** Rejected by the founder's direction that a technologist validates device results. Auto-verification still applies to manual entries.
- **Laboratory-wide code mapping only.** Rejected: two analyzers can send the same code for different methods or units, and a unit or range check needs the device.
- **Converting units at the edge.** Rejected: clinical interpretation stays in the Lab, where it is audited (as ADR-091). A wrong unit is held for a person instead.
- **Vendor-specific CSV and XML parsers now.** Deferred: one documented generic layout each. A vendor export is configured to it, or its column names are added with a fixture once the vendor's specification is on file.

## Consequences
- **Each analyzer model needs evidence before go-live.** The founder-facing checklist is `_docs/lab/LAB_DEVICE_ONBOARDING.md`. Required: the vendor's interface specification, a validation run at a pilot lab, and the registry status raised to `HARDWARE_VALIDATED` with evidence. Only then may the flag's gate be marked satisfied.
- **Existing gateway installs** would now need the flag and signed requests. There are none; the agent has always sent the signature.
- **POCT1-A is fixture-tested against one generic OBS.R01 subset.** Device-specific DML (directives, operator lists) is not implemented.
- **Out of scope for this decision:** a signed installer and a Windows service for the agent (ADR-091 consequence, unchanged).

## Evidence
kiorly-lab tests on a private synthetic database:
- **API end-to-end.** `device-gateway.e2e` (6 tests) and `device-gateway-flow.e2e` (the full flow through the real agent and a switchable proxy). The flow goes order, analyzer, gateway, preliminary result, validation, signature, release, then to the Clinic and Kiorex, including the structured value. Failure paths in the same run: a garbled frame (NAK, resent), a duplicate result, an unknown test code, and the gateway going offline then catching up, with host query answered from the cache while offline.
- **Existing gateway suites** pass with the flag on and signatures enforced.
- **API unit.** `file-parsers.node.test`.
- **Gateway.** `device-gateway.test` (9 tests): ASTM and HL7 host query, NAK retransmission, OML push, POCT1-A, file drop, config.
- **Lab web.** Playwright `lx-devices.spec`, which covers the connection and mapping dialog.
