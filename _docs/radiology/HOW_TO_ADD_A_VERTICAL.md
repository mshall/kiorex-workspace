# How to Add a New Healthcare Vertical to Kiorly

Audience: engineers and AI coding agents. Framework: `kiorly-radiology/packages/vertical-framework` (KVF 1.0.0). Worked example: `reference/reference-vertical.ts` (Home Physiotherapy, status SCAFFOLD) and the Radiology manifest `packages/radiology-domain/src/manifest.ts`.

**KVF 1.2.0 (30 Nov 2026, ADR-095):** second worked example `packages/dental-domain` (Kiorly Dental, status BUILD), with measured results in `_docs/dental/DENTAL_GOLDEN_PATH_METRICS.md`. New reusable primitives: `state-machine.ts`, `charting.ts` (versioned, sealed chart snapshots and comparison), `plans.ts` (multi-session plans), `work-orders.ts` (external vendor work orders), plus four capabilities. Use them before writing your own. Scaffolds that request `ai-integration` now validate on generation, and internal dependencies use `"*"`.

## Steps

1. **Pick the id and capabilities.** Kebab-case id. Choose only the capabilities the vertical needs from `CAPABILITY_CATALOGUE` (`src/capabilities.ts`); each entry names the existing engine that owns it. If you need something not in the list, add it to the catalogue with its owner engine; do not build a private copy.
2. **Generate the scaffold.**
   `node packages/vertical-framework/scripts/scaffold.ts <id> "<English name>" "<Arabic name>" cap1,cap2 [outDir]`
   It writes `packages/<id>-domain/{package.json,src/manifest.ts,src/index.ts,test/conformance.test.ts}`, refuses to overwrite, rejects unknown capabilities, and always emits `status: "SCAFFOLD"` with every flag off.
3. **Fill the manifest** (`src/manifest.ts`): permissions (must start with `<id>.`), entitlements (must include `<id>.access`), flags (`<id>.enabled`, `<id>.marketplace`, plus `<id>.ai` if you consume `ai-integration`), navigation and widgets (each must reference a declared permission), service-catalogue and resource types, marketplace block (eligible only with provider verification and at least one service type), integrations (never set HARDWARE_VALIDATED here), config schemas, event contracts (PascalCase, versioned, names unique across verticals), reporting capabilities, dependencies with version ranges.
4. **Write only the domain logic.** Typed, tested modules for what is unique: state machines (reuse `state-machine.ts` pattern, one machine per concern), invariants, guards. Clinical safety rules stay in code: software may flag, a credentialed human decides.
5. **Add domain data models** with additive migrations (expand then contract), own database, no cross-product DB access.
6. **Register**: `new VerticalRegistry().register(manifest)`; `resolveOrder()` fails on missing, out-of-range or cyclic dependencies; `crossCheck()` catches event-name collisions.
7. **Connect shared engines through ports** (`ports.ts` pattern): Pay, Booking, Notification, Document, Identity, Patient, AI. Implement thin adapters; do not re-implement the engine.
8. **Marketplace**: set `marketplace.eligible`, publish service types, and gate listing with `marketplaceDecision` (org, branch, department and service switches, Kiorex flag). Disabling must keep in-flight appointments, unsettled money, audit and clinical obligations.
9. **Run the conformance suite**: `runConformance(manifest)` exercises both structures, both connectivity modes, Kiorex outage, every switch, flags off, entitlement missing. For a SCAFFOLD vertical it proves the vertical is never available. When you promote to BUILD, the full path runs.
10. **UI**: add navigation entries only; reuse the shared shell, RTL and design-system components. No new mobile app per vertical (staff app modules).
11. **Promotion**: SCAFFOLD to BUILD (flags still off, launch-locked) to BETA (named tenants) to GA needs founder gate evidence (ADR-024); never edit a manifest to claim validation.

## What is now reusable versus what each vertical still builds

Measured, not estimated (lines of TypeScript, non-test, 30 Nov 2026). Today each of Lab and Pharmacy carries its own copy of: feature-flag gate (Lab 270, Pharmacy 237), kernel/entitlement adapter (180, 234), outbox (176, 136), audit (80, 76), auth (1228, 1272), Kiorex integration (Lab 822). KVF does not remove those yet (extraction is R-P1-9 and needs FD-R09). What KVF already provides in 527 lines of source: manifest schema and validation, registry, operating-mode and marketplace resolver, scaffold and conformance. A generated scaffold is 57 lines across 4 files and passes validation on generation; the reference vertical manifest is about 60 lines. Per new vertical you still build: domain state machines and invariants, data model, services and API, UI screens, the Kiorex marketplace service type, tests. Not measured and therefore not claimed: any percentage reduction in effort.
