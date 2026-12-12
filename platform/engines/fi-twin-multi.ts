// V5 Business Digital Twin, multi-period (Part 21). Extends the one-period fi-twin with months, seasonality, growth, capacity ramp-up, upfront investment,
// collection lag and demand uncertainty (low/base/high). It never executes a decision; every output is an ESTIMATE with its constraints. An infeasible
// scenario (demand beyond the qualified capacity ceiling, cash below zero, staffing above what exists) is flagged, never presented as achievable.

export interface PeriodBaseline {
  currency: string; asOf: string; periods: number;
  priceMinor: number; baseDemandUnits: number; capacityUnits: number; noShowBps: number;
  variableCostPerUnitMinor: number; fixedCostPerPeriodMinor: number;
  /** One factor per calendar slot of the cycle (for example 12 months), 10000 = neutral. Empty means no seasonality. */
  seasonalityBps: number[];
  /** Demand growth per period in basis points (can be negative). */
  growthBpsPerPeriod: number;
  openingCashMinor: number;
  /** Share of each period's revenue collected in the same period, the rest in the next, 0..10000. */
  collectedSamePeriodBps: number;
}
export interface Plan {
  /** Added capacity units per period once fully ramped. */
  addedCapacityUnits: number; rampPeriods: number; addedFixedCostPerPeriodMinor: number; investmentMinor: number;
  /** Hard ceilings the scenario must respect. */
  qualifiedCapacityCeilingUnits: number | null; maxStaffUnits: number | null; staffUnitsRequired: number | null;
}
export interface PeriodRow { period: number; demand: number; capacity: number; served: number; revenueMinor: number; costMinor: number; marginMinor: number; cashEndMinor: number }
export interface Scenario { name: "LOW" | "BASE" | "HIGH"; rows: PeriodRow[]; cumulativeMarginMinor: number; minCashMinor: number; paybackPeriod: number | null }
export interface MultiResult {
  status: "OK" | "INFEASIBLE" | "INVALID"; label: "ESTIMATE"; executes: false; currency: string; asOf: string;
  scenarios: Scenario[]; violations: string[]; assumptions: string[]; limitations: string[];
}

const bad = (v: number) => !Number.isFinite(v);
function run(b: PeriodBaseline, p: Plan | null, demandScaleBps: number, name: Scenario["name"]): Scenario {
  const rows: PeriodRow[] = [];
  let cash = b.openingCashMinor - (p?.investmentMinor ?? 0);
  let carry = 0, cum = 0, minCash = cash, payback: number | null = null;
  const base = rows;
  for (let t = 1; t <= b.periods; t++) {
    const season = b.seasonalityBps.length ? b.seasonalityBps[(t - 1) % b.seasonalityBps.length] : 10_000;
    const grown = b.baseDemandUnits * Math.pow(1 + b.growthBpsPerPeriod / 10_000, t - 1);
    const demand = Math.max(0, Math.round((grown * season * demandScaleBps) / 100_000_000));
    const ramp = p ? (p.rampPeriods <= 0 ? 1 : Math.min(1, t / p.rampPeriods)) : 0;
    const capacity = Math.round(b.capacityUnits + (p ? p.addedCapacityUnits * ramp : 0));
    const attended = Math.round((demand * (10_000 - b.noShowBps)) / 10_000);
    const served = Math.max(0, Math.min(attended, capacity));
    const revenueMinor = Math.round(served * b.priceMinor);
    const costMinor = Math.round(served * b.variableCostPerUnitMinor + b.fixedCostPerPeriodMinor + (p?.addedFixedCostPerPeriodMinor ?? 0));
    const collected = Math.round((revenueMinor * b.collectedSamePeriodBps) / 10_000) + carry;
    carry = revenueMinor - Math.round((revenueMinor * b.collectedSamePeriodBps) / 10_000);
    cash += collected - costMinor;
    const margin = revenueMinor - costMinor;
    cum += margin;
    if (payback === null && p && cum >= p.investmentMinor && cum > 0) payback = t;
    minCash = Math.min(minCash, cash);
    base.push({ period: t, demand, capacity, served, revenueMinor, costMinor, marginMinor: margin, cashEndMinor: cash });
  }
  return { name, rows, cumulativeMarginMinor: cum, minCashMinor: minCash, paybackPeriod: payback };
}

export function simulateMulti(b: PeriodBaseline, plan: Plan | null, uncertaintyBps = 2_000): MultiResult {
  const base = { label: "ESTIMATE" as const, executes: false as const, currency: b.currency, asOf: b.asOf };
  const limitations = [
    "Seasonality, growth and the collection lag are the figures supplied; they are not learned or forecast here.",
    "Low and high cases scale demand by the stated uncertainty only; competition, regulation, tax and financing are not modelled.",
    "Results are not a forecast or a commitment.",
  ];
  const nums = [b.periods, b.priceMinor, b.baseDemandUnits, b.capacityUnits, b.noShowBps, b.variableCostPerUnitMinor, b.fixedCostPerPeriodMinor, b.growthBpsPerPeriod, b.openingCashMinor, b.collectedSamePeriodBps, uncertaintyBps];
  if (nums.some(bad) || !Number.isInteger(b.periods) || b.periods < 1 || b.periods > 60 || b.noShowBps < 0 || b.noShowBps > 10_000 || b.collectedSamePeriodBps < 0 || b.collectedSamePeriodBps > 10_000 || uncertaintyBps < 0 || uncertaintyBps > 10_000 || b.seasonalityBps.some((s) => bad(s) || s < 0))
    return { ...base, status: "INVALID", scenarios: [], violations: ["inputs out of range"], assumptions: [], limitations };
  const assumptions = [`${b.periods} periods from ${b.asOf}.`, b.seasonalityBps.length ? `Seasonality cycle of ${b.seasonalityBps.length} slots.` : "No seasonality supplied.", `Demand growth ${b.growthBpsPerPeriod} bps per period.`, `Revenue collected ${b.collectedSamePeriodBps} bps in the same period and the rest in the next.`];
  const scenarios = [run(b, plan, 10_000 - uncertaintyBps, "LOW"), run(b, plan, 10_000, "BASE"), run(b, plan, 10_000 + uncertaintyBps, "HIGH")];
  const violations: string[] = [];
  if (plan) {
    if (plan.qualifiedCapacityCeilingUnits !== null && b.capacityUnits + plan.addedCapacityUnits > plan.qualifiedCapacityCeilingUnits) violations.push("capacity above the qualified ceiling");
    if (plan.maxStaffUnits !== null && plan.staffUnitsRequired !== null && plan.staffUnitsRequired > plan.maxStaffUnits) violations.push("more staff required than exist");
    if (scenarios[0].minCashMinor < 0) violations.push("cash falls below zero in the low case");
  } else if (scenarios[1].minCashMinor < 0) violations.push("cash falls below zero in the base case");
  return { ...base, status: violations.length ? "INFEASIBLE" : "OK", scenarios, violations, assumptions, limitations };
}
