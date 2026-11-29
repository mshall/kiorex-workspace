# ADR-065: The Laboratory Engine is the existing kiorly-lab domain, extended by module

**Status: Proposed 30 Nov 2026 (architecture recommendation of the Laboratory programme; no code depends on it yet).**

## Decision
1. No new lab microservice. `kiorly-lab` is the Laboratory Engine for standalone and connected modes (`Tenant.integrationMode`), as the Pharmacy engine is for pharmacies. New capabilities are Nest modules in `kiorly-lab` with additive migrations.
2. Kiorex remains an optional channel through the existing HMAC integration and transactional outbox. Three independent per-tenant participation switches (marketplace, verification network, B2B referral) replace the single mode switch for network features (D-L05); disabling one never deletes or hides records.
3. Shared engines are reused, not copied: Pay and commissions stay in the Kiorex platform, identity in Passport, messaging through the communication layer, reference catalogues per ADR-063, the report and order verification pattern per ADR-064 and the eRx documents.
4. Authority for each object is single (table in `_docs/lab/LAB_BACKLOG.md` section 1.3). Safety-critical transitions (QC gate, signature, release, critical escalation) stay synchronous and database-enforced; events carry notifications and copies, never the only copy of a safety decision.
5. A cloud-agnostic **Lab Gateway** agent (outbound-only, encrypted local buffer) is a separate deployable but not a separate backend: it posts to Lab's ingest endpoint with a per-gateway credential. Device validation status is recorded honestly as SIMULATED, PROTOCOL_TESTED or HARDWARE_VALIDATED.

## Alternatives
Separate lab service and database (rejected: no-new-service direction, cross-DB consistency for QC and release); merging the Lab into the Kiorex platform (rejected: breaks standalone independence).

## Consequences
Per-module ownership map and critical path are in `LAB_BACKLOG.md`. Changes to `kiorex-contracts` merge first for anything cross-product.
