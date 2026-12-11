# Surgical Care & Medical Tourism 2.0: execution checkpoint

**Update 11 Dec 2026:** waves 1 to 6 have first-round code and wave 7 qualification has run; wave 8 (release) has not passed. Current status is in the [requirement registry](SURGICAL_V2_REQUIREMENT_REGISTRY.json), [results](COMPLETE_SURGICAL_V2_E2E_RESULTS.json), [GO/NO-GO](FINAL_GO_NO_GO_MATRIX.md) and [report](../qualification-2026-12-11/README.md). The wave 0 table below is history.

Wave 0 (reconciliation), 10 Dec 2026. Extends Surgical Care V1 (`_docs/surgical-care-2026-12-08/`) and its 9 Dec closure; nothing is rebuilt.

Counts: IMPLEMENTED_UNVERIFIED 6, MISSING 16, PARTIAL 7

| ID | Wave | Capability | Status | Notes |
|---|---|---|---|---|
| SMT-01 | 1 | Canonical practitioner identity registry | MISSING | Kiorex Provider rows are marketplace listing projections keyed by Kiorly listing id; no cross-product practitioner record or licence identifiers |
| SMT-02 | 1 | Canonical facility / branch identity registry | MISSING | facilityRef on surgical rows is an opaque string; no facility record |
| SMT-03 | 1 | Duplicate provider resolution (candidates, merge, unmerge) | MISSING |  |
| SMT-04 | 1 | Practitioner-facility affiliation with counterparty approval and lifecycle | MISSING |  |
| SMT-05 | 1 | Procedure- and branch-specific clinical privileges registry | PARTIAL | Per-case credential and privilege evidence verified by a second principal; shared evaluator in @kiorex/engines surgical-readiness; no standing registry |
| SMT-06 | 1 | Canonical eligibility evaluator with reason codes | PARTIAL | Readiness is evaluated per case; discovery, package, quotation and booking do not consult a registry |
| SMT-07 | 2 | Procedure catalogue with maker-checker publish | IMPLEMENTED_UNVERIFIED | surgical-care procedures routes; covered by platform integration tests, not re-run in this wave |
| SMT-08 | 2 | Surgeon-first / hospital-first / procedure-first discovery | MISSING | No surgeon or hospital profile bound to eligibility |
| SMT-09 | 2 | Surgical case lifecycle and journey | IMPLEMENTED_UNVERIFIED | SurgicalCase, assignment, assessment, discharge, follow-up routes |
| SMT-10 | 2 | Versioned quotations bound to acceptance | IMPLEMENTED_UNVERIFIED | SurgicalQuotation quoteHash, revision, supersedes; fee components not split by responsible merchant |
| SMT-11 | 2 | Facility resource reservation without overlap | IMPLEMENTED_UNVERIFIED | SurgicalFacilityHold, SurgicalFacilityResource |
| SMT-12 | 2 | Clinical readiness independent of payment and travel | IMPLEMENTED_UNVERIFIED | assigned-clinician evidence and step-up |
| SMT-13 | 3 | Medical tourism company onboarding and verification | MISSING | Travel partners are ops-granted scope rows only |
| SMT-14 | 3 | Agency commercial agreements, multi-agency | MISSING |  |
| SMT-15 | 3 | Agency packages, publication, comparison | PARTIAL | SurgicalPackageTemplate is platform-ops authored; no agency owner or responsible party per component |
| SMT-16 | 3 | Agency standalone workspace and private CRM | MISSING |  |
| SMT-17 | 4 | Immutable acquisition attribution and correction | MISSING | GrowthAttributionDecision is marketing attribution, not contractual |
| SMT-18 | 4 | Contractual fee entitlement and agreement snapshots | PARTIAL | commissions and marketplace commission accrual exist for consultations; nothing for surgical or travel agreements |
| SMT-19 | 4 | Completion evidence from independent sources | PARTIAL | clinical procedure phase only; no source provenance or confidence states |
| SMT-20 | 4 | Partner statements and reconciliation | MISSING | generic ReconciliationRun and engines reconcile module to reuse |
| SMT-21 | 4 | Leakage detection rules and revenue-assurance workspace | MISSING |  |
| SMT-22 | 4 | Investigations and commercial disputes | MISSING | ReliabilityDispute and PaymentDispute cover other domains |
| SMT-23 | 4 | Case payment ledger and allocation | IMPLEMENTED_UNVERIFIED | SurgicalPaymentState and Entry; fixture payments only |
| SMT-24 | 5 | Itinerary, hotel, fleet, driver, coordinator management | PARTIAL | SurgicalTravelReservation and disruptions only |
| SMT-25 | 6 | Hospital partner portal | PARTIAL | SurgicalHospitalPortalPage and partner case list |
| SMT-26 | 6 | Surgeon workspace | MISSING |  |
| SMT-27 | 6 | Agency financial intelligence, action center, digital twin | MISSING | shared engines exist; no agency adoption |
| SMT-28 | 7 | Synthetic ecosystem and leakage simulation | MISSING |  |
| SMT-29 | 8 | Release and deployment of V2 | MISSING | kiorex.surgical_care and kiorex.surgical_travel stay OFF (gate locked) |

## Ownership (no Engine 51, no new vertical)

- Identity registry, affiliations, privileges: Kiorex platform, extending E09 Provider Onboarding and E04 Organization; products keep their own records and map to the canonical id.
- Eligibility: one evaluator in the platform, reusing the `@kiorex/engines` surgical readiness and credential expiry modules.
- Fee entitlement and reconciliation: E31, E32, E35. No second ledger.

## External dependencies

- Legal review of referral-related and percentage-based fees (stays disabled)
- Medical tourism operator licensing and travel package rules per market
- Clinical review of privilege requirements per procedure
- Live payment provider (Gate D) and insurer connections
- Real partner agreements and recruitment
- Cross-border medical data approval

## Next

Wave 1: additive registry tables (practitioner, facility, affiliation, privilege), the eligibility evaluator with reason codes, enforcement at package publish, quotation and reservation; all behind the existing OFF flag.

## Final re-run, 11 Dec

Fix and gap pull requests are merged; the whole platform integration suite passes. See the [report](../qualification-2026-12-11/README.md).
