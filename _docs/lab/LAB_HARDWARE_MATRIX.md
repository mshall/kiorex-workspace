# Laboratory programme: hardware matrix

30 Nov 2026. Summary of `LAB_HARDWARE_COMPATIBILITY.md` (the authority for status, rules and vendor-document needs) and `LAB_GATEWAY.md`. **Only SIMULATED and FIXTURE_TESTED may appear in this document. No row is FIXTURE_TESTED today: no vendor interface specification is held. HARDWARE_VALIDATED: none. PROTOCOL_TESTED: none.** Nothing here says a product works, is compatible or certified.

## 1. By manufacturer
| Manufacturer | Status | Raise to FIXTURE_TESTED by |
|---|---|---|
| Roche Diagnostics | SIMULATED | licensed host-interface spec of one named model + permission to keep spec-derived fixtures privately |
| Abbott | SIMULATED | model interface spec (and middleware doc if used) + connectivity licence |
| Siemens Healthineers | SIMULATED | host/LIS manual + connectivity licence |
| Sysmex | SIMULATED | host-interface spec + data-communication option |
| Mindray | SIMULATED | LIS protocol document + LIS communication option |
| Beckman Coulter | SIMULATED | LIS interface spec + licence |
| bioMerieux | SIMULATED | interface spec + microbiology result-structure document (not covered by the generic path) |

## 2. By path (what the simulator and tests exercise)
| Path | Status | Scope |
|---|---|---|
| HL7 v2 over MLLP (ORU^R01, ORM^O01) | SIMULATED | own simulator and synthetic fixtures; cloud parser `parsers.ts` |
| ASTM E1381/E1394 over TCP (framed and raw) | SIMULATED | framing, checksum, retransmit, contention |
| Serial | SIMULATED | in-memory fake; real `serialport` never run |
| Watched folder | SIMULATED | |
| Order download to instruments | not wired | Q-record / HL7 QRY not answered |
| Microbiology structured results | not covered | |

Scenarios the simulator runs: ORU, ORM, ASTM with QC, malformed, duplicate, unmatched specimen, wrong unit, wrong code, device outage, gateway outage and reconnect, replay, revocation, rotation, expiry.

## 3. Cloud registry (`DeviceModel`, ADR-081)
Statuses SIMULATED (default), PROTOCOL_TESTED, HARDWARE_VALIDATED. Raising needs an evidence reference; HARDWARE_VALIDATED needs owner or director and the database refuses it without evidence, validator and date. The UI badge says exactly what was tested. Firmware, option or middleware change resets to SIMULATED.

## 4. Needs from outside
Per model: vendor spec, licence/option, a bench or loan instrument or vendor harness; real serial hardware; pilot lab PC (service wrapper, firewall, time sync, disk encryption); API follow-ups (enrol and worklist endpoints, signature verification); security review and penetration test (D-L11, NH-LB-010, NH-LB-053).
