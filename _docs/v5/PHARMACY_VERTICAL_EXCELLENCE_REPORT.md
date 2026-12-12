# Kiorly Pharmacy: V5 Part 5 reconciliation (Wave 0)

Dated 12 Dec 2026. Repository `mshall/kiorly-pharmacy` at `1ed748d` plus origin/main at inspection time. Method: reading `Docs/FEATURE_MATRIX.md`, module directories under `apps/api/src/modules`, the Financial Intelligence metric definitions in `modules/intelligence/metrics.service.ts`, and keyword probes. **This is a source-sampled classification, not an exhaustive verification and not an independent audit.** Nothing was run against real data. Evidence labels follow the repo rules; the repo's own matrix marks most rows FIXTURE_TESTED (private database, nothing deployed by that claim).

| V5 section | Requirement | Class | What exists (source) | Gap |
|---|---|---|---|---|
| §27 | Transaction integrity (POS, barcode, Rx validation, batch, returns, shifts) | IMPLEMENTED_UNVERIFIED | `modules/pos`, `dispensing`, `inventory`, matrix rows 2 to 5 | Not re-run here; atomic stock and money update asserted by e2e suites only |
| §28 | Master catalogue with provenance | PARTIAL | `modules/catalogue`; matrix NH-PH-040 notes the clinical knowledge base is synthetic | Authoritative Egyptian catalogue source and effective dates are an external item |
| §29 | Batch ledger, FEFO, counts, quarantine, recall status | IMPLEMENTED_UNVERIFIED | `inventory/stock-ledger.service.ts`, `lot-guard`, `suppliers/recall`, DB trigger blocks ledger edits | Negative-stock exception workflow not confirmed |
| §30 | Expiry intelligence | PARTIAL | FI metrics `expired_stock_cost` (ACTUAL), `expiry_risk_cost` (ESTIMATE, 90 days, 28-day demand), `forecasting/expiry-risk` | Supplier-return eligibility and branch redistribution link missing |
| §31 | Dead stock recovery | PARTIAL | FI metric `dead_stock_cost`, `inventory-analytics` movers (DEAD/FAST/SLOW), `actions.service.ts` | No prescription-safe action rules for promotion; recovery actions not verified |
| §32 | Stockout intelligence | PARTIAL | FI metric `stockout_rate`, `intelligence/forecast.core.ts` stockout-adjusted history | Stockout events, duration and unfulfilled requests not stored; no lost-sales estimate. **BUILT this pass:** `lostSalesEstimate` (pure, labelled ESTIMATE) |
| §33 | Demand forecasting | IMPLEMENTED_UNVERIFIED | `forecasting`, `intelligence/forecast-eval.service.ts`, flag `pharmacy.forecasting` + Pro entitlement | Evaluation on real history not available |
| §34 | Procurement (reorder, draft PO, approval, receipt) | IMPLEMENTED_UNVERIFIED | `purchasing`: RFQ, PO lifecycle, `po-approval`, goods receipt, auto-reorder | Reorder quantity does not yet weigh cash, expiry exposure or supplier MOQ together |
| §35 | Supplier price comparison | PARTIAL | `purchasing/rfq.service.ts` (RFQ) | No effective-cost comparison (discount, rebate, freight, terms). **BUILT this pass:** `assessQuote`/`compareQuotes` (pure) |
| §36 | Supplier invoice intelligence | PARTIAL | `purchasing/three-way-match.ts` and `po-match.service.ts` (PO, receipt, invoice); OCR probes found only unrelated hits | No OCR extraction draft; duplicate-invoice detection missing. **BUILT this pass:** `findInvoiceDuplicates` (pure) |
| §37 | Inter-branch stock optimization | PARTIAL | `inventory/transfers.service.ts` (manual transfers) | No recommendations. **BUILT this pass:** `proposeTransfers` (pure, proposal only, same legal entity, shelf-life floor) |
| §38 | Recall and traceability | IMPLEMENTED_UNVERIFIED | `suppliers/recall`, `modules/serials` (GS1 DataMatrix, counterfeit refusal) | Authoritative recall feed is external |
| §39 | Medication synchronization | IMPLEMENTED_UNVERIFIED | `modules/care` (sync, adherence PDC, refill requests) | Not exercised here |
| §40 | SKU profitability | PARTIAL | FI `gross_margin`, `gross_margin_pct` at shop level | Per-SKU margin missing. **BUILT this pass:** `skuProfitability` and read-only `GET /profit-center/sku-profitability` (PR `mshall/kiorly-pharmacy#18`) |
| §41 | Profit Optimization Center | MISSING | `intelligence` command center has metrics and actions | No single opportunity workspace; no overlap detection before totals. Not built |
| §42 | Standalone and connected modes | IMPLEMENTED_UNVERIFIED | `tenancy/tenant-mode.service.ts`, `requires-integration.guard` | |

## Counts (17 rows)
IMPLEMENTED_UNVERIFIED 8, PARTIAL 8, MISSING 1, VERIFIED_COMPLETE 0. Built this pass and unit-tested: 18 tests in `profit-center.core.node.test.ts`; API unit suite 539 pass, 0 fail, typecheck clean.

## Rules the new code follows
- Money is integer minor units; an unknown cost is unknown, never zero (a SKU with any lot of unknown cost shows no margin).
- An unconfirmed rebate is not counted; payment terms are valued only with a configured cost of capital and then labelled ESTIMATE.
- Blocked, unavailable and below-minimum suppliers are listed with a reason, never ranked.
- Redistribution proposals need approval, stay inside one legal entity, and skip stock that would arrive with too little shelf life.

## Not done (next, in order)
1. Wire quote comparison, duplicate-invoice check and redistribution proposals into services and screens; register playbooks in `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` once the Autopilot adapters exist.
2. Stockout events table (additive migration) so lost-sales uses real stocked and stocked-out days.
3. OCR draft intake (provider stays mock; output is a draft until validated).
4. Profit Optimization Center screen with overlap detection.
5. Authoritative catalogue and recall feeds: external, not buildable here.
