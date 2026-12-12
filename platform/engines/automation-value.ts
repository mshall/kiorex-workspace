// V5.1 Part 35 automation ROI: straight-through rate and human capacity released, honestly. Pure; not a ledger. Complements fi-roi (verified money, dedupe).
// No baseline, no claim. Failed, escalated and abandoned attempts stay in the denominator. Capacity is hours, never cash and never headcount to dismiss.

export interface Baseline { workflow: string; measuredOn: string; days: number; volume: number; manualMinutesPerItem: number; errorBps: number; source: string }
export interface Outcomes {
  workflow: string; initiated: number; completedNoTouch: number; completedAssisted: number; pendingApproval: number; exceptions: number; failed: number; abandoned: number;
  reviewMinutes: number; correctionMinutes: number; configAndSupportMinutes: number; residualManualMinutes: number; automationCostMinor: number; currency: string;
}
export type Check = { status: "OK"; value: number; basis: string } | { status: "NOT_MEASURABLE"; reason: string };

/** STP = no-touch completions / ALL initiated eligible items. Reports eligibility coverage separately; never excludes failures to raise the rate. */
export function straightThrough(o: Outcomes, eligibleTotalVolume: number): { stpBps: Check; coverageBps: Check; accounted: boolean } {
  const parts = o.completedNoTouch + o.completedAssisted + o.pendingApproval + o.exceptions + o.failed + o.abandoned;
  const accounted = parts === o.initiated;
  if (o.initiated <= 0) return { stpBps: { status: "NOT_MEASURABLE", reason: "nothing initiated" }, coverageBps: { status: "NOT_MEASURABLE", reason: "nothing initiated" }, accounted };
  return {
    stpBps: accounted ? { status: "OK", value: Math.floor((o.completedNoTouch * 10_000) / o.initiated), basis: "no-touch completions / all initiated eligible items" } : { status: "NOT_MEASURABLE", reason: "outcome buckets do not add up to initiated items" },
    coverageBps: eligibleTotalVolume > 0 ? { status: "OK", value: Math.floor((o.initiated * 10_000) / eligibleTotalVolume), basis: "initiated / all eligible volume" } : { status: "NOT_MEASURABLE", reason: "eligible volume unknown" }, accounted,
  };
}
export interface Capacity { status: "OK" | "NO_BASELINE" | "NOT_COMPARABLE"; reason?: string; grossMinutesAvoided: number; netMinutesReleased: number; equivalentFte: number | null; isCashSaving: false; isHeadcountReduction: false }
/** Gross = baseline effort minus observed residual effort; net also subtracts review, correction and config/support effort that the residual figure does not already include. */
export function capacityReleased(base: Baseline | null, o: Outcomes, o2: { monthlyWorkingMinutes: number; residualIncludesReview: boolean }): Capacity {
  const none = { grossMinutesAvoided: 0, netMinutesReleased: 0, equivalentFte: null, isCashSaving: false as const, isHeadcountReduction: false as const };
  if (!base) return { status: "NO_BASELINE", reason: "no recorded pre-automation baseline; none is invented", ...none };
  if (base.workflow !== o.workflow) return { status: "NOT_COMPARABLE", reason: "baseline is for a different workflow", ...none };
  const handled = o.completedNoTouch + o.completedAssisted;
  const gross = Math.max(0, Math.round(handled * base.manualMinutesPerItem) - o.residualManualMinutes);
  const extra = o2.residualIncludesReview ? o.configAndSupportMinutes : o.reviewMinutes + o.correctionMinutes + o.configAndSupportMinutes;
  const net = Math.max(0, gross - extra);
  return { status: "OK", grossMinutesAvoided: gross, netMinutesReleased: net, equivalentFte: o2.monthlyWorkingMinutes > 0 ? Math.round((net / o2.monthlyWorkingMinutes) * 100) / 100 : null, isCashSaving: false, isHeadcountReduction: false };
}
export interface ValueLine { id: string; dedupeKey: string; kind: "CAPACITY_MINUTES" | "VERIFIED_CASH" | "RECOVERED_REVENUE" | "ESTIMATE"; amountMinor: number; minutes: number; verified: boolean }
export interface ValueReport { verifiedCashMinor: number; verifiedRecoveredMinor: number; capacityMinutes: number; estimatedMinor: number; dropped: string[] }
/** Overlapping benefits collapse by dedupeKey (keep the verified one, then the larger); estimates and capacity are never added to verified cash. */
export function valueReport(lines: readonly ValueLine[]): ValueReport {
  const by = new Map<string, ValueLine>(); const dropped: string[] = [];
  for (const l of lines) {
    const k = by.get(l.dedupeKey);
    if (!k) { by.set(l.dedupeKey, l); continue; }
    const better = (l.verified && !k.verified) || (l.verified === k.verified && l.amountMinor + l.minutes > k.amountMinor + k.minutes);
    dropped.push(better ? k.id : l.id); if (better) by.set(l.dedupeKey, l);
  }
  const kept = [...by.values()];
  const sum = (f: (l: ValueLine) => boolean, g: (l: ValueLine) => number) => kept.filter(f).reduce((s, l) => s + g(l), 0);
  return {
    verifiedCashMinor: sum((l) => l.kind === "VERIFIED_CASH" && l.verified, (l) => l.amountMinor), verifiedRecoveredMinor: sum((l) => l.kind === "RECOVERED_REVENUE" && l.verified, (l) => l.amountMinor),
    capacityMinutes: sum((l) => l.kind === "CAPACITY_MINUTES", (l) => l.minutes), estimatedMinor: sum((l) => l.kind === "ESTIMATE" || !l.verified && l.kind !== "CAPACITY_MINUTES", (l) => l.amountMinor), dropped,
  };
}
/** Successful-execution rate for qualification; failures are in the denominator. */
export const successRateBps = (ok: number, total: number): number | null => (total > 0 ? Math.floor((ok * 10_000) / total) : null);
