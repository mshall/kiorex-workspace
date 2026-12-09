// V4.2 Business Digital Twin, daily/weekly briefings (via MessagingHub, no real sends) and the Executive Command Center view model.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../engines/fi-twin.ts";
import * as B from "../engines/fi-briefing.ts";
import * as C from "../engines/fi-command-center.ts";
import * as M from "../engines/fi-metrics.ts";
import { localProblem } from "../engines/comms-client.ts";

const baseline: T.Baseline = { currency: "EGP", periodDays: 30, asOf: "2026-12-07", priceMinor: 100_00, demandUnits: 1000, capacityUnits: 1200, noShowBps: 1000, variableCostPerUnitMinor: 30_00, fixedCostMinor: 20_000_00, settlementDelayDays: 10 };

test("baseline and a price change: result, delta, assumptions, sensitivity, limitations; labelled an estimate and never executed", () => {
  const r = T.simulate(baseline, { type: "PRICE", priceMinor: 110_00 });
  assert.equal(r.status, "OK");
  assert.equal(r.baseline!.marginMinor, 900 * 70_00 - 20_000_00);
  assert.equal(r.scenario!.marginMinor, 900 * 80_00 - 20_000_00);
  assert.equal(r.deltaMarginMinor, 900 * 10_00);
  assert.equal(r.label, "ESTIMATE");
  assert.equal(r.executes, false);
  assert.ok(r.assumptions.some((a) => /demand/i.test(a)), "unchanged demand is stated as an assumption");
  assert.ok(r.limitations.length);
  assert.ok(r.sensitivity.length >= 2 && r.sensitivity.every((s) => s.lowDeltaMarginMinor <= s.highDeltaMarginMinor));
});

test("every scenario type of the brief runs from user-supplied changes", () => {
  const all: T.Change[] = [
    { type: "STAFFING", capacityDeltaUnits: 100, costDeltaMinor: 5_000_00 }, { type: "HOURS", capacityDeltaUnits: 200, costDeltaMinor: 1_000_00 },
    { type: "BRANCH", demandDeltaUnits: 500, capacityDeltaUnits: 600, costDeltaMinor: 30_000_00 }, { type: "EQUIPMENT", capacityDeltaUnits: 100, costDeltaMinor: 4_000_00 },
    { type: "INVENTORY", stockValueDeltaMinor: 10_000_00, holdingCostBpsPerPeriod: 200 }, { type: "NO_SHOW", noShowBps: 500 }, { type: "UTILISATION", utilisationBps: 9000 },
    { type: "SUPPLIER_COST", variableCostDeltaBps: 1000 }, { type: "SETTLEMENT_DELAY", settlementDelayDays: 30 }, { type: "PRICE", priceMinor: 90_00, demandUnits: 1100 },
  ];
  for (const c of all) { const r = T.simulate(baseline, c); assert.equal(r.status, "OK", c.type); }
  const delay = T.simulate(baseline, { type: "SETTLEMENT_DELAY", settlementDelayDays: 30 });
  assert.equal(delay.deltaMarginMinor, 0);
  assert.equal(delay.deltaCashTiedUpMinor, Math.round(900 * 100_00 / 30 * 20));
});

test("a missing baseline driver is UNSUPPORTED, never invented; impossible inputs are refused", () => {
  const r = T.simulate({ ...baseline, variableCostPerUnitMinor: null }, { type: "PRICE", priceMinor: 1 });
  assert.equal(r.status, "UNSUPPORTED");
  assert.deepEqual(r.missing, ["variableCostPerUnitMinor"]);
  assert.equal(r.scenario, null);
  assert.throws(() => T.simulate(baseline, { type: "NO_SHOW", noShowBps: 20_000 }), /noShowBps/);
});

const scope: M.FiScope = { orgRef: "org1", currency: "EGP", from: "2026-12-07", to: "2026-12-07" };
const cov: M.Coverage = { REVENUE_BOOKED: { status: "complete", asOf: "2026-12-07" }, DISCOUNT: { status: "complete", asOf: "2026-12-07" }, REFUND: { status: "complete", asOf: "2026-12-07" } };
const metrics = M.computeMetrics(scope, [{ kind: "REVENUE_BOOKED", amountMinor: 123_45, currency: "EGP", orgRef: "org1", occurredOn: "2026-12-07", sourceType: "invoice", sourceId: "i1" }], cov);

