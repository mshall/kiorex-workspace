// World-Class v2: financial intelligence pure helpers (not a ledger).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bm from "../engines/business-metrics.ts";

test("bookedVersusCash: never equates revenue and collections", () => {
  const r = bm.bookedVersusCash({
    bookedInvoiceTotalsMinor: [10_000, 5_000],
    settledPaymentsMinor: [8_000],
    currency: "EGP",
  });
  assert.equal(r.bookedRevenueMinor, 15_000);
  assert.equal(r.cashCollectedMinor, 8_000);
  assert.equal(r.gapMinor, 7_000);
  assert.equal(r.mustNotEquate, true);
});

test("ageReceivables: buckets by due date; refuses negative", () => {
  const ageing = bm.ageReceivables(
    [
      { balanceMinor: 100, currency: "EGP", dueDate: "2026-12-01" },
      { balanceMinor: 200, currency: "EGP", dueDate: "2026-10-01" },
      { balanceMinor: 50, currency: "EGP", dueDate: "2026-08-01" },
    ],
    "2026-12-08",
    "EGP",
  );
  assert.equal(ageing.buckets["0_30"], 100);
  assert.equal(ageing.buckets["61_90"], 200);
  assert.equal(ageing.buckets["90_PLUS"], 50);
  assert.equal(ageing.totalMinor, 350);
  assert.throws(() => bm.ageReceivables([{ balanceMinor: -1, currency: "EGP", dueDate: "2026-12-01" }], "2026-12-08", "EGP"));
});

test("grossMargin: incomplete costs are null not zero; not labelled net profit", () => {
  const missing = bm.grossMargin({ revenueMinor: 1000, directCostMinor: null, costCompletenessBps: 0, currency: "EGP" });
  assert.equal(missing.grossMarginMinor, null);
  assert.equal(missing.confidence, "INSUFFICIENT");
  assert.equal(missing.label, "gross_margin_not_net_profit");

  const partial = bm.grossMargin({ revenueMinor: 10_000, directCostMinor: 4_000, costCompletenessBps: 7000, currency: "EGP" });
  assert.equal(partial.grossMarginMinor, 6_000);
  assert.equal(partial.grossMarginBps, 6000);
  assert.equal(partial.confidence, "MEDIUM");
  assert.equal(partial.estimated, true);
});

test("revenueDecline: threshold breach", () => {
  const ok = bm.revenueDecline({ currentBookedMinor: 95, priorBookedMinor: 100, currency: "EGP", thresholdBps: 1000 });
  assert.equal(ok.breached, false);
  const bad = bm.revenueDecline({ currentBookedMinor: 80, priorBookedMinor: 100, currency: "EGP", thresholdBps: 1000 });
  assert.equal(bad.breached, true);
  assert.equal(bad.declineBps, 2000);
});

test("action lifecycle: legal transitions only; never auto-execute", () => {
  assert.equal(bm.transitionAction("DETECTED", "UNDER_REVIEW"), "UNDER_REVIEW");
  assert.throws(() => bm.transitionAction("DETECTED", "VERIFIED"));
  const issue = bm.detectIssue({
    issueId: "iss_1",
    category: "financial",
    severity: "P0",
    ruleId: "BP.FIN.REV_DECLINE",
    orgRef: "org_demo",
    detectedAt: "2026-12-08T00:00:00Z",
    evidence: ["period_totals"],
    requiresApproval: true,
  });
  assert.equal(issue.status, "DETECTED");
  assert.equal(issue.autoExecute, false);
});

test("nearExpiry and stockout-with-surplus recommendations do not move stock", () => {
  const near = bm.nearExpiryLots(
    [
      { skuRef: "sku_a", lotRef: "L1", branchRef: "b1", onHand: 5, expiryDate: "2026-12-20" },
      { skuRef: "sku_b", lotRef: "L2", branchRef: "b1", onHand: 0, expiryDate: "2026-12-10" },
      { skuRef: "sku_c", lotRef: "L3", branchRef: "b1", onHand: 2, expiryDate: "2027-06-01" },
    ],
    "2026-12-08",
    30,
  );
  assert.deepEqual(
    near.map((x) => x.lotRef),
    ["L1"],
  );

  const opp = bm.stockoutWithSurplus({
    skuRef: "sku_a",
    demandBranchRef: "b1",
    onHandByBranch: { b1: 0, b2: 12, b3: 0 },
    demandEstimate: 4,
  });
  assert.equal(opp.opportunity, true);
  assert.deepEqual(opp.surplusBranches, ["b2"]);
  assert.equal(opp.reason, "transfer_before_purchase");
});

test("excludePlatformRevenue: provider FI never includes SaaS", () => {
  const rows = bm.excludePlatformRevenue([
    { source: "PROVIDER" as const, amountMinor: 100 },
    { source: "PLATFORM_SAAS" as const, amountMinor: 999 },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amountMinor, 100);
});
