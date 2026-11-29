# Lab hardware compatibility (Kiorly Lab Gateway)

30 Nov 2026. **HARDWARE_VALIDATED: none.** No instrument of any manufacturer has been connected to the Kiorly Lab Gateway. Nothing in this table is a claim that a product works.

Status vocabulary (same as the cloud registry in ADR-081; the registry can only be raised with an evidence reference, `HARDWARE_VALIDATED` only by the owner or director with evidence):

| Status | Meaning |
|---|---|
| SIMULATED | Only our own simulator exercised the generic protocol. Default. |
| FIXTURE_TESTED | Protocol parsing and framing exercised against fixture messages written from a vendor interface specification that we hold under licence. No instrument involved. |
| PROTOCOL_TESTED | (cloud registry) tested against a vendor-supplied simulator or a bench instrument with a written test report. Not reached by anything in this repository. |
| HARDWARE_VALIDATED | Run on a real instrument at a real site with a signed validation record. **None.** |

## Manufacturer table

"Protocol families" are what the vendor is publicly known to offer in general; it is not a statement about any model, firmware or LIS-interface licence we have. Each row needs the vendor's own interface specification for the specific model before fixtures can be written from it.

| Manufacturer | Status today | What would raise it | Vendor documents and licences required | Notes |
|---|---|---|---|---|
| Roche Diagnostics | SIMULATED | FIXTURE_TESTED once we hold the host-interface spec of one named model | Host interface / LIS specification for the model and software version; a licence or enablement of the host-communication option on the instrument or middleware; written permission to keep spec-derived fixtures in a private repository | Families commonly use ASTM and HL7 through the instrument software or middleware; which one is per model. |
| Abbott | SIMULATED | as above | Interface specification for the model (and middleware, if the site uses one); the vendor's LIS-connectivity licence or service enablement | Often reached through vendor middleware rather than the analyzer directly. |
| Siemens Healthineers | SIMULATED | as above | Host/LIS interface manual for the model; connectivity licence; middleware documentation if used | Often reached through vendor middleware. |
| Sysmex | SIMULATED | as above | Host-interface specification for the model; the vendor's data-communication option; spec permission | Haematology models usually offer ASTM or HL7 host interfaces; per model. |
| Mindray | SIMULATED | as above | Host-interface (LIS) protocol document for the model; the LIS communication option; spec permission | Commonly HL7 over TCP; per model. |
| Beckman Coulter | SIMULATED | as above | LIS interface specification for the model; interface licence or enablement; middleware documentation if used | Per model. |
| bioMerieux | SIMULATED | as above | Interface specification for the instrument and its middleware; connectivity licence; microbiology result-structure document (organisms, antibiotics, interpretations: not covered by the generic OBX path) | Microbiology results are structured beyond plain numeric OBX; the generic path does not interpret them. |

## What "SIMULATED" covers today
The generic HL7 v2 (ORU^R01, ORM^O01) and ASTM E1394/E1381 behaviour implemented in the gateway and the Lab API parsers, exercised by `apps/gateway/src/simulator` and the tests: ORU, ORM, ASTM with QC, malformed, duplicate, unmatched specimen, wrong unit, wrong code, device outage, gateway outage and reconnect, replay, revocation, rotation, expiry. All fixtures are synthetic and not copies of any vendor message.

## Rules
1. Never write "compatible with", "certified for", "works with" or a logo for any manufacturer on the strength of this table.
2. A vendor specification is licensed material: store spec-derived fixtures only in the private repository, state the spec name and version in the fixture header, and keep the licence note next to it.
3. FIXTURE_TESTED is a statement about our tests, not about the instrument. Only a signed validation record from a real site can justify HARDWARE_VALIDATED, and only a person with owner or director rights can set it in the app.
4. A change of instrument firmware, host-interface option or middleware version resets the status to SIMULATED until the fixtures are re-checked.

## Needs physical devices or vendor material (not possible from this repository)
- Per model: the vendor interface specification, the licence or option that enables host communication, a bench or loan instrument or a vendor test harness.
- Real timing, framing quirks (ASTM retransmission, ENQ contention, MLLP keep-alive), character sets, timezone handling, and the behaviour of the instrument when the host NAKs or stays silent.
- Serial hardware: the real `serialport` package on the lab PC OS, USB adapters, flow control, cable pinouts.
- Instrument order download (worklist / host query) per vendor, which is not wired in the agent.