test("briefing in AR and EN says what is unknown instead of showing zero", () => {
  for (const locale of ["ar", "en"] as const) {
    const b = B.buildBriefing({ cadence: "daily", locale, scope, metrics, findings: [], actions: [] });
    assert.equal(b.dir, locale === "ar" ? "rtl" : "ltr");
    assert.match(b.text, /123\.45/);
    assert.match(b.text, locale === "ar" ? /غير متاح/ : /not available/i);
  }
});

test("MessagingHub request: template and variables only, dry run unless a product turns it off, one per organisation, period and recipient", () => {
  const b = B.buildBriefing({ cadence: "weekly", locale: "ar", scope, metrics, findings: [], actions: [] });
  const req = B.toCommsRequest(b, { ref: "user:u1", kind: "STAFF", contactRef: "c1" }, { basis: "STAFF_OPERATIONAL" });
  assert.equal(localProblem(req), null);
  assert.equal(req.dryRun, true);
  assert.equal(req.templateKey, "fi.briefing.weekly");
  assert.equal(req.purpose, "STAFF_ALERT");
  assert.equal(req.idempotencyKey, B.toCommsRequest(b, { ref: "user:u1", kind: "STAFF", contactRef: "c1" }, { basis: "STAFF_OPERATIONAL" }).idempotencyKey);
  assert.notEqual(req.idempotencyKey, B.toCommsRequest(b, { ref: "user:u2", kind: "STAFF", contactRef: "c2" }, { basis: "STAFF_OPERATIONAL" }).idempotencyKey);
});

test("command center answers the ten questions from the adapter, scoped to the caller", async () => {
  const seen: string[] = [];
  const adapter: C.FiAdapter = {
    product: "clinic",
    async facts(s) { seen.push(s.from); return { coverage: cov, facts: [{ kind: "REVENUE_BOOKED", amountMinor: s.from === "2026-12-07" ? 50_00 : 100_00, currency: "EGP", orgRef: s.orgRef, occurredOn: s.from, sourceType: "invoice", sourceId: s.from }] }; },
    async detectorInput() { return { payments: [{ ref: { sourceType: "payment", sourceId: "p1" }, amountMinor: 10_00, allocatedMinor: 0, receivedOn: "2026-12-01" }] }; },
    async actions() { return []; },
  };
  const viewer: C.Viewer = { orgRef: "org1", permissions: ["fi.view"] };
  const vm = await C.buildCommandCenter(adapter, viewer, scope, "ar");
  assert.deepEqual(seen, ["2026-12-07", "2026-12-06"], "compares with the immediately preceding period of equal length");
  for (const k of ["howIsBusiness", "whatChanged", "moneyLost", "waste", "needsAttention", "evidence", "causes", "actions", "owners", "valueDelivered"] as const) assert.ok(vm.sections[k], k);
  assert.equal(vm.dir, "rtl");
  assert.equal(vm.sections.moneyLost.length, 1);
  assert.equal(vm.sections.valueDelivered.verifiedRealisedMinor, 0);
  assert.ok(vm.notChecked.includes("CLAIM_LATE"));
  const arabic = /[\u0600-\u06FF]/;
  for (const text of [...vm.sections.evidence[0].facts, ...vm.sections.causes[0].possibleCauses, ...vm.sections.moneyLost[0].recommendedActions]) assert.match(text, arabic);
  const en = await C.buildCommandCenter(adapter, viewer, scope, "en");
  for (const text of [...en.sections.evidence[0].facts, ...en.sections.causes[0].possibleCauses, ...en.sections.moneyLost[0].recommendedActions]) assert.doesNotMatch(text, arabic);
  await assert.rejects(C.buildCommandCenter(adapter, { orgRef: "org2", permissions: ["fi.view"] }, scope, "en"), /WRONG_ORGANISATION/);
  await assert.rejects(C.buildCommandCenter(adapter, { orgRef: "org1", permissions: [] }, scope, "en"), /FORBIDDEN/);
  await assert.rejects(C.buildCommandCenter(adapter, { ...viewer, branchRefs: ["b1"] }, scope, "en"), /WRONG_BRANCH/);
});
