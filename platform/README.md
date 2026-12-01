# platform: workspace architecture governance (ADR-074, ADR-096)

Read-only tooling that checks the whole Kiorex and Kiorly workspace against the three-layer architecture. It imports no product runtime code, needs no database and has no npm dependencies. It needs Node 24 or later, for TypeScript type stripping.

| Path | What |
|---|---|
| `registry/facts.ts` | Reads permissions, flags and events from the product sources and `kiorex-contracts` |
| `registry/manifests/*.ts` | KVF manifests for the live products (Clinic, Pharmacy, Lab); Radiology and Dental keep theirs in their own packages |
| `registry/index.ts` | The Phase 0 vertical registry |
| `registry/snapshot.json` | Reviewed snapshot of every vertical's permissions, flags, events and capabilities |
| `test/registry.test.ts` | Validation, four-mode conformance, the hospital mixed-connectivity example, flag and event drift, snapshot |
| `test/fitness.test.ts` | Workspace fitness functions R1 to R14 over every product repo, plus the import-cycle ratchet (mutation-checked) |
| `test/contracts-compat.test.ts` | `kiorex-contracts` at HEAD against the previous release tag: fails on any breaking OpenAPI or event change |
| `kpi/baseline.ts` | Architecture KPI baseline: measured values only |

```
cd platform && npm test          # about 4 s, 24 tests
npm run snapshot                  # after reviewing a permission, flag or event change
node kpi/baseline.ts [--json]
```

Known violations are listed by name and gap id inside the tests (see ADR-096). A new violation fails. Fix it, or write an ADR with `scripts/adr-new.sh` before you add an exception.

## Reference engines (`engines/`)

Dependency-free, I/O-free contracts and test oracles for the capability engines, tested in `test/reference-engines.test.ts` and `test/event-inbox.test.ts`. A product adopts one by implementing its small store or port; none is wired into a live product yet (status: BUILT and TESTED, NOT ADOPTED).

| File | Engine |
|---|---|
| `policy.ts` | E02 Authorization |
| `config-resolver.ts` | E07 Configuration |
| `consent.ts` | E19 Consent |
| `terminology.ts` | E20 Terminology |
| `pathway.ts` | E21 Care Pathway |
| `safety-rules.ts` | E22 Clinical Safety |
| `procurement.ts` | E27 Procurement |
| `reconcile.ts` | E32 Reconciliation and Settlement |
| `claims.ts` | E34 Insurance and Claims |
| `engagement.ts` | E40 CRM and Engagement |
| `ai-orchestration.ts` | E42 AI Orchestration |
| `rag.ts` | E43 Knowledge and RAG |
| `event-inbox.ts` | E46 Event and Messaging |
| `slo.ts` | E50 Observability |
