# ADR-114: Health Digital Twin read foundation

**Status: Proposed (10 December 2026). BUILT and FIXTURE_TESTED in the private engine repository; nothing wired, enabled or deployed.**

## Context
ADR-111 made Health Twin 3D (E51) a shared viewer. The founder's Universal Health Digital Twin specification asks for
a longitudinal, consent-scoped view of a person's records across products, with gated intelligence, without a second
patient database.

## Decision
- E51 gains `@kiorex/health-twin/twin`: a library that rebuilds a bitemporal projection from each product's own
  authorized reads. It stores nothing, emits no platform events and never writes a record; owners keep write authority.
- Access is deny by default: role and purpose, then the product's authorization, then a consent grant (the E19 check
  shape) for dependants and for records held by another organisation.
- The existing `PatientHealthSnapshot` stays the view model, so current screens need no change.
- Anatomy is painted only from source-coded or clinician-recorded body sites.
- Summaries are deterministic and cite their records. Model rephrasing stays off; predictive and simulation functions
  are a registry and a synthetic sandbox whose clinical route refuses to run.

## Alternatives
- A twin service with its own store: rejected, it duplicates clinical records and widens the PHI surface.
- Per-product timelines: rejected, consent, correction and provenance rules would diverge.
- Event sourcing across products: not needed; loaders may return current state or history.

## Consequences
- Each product must supply loaders and server-side composition before showing it. Until then nothing changes for users.
- Reads rebuild the view; long histories need paging at the source.
- No migration. Persisting grants or device readings is a later additive migration in the owning product.
- Details, hazards, evidence and backlog: `docs/twin/` in the private engine repository. Clinical, legal, privacy and
  accessibility sign-off have not been obtained.

## Stages
Gate 1 foundation (this record), anatomy, product wiring behind flags, device ingestion, cited summaries, model
governance, integrated readiness. Higher-risk functions have their own release gates.
