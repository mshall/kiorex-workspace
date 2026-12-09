// V4.2 Financial Intelligence: authoritative metric definitions and leakage detectors. No invented costs, no statutory claims (ADR-011).
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../engines/fi-metrics.ts";
import * as D from "../engines/fi-detectors.ts";

const scope: M.FiScope = { orgRef: "org1", currency: "EGP", from: "2026-12-01", to: "2026-12-07" };
let n = 0;
const fact = (kind: M.FactKind, amountMinor: number, o: Partial<M.FiFact> = {}): M.FiFact => ({ kind, amountMinor, currency: "EGP", orgRef: "org1", occurredOn: "2026-12-02", sourceType: "invoice", sourceId: `s${++n}`, ...o });
const complete = (...k: M.FactKind[]): M.Coverage => Object.fromEntries(k.map((x) => [x, { status: "complete" as const, asOf: "2026-12-07" }]));
const byId = (s: M.MetricValue[], id: string) => s.find((m) => m.id === id)!;

test("every metric has a definition: formula, basis, unit, source kinds, AR and EN names", () => {
  for (const d of Object.values(M.METRICS)) {
    assert.ok(d.formula && d.basis && d.requires.length && d.name.en && d.name.ar, d.id);
  }
  for (const id of ["FI.REV.BOOKED", "FI.REV.NET", "FI.CASH.COLLECTED", "FI.COST.DIRECT", "FI.MARGIN.GROSS", "FI.MARGIN.CONTRIBUTION", "FI.OPEX", "FI.AR.OUTSTANDING", "FI.AP.OUTSTANDING", "FI.CASH.BALANCE", "FI.INV.VALUE", "FI.PROFIT.NET"]) assert.ok(M.METRICS[id], id);
});

test("net revenue = booked - discounts - refunds, with drill-down to source records, freshness and actual label", () => {
  const facts = [fact("REVENUE_BOOKED", 100_000, { sourceId: "inv1" }), fact("DISCOUNT", 5_000), fact("REFUND", 10_000), fact("PAYMENT_COLLECTED", 60_000, { sourceType: "payment" })];
  const s = M.computeMetrics(scope, facts, complete("REVENUE_BOOKED", "DISCOUNT", "REFUND", "PAYMENT_COLLECTED"));
  const net = byId(s, "FI.REV.NET");
  assert.equal(net.valueMinor, 85_000);
  assert.equal(net.status, "OK");
  assert.equal(net.nature, "ACTUAL");
  assert.equal(net.sources.length, 3);
  assert.equal(net.freshAsOf, "2026-12-07");
  assert.equal(net.completenessBps, 10_000);
  assert.equal(byId(s, "FI.CASH.COLLECTED").valueMinor, 60_000, "booked is never cash");
});

test("a missing source is UNSUPPORTED, never zero; net profit is not computed without every cost source", () => {
  const s = M.computeMetrics(scope, [fact("REVENUE_BOOKED", 100_000)], complete("REVENUE_BOOKED", "DISCOUNT", "REFUND"));
  assert.equal(byId(s, "FI.REV.NET").valueMinor, 100_000, "a covered source with no rows is a true zero");
  for (const id of ["FI.COST.DIRECT", "FI.MARGIN.GROSS", "FI.PROFIT.NET", "FI.INV.VALUE"]) {
    assert.equal(byId(s, id).valueMinor, null, id);
    assert.equal(byId(s, id).status, "UNSUPPORTED", id);
    assert.ok(byId(s, id).missing.length, id);
  }
});

test("partial cost coverage yields a labelled estimate with lowered completeness, and no net profit", () => {
  const cov: M.Coverage = { ...complete("REVENUE_BOOKED", "DISCOUNT", "REFUND", "OPERATING_EXPENSE"), DIRECT_COST: { status: "partial", asOf: "2026-12-05", knownBps: 6000 } };
  const s = M.computeMetrics(scope, [fact("REVENUE_BOOKED", 100_000), fact("DIRECT_COST", 40_000)], cov);
  const gm = byId(s, "FI.MARGIN.GROSS");
  assert.equal(gm.valueMinor, 60_000);
  assert.equal(gm.nature, "ESTIMATED");
  assert.equal(gm.completenessBps, 6000);
  assert.equal(gm.freshAsOf, "2026-12-05", "freshness is the oldest source");
  assert.equal(byId(s, "FI.PROFIT.NET").status, "INSUFFICIENT_DATA");
  assert.equal(byId(s, "FI.PROFIT.NET").valueMinor, null);
});

