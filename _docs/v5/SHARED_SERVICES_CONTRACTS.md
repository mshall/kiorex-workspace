# V5 shared services: contracts for product sessions (Parts 13, 14, 15, 16, 18, 21, 22)

Dated 12 Dec 2026. Evidence label for everything below: **BUILT + FIXTURE_TESTED** (pure engines in `platform/engines/`, `node:test` files in `platform/test/`). Nothing is DEPLOYED to a product by this change, no flag is switched, no provider is called. Products consume these through `@kiorex/engines` (camelCase namespaces: `fiRoi`, `benchmark`, `qualityCapa`, `integrationHub`, `migrationImport`, `customerHealth`, `fiTwinMulti`, `aiEval`).

Engine registry: these extend the existing 50 logical engines (Financial Intelligence, Business Action Center, Integration, Quality). No new engine id, no second ledger, no second action state machine.

## 1. ROI and value (`fi-roi`, Part 13)
- A benefit counts toward verified ROI only at evidence state `VERIFIED` and with evidence references. Other states are reported as pipeline, never summed into the verified figure.
- One improvement counts once: benefits sharing a `dedupeKey` collapse to the highest evidence state. Products must set `dedupeKey` from the underlying improvement (for example `expiry-loss:<branch>:<month>`), not from the action id.
- Working capital released is shown apart and is never profit. Staff time is hours unless an approved methodology and rate convert it.
- Money: integer minor units, one currency per report; other currencies are excluded and disclosed.
- `roiBps` is null when the cost scope is not complete or cost is zero. Do not render a missing ROI as 0%.

## 2. Benchmark (`benchmark`, Part 14) — OFF
- `BENCHMARK_OFF` is the only gate value any product may pass until the founder authorises per organisation. The gate needs six true flags; the missing ones are returned.
- Output contains no organisation reference. Cohort minimum 10, consented data only, no mixed metric-definition versions, differencing guard across repeated queries.

## 3. Integration Hub (`integration-hub`, Part 15)
- Lifecycle: DISCOVERED, DOCUMENTED, IMPLEMENTED, FIXTURE_TESTED, SANDBOX_QUALIFIED, PARTNER_VERIFIED, AUTHORIZED_LIVE. One step at a time, each with its own evidence kind.
- UI and sales copy must use `publicLabel` / `claimAllowed`; anything below SANDBOX_QUALIFIED reads PLANNED. No adapter is claimed live.
- Health comes from the last successful communication (`connectionHealth`); a saved configuration is UNKNOWN.
- `MessageGate` gives duplicate suppression, out-of-order buffering, invalid-message quarantine and authorised replay.

## 4. Quality and CAPA (`quality-capa`, Part 16)
- Close only after all actions are done and an independent EFFECTIVE review; an INEFFECTIVE review reopens the plan. Owner cannot approve own plan; action owners cannot review effectiveness.
- Incident records are confidential: `canViewCapa` (same organisation, quality role, owner, or assigned action owner).

## 5. Migration (`migration-import`, Part 18)
- `dryRun` first; `applyApproved` only with the fingerprint of the approved dry run. Duplicates by unique key are held back, never merged. Rows carry provenance and a reversible id.
- Historical documents before go-live are opening balances (`classifyHistorical`); `reconcileOpening` reports differences and never creates a balancing entry.

## 6. Customer health (`customer-health`, Part 13)
- Transparent weighted score; unmeasured components are disclosed and left out; under 60% measured weight returns INSUFFICIENT_DATA. Logins earn no credit. Never restricts service.

## 7. Multi-period twin (`fi-twin-multi`, Part 21)
- Monthly rows, seasonality, growth, ramp-up, collection lag, low/base/high. Always `ESTIMATE`, `executes: false`. Hard ceilings and negative cash make a scenario `INFEASIBLE`.

## 8. AI evaluation (`ai-eval`, Part 22)
- Scores recorded outputs against labelled cases; no model call. Injection and unauthorised-tool cases need 100%; thresholds apply per language so Arabic cannot hide behind English; a missing recording fails. Fingerprint the held-out set before tuning.

## Not done here (honest list)
- No product wiring, UI, API routes or migrations yet; no real cohort data; no live adapters; no real fiscal submissions.
- Qualification result JSON files for Parts 13 and 22 need real runs against product data or recorded model outputs and are therefore **UNVERIFIED / not produced**.
