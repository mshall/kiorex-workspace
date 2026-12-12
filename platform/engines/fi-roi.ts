// V5 Provider Success and ROI (Part 13): "value delivered by Kiorly", computed from benefits a product or the Business Action Center supplies.
// Pure. Not a ledger. A benefit counts toward verified ROI only once its evidence state is VERIFIED; potential, approved, executed, observed and
// attributable amounts are shown separately and never summed into the verified figure. One financial improvement counts once (dedupeKey).
// Working capital released is never profit. Staff time is hours unless an approved methodology and a rate convert it. Money is integer minor units,
// one currency per report: other currencies are excluded and disclosed, never converted. ROI is null (with a reason) when the cost scope is not complete.

export type BenefitKind = "RECOVERED_REVENUE" | "DIRECT_COST_SAVING" | "LOSS_REDUCTION" | "OTHER_SUBSTANTIATED" | "WORKING_CAPITAL_RELEASED" | "STAFF_TIME_SAVED";
export const EVIDENCE_STATES = ["POTENTIAL", "APPROVED", "EXECUTED", "OBSERVED", "ATTRIBUTABLE", "VERIFIED"] as const;
export type EvidenceState = (typeof EVIDENCE_STATES)[number];
const RANK: Record<EvidenceState, number> = { POTENTIAL: 0, APPROVED: 1, EXECUTED: 2, OBSERVED: 3, ATTRIBUTABLE: 4, VERIFIED: 5 };

export interface Benefit {
  id: string;
  kind: BenefitKind;
  currency: string;
  /** Money benefits: non-negative integer minor units. STAFF_TIME_SAVED may use staffMinutes instead (amountMinor then 0). */
  amountMinor: number;
  staffMinutes?: number;
  state: EvidenceState;
  /** Identifies the underlying improvement (for example "expiry-loss:branch-3:2026-11"); two benefits with one key are one improvement. */
  dedupeKey: string;
  actionRef?: string;
  /** References to the baseline, intervention and measurement evidence. VERIFIED without evidence is rejected. */
  evidenceRefs: string[];
}
export type CostKind = "SUBSCRIPTION" | "IMPLEMENTATION" | "INTERVENTION";
export interface Cost { kind: CostKind; currency: string; amountMinor: number }

export interface RoiOptions {
  currency: string;
  /** True only when subscription, implementation and intervention costs are all supplied for the period. */
  costScopeComplete: boolean;
  /** An approved methodology (id) allows converting staff time to money at staffRateMinorPerHour. Otherwise hours are reported only. */
  staffTimeMethodology?: { id: string; approved: boolean; rateMinorPerHour: number };
}

export interface RoiReport {
  currency: string;
  label: "VALUE_REPORT";
  verifiedGrossBenefitMinor: number;
  verifiedStaffTimeMinor: number;
  totalCostMinor: number;
  netVerifiedBenefitMinor: number;
  /** net / cost in basis points; null when cost is 0 or the cost scope is incomplete. */
  roiBps: number | null;
  roiNote: string | null;
  /** gross / cost in basis points (a multiple, not ROI); null when cost is 0. */
  benefitCostRatioBps: number | null;
  /** Amounts that are not verified, by state, each counted once and shown apart from the verified figure. */
  pipelineByState: Record<Exclude<EvidenceState, "VERIFIED">, number>;
  workingCapitalReleasedMinor: number;
  staffHoursSaved: number;
  duplicatesDropped: { dedupeKey: string; droppedId: string; keptId: string }[];
  excluded: { id: string; reason: string }[];
}

function nonNegInt(v: number, name: string): void { if (!Number.isInteger(v) || v < 0) throw new RangeError(`${name} must be a non-negative integer`); }

/** Keeps one benefit per dedupeKey: the highest evidence state, then the larger amount, then the first seen. */
export function dedupe(benefits: readonly Benefit[]): { kept: Benefit[]; dropped: { dedupeKey: string; droppedId: string; keptId: string }[] } {
  const best = new Map<string, Benefit>();
  const dropped: { dedupeKey: string; droppedId: string; keptId: string }[] = [];
  for (const b of benefits) {
    const cur = best.get(b.dedupeKey);
    if (!cur) { best.set(b.dedupeKey, b); continue; }
    const better = RANK[b.state] > RANK[cur.state] || (RANK[b.state] === RANK[cur.state] && b.amountMinor > cur.amountMinor);
    if (better) { dropped.push({ dedupeKey: b.dedupeKey, droppedId: cur.id, keptId: b.id }); best.set(b.dedupeKey, b); }
    else dropped.push({ dedupeKey: b.dedupeKey, droppedId: b.id, keptId: cur.id });
  }
  return { kept: [...best.values()], dropped };
}