test("contribution margin and management net profit when every source is complete", () => {
  const facts = [fact("REVENUE_BOOKED", 100_000), fact("DIRECT_COST", 30_000), fact("OPERATING_EXPENSE", 10_000, { variable: true }), fact("OPERATING_EXPENSE", 20_000)];
  const s = M.computeMetrics(scope, facts, complete("REVENUE_BOOKED", "DISCOUNT", "REFUND", "DIRECT_COST", "OPERATING_EXPENSE"));
  assert.equal(byId(s, "FI.MARGIN.CONTRIBUTION").valueMinor, 60_000);
  assert.equal(byId(s, "FI.PROFIT.NET").valueMinor, 40_000);
  assert.match(M.METRICS["FI.PROFIT.NET"].formula + M.METRICS["FI.PROFIT.NET"].basis, /management/i);
});

test("period, branch and currency filter flows; balances take the latest snapshot per account", () => {
  const facts = [
    fact("REVENUE_BOOKED", 10_000, { branchRef: "b1" }), fact("REVENUE_BOOKED", 20_000, { branchRef: "b2" }),
    fact("REVENUE_BOOKED", 99_000, { branchRef: "b1", occurredOn: "2026-11-30" }), fact("REVENUE_BOOKED", 7_000, { branchRef: "b1", currency: "SAR" }),
    fact("CASH_BALANCE", 500, { occurredOn: "2026-11-30", account: "bank" }), fact("CASH_BALANCE", 800, { occurredOn: "2026-12-06", account: "bank" }), fact("CASH_BALANCE", 100, { occurredOn: "2026-11-01", account: "till" }),
    fact("CASH_BALANCE", 9_999, { occurredOn: "2026-12-08", account: "bank" }),
  ];
  const cov = complete("REVENUE_BOOKED", "CASH_BALANCE");
  const org = M.computeMetrics(scope, facts, cov);
  assert.equal(byId(org, "FI.REV.BOOKED").valueMinor, 30_000);
  assert.equal(byId(org, "FI.CASH.BALANCE").valueMinor, 900);
  assert.ok(byId(org, "FI.REV.BOOKED").notes.some((x) => /other currenc/i.test(x)), "excluded currency is disclosed");
  assert.equal(byId(M.computeMetrics({ ...scope, branchRef: "b1" }, facts, cov), "FI.REV.BOOKED").valueMinor, 10_000);
});

test("another organisation's row, a double-counted source record and a non-integer amount are refused", () => {
  assert.throws(() => M.computeMetrics(scope, [fact("REVENUE_BOOKED", 1, { orgRef: "org2" })], {}), /another organisation/);
  assert.throws(() => M.computeMetrics(scope, [fact("REVENUE_BOOKED", 1, { sourceId: "x" }), fact("REVENUE_BOOKED", 1, { sourceId: "x" })], {}), /duplicate source/);
  assert.throws(() => M.computeMetrics(scope, [fact("REVENUE_BOOKED", 1.5)], {}), /integer/);
});

test("what changed: compares like with like and refuses to compare unsupported values", () => {
  const cov = complete("REVENUE_BOOKED", "DISCOUNT", "REFUND");
  const cur = M.computeMetrics(scope, [fact("REVENUE_BOOKED", 80_000)], cov);
  const prior = M.computeMetrics({ ...scope, from: "2026-11-24", to: "2026-11-30" }, [fact("REVENUE_BOOKED", 100_000, { occurredOn: "2026-11-25" })], cov);
  const ch = M.compareMetrics(cur, prior);
  assert.deepEqual(ch.find((c) => c.id === "FI.REV.NET"), { id: "FI.REV.NET", currentMinor: 80_000, priorMinor: 100_000, deltaMinor: -20_000, changeBps: -2000, comparable: true });
  assert.equal(ch.find((c) => c.id === "FI.PROFIT.NET")!.comparable, false);
});

// ───── detectors ─────
const ctx: D.DetectContext = { orgRef: "org1", currency: "EGP", asOf: "2026-12-07" };
const src = (id: string) => ({ sourceType: "t", sourceId: id });
const run = (input: D.DetectorInput) => D.runDetectors(ctx, input);

