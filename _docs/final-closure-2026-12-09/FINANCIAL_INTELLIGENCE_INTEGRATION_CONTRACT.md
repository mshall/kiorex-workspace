# Financial Intelligence: integration contract for the six products

Package: `@kiorex/engines` **0.22.0** (source `platform/engines/fi-*.ts`). Types are the contract; `@kiorex/contracts` is unchanged.
Vendor with `npm run pack:vendor` in `kiorex-engines/`, commit the tarball and its sha256 the way your repo already does.

## What a product implements

1. **`fiCommandCenter.FiAdapter`**: `facts(scope)`, `detectorInput(scope)`, `actions(scope)`. Read-only queries over your own tables.
2. **Action storage**: apply `fiActionStore.FI_ACTION_DDL` then `FI_ACTION_RLS("<your tenant setting>")` as an additive migration; grant the app role `select, insert, update` on `fi_action` and `select, insert` on `fi_action_event`; construct `new fiActionStore.PgActionStore(tenantSql)`.
3. **Routes** (names are a recommendation so UIs can be shared):

| Route | Engine call | Permission |
|---|---|---|
| `GET /fi/command-center?from&to&branch&locale` | `buildCommandCenter` | `fi.view` |
| `POST /fi/twin` | `fiTwin.simulate` | `fi.view` |
| `GET /fi/actions`, `GET /fi/actions/:id/events` | `store.list`, `store.events` (filter by the viewer's branches) | `fi.view` |
| `POST /fi/actions/:id/commands` `{command, expectedVersion}` | `store.run` | per command (`fi.action.*`) |

4. **Daily job**: for each org: `runDetectors`, `store.detect` per finding (random id), `store.escalateOverdue`, then `buildBriefing` + `toCommsRequest` into your existing `CommsOutboxStore`.

## Security rules (yours to enforce; the engine only checks what you pass)

- Build `Viewer` / `Actor` (`id`, `orgRef`, `permissions`, `branchRefs`) from the authenticated session. Never from the request body or query.
- Map `fi.view` and `fi.action.*` onto your own roles. Default to owner / manager / finance only. No role mapping ships with the package.
- Every adapter query is tenant-scoped. `computeMetrics` throws on a foreign `orgRef`; detector rows carry no `orgRef`, so scoping them is entirely yours.
- No patient names or clinical content in `sourceId`, facts, recommendation or measurement text. Use record ids.
- Put the feature behind your own flag, **OFF** by default. Do not add routes to a live pilot without the founder's approval.

## Facts and coverage

- Money: integer minor units. One currency per computation; others are excluded and disclosed, never converted.
- Flow kinds: `occurredOn` is the accounting date. Balance kinds (`RECEIVABLE_OPEN`, `PAYABLE_OPEN`, `CASH_BALANCE`, `INVENTORY_VALUE`): supply **one snapshot as of `scope.to`**, with `occurredOn` = the snapshot date (not the invoice date) on every row.
- `REVENUE_BOOKED` is before discounts. Supply `DISCOUNT` and `REFUND` as their own positive rows.
- Platform SaaS charges are not provider revenue; never include them.
- `coverage[kind]`: set `complete` only when every record of that kind is in your answer; `partial` with `knownBps` when some amounts are unknown; omit the kind when you do not have it. Omitted means UNSUPPORTED on screen, not zero.
- Net operating result appears only when revenue, discounts, refunds, direct cost and operating expense are all `complete`. It is a management figure, not a statement (ADR-011).

## Likely sources per product (verify in your schema; do not invent a source you lack)

| Product | Facts | Detectors |
|---|---|---|
| Clinic / Nurse | invoices, payments, refunds, discounts, expense records if any | unbilled visits or procedures, price list mismatch, discount limit, unmatched payments, claims, rooms |
| Pharmacy | sales, returns, cost of goods (FIFO), stock valuation, supplier invoices | price override, supplier rise, expiry and shrink, duplicate refunds |
| Laboratory / Radiology | orders, invoices, claims, reagent or consumable cost if recorded | unbilled accessions, late claims, modality or analyser utilisation |
| Dental | procedures, invoices, lab and material cost | unbilled procedures, unprofitable procedures, chair utilisation |
| Kiorex patient experience | provider-facing only; no patient-side financial view | none unless it owns the record |

## UI pattern

Render `CommandCenter` as the same ten blocks everywhere: how is the business, what changed, money lost, waste, needs attention, evidence, causes (label them "possible causes"), actions, owners, value delivered. Set `dir` from the view model. Each metric card shows value or "not available", `basis`, period, `freshAsOf`, completeness, ACTUAL/ESTIMATED, and opens `sources` for drill-down. Show `notChecked` rules as "not checked", never as "no problems". Show estimated impact and verified value in separate places.

## Required product tests before claiming adoption

Real-database tests for: the adapter's tenant and branch scoping; one metric reconciled against a hand-computed fixture; one command through your route per permission (allowed and refused); the RLS migration; flag OFF returns not-found.