export function roiReport(benefits: readonly Benefit[], costs: readonly Cost[], o: RoiOptions): RoiReport {
  const excluded: { id: string; reason: string }[] = [];
  const usable: Benefit[] = [];
  for (const b of benefits) {
    nonNegInt(b.amountMinor, `benefit ${b.id} amountMinor`);
    if (b.currency !== o.currency) { excluded.push({ id: b.id, reason: `currency ${b.currency} differs from ${o.currency}; never converted` }); continue; }
    if (b.state === "VERIFIED" && b.evidenceRefs.length === 0) { excluded.push({ id: b.id, reason: "VERIFIED needs evidence references" }); continue; }
    usable.push(b);
  }
  const { kept, dropped } = dedupe(usable);
  const pipeline: RoiReport["pipelineByState"] = { POTENTIAL: 0, APPROVED: 0, EXECUTED: 0, OBSERVED: 0, ATTRIBUTABLE: 0 };
  let verified = 0, verifiedStaff = 0, wc = 0, minutes = 0;
  const m = o.staffTimeMethodology;
  for (const b of kept) {
    if (b.kind === "WORKING_CAPITAL_RELEASED") { wc += b.amountMinor; continue; } // released cash is not profit, whatever its state
    if (b.kind === "STAFF_TIME_SAVED") {
      const mins = b.staffMinutes ?? 0;
      if (!Number.isFinite(mins) || mins < 0) throw new RangeError(`benefit ${b.id} staffMinutes must be >= 0`);
      minutes += mins;
      if (b.state === "VERIFIED" && m?.approved && m.rateMinorPerHour >= 0) verifiedStaff += Math.round((mins * m.rateMinorPerHour) / 60);
      else if (b.amountMinor > 0) excluded.push({ id: b.id, reason: "staff time is not money without an approved methodology; reported as hours" });
      continue;
    }
    if (b.state === "VERIFIED") verified += b.amountMinor;
    else pipeline[b.state] += b.amountMinor;
  }
  let cost = 0;
  for (const c of costs) {
    nonNegInt(c.amountMinor, "cost amountMinor");
    if (c.currency !== o.currency) { excluded.push({ id: `cost:${c.kind}`, reason: `currency ${c.currency} differs from ${o.currency}; never converted` }); continue; }
    cost += c.amountMinor;
  }
  const gross = verified + verifiedStaff;
  const net = gross - cost;
  let roiBps: number | null = null, roiNote: string | null = null;
  if (!o.costScopeComplete) roiNote = "cost scope is not complete; ROI is not reported";
  else if (cost === 0) roiNote = "no cost recorded; ROI is undefined";
  else roiBps = Math.round((net * 10_000) / cost);
  return {
    currency: o.currency, label: "VALUE_REPORT",
    verifiedGrossBenefitMinor: verified, verifiedStaffTimeMinor: verifiedStaff, totalCostMinor: cost, netVerifiedBenefitMinor: net,
    roiBps, roiNote, benefitCostRatioBps: cost > 0 ? Math.round((gross * 10_000) / cost) : null,
    pipelineByState: pipeline, workingCapitalReleasedMinor: wc, staffHoursSaved: Math.round((minutes / 60) * 100) / 100,
    duplicatesDropped: dropped, excluded,
  };
}

/** A baseline is comparable to a measurement window only on the same currency, a like-for-like day count, and a stated volume basis. */
export interface Baseline { metric: string; currency: string; days: number; volume: number; valueMinor: number; version: number }
export function normalisedChange(base: Baseline, after: Baseline): { status: "OK" | "NOT_COMPARABLE"; reason?: string; perUnitDeltaMinor?: number } {
  if (base.metric !== after.metric) return { status: "NOT_COMPARABLE", reason: "different metrics" };
  if (base.currency !== after.currency) return { status: "NOT_COMPARABLE", reason: "different currencies" };
  if (!(base.volume > 0) || !(after.volume > 0)) return { status: "NOT_COMPARABLE", reason: "volume is missing or zero in one window" };
  if (!(base.days > 0) || !(after.days > 0)) return { status: "NOT_COMPARABLE", reason: "window length is missing" };
  return { status: "OK", perUnitDeltaMinor: Math.round(after.valueMinor / after.volume - base.valueMinor / base.volume) };
}
