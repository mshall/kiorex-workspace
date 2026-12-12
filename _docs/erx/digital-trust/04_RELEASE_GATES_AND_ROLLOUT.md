# 04 Release gates, Egypt rollout phases, operating modes, regulatory launch matrix

## Gates (spec section 50). Independent; a capability needs every gate that applies to it.

| Gate | Meaning | Evidence that closes it | State 12 Dec 2026 |
|---|---|---|---|
| A Engineering | functional implementation, contracts validated, migrations verified, automated tests pass, performance validated | CI green, migration test from pre-feature dump, scenario matrix 1..40 green or documented-blocked, performance run | OPEN (foundations built; this programme adds the rest) |
| B Security and privacy | threat model, security review, no critical vulnerabilities, privacy assessment, data processing verified | `security/threat-model.md`, review record, PIA inputs, counsel/DPO sign-off | OPEN |
| C Clinical | workflows and safety rules reviewed, knowledge sources validated, doctor and pharmacist workflows accepted | clinical reviewer records per rule set and workflow | OPEN (rules UNREVIEWED) |
| D Regulatory | legal requirements verified, opinions, approvals or determinations, TSP eligibility, fulfilment model, controlled-drug policy, privacy obligations | counsel opinions and regulator determinations on file | OPEN (nothing obtained) |
| E External integration | agreements, official docs, sandbox verified, production credentials, external approvals | register X-01..X-06, X-10 closed with evidence | OPEN |
| F Operational | runbooks, provider onboarding, monitoring, incident response, support training, DR verified, pilot acceptance | runbooks, DR test record, pilot acceptance sheet | OPEN |

## Operating modes (spec section 29), each with its own gates

| Mode | Scope | Gates required | Flag family (all OFF) |
|---|---|---|---|
| A Internal clinical prescription management | structured Rx, approved printing, audit | A, B, C, D (printing/legal wording) | `erx.mode_a.*` |
| B Certified digital signing | personal e-signature via approved TSP | A, B, C, D, E | `erx.mode_b.*` |
| C Closed-network digital dispensing | verification and dispensing across connected facilities | A, B, C, D, F (+E when signed) | `erx.mode_c.*` |
| D Marketplace medication fulfilment | discovery, order, payment, pickup, delivery where permitted | A, B, C, D (fulfilment model, controlled-drug), F | `erx.mode_d.*` |
| E National interoperability | exchange with a national system | A, B, D, E (agreement), F | `erx.mode_e.*` |

A signed prescription never activates mode D by itself.

## Egypt rollout phases (spec section 51)

| Phase | Content | Depends on | Compatible with later phases because |
|---|---|---|---|
| 1 Internal foundation | structured Rx, workflow, catalogue, document, secure verification, print fallback, audit | WP2, WP3, WP4 | uses the same `rx.v2` and token contract |
| 2 Certified digital trust | engine, abstraction, mock, sandbox, doctor enrolment, personal signatures, org seal, verification | WP1, X-01..X-06 | provider replaceable behind the port |
| 3 Closed-loop pharmacy sandbox | ingestion, verification, availability, reservations, partial/full dispensing, history, notices | WP5, WP6 | entitlement ledger reused by 4 to 6 |
| 4 Controlled production pilot | selected licensed clinics, dental providers, pharmacies; restricted categories; monitored | Gates A to F per capability | no new model |
| 5 Approved marketplace fulfilment | discovery, ordering, payments, pickup, delivery where permitted | mode D gates, X-14 | Kiorly Pay unchanged |
| 6 National interoperability | exchange when an official integration exists | X-10, mode E gates | gateway port already present |

## Regulatory launch matrix (spec section 56): Egypt capability by seven separate states

Legend: Y done and evidenced, P partly, N not done, n/a not applicable. This table is the lead's responsibility and is regenerated at each milestone; the first version below is the audit baseline (nothing is production enabled).

| Capability | Implemented | Tested | Clin. validated | Legally reviewed | Reg. eligible | Ext. integrated | Prod. enabled |
|---|---|---|---|---|---|---|---|
| Structured Rx snapshot, hash, immutability (Clinic) | Y | Y | N | N | N | n/a | N |
| Server-attested signature L2 (managed key) | P | P (fixtures) | n/a | N | N | N | N |
| Personal certified e-signature | N | N | n/a | N | N | N | N |
| Verification (public) | P | P | n/a | N | N | n/a | N |
| Pharmacy intake, partial/full dispense, in-pharmacy concurrency | Y | Y | N | N | N | n/a | N |
| Cross-pharmacy entitlement ledger | N | N | N | N | N | n/a | N |
| Controlled-drug hard block | Y | Y | N | N | N | n/a | N |
| Clinical safety rules | P | P | N | n/a | n/a | n/a | N |
| Marketplace order and payment | Y | Y | N | N | N | P (mock providers) | N |
| Delivery of prescription medicines | N | N | N | N | N | N | N |
| FHIR e-Rx resources | P | P | n/a | n/a | n/a | N | N |
| National e-prescription exchange | N | N | n/a | N | N | N | N |
