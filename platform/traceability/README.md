# Engine, event and flow traceability (Phase A and B of the 50-engines audit, 1 Dec 2026)

One directory, one source of truth for "which engine lives where, who emits and consumes which event, and what each of the six critical flows really does".
It **reuses** the existing registries instead of duplicating them: engine names, maturity and Phase 0 status come from `_docs/phase0/engine-inventory.json`; the
event list, schemas and flag catalogue come from `kiorex-contracts` (`events/index.json`, `flags/catalogue.json`); product manifests stay in `platform/registry`.
Everything else is derived from source by the scanners below and cross-checked by the fitness test.

| Committed file | Content |
|---|---|
| `engine-registry.json` | E01 to E50 ownership, code paths, ports, state owner, persistence boundary, events owned |
| `engine-product-map.json` | 50 x 8 adoption cells (heuristic: path signature) with pinned versions and deployment |
| `engine-dependency-graph.json` | reference and observed edges, **package and module cycles (none found)** |
| `user-flow-registry.json` | six flows, resolved endpoints, as-built and intended diagrams, clinical and financial state machines |
| `event-producer-registry.json` / `event-consumer-registry.json` / `event-contract-matrix.json` | every registered event with emission and handler evidence, unregistered and local-only events |
| `e2e-coverage-matrix.json` | scenario files per flow and mode, candidate pointers for failure paths, no results claimed |
| `engine-readiness-matrix.json` | independent dimensions with the evidence labels |
| `event-discrepancies.json`, `gap-list.json` | findings and the prioritised P0/P1/P2 list |
| `fitness-baseline.json` | ratchet of documented present findings (may only shrink) |

Evidence labels: PLANNED, BUILT, FIXTURE_TESTED, SIMULATED, LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE.
This audit is **static**: it read source at remote tips and ran only the workspace governance suite. No product suite, deployment, flag or live data was touched.

E51 (Health Twin 3D, ADR `health-twin-shared-engine`) is a shared engine **outside** this 50-engine audit and is listed in handbook 03. Including it means changing the engine count in `check.mjs` and regenerating every registry.

## Regenerate

```bash
cd kiorex-v2
node platform/traceability/snapshot.mjs /tmp/trace-snap          # git archive of every repo's origin tip (working trees untouched)
export TRACE_SNAPSHOT=/tmp/trace-snap
for s in scan-events scan-routes scan-adoption scan-packages scan-tests scan-inbound build render-handbook; do node platform/traceability/$s.mjs; done
node platform/traceability/check.mjs                              # fitness check, exit 1 on violation
cd platform && npm test                                           # includes test/traceability.test.ts
```

Without `TRACE_SNAPSHOT` the scanners read the working checkouts (which may lag their remotes). Raw scan output goes to the git-ignored `evidence/`.
Curated judgement lives in `curated/` (engine definitions, event owner map, flows, readiness, dispositions, gaps); the build fails if a flow anchor
(repo + method + path) or event name does not resolve at the audited commit, so curated text cannot name a route or event that does not exist.
