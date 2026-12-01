// E50 Observability: service-level objectives and multi-window burn-rate alerting (SRE workbook pattern), pure calculation.
export interface Slo { name: string; target: number; windowDays: number } // target e.g. 0.999
export interface Counts { good: number; total: number }
export const sli = (c: Counts): number => (c.total === 0 ? 1 : c.good / c.total);
export const errorBudget = (slo: Slo): number => 1 - slo.target;
/** Burn rate 1 = consuming the budget exactly at the sustainable pace. */
export function burnRate(slo: Slo, c: Counts): number { const b = errorBudget(slo); return b === 0 ? (sli(c) < 1 ? Infinity : 0) : (1 - sli(c)) / b; }
export interface Alert { severity: "PAGE" | "TICKET" | "NONE"; reason: string }
/** Page if both a long and a short window burn fast (14.4x over 1h/5m); ticket if slower (6x over 6h/30m). */
export function evaluate(slo: Slo, w: { h1: Counts; m5: Counts; h6: Counts; m30: Counts }): Alert {
  if (burnRate(slo, w.h1) >= 14.4 && burnRate(slo, w.m5) >= 14.4) return { severity: "PAGE", reason: "fast burn: 2% of a 30-day budget gone in about an hour" };
  if (burnRate(slo, w.h6) >= 6 && burnRate(slo, w.m30) >= 6) return { severity: "TICKET", reason: "slow burn: 5% of a 30-day budget gone in about six hours" };
  return { severity: "NONE", reason: "within budget" };
}
export const remainingBudget = (slo: Slo, c: Counts): number => { const b = errorBudget(slo); return b === 0 ? (sli(c) === 1 ? 1 : 0) : Math.max(0, 1 - (1 - sli(c)) / b); };
export const DEFAULT_SLOS: Slo[] = [
  { name: "api-availability", target: 0.999, windowDays: 30 },
  { name: "api-latency-p95-under-500ms", target: 0.99, windowDays: 30 },
  { name: "booking-success", target: 0.995, windowDays: 30 },
  { name: "outbox-delivery-under-5min", target: 0.99, windowDays: 30 },
];

/** For a process that keeps only one hour of counts (m5, m30, h1): page on 14.4x over 1 h and 5 min, ticket on 6x over the hour and 30 min. */
export function evaluateRetained(slo: Slo, w: { m5: Counts; m30: Counts; h1: Counts }): Alert & { burn: { m5: number; m30: number; h1: number } } {
  const r2 = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : n);
  const burn = { m5: r2(burnRate(slo, w.m5)), m30: r2(burnRate(slo, w.m30)), h1: r2(burnRate(slo, w.h1)) };
  if (burn.h1 >= 14.4 && burn.m5 >= 14.4) return { severity: "PAGE", reason: "fast burn (14.4x over 1 h and 5 min)", burn };
  if (burn.h1 >= 6 && burn.m30 >= 6) return { severity: "TICKET", reason: "slow burn (6x over the retained hour and 30 min; a true 6 h window needs the load balancer metrics)", burn };
  return { severity: "NONE", reason: "within budget", burn };
}
