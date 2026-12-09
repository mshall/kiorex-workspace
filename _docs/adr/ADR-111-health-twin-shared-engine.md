# ADR-111: Health Twin 3D is a shared engine (E51)

**Status: Accepted (9 December 2026). Implementation BUILT and FIXTURE_TESTED; nothing enabled or deployed.**

## Context
Several products need the same 3D anatomy view of a patient's health record. The founder's specification requires one
product-agnostic, independently versioned shared engine, based on a purchased template whose licence forbids
redistributing the source, in a workspace whose product repositories are public.

## Decision
- Engine **E51 Health Twin 3D**, repository `mshall/kiorex-health-twin` (**private**), package `@kiorex/health-twin` 0.1.0.
- A client library plus a pure server composition function. No new service, store, event or identity.
- Layers: `contracts`, `core` (headless renderer), `server` (consent-scoped snapshot composition), `react` (reference
  dashboard). Products hold only adapters and a route. The engine never imports a product.
- Products keep authorization, consent, records and workflows. Anatomy is linked only from source-coded or
  clinician-confirmed data; nothing is inferred from diagnoses, results or free text.
- Flags default off. Hosts with a strict CSP use the WebAssembly-free model variant; policies are not loosened.

## Alternatives
- A page in each product: rejected, it copies rendering and mapping code.
- A package in `platform/engines`: rejected, this repository is public and the licence and size do not fit.
- A hosted service: rejected, rendering is client-side and no new data store is needed.

## Consequences
- Public consumer repositories cannot vendor the tarball. A private package registry (recommended), private
  repositories, or a separately hosted bundle must be chosen before any consumer branch can be pushed.
- E51 sits outside the 50-engine audit: `platform/traceability` still covers E01 to E50. Adding it there needs the
  audit's engine count changed and the registries regenerated.
- Open: licence confirmations, anatomy assets, clinical review, named owner. Details: `docs/READINESS.md` in the
  engine repository.

## Addendum, 10 December 2026 (0.2.0)
Specialties are modules of this one engine, registered by the host and loaded lazily: no new business vertical,
service or per-specialty package. A module opens only with its flag, permissions, a compatible core range and real
anatomy; anatomy a licensed source lacks stays unavailable. Specialty and full-body models are linked by structure
names, never by overlaying coordinates. Client flags are display switches; patient data needs server-side
authorization before it is wired.
