// V4.2 Business Digital Twin: what-if arithmetic over a baseline the product supplies. Never executes a decision; every output is an estimate.
// A driver the product cannot supply makes the scenario UNSUPPORTED; nothing is filled in.

export interface Baseline {
  currency: string; periodDays: number; asOf: string;
  priceMinor: number | null; demandUnits: number | null; capacityUnits: number | null; noShowBps: number | null;
  variableCostPerUnitMinor: number | null; fixedCostMinor: number | null; settlementDelayDays?: number | null;
}
export type Change =
  | { type: "PRICE"; priceMinor: number; demandUnits?: number }
  | { type: "STAFFING" | "HOURS" | "EQUIPMENT"; capacityDeltaUnits: number; costDeltaMinor: number }
  | { type: "BRANCH"; demandDeltaUnits: number; capacityDeltaUnits: number; costDeltaMinor: number }
  | { type: "INVENTORY"; stockValueDeltaMinor: number; holdingCostBpsPerPeriod: number }
  | { type: "NO_SHOW"; noShowBps: number }
  | { type: "UTILISATION"; utilisationBps: number }
  | { type: "SUPPLIER_COST"; variableCostDeltaBps: number }
  | { type: "SETTLEMENT_DELAY"; settlementDelayDays: number };

export interface Outcome { servedUnits: number; revenueMinor: number; costMinor: number; marginMinor: number; utilisationBps: number | null; cashTiedUpMinor: number | null }
export interface Sensitivity { driver: string; variationBps: number; lowDeltaMarginMinor: number; highDeltaMarginMinor: number }
export interface Simulation {
  status: "OK" | "UNSUPPORTED"; label: "ESTIMATE"; executes: false; currency: string; asOf: string; change: Change; missing: string[];
  baseline: Outcome | null; scenario: Outcome | null; deltaMarginMinor: number | null; deltaCashTiedUpMinor: number | null;
  assumptions: string[]; sensitivity: Sensitivity[]; limitations: string[];
}

interface Drivers { price: number; demand: number; capacity: number; noShow: number; unitCost: number; fixed: number; extraCost: number; delay: number | null; periodDays: number }

function outcome(d: Drivers): Outcome {
  const attended = Math.round((d.demand * (10_000 - d.noShow)) / 10_000);
  const served = Math.max(0, Math.min(attended, d.capacity));
  const revenueMinor = Math.round(served * d.price);
  const costMinor = Math.round(served * d.unitCost + d.fixed + d.extraCost);
  return {
    servedUnits: served, revenueMinor, costMinor, marginMinor: revenueMinor - costMinor,
    utilisationBps: d.capacity > 0 ? Math.round((served * 10_000) / d.capacity) : null,
    cashTiedUpMinor: d.delay === null ? null : Math.round((revenueMinor / d.periodDays) * d.delay),
  };
}

const REQUIRED = ["priceMinor", "demandUnits", "capacityUnits", "noShowBps", "variableCostPerUnitMinor", "fixedCostMinor"] as const;
const bps = (v: number, name: string) => { if (!(v >= 0 && v <= 10_000)) throw new RangeError(`${name} must be 0..10000`); };
const nonNegative = (v: number, name: string) => { if (!(v >= 0) || !Number.isFinite(v)) throw new RangeError(`${name} must be >= 0`); };
const finite = (v: number, name: string) => { if (!Number.isFinite(v)) throw new RangeError(`${name} must be a number`); };

