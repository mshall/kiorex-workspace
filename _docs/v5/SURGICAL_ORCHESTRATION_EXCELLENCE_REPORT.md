# Surgical Care orchestration: V5 Part 10 reconciliation (Wave 0), 12 Dec 2026

**Method:** reconciled the V5 sections against the Surgical & Medical Tourism V2 registry (29 items, 20 BUILT = fixtures only, 9 PARTIAL, 11 Dec 2026), its GO/NO-GO matrix and the code layout of `kiorly-marketplace` (`apps/api/src/medical-travel`, surgical modules). Nothing was re-run in this pass: every status is carried from those records or from reading code. **No capability is release-qualified (L4); the V2 GO/NO-GO has 0 GO.**

| V5 section | Requirement | Class | Basis | Remaining gap |
|---|---|---|---|---|
| 102 | Surgical Case Command Center | PARTIAL | SMT-09 case lifecycle, SMT-12 readiness, SMT-23 payment ledger, RA layers (API) | no single workspace screen; state machines are separate (correct) |
| 103 | Procedure Package Builder | PARTIAL | SMT-07 catalogue, SMT-15 packages | fee components not split by responsible merchant; contingencies/exclusions disclosure unverified |
| 104 | Surgeon and hospital comparison, same surgeon at several hospitals | IMPLEMENTED_UNVERIFIED | SMT-01..06, SMT-08 (identity, affiliation, privileges, eligibility evaluator, discovery) fixtures | real practitioner data; deployed behaviour not exercised; surgeon screens missing (SMT-26) |
| 105 | OT and resource optimisation | IMPLEMENTED_UNVERIFIED (holds) / EXTERNALLY_BLOCKED (hospital system integration) | SMT-11 holds without overlap | hospital systems integration; anaesthesia/team/recovery capacity not modelled |
| 106 | Preoperative readiness | IMPLEMENTED_UNVERIFIED | SMT-12; payment cannot establish readiness (tested) | clinical governance approval of categories |
| 107 | Surgical Cost Intelligence | PARTIAL | SMT-10, SMT-23, SMT-27 | provider vs Kiorly revenue split by component; no Pay flow creates SURGICAL_FEE intents; fixture payments only |
| 108 | Implant and consumable traceability | MISSING | no registry item or model | needs hospital-record integration; do not invent stock records |
| 109 | Discharge and post-op coordination | PARTIAL | discharge and follow-up routes in SMT-09 | nursing/pharmacy hand-offs not exercised end to end |
| 110 | Quality and Outcome Registry (P1) | MISSING | none | must wait for data volume and risk-adjustment method; never publish raw rankings |
| 111 | Surgical Revenue Assurance, 12 layers | IMPLEMENTED_UNVERIFIED | SMT-17..22 (SMT-21 PARTIAL: rule based, synthetic accuracy) | enforcement against a real partner needs signed agreements and counsel |
| 112 | Acceptance | NOT MET | GO/NO-GO: 0 GO, 13 NO-GO | see activation gates |

## Activation gates (unchanged, closed)
`kiorex.surgical_care` and `kiorex.surgical_travel` stay OFF. Approved fixed fees and percentage-based clinical fees stay NO-GO (counsel, fee schedule). No live PSP. No unapproved referral fees are introduced by V5.

## What V5 adds from this session
- The Autopilot framework (`BUSINESS_AUTOPILOT_ARCHITECTURE.md`) with the surgical playbooks planned in `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` (138): readiness escalation stays at **A2** (a person decides; automation never declares a patient fit), quotation expiry, hold conflict and missing evidence at A3.
- Not built in this pass: quotation rejection route, fee-component split, SURGICAL_FEE Pay intent, surgeon screens, implant traceability, outcome registry. These are the next build items in order of risk.
