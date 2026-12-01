# ADR-099: Shared engines package (`@kiorex/engines`)

**Status: Accepted (1 Dec 2026, founder instruction to proceed).**

## Context

Phase 0 found the same logic copied per product (G-01 to G-08) and fitness rule R2 forbids one product importing another's source. The reference capability engines (`platform/engines`: procurement tiers and three-way match, reconciliation, SLO burn rate, policy, consent, config, and others) are pure and dependency-free, so they can be shared without sharing any product code.

## Decision

`kiorex-engines/` builds `platform/engines/*.ts` (the single source, tested in `platform/test`) to CommonJS plus type declarations and packs it as `@kiorex/engines`. Products consume it the same way as `@kiorex/contracts` and `@kiorex/pay-contract`: a `file:` tarball committed in the product's `vendor/` folder. `@kiorex/engines` joins the R2 allow-list of published contract and kernel packages. The package contains no I/O, no database access, no product names and no secrets; a product keeps its own stores, money types and HTTP surface and calls the package only for the decision.

First adopters: Pharmacy (PO approval tiers, three-way match), Lab (bank reconciliation matching, SLO burn rate).

## Alternatives

- Copy the logic into each product (what was done before; drifts and multiplies G-01..G-08).
- A shared runtime service (adds a network hop and a failure mode for what is pure maths).
- A private npm registry (no registry exists; the vendor tarball pattern already works with the Dockerfiles).

## Consequences

- A change to an engine needs a version bump (`kiorex-engines/package.json`), a rebuilt tarball and a re-vendor in each consumer; lock files record the tarball hash, so a same-version rebuild is not picked up (learned the hard way).
- Engines stay integer-minor-unit and string-id based; products convert at the edge.
- Existing Clinic code (authorization, consent, config) is not replaced by these engines; they are for new work and for consolidation done product by product with tests.
