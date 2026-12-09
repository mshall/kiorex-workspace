# Kiorly Lab: V4.2 FINAL qualification

Date: 9 Dec 2026. Repo `kiorly-lab`. Baseline `dca9505`. Build SHA: `0489a9b`; verified in CI and deployed to kx-test as part of `5a7b0e6` (later commits by other sessions).
Scope: master prompt section 35. Production is NO-GO. Launch-locked flags stay OFF. Synthetic data only; analyzers are simulator and fixture only.

Levels are from `MATURITY_RUBRIC.md` and are the implementer's own claim, **not a score**: the independent qualification workstream scores. Nothing is claimed at L4 or L5: a successful kx-test deploy was seen, no signed-in verification or recovery measurement was done.

## Built in this pass

| Capability | Claim | Evidence |
|---|---|---|
| One current result per order item and analyte (database index); corrections compare-and-set; repeat analyzer values cannot create a second current result | L2 | migration `20270510090000_lab_integrity`; `test/lab-integrity.e2e.test.ts` |
| Analyzer messages left unprocessed by a crash are processed once; unmatched assignment is one transaction; a barcode that matches two labs is refused as ambiguous | L2 | same file |
| Westgard evaluation serialised per instrument and analyte | L2 | same file |
| Auto-verification rules need approval by a second, signatory user before they apply; a change withdraws approval. Rules stay OFF | L2 (API only, no approval screen) | `analysis.e2e.test.ts`, `lab-integrity.e2e.test.ts` |
| Financial Intelligence read model: booked revenue, cash, receivables, reagent and send-out cost, margin, cost per test, instrument activity and utilisation, turnaround; formula, basis, source, freshness, drill-down; unknown is not zero | L2 | `business/intelligence.service.ts`; `test/intelligence.e2e.test.ts` |
| Command Center screen (AR/EN) | L2; screenshots checked in both languages, no browser test of this screen | `web/src/features/finance/CommandCenterPage.tsx` |

## Section 35: what already existed

Present in code with their own tests; not rebuilt, and not re-qualified beyond the full suite: registration and catalogue; orders and electronic orders; accession, barcode and specimen scan; collection, home collection, manifests, couriers, public tracking, storage, retention and disposal, recollection; analyzer gateway; QC with Westgard rules and Levey-Jennings charts; delta check; critical alerts, on-call, acknowledgment and outage handling; validation, release, corrected reports, report revocation and verification; reagent and inventory; central lab network; microbiology and histopathology.

## Test results (local, private database)

- API: 516 tests, 515 pass, 1 skipped, 0 fail on the second full run. The first full run had 2 failures in `comms-hub.e2e.test.ts` (passes 12/12 alone): treat as flaky under load, not fixed.
- Web unit: 166 pass. Typecheck, lint, `docs:check`, OpenAPI + Redocly, build, dev-test-user check, Pay compatibility: pass.
- Web Playwright suites were not run locally; they ran in GitHub CI on `5a7b0e6`.
- CI: https://github.com/mshall/kiorly-lab/actions/runs/48373185767 (success). Deploy to kx-test: https://github.com/mshall/kiorly-lab/actions/runs/48374932883 (success). The CI run for `0489a9b` itself was cancelled by a later push.

## Shared Financial Intelligence adoption (added 9 Dec 2026)

`@kiorex/engines` 0.22.0 vendored (tarball sha256 matched the handover) and adopted: Lab adapter over its own tables, the shared Action Center store (additive migration `20270520090000_fi_action_center`), routes `/fi/command-center`, `/fi/refresh`, `/fi/actions`, events and commands, a daily detector run, and the shared view on the Command Center page in AR and EN. New flag `lab.financial_intelligence` is launch-locked **OFF**; while OFF the routes answer 403 `FEATURE_DISABLED`. Commit `6775648`. Level: **FIXTURE_TESTED**; no browser test of the new view, and nothing exercised on kx-test with the flag on.

Roles: view, investigate and execute: owner, director, branch manager, finance. Approve: owner, director. Assign: owner, director, manager. Verify: owner, director, finance. No new role.

Tests added: flag OFF; role allow and deny; another organisation's branch refused; shared net revenue equals Lab's own booked revenue; one action per finding under 3 parallel runs; stale version, maker-checker, unknown assignee, append-only events. Full local run on the pre-rebase tree: 516 unit, 579 end-to-end, 166 web, 0 failed (1 skipped); typecheck, web tests and build repeated after the rebase.

Not done: the weekly or daily briefing message (the shared communication templates are not provided by the platform); simulation (`/fi/twin`); buttons for action commands in the screen (API only); claims, supplier price and instrument-hour detectors (shown as "not checked"); operating expenses are reported as partly known because Lab cannot know that all were entered. Row-level security applies to non-owner database roles only; Lab connects as owner and scopes by organisation in code.

CI passed on the adoption commit: https://github.com/mshall/kiorly-lab/actions/runs/48386806386. The automatic kx-test deploy passed: https://github.com/mshall/kiorly-lab/actions/runs/48388555368 (flag OFF there).

## Gaps left

1. The earlier Lab-only read model (`/finance/intelligence`) still exists beside the shared engine; one revenue figure is reconciled by test, the rest of the two screens can drift. Retire it once the shared view covers its drill-downs.
2. Instrument utilisation is unknown: no available hours are recorded. Reagent cost is not full cost; a zero or missing lot cost is treated as unknown. The read model stops at 5,000 rows per source and says so.
3. No cross-check of the patient ID an analyzer sends against the specimen's patient.
4. No certified analyzer model or hardware validation. **EXTERNALLY_BLOCKED**.
5. Westgard rule set, delta limits, critical limits and auto-verification rules need a named laboratory professional's approval. **EXTERNALLY_BLOCKED**.
6. No screen for the auto-verification approval step.
