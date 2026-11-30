# Kiorly Dental: golden-path metrics (30 Nov 2026)

This is an honest record of running the Kiorly Vertical Framework (KVF) golden path (`HOW_TO_ADD_A_VERTICAL.md`) for the fifth vertical. Every number was measured in this run. Nothing is estimated, and no effort-reduction percentage is claimed.

## Steps as run

| Step | Command or action | Result |
|---|---|---|
| Scaffold | `npm run scaffold -- dental "Kiorly Dental" "كيورلي لطب الأسنان" <25 capabilities>` | 0.12 s, 4 files, 57 lines |
| Scaffold conformance | `node --test test/*.test.ts` | **FAILED** with `AI_FLAG@featureFlags`. KVF 1.1 does not emit the `<id>.ai` flag when `ai-integration` is requested, although the guide says "passes validation on generation". Fixed in KVF 1.2.0, with a regression test. |
| Workspace install | `npm install` | **FAILED** with a 404 on `@kiorly/vertical-framework@0.1.0`. KVF had moved to 1.1.0, but radiology-domain, the radiology API and the scaffold template still pinned 0.1.0, so a fresh install was already broken at `18cccc3`. Fixed with `"*"` workspace ranges and in the scaffold template. |
| Manifest | `packages/dental-domain/src/manifest.ts` | 98 lines; `validateManifest` returns no issues; `runConformance` passes all four modes (two structures × Kiorex connected or disconnected, plus outage, every flag off, missing entitlement and each marketplace switch) |
| Domain code | 16 modules in `packages/dental-domain/src` | 1,182 lines of source, 412 lines of tests, 31 tests |
| Registry | `test/registry.test.ts` at the repo root | Radiology and dental register together with no event collision |
| Fitness functions | `test/architecture.test.ts` | Applied to dental automatically (layer imports, no I/O, no cycles, manifest plus conformance present, no tax-authority code, no clinical-AI enabling). The PHI-free event check was extended to dental. |
| Whole repo | `npm run typecheck && npm test` | 148 tests pass after the dental core commit `7010894`; 181 after the API slice `d2143f1` (dental API: 1,707 lines including migration and tests, 33 e2e tests) |

## Reuse

| Measure | Value |
|---|---|
| Capabilities consumed | 29. Of these, 25 are existing catalogue entries and 4 are new in KVF 1.2 (`specialty-charting`, `multi-session-plans`, `external-work-orders`, `diagnostic-imaging`). |
| Shared-engine ports | 11. Nine are EXISTS_REUSE (appointments, patient, imaging, eRx, pathology lab order, referral, Pay, notifications, audit), one is EXISTS_EXTEND (inventory) and one is NOT_BUILT (insurance, Phase 1). |
| KVF symbols used by dental | 16 distinct functions or types from 10 of the 16 dental modules: state machine, charting snapshot, plan and work-order primitives |
| Re-implemented shared engines | 0. Dental owns no appointments, patients, invoices, payments, PACS, viewer, eRx or lab order. |

## Existing modules changed

| Module | Change | Lines |
|---|---|---|
| KVF (`packages/vertical-framework`) | Additive 1.2.0: 5 new files (`state-machine`, `errors`, `charting`, `plans`, `work-orders`), 4 catalogue entries, scaffold AI-flag fix, dependency range, version | 252 new source lines plus about 20 changed; 1 new test file with 4 tests |
| Radiology domain and Radiology API | `package.json` dependency range only (`0.1.0` to `*`) | 0 source lines |
| Repo root | `package.json` scripts, `architecture.test.ts` (dental PHI check), new `registry.test.ts` | about 25 |
| Clinic (`clinics-management`) | New pure bridge module and its test, six flag keys in the registry, docs. No `schema.prisma`, `openapi.json` or `app.module.ts` change. | 7 files, +323 / -3 |
| kiorex-contracts | Six catalogue entries, a product type, regenerated constants, tests, changelog | Minor 1.20.0, additive |
| kiorex-platform | Dental category as a filter over existing listings, flag, web tile, tests | 1 commit |
| kiorex-account (Kiorly site) | Product card EN and AR | 1 commit |
| kiorly (staff app) | Module, 3 screens, i18n, registry hook, tests | 12 files, +562 / -7 |

## What KVF did not cover (each vertical still builds)

This is the domain itself: tooth numbering, surface validity, dentition rules, perio arithmetic, procedure catalogue, specialty records, sterilization logic, listing de-duplication, localization strings and the API slice with its tables, RLS and tests. That matches the guide's "per new vertical you still build" list.

## Lessons fed back

1. Scaffold output must be validated in KVF's own tests for every capability combination, not only the reference one. A regression test now covers `ai-integration`.
2. Internal workspace packages should never pin a version. `*` is now used everywhere, including the scaffold.
3. The state machine was copied once (Radiology) before a second vertical needed it. It now lives in KVF; Radiology's adoption is a separate refactor (follow-up).
