# Financial Intelligence: qualification (V4.2 FINAL, shared layer, 9 Dec 2026)

**Verdict: PARTIAL. Production NO-GO.** The shared layer is BUILT and FIXTURE_TESTED. No product has adopted it, there is no route or screen, and nothing is deployed. It is not VERIFIED_COMPLETE.

Package `@kiorex/engines` 0.22.0. Contract: [integration contract](FINANCIAL_INTELLIGENCE_INTEGRATION_CONTRACT.md). Action center: [qualification](BUSINESS_ACTION_CENTER_QUALIFICATION.md).

## What existed before
`business-metrics.ts` (0.18.0): booked vs cash, ageing, gross margin completeness, a status-only action lifecycle. No product imported it (searched all six product repos and platform at HEAD). It is kept; its action lifecycle is superseded.

## Evidence

| Requirement (master prompt 29-32) | Where | Test (`platform/test`) | Status |
|---|---|---|---|
| Definitions: formula, basis, currency, period, org/branch, sources, freshness, completeness, actual/estimated | `fi-metrics.ts`, 14 metrics | `fi-metrics-detectors` | FIXTURE_TESTED |
| No invented costs; missing source is not zero; no statutory claim | same | same | FIXTURE_TESTED |
| Ten leakage detectors; facts separate from possible causes; unchecked sources reported | `fi-detectors.ts` | same | FIXTURE_TESTED |
| Command center questions; viewer org, permission and branch checks | `fi-command-center.ts` | `fi-twin-briefing` | FIXTURE_TESTED (view model only) |
| Digital twin: all ten scenario types, assumptions, sensitivity, limitations, never executes | `fi-twin.ts` | same | FIXTURE_TESTED |
| Daily and weekly AR/EN briefing, MessagingHub shape, dry run by default, nothing sent | `fi-briefing.ts` | same (`localProblem` accepts the request) | FIXTURE_TESTED |
| Packaging | tarball smoke-installed in an empty project, required and type-checked | manual, 9 Dec | FIXTURE_TESTED |

Run: `PG_TEST_URL=... node --test test/fi-*.test.ts`: 26 pass, 0 fail, 0 skipped (private Postgres 16). Without `PG_TEST_URL` the database test is skipped; CI sets none, so the database evidence is laptop-only.

Red then green: the first run failed because the modules did not exist (a weak red). Three later gaps were shown failing by assertion before the fix: reduction-type savings measured as negative, escalation not persisted, English-only finding text.

Commit `94c2e98`. CI: its own run [48369563979](https://github.com/mshall/kiorex-workspace/actions/runs/48369563979) was cancelled by the next push; run [48369598852](https://github.com/mshall/kiorex-workspace/actions/runs/48369598852) on `3d2565d`, which contains it, succeeded (364 tests, 360 pass, 0 fail, 4 skipped; files needing `kiorex-erx-core` and the database test did not run there). Tarball `kiorex-engines-0.22.0.tgz` sha256 `43c68440831dcacc56e2dbd9afd4e86b5a254bb2a13b962f3b89843c731e96f6`.

## Gaps
1. No adoption: no adapter, route, UI, flag or role mapping in any product.
2. MessagingHub templates `fi.briefing.daily` / `fi.briefing.weekly` are not registered, so the hub would refuse them; no scheduler.
3. No UI components, only the view model and labels. Metric `basis` and `formula`, notes, twin assumptions and limitations are English only.
4. Detector thresholds are call parameters; there is no stored per-organisation setting.
5. The twin is a linear one-period model with no elasticity, seasonality or tax.
6. Correctness of coverage and facts depends on each adapter; needs reconciliation tests per product on real data shapes.
7. No `@kiorex/contracts` schema or events for these types.
8. No AI explanation layer (none was required for the figures, and none may fabricate them).

## Full governance suite
`npm test` in `platform/` with the sibling checkouts: 409 tests, 404 pass, 4 fail, 1 skipped, measured before the last change (Arabic text). The same 4 fail without this work (clinic duplicate ratchet, contracts event drift, registry snapshot, clinic tenancy GLOBAL list), against local sibling checkouts that may be stale. None names an `fi-` file. They belong to the architecture/CI owners.
