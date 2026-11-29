# ADR-086: Clinic electronic lab order reuses the eRx snapshot pattern

**Status: Accepted (30 Nov 2026), engineering defaults pending founder decisions D-L02 and D-L04.**

## Context
L-P1-1 needs a signed-equivalent, immutable, versioned lab order. The Clinic already has the eRx pattern: canonical JSON, SHA-256, version chain, DB immutability trigger, token revocation, prescriber gate, outbox events (ADR on eRx P0). Contracts 1.17.0 adds `LabOrderIssued`, `LabOrderCancelled`, `LabOrderSuperseded` and the inbound lab events.

## Decision
- New `LabOrderSnapshot` (one row per version of a `ClinicalOrder`), same primitives as the Rx snapshot (`canonicalJson`, `sha256Hex`, `snapshotIntegrityOk` imported from `rx-snapshot.ts`, not copied) and an immutability trigger. Trust level is `PLATFORM_ATTESTED` and is never called a legal signature (D-L04 default).
- Issuing is a new path (`POST /clinical/lab-orders/:id/issue`); the old free-text `orders` and `handoff` routes are untouched. The gate has its own setting `Tenant.labOrderRequireVerifiedPrescriber`, default **ENFORCE for every organisation** (fail-closed), using the same `assessPrescriber` rule as Rx.
- Issue, amend and cancel run in one transaction under a row lock (`SELECT ... FOR UPDATE` on the order), so double issue and double cancel are idempotent and produce one event.
- Validity: market pack `clinicalConfig.labOrderValidityDays` (1 to 365), default 30 days, STAT capped at 2 and URGENT at 7. Never open-ended.
- Restricted and controlled tests: table `LabTestPolicy`; platform default rows BLOCK (HIV, toxicology, paternity, genetic, karyotype); only the organisation's own ALLOW row authorises. Placeholder until D-L02.
- Catalogue: the Clinic's `ServiceCatalogItem` plus `LabTestMapping` (LOINC, lab code, provenance). No LOINC data is bundled; free text is allowed and flagged `unmapped`.
- Inbound lab events arrive on a signed marketplace route and are idempotent per event key. Values are stored only while the patient's LAB_RESULTS consent is active. A withdrawn report is marked `WITHDRAWN`, never deleted.
- Trends compare like with like: same analyte, same normalised unit, same method; no unit conversion.

## Alternatives
A separate order service (rejected: no-new-service direction); extending the Rx tables (rejected: different lifecycle and consumer); a legal signature now (rejected: D-L04 default, no provider).

## Consequences
Lab and Kiorex must echo our order id as `sourceRef` in `LabOrderStatusChanged` so the Clinic can learn the lab's own order id (NEEDS_HUMAN). Critical acknowledgement is recorded locally only; no contract event carries it back yet.
