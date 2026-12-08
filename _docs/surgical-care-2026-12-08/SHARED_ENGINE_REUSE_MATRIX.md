# Shared engine reuse matrix — Surgical Care

**Rule:** Do not create a new logical engine solely because this is a new marketplace category.  
**Product ownership:** `kiorex-platform` `surgical-care/` persistence + APIs.  
**Pure helpers:** `@kiorex/engines` **0.19.0** (`surgical-*` modules) — composition, not E51.

| Need | Reuse | New helper (0.19.0) | Notes |
|------|-------|---------------------|-------|
| Journey milestones | E21 pathway patterns | `surgical-journey` | Derived status from coordinated domain states |
| Credentials | `credential-expiry` | `surgical-readiness` privilege checks | Facility + procedure privileges separate from licence |
| Packages / quotes | — | `surgical-package` | Immutable accepted quotations |
| Catalogue | market packs | `surgical-catalogue` | Category enablement per market |
| Travel | — | `surgical-travel` | MANUAL first; no invented APIs |
| AI admin | AI gateway + policy | `surgical-ai-guard` | Deny clinical autonomy |
| Onboarding partners | E09 provider-onboarding | Extend partner kinds in product | Hotels/transport as partners, not hospitals-as-HIS |
| Payments | E30 / Kiorly Pay | allocation helper in package | GMV ≠ revenue |
| Insurance | E34 | — | UNKNOWN until verified |
| Comms | MessagingHub / commsClient | — | Consent + quiet hours |
| Identity / docs | patient-identity + object-store | partner document ACL in readiness | Hotels denied diagnoses |
| Tasks / ops | ops + business-metrics | — | Wire control center later |

## Architecture rationale (why not a new engine number)

Surgical Care is a **cross-cutting product journey** that orchestrates existing verticals and partners. Authoritative clinical records stay in provider products. Shared engines supply pure rules; Kiorex owns marketplace case state. Registering a new E5x would imply a cross-product SoR database — forbidden by ADR-074/096.
