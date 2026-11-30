# Kiorly Vertical Development Golden Path

Audience: engineers and AI coding agents adding a healthcare vertical (for example Dental, Physiotherapy or Optometry). This guide covers the end-to-end path and its gates. The KVF mechanics (manifest fields, scaffold CLI, primitives) are in [`_docs/radiology/HOW_TO_ADD_A_VERTICAL.md`](../radiology/HOW_TO_ADD_A_VERTICAL.md). The rules are in [Architecture Standards and Engineering Guardrails](ARCHITECTURE_STANDARDS_AND_GUARDRAILS.md).

Worked examples:
- **Reference vertical:** `reference-physio` (SCAFFOLD, never enabled).
- **Radiology:** BUILD.
- **Dental:** BUILD, the first vertical built on this path. Measured results are in `_docs/dental/DENTAL_GOLDEN_PATH_METRICS.md`.

## The 15 steps and their gates

| # | Step | Command or file | Gate (must pass) |
|---|---|---|---|
| 1 | Generate the domain module | `cd kiorly-radiology && npm run scaffold -- <id> "<EN>" "<AR>" cap1,cap2` | Writes 4 files; refuses unknown capabilities; status SCAFFOLD, all flags off |
| 2 | Define the manifest | `packages/<id>-domain/src/manifest.ts` | `validateManifest` returns `[]` |
| 3 | Register the vertical | Add the import to `kiorex-v2/platform/registry/index.ts` (`PHASE0_MANIFESTS`) | `cd platform && npm test`: registry resolves, no event collision |
| 4 | Select shared capabilities | `capabilities` from `CAPABILITY_CATALOGUE` only | Validator `UNKNOWN_CAPABILITY`; a new capability needs its owner engine added to the catalogue and to the ownership matrix |
| 5 | Domain entities | Own database, additive migrations (expand, then contract) | Fitness test: no other product's DB named; your `.env.example` points at your DB |
| 6 | Domain rules | Pure package with no I/O, using the `state-machine.ts` pattern | Radiology `architecture.test.ts` rules (no DB, web or cloud SDK imports in the domain package) |
| 7 | Workflows | Typed state machines, one per concern | Domain tests |
| 8 | Permissions and entitlements | Keys namespaced `<id>.`; `<id>.access` required | Validator; navigation and widgets must reference declared permissions |
| 9 | Vertical UI | Navigation entries and the shared shell; staff app module (no new app) | EN/AR, RTL, light and dark, axe |
| 10 | Service catalogue types | `serviceCatalogTypes`, `marketplace.serviceTypes` | Validator `SERVICE_TYPE_UNKNOWN` |
| 11 | Marketplace integration | `marketplace.eligible`, the `<id>.marketplace` flag (or a `flagBindings` entry) | Conformance: four modes, Kiorex outage, the four switches |
| 12 | External adapters | `adapters` package, behind ports, mock by default | Adapters fitness rule; `validationStatus` never `HARDWARE_VALIDATED` in a manifest |
| 13 | Standard tests | `runConformance(manifest)` in the vertical's tests; `platform` suite | Conformance passed; the workspace fitness test is green |
| 14 | Operational dashboards | `dashboardWidgets`, `reportingCapabilities` | Validator widget-permission rule |
| 15 | Deployment and activation | Flags in `kiorex-contracts/flags/catalogue.json` (additive, minor version); promote SCAFFOLD, then BUILD, BETA, GA | ADR-024 gate evidence before BETA; founder sign-off; never deploy without approval |

## What a new vertical does NOT build
Authentication (Passport), authorization helpers, patient registration and matching (`kiorex-patient-identity`), tenant, organisation and branch management, scheduling (Clinic booking contracts), payments (Kiorex Pay), billing export, notifications (KX-24 adapters), subscriptions (kernel), marketplace plumbing, audit, observability, and deployment (`infra/tofu` modules).

**Honest exception today:** Lab and Pharmacy still carry their own copies of the flag client, outbox, audit, kernel adapter and PSP vendors (G-01 and G-02 in ADR-096). A new vertical must not copy them. It consumes the shared package once that exists, and until then it uses ports with adapters, as Radiology and Dental do.

## Proving reuse (do not invent percentages)
- Run `node platform/kpi/baseline.ts` before and after the new vertical, and record both outputs in the vertical's metrics document.
- Count the files changed outside the new vertical's own package. The target is 0, excluding the registry line and catalogue entries.
- Mark anything unmeasured as "not measured".