function apply(d: Drivers, c: Change, assumptions: string[]): Drivers {
  const x = { ...d };
  switch (c.type) {
    case "PRICE":
      nonNegative(c.priceMinor, "priceMinor"); x.price = c.priceMinor;
      if (c.demandUnits === undefined) assumptions.push("Demand is assumed unchanged by the new price (no elasticity supplied).");
      else { nonNegative(c.demandUnits, "demandUnits"); x.demand = c.demandUnits; assumptions.push("Demand at the new price is the figure you supplied."); }
      break;
    case "STAFFING": case "HOURS": case "EQUIPMENT": case "BRANCH":
      finite(c.capacityDeltaUnits, "capacityDeltaUnits"); finite(c.costDeltaMinor, "costDeltaMinor");
      x.capacity = Math.max(0, d.capacity + c.capacityDeltaUnits); x.extraCost += c.costDeltaMinor;
      if (c.type === "BRANCH") { finite(c.demandDeltaUnits, "demandDeltaUnits"); x.demand = Math.max(0, d.demand + c.demandDeltaUnits); }
      assumptions.push("Capacity, demand and cost changes are the figures you supplied; extra capacity only earns when demand exists.");
      break;
    case "INVENTORY":
      finite(c.stockValueDeltaMinor, "stockValueDeltaMinor"); bps(c.holdingCostBpsPerPeriod, "holdingCostBpsPerPeriod");
      x.extraCost += (c.stockValueDeltaMinor * c.holdingCostBpsPerPeriod) / 10_000;
      assumptions.push("Only the holding cost of the stock change is modelled; sales and stock-outs are assumed unchanged.");
      break;
    case "NO_SHOW": bps(c.noShowBps, "noShowBps"); x.noShow = c.noShowBps; break;
    case "UTILISATION":
      bps(c.utilisationBps, "utilisationBps");
      x.demand = Math.round(((d.capacity * c.utilisationBps) / 10_000) / Math.max(1 - d.noShow / 10_000, 0.0001));
      assumptions.push("Demand is assumed to reach the level needed for that utilisation.");
      break;
    case "SUPPLIER_COST":
      finite(c.variableCostDeltaBps, "variableCostDeltaBps"); x.unitCost = Math.max(0, d.unitCost * (1 + c.variableCostDeltaBps / 10_000));
      assumptions.push("The percentage applies to the whole variable cost per unit.");
      break;
    case "SETTLEMENT_DELAY":
      nonNegative(c.settlementDelayDays, "settlementDelayDays"); x.delay = c.settlementDelayDays;
      assumptions.push("A settlement delay moves cash timing only; margin is unchanged.");
      break;
    default: throw new RangeError("unknown scenario type");
  }
  return x;
}

export function simulate(b: Baseline, change: Change, variationBps = 1000): Simulation {
  bps(variationBps, "variationBps");
  const missing: string[] = REQUIRED.filter((k) => b[k] === null || b[k] === undefined);
  if (change.type === "SETTLEMENT_DELAY" && (b.settlementDelayDays ?? null) === null) missing.push("settlementDelayDays");
  const base = {
    label: "ESTIMATE" as const, executes: false as const, currency: b.currency, asOf: b.asOf, change,
    limitations: [
      "A linear one-period model: no seasonality, competition, ramp-up time, tax or financing.",
      "Results are only as good as the baseline records; they are not a forecast or a commitment.",
    ],
  };
  if (missing.length) return { ...base, status: "UNSUPPORTED", missing, baseline: null, scenario: null, deltaMarginMinor: null, deltaCashTiedUpMinor: null, assumptions: [], sensitivity: [] };
  if (!(b.periodDays > 0)) throw new RangeError("periodDays must be > 0");
  nonNegative(b.demandUnits!, "demandUnits"); nonNegative(b.capacityUnits!, "capacityUnits"); bps(b.noShowBps!, "noShowBps");
  const d: Drivers = { price: b.priceMinor!, demand: b.demandUnits!, capacity: b.capacityUnits!, noShow: b.noShowBps!, unitCost: b.variableCostPerUnitMinor!, fixed: b.fixedCostMinor!, extraCost: 0, delay: b.settlementDelayDays ?? null, periodDays: b.periodDays };
  const assumptions = [`Baseline period of ${b.periodDays} days as of ${b.asOf}.`];
  const changed = apply(d, change, assumptions);
  const before = outcome(d), after = outcome(changed);
  const sensitivity = (["price", "demand", "unitCost"] as const).map((k) => {
    const at = (m: number) => outcome({ ...changed, [k]: changed[k] * m }).marginMinor - before.marginMinor;
    const [lowDeltaMarginMinor, highDeltaMarginMinor] = [at(1 - variationBps / 10_000), at(1 + variationBps / 10_000)].sort((p, q) => p - q);
    return { driver: k, variationBps, lowDeltaMarginMinor, highDeltaMarginMinor };
  });
  return { ...base, status: "OK", missing: [], baseline: before, scenario: after, deltaMarginMinor: after.marginMinor - before.marginMinor, deltaCashTiedUpMinor: after.cashTiedUpMinor === null || before.cashTiedUpMinor === null ? null : after.cashTiedUpMinor - before.cashTiedUpMinor, assumptions, sensitivity };
}
