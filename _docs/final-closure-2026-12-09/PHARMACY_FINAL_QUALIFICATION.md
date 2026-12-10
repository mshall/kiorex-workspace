# Kiorly Pharmacy: V4.2 FINAL qualification

Date: 10 Dec 2026. Repo `kiorly-pharmacy`. Baseline `a21472e`. Build SHA: `436a324` (feature commit `de9ffac`, delivery fix `21a9c5b`, insurance date fix `436a324`; `3022935` on top of `21a9c5b` is the card-kit session's Command Center restyle).
Scope: master prompt section 34. Production is NO-GO. Launch-locked flags stay OFF. No real PHI, payments, claims or messages.

## Levels used here

The brief names L0-L5 without a per-level definition for a capability, so this file uses: **L0** missing; **L1** code only; **L2** persisted with database integrity, authorization and API, tested on a real PostgreSQL; **L3** L2 plus product UI (AR/EN) and a local browser or end-to-end check; **L4** L3 plus deployed and verified at runtime; **L5** L4 plus operational qualification (load, recovery, real users, external authorities).
Nothing is claimed at L4 or L5: no signed-in verification on kx-test was done in this pass.

## Evidence for what was built in this pass

| Capability | Level | Evidence |
|---|---|---|
| Shared Financial Intelligence (`@kiorex/engines` 0.22.0, vendored, sha256 `43c68440…96f6` verified): pharmacy `FiAdapter`, money figures with formula, basis, period, currency, freshness, completeness, source records | L3 | `apps/api/src/modules/intelligence/fi.adapter.ts`, `fi.controller.ts`; `test/v42-intelligence.e2e.test.ts` (reconciled to a hand-built fixture; permission, branch, organisation and flag negatives; unsupported and partial sources not shown as zero) |
| Pharmacy operating figures (9) with formula, basis, source drill-down | L3 | `metrics.service.ts`; same tests (drill-down sums equal the figure) |
| Executive Command Center screen | L3 | `apps/web/src/pages/wc/CommandCenter.tsx`; `e2e/wc-screens.spec.ts` |
| Profitability by medicine, basket, branch | L3 | `GET /intelligence/profitability`; same tests |
| Supplier price comparison from goods received | L3 | `GET /intelligence/supplier-prices`; same tests |
| Forecast evaluation on stockout-adjusted history against naive, 7-day and 28-day averages; weekday method used only when 5% better | L3 for the method, accuracy UNVERIFIED | `forecast.core.node.test.ts` (4, synthetic series). No real sales history exists, so no accuracy claim |
| Business Action Center on the shared state machine and store (`fi_action`, append-only history, RLS), shared supplier-price and stock-loss rules plus 7 pharmacy rules | L3 | `test/v42-intelligence.e2e.test.ts` (parallel refresh and command, maker-checker, assignee and verifier separation, tenant and permission negatives, DB refuses history change, second item per finding, realised value before verification) |
| One open till session per branch; a shift counted once; no sale on a closed shift | L2 | migration `20270520090000`; `test/v42-integrity.e2e.test.ts` (parallel opens, closes, sale-vs-close race) |
| The same supplier invoice (number and value) posted to payables once; a split delivery of equal value needs a reason and `po.approve` | L3 (screen field not browser-tested) | same file (parallel, case and space variants); `Receiving.tsx` |
| Overselling and expired-lot prevention (existing guards, now proven in parallel) | L2 | same file |
| Delivery runs built just before midnight stay nearest-first (the planner's day ends at 24:00; this existed before this pass and failed CI at 23:11 Cairo) | L2 | `delivery.core.ts`; `delivery.node.test.ts`. Runs with time windows keep the real start time (gap 12) |
| Insurance claim batches, yearly plan limit and batch-file dates follow the Cairo calendar day (they used UTC midnight, so from 00:00 to 02:00 Cairo today's claims fell outside today's batch; this predates this pass) | L2 | `common/dates.ts` (`marketDayStart`); `dates.node.test.ts`; `wc-insurance.e2e.test.ts`, also run with market zones behind and ahead of UTC |
| Counter customer create, update and import require a name, from the shared pharmacy policy | L2 | same file |

## Section 34 audit: what already existed

Found in code with their own tests in this repo; not rebuilt and not re-qualified beyond the full suite below.

| Item | State |
|---|---|
| POS, barcode and GS1, offline queue and conflict resolution | Present (L3) |
| Drug catalogue, national reference list mirror, import, reset, price books with approval | Present (L3). An **authorised** Egyptian catalogue is EXTERNALLY_BLOCKED |
| Prescription verification, safety checks, pharmacist sign-off, duplicate-dispensing balance locks | Present (L3). eRx signature enforcement OFF (no key) |
| Batch inventory, FEFO, expiry, recall, cold chain, controlled register | Present (L3) |
| Suppliers, RFQ, purchase orders with approval tiers, three-way match | Present (L3). No OCR or e-invoice ingestion of supplier invoices |
| Returns, refunds, voids, exchange | Present (L3) |
| Inter-branch transfer, stock count, stock valuation report | Present (L3) |
| Cash closure (X and Z reports), bank reconciliation | Present (L3) |
| Dead stock and movers | Present (L3) |
| Insurance prescriptions | Present, MANUAL/MOCK only; live payers EXTERNALLY_BLOCKED |
| Delivery and pickup, storefront | Present; storefront flag OFF |

## Test results (local, private databases, Node 24; CI uses Node 26)

| Command | Result |
|---|---|
| `npm run typecheck`, `npm run lint` | pass |
| `npm run test:unit -w api` / `npm run test -w web` | 493 pass / 121 pass, 0 fail |
| `npm run test:e2e -w api` (private fresh database via `TEST_DATABASE_URL`) | 581 pass, 0 fail |
| `npx playwright test e2e/wc-screens.spec.ts` (seeded demo, ports 3140/5240) | 7 of 7 pass. CI browser suites also run locally: sign-in 31/31, Kiorex tab 18/18, security-policy build 2/2 |
| `openapi:export`, Redocly lint, `docs:check`, production build, dev-test-user bundle check | pass |
| GitHub CI | `de9ffac`: [failed](https://github.com/mshall/kiorly-pharmacy/actions/runs/48404511684) on the two midnight delivery tests. `21a9c5b`: [success](https://github.com/mshall/kiorly-pharmacy/actions/runs/48409855746). `3022935`/`30229354`: failed on the insurance date bug (run 48415469236). `436a324`: [success](https://github.com/mshall/kiorly-pharmacy/actions/runs/48449999142) |
| Deploy to kx-test | `de9ffac`: skipped. `21a9c5b`: [success](https://github.com/mshall/kiorly-pharmacy/actions/runs/48411494198). `436a324`: [success](https://github.com/mshall/kiorly-pharmacy/actions/runs/48451360437) |

## Gaps left (not VERIFIED_COMPLETE)

1. **Registration policy is not on every write path.** Prescription intake and Kiorex order intake still create customer records without the shared check, and Kiorex order intake fills the name `Kiorex patient` when none is sent (`marketplace.service.ts`). That is a placeholder the programme forbids; changing it affects order acceptance, so it needs a decision with the identity owner.
2. The Action Center does not execute work; it links to the owning screen. Measured before/after amounts are typed by the person who did the work and checked by a second person; the system does not derive them. A pharmacy with one person holding approval rights cannot pass maker-checker.
3. The evaluated forecast is shown, but reorder suggestions and the existing `/forecasting/demand` still use their own averages.
4. The shared view model has period comparison and a digital twin; the screen shows neither, and no daily job or briefing is scheduled. Findings refresh when someone presses "Check again".
   Shared metric formulas and basis, and stored action facts, are English only. Rules without a pharmacy source (unbilled service, price mismatch, discount limit, refunds, claim deadlines and others) are reported as not checked. Net operating result shows "not enough data" because expense entry cannot be proven complete.
   The pharmacy rules use rule ids outside the shared `RuleId` type; the shared engine should accept product rules.
5. Figures are computed on each request. No volume or latency test was run.
6. Period figures use UTC calendar days, as the finance screens already do, not Cairo days.
7. Stockout censoring counts expired or quarantined units still on hand as available.
8. The staff app shows the API message for a duplicate supplier invoice and has no split-delivery field.
9. A supplier invoice re-typed with the same number but a different total is accepted as a split delivery.
10. Test E31 `customer credit: parallel charges...` can fail with a connection timeout (10 parallel credit sales on a pool of 10) when the machine is heavily loaded. It also failed that way on the untouched baseline `a21472e`; it passed in the final local run and in CI.
11. Signed-in verification on kx-test, load, recovery drill, Arabic screen-reader pass, authorised drug data, payers and payment providers: UNVERIFIED or EXTERNALLY_BLOCKED.
12. A delivery run that includes time windows and is built close to midnight can still leave stops unsequenced, because windows and shifts cannot cross 24:00 in the shared planner.
13. Outside CI, `run-e2e.mjs` ignores `DATABASE_URL` and uses the shared `kiorly_pharmacy_test` database, so parallel local runs can interfere; set `TEST_DATABASE_URL`.

## Behaviour changes others may notice

- `POST /inventory/receipts`: 409 `DUPLICATE_SUPPLIER_INVOICE` for a repeated supplier + invoice number + value (optional `splitDeliveryReason`, `approval`).
- Sales on a closed shift: 409 `SHIFT_CLOSED`, also enforced by the database.
- New routes under `/intelligence/*` and `/fi/*`, gated by `pharmacy.analytics` (no new flag key, no contracts change).
- `@kiorex/engines` pin 0.18.0 -> 0.22.0. New tables `fi_action`, `fi_action_event` (additive migration).