test("each leakage rule fires on its case, with observed facts separated from possible causes", () => {
  const r = run({
    performedServices: [{ ref: src("svc1"), serviceCode: "XR", performedOn: "2026-12-01", expectedPriceMinor: 30_000 }, { ref: src("svc2"), serviceCode: "XR", performedOn: "2026-12-01", invoiceRef: "i1" }],
    billedLines: [{ ref: src("l1"), serviceCode: "XR", billedMinor: 20_000, listPriceMinor: 30_000 }, { ref: src("l2"), serviceCode: "XR", billedMinor: 30_000, listPriceMinor: 30_000 }],
    discounts: [{ ref: src("d1"), discountBps: 4000, limitBps: 1000, amountMinor: 4_000, approved: false }, { ref: src("d2"), discountBps: 4000, limitBps: 1000, amountMinor: 4_000, approved: true }],
    payments: [{ ref: src("p1"), amountMinor: 5_000, allocatedMinor: 0, receivedOn: "2026-12-01" }],
    refunds: [{ ref: src("r1"), paymentId: "p9", amountMinor: 1_000, paymentAmountMinor: 1_500 }, { ref: src("r2"), paymentId: "p9", amountMinor: 1_000, paymentAmountMinor: 1_500 }],
    claims: [{ ref: src("c1"), amountMinor: 9_000, state: "DRAFT", submitBy: "2026-12-01" }, { ref: src("c2"), amountMinor: 9_000, state: "PAID", submitBy: "2026-12-01" }],
    supplierPrices: [{ ref: src("sp1"), itemRef: "gel", priorUnitMinor: 100, unitMinor: 130, annualUnits: 100 }],
    inventoryAdjustments: [{ ref: src("a1"), itemRef: "gel", quantity: -3, reason: "EXPIRED", unitCostMinor: 100 }, { ref: src("a2"), itemRef: "gel", quantity: -3, reason: "SOLD", unitCostMinor: 100 }],
    serviceEconomics: [{ ref: src("se1"), serviceCode: "US", priceMinor: 100, directCostMinor: 150, volume: 10 }],
    resources: [{ ref: src("rm1"), resourceRef: "room1", availableMinutes: 1000, usedMinutes: 200 }],
  });
  const rules = r.findings.map((f) => f.ruleId).sort();
  assert.deepEqual(rules, ["CLAIM_LATE", "DISCOUNT_EXCESS", "INVENTORY_LOSS", "PRICE_MISMATCH", "REFUND_DUPLICATE", "RESOURCE_UNDERUSED", "SERVICE_UNPROFITABLE", "SUPPLIER_PRICE_RISE", "UNBILLED_SERVICE", "UNMATCHED_COLLECTION"]);
  for (const f of r.findings) {
    assert.ok(f.facts.length && f.possibleCauses.length && f.recommendedActions.length && f.evidence.length && f.ownerRole && f.title.en && f.title.ar && f.dedupeKey, f.ruleId);
    assert.ok(f.impact === null || f.impact.kind !== ("REALISED" as never));
  }
  for (const f of r.findings) for (const text of [...f.ar.facts, ...f.ar.possibleCauses, ...f.ar.recommendedActions]) assert.match(text, /[\u0600-\u06FF]/, f.ruleId);
  assert.equal(r.findings.find((f) => f.ruleId === "UNBILLED_SERVICE")!.impact!.amountMinor, 30_000);
  assert.equal(r.findings.find((f) => f.ruleId === "SUPPLIER_PRICE_RISE")!.impact!.kind, "ESTIMATED");
  assert.equal(r.findings.find((f) => f.ruleId === "RESOURCE_UNDERUSED")!.impact, null, "no invented money for idle time");
});

test("unknown cost or price is skipped with a reason, not guessed; sources never supplied are reported as not checked", () => {
  const r = run({
    serviceEconomics: [{ ref: src("se"), serviceCode: "US", priceMinor: 100, directCostMinor: null, volume: 1 }],
    inventoryAdjustments: [{ ref: src("a"), itemRef: "x", quantity: -1, reason: "SHRINK", unitCostMinor: null }],
    performedServices: [{ ref: src("s"), serviceCode: "XR", performedOn: "2026-12-01" }],
  });
  assert.deepEqual(r.findings.map((f) => [f.ruleId, f.impact]).sort(), [["INVENTORY_LOSS", null], ["UNBILLED_SERVICE", null]]);
  assert.ok(r.skipped.some((s) => s.ruleId === "SERVICE_UNPROFITABLE" && /cost/.test(s.reason)));
  assert.ok(r.notChecked.includes("CLAIM_LATE"));
  assert.ok(!r.notChecked.includes("UNBILLED_SERVICE"));
});

test("detection is idempotent: the same input gives the same dedupe keys", () => {
  const input: D.DetectorInput = { payments: [{ ref: src("p1"), amountMinor: 5_000, allocatedMinor: 1_000, receivedOn: "2026-12-01" }] };
  assert.deepEqual(run(input).findings.map((f) => f.dedupeKey), run(input).findings.map((f) => f.dedupeKey));
});
