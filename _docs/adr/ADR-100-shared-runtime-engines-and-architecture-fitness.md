# ADR-100: Shared runtime engines, a fixtures-only test kit and architecture fitness

**Status: Accepted (1 Dec 2026), founder decision: each vertical is a strict, loosely coupled modular monolith and no engine code is repeated across verticals or modules.**

## Context

ADR-099 published `@kiorex/engines` with pure decision logic only. The Phase 0 engine work then added reusable *runtime* code inside products: the audit hash chain with seal and verify (E48), the idempotent inbox run and replay (E46), request statistics with the availability SLO report (E50, already copied from Lab), the maker-checker decision (E22), the policy parity helper (E02), and three bulky test suites (tenant-isolation sweep E03, route policy coverage E02, ledger invariants E31). Each was written for one product and would have been copied into the next. Three more engine sessions were about to do exactly that.

## Decision

1. **Engines stay pure and gain ports.** An engine is pure logic plus a small interface for storage and clock; the product supplies an adapter over its own database. New engines in `platform/engines` (package `@kiorex/engines` 0.2.0, additive, no breaking change):
   - `auditChain`: `GENESIS`, `stableJson`, `canonicalRow`, `chainStep`, `chainOver`, `sealAudit(store, orgId, {marginMs})`, `verifyAudit(store, orgId)`, port `AuditStore`, test oracle `MemoryAuditStore`.
   - `inboxRunner`: `InboxRunner` (`register`, `run`, `deliver`, `replay`, `replayAndApply`), port `InboxStore<Tx>`, oracle `MemoryInboxRunnerStore`. Retry maths is `eventInbox.backoffMs`, not repeated.
   - `requestStats`: `ApiStats`, `pct`, `availabilityCounts`, `availabilityReport` (the body of `/ops/slo`).
   - `makerChecker`: `decideMakerChecker(item, checker, pendingState)`.
   - `policy` gains `policiesFromRoles` and `parityMismatches`.
2. **A fixtures-only test kit**, subpath `@kiorex/engines/testkit` (source `platform/testkit`): `tenantSweep` (E03: OpenAPI routes, id inventory, leak detector, cross-tenant, low-privilege, widening and unauthenticated sweeps), `routePolicy` (E02: default-deny audit, a Nest adapter with the framework injected so the kit imports none), `ledger` (E31: exact decimal-string arithmetic and the money invariants), `archFitness` (below). A product supplies only fixtures and bound callers.
3. **Architecture fitness**, one implementation (`platform/testkit/arch-fitness.ts`) run in `platform` against every product and in each product repo against itself:
   - **E1** engines import only other engines and `node:crypto` (allow-list), and touch no process, env, fetch or require.
   - **P1** products reach engines only through `@kiorex/engines` or `@kiorex/engines/testkit`; no deep path, no relative path into the engine sources.
   - **M1** a module talks to another module only through its public surface (`index`, `*.module`, `*.service`, `*.port`, `*.types`, `*.contract`).
   - **D1** no function body repeats a known engine function: token hash and an identifier-erased structure hash over the type-erased code, fingerprints shipped as `dist/fingerprints.json` so a product needs no engine sources.
   Existing violations are kept by name in `platform/test/arch-baseline.json` (a ratchet): a new violation fails, and a fixed one must be removed from the list, so it only shrinks.
4. **Rule for every session:** before writing reusable runtime code, look in `@kiorex/engines`; if it is missing, add it there (with a port) and adopt it. A product-local copy fails D1.

## Alternatives

A second package for runtime code (rejected: one version to bump, one tarball per product). Putting the kit in each repo (rejected: that is the duplication being removed). Enforcing M1 as zero-violation today (rejected: Pharmacy 22, Lab 16 and Clinic 436 existing deep imports; the ratchet makes them visible without blocking work).

## Consequences

Products depend on the new tarball (0.2.0) and write adapters of roughly 30 lines (`AuditStore`, `InboxStore`) instead of owning the logic. Lab still holds a copy of `ApiStats` and Clinic, Lab and Radiology have no audit verifier or inbox runner yet: they adopt, not copy. G-01..G-08 stay open except where a product has migrated (see the engine integration plan).
