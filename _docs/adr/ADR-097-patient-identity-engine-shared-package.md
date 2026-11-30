# ADR-097: Patient identity engine as a shared pure package, per-product registries

**Status: Accepted (30 Nov 2026, founder instruction: "Proceed with ADR").** Repo `mshall/kiorex-patient-identity` is PUBLIC (founder decision, to use unlimited GitHub Actions); it holds no secrets and only synthetic test data.

## Context

The patient identity and onboarding master prompt (30 Nov 2026) asks for one engine across Kiorly Clinic, Pharmacy, Lab, Radiology and Kiorex, with a Master Patient Index (MPI), and every vertical still working without Kiorex. KX-01/KX-08 forbid shared databases and cross-product source imports. Before this ADR, each product matched patients its own way, and several attached a new booking to any patient with the same phone number. That attached a child booked from a parent's phone to the parent's chart (see `_docs/identity/PATIENT_IDENTITY_GAP_ASSESSMENT.md`).

## Decision

1. The engine is the pure TypeScript package `@kiorex/patient-identity` (repo `kiorex-patient-identity`), vendored as a tarball like `@kiorex/erx-core`. It does no I/O, reads no environment and has no framework.
2. Each product keeps its own registry. The MPI is scoped to the tenant (organisation). Products never match against another organisation's patients.
3. Matching rule shared by all products: `VERIFIED_EXISTING` only through an agreeing strong identifier (national ID, passport or external ID). Name, date of birth and phone, alone or together, can reach at most `POSSIBLE_MATCH`, for a human to decide. Records are never merged automatically.
4. Intake rule shared by all products:
   - **Reuse an existing record only when:**
     - the external ID is equal, or
     - the national ID is equal and there is no sex or birth-date conflict, or
     - the phone is the same, the full name agrees (given and family name) and there is no conflict.
   - **Otherwise:** create a new record and audit `*_SHARED_PHONE*` (IDs only).
5. Cross-organisation identity reuse happens only through the Kiorex Digital Health Passport. That is a short-lived, single-use, provider-scoped `kxhp1` token that carries no demographics. The patient approves sharing with each provider, and only the granted fields are released. Each provider gets its own pseudonymous ref. Medical history is never released this way.
6. An Egyptian National ID check is a format check: century, real date, governorate and sex digit. The check digit is not verified, because no official algorithm is published. It is labelled "format check only, not government verified" everywhere.
7. OCR and speech: the engine turns text into a draft deterministically and never invents a value. An approximate age never becomes a date of birth. The OCR and speech-to-text engines are adapters (mock until a self-hosted model is chosen and hosted in Egypt).

## Alternatives

- **A central identity service with one patient table:** breaks database ownership and the standalone mode (Mode A).
- **Matching inside Kiorex for all providers:** breaks tenant isolation (Mode D) and makes every vertical depend on Kiorex.

## Consequences

- A rule fix ships as a package release vendored into every product (0.1.1 already did this for given-name skeletons).
- Event schemas and the four Clinic flags still need a `kiorex-contracts` minor release. Until then, events go to the audit trail only.
- Thresholds are calibrated only on a synthetic 50,000-record benchmark (`kiorex-patient-identity/bench/RESULTS.md`). A representative synthetic Egyptian dataset is still needed before claiming accuracy.
