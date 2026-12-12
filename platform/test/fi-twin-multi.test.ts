// V5 Business Digital Twin, multi-period (Part 21): seasonality, ramp-up, collection lag, uncertainty, feasibility; never executes.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../engines/fi-twin-multi.ts";

const b: T.PeriodBaseline = { currency: "EGP", asOf: "2026-12-01", periods: 12, priceMinor: 100_00, baseDemandUnits: 1000, capacityUnits: 900, noShowBps: 0, variableCostPerUnitMinor: 30_00, fixedCostPerPeriodMinor: 20_000_00, seasonalityBps: [], growthBpsPerPeriod: 0, openingCashMinor: 100_000_00, collectedSamePeriodBps: 10_000 };
const plan: T.Plan = { addedCapacityUnits: 200, rampPeriods: 4, addedFixedCostPerPeriodMinor: 5_000_00, investmentMinor: 60_000_00, qualifiedCapacityCeilingUnits: 1500, maxStaffUnits: 10, staffUnitsRequired: 8 };

test("labelled an estimate, never executes, three cases ordered low <= base <= high", () => {
  const r = T.simulateMulti(b, null);
  assert.equal(r.label, "ESTIMATE");
  assert.equal(r.executes, false);
  assert.deepEqual(r.scenarios.map((s) => s.name), ["LOW", "BASE", "HIGH"]);
  assert.ok(r.scenarios[0].cumulativeMarginMinor <= r.scenarios[1].cumulativeMarginMinor && r.scenarios[1].cumulativeMarginMinor <= r.scenarios[2].cumulativeMarginMinor);
  assert.equal(r.scenarios[1].rows.length, 12);
  assert.ok(r.limitations.length >= 2);
});

test("extra capacity ramps up and only earns when demand exists", () => {
  const without = T.simulateMulti(b, null).scenarios[1];
  const withPlan = T.simulateMulti(b, plan).scenarios[1];
  assert.equal(withPlan.rows[0].capacity, 950, "a quarter of the added capacity in period 1");
  assert.equal(withPlan.rows[3].capacity, 1100);
  assert.equal(withPlan.rows[11].served, 1000, "served is capped by demand, not by the larger capacity");
  assert.ok(withPlan.rows[11].served > without.rows[11].served);
});

test("seasonality and growth move demand per period", () => {
  const r = T.simulateMulti({ ...b, periods: 4, capacityUnits: 5000, seasonalityBps: [10_000, 5_000], growthBpsPerPeriod: 1_000 }, null).scenarios[1].rows;
  assert.equal(r[0].demand, 1000);
  assert.equal(r[1].demand, 550, "1000 x 1.1 x 0.5");
  assert.equal(r[2].demand, 1210);
});

test("a collection lag delays cash; cash below zero makes the scenario INFEASIBLE", () => {
  const lag = T.simulateMulti({ ...b, openingCashMinor: 1_000_00, collectedSamePeriodBps: 0, periods: 3 }, null);
  assert.equal(lag.status, "INFEASIBLE");
  assert.ok(lag.violations.some((v) => /cash/.test(v)));
  assert.ok(lag.scenarios[1].rows[0].cashEndMinor < 0, "nothing collected in period 1");
});

test("hard ceilings are violations, not suggestions", () => {
  const r = T.simulateMulti(b, { ...plan, qualifiedCapacityCeilingUnits: 1000, staffUnitsRequired: 20 });
  assert.equal(r.status, "INFEASIBLE");
  assert.ok(r.violations.includes("capacity above the qualified ceiling"));
  assert.ok(r.violations.includes("more staff required than exist"));
});

test("payback is found when cumulative margin covers the investment; invalid inputs are INVALID", () => {
  const r = T.simulateMulti({ ...b, capacityUnits: 700 }, { ...plan, investmentMinor: 10_000_00 });
  assert.ok(r.scenarios[1].paybackPeriod !== null);
  assert.equal(T.simulateMulti({ ...b, periods: 0 }, null).status, "INVALID");
  assert.equal(T.simulateMulti({ ...b, noShowBps: 20_000 }, null).status, "INVALID");
  assert.equal(T.simulateMulti({ ...b, priceMinor: Number.NaN }, null).status, "INVALID");
});
