// V5 Benchmark Intelligence foundations (Part 14). Pure. Real cross-organisation benchmarking stays OFF: nothing here runs unless the caller passes
// an enabled gate, and the gate is false by default. Aggregation only after consent; small cohorts are suppressed; a repeated query cannot be used to
// isolate one organisation (differencing guard); metrics with different definition versions are never mixed. Names are not removed to "anonymise":
// the result never contains an organisation reference, and a participant sees only its own value and its position.

export interface BenchmarkGate { enabled: boolean; legalBasisApproved: boolean; competitionReviewDone: boolean; methodologyValidated: boolean; securityQualified: boolean; founderAuthorised: boolean }
export const BENCHMARK_OFF: BenchmarkGate = { enabled: false, legalBasisApproved: false, competitionReviewDone: false, methodologyValidated: false, securityQualified: false, founderAuthorised: false };
export function gateOpen(g: BenchmarkGate): { open: boolean; missing: string[] } {
  const missing = (Object.keys(g) as (keyof BenchmarkGate)[]).filter((k) => !g[k]);
  return { open: missing.length === 0, missing };
}

export interface Observation { orgRef: string; value: number; metricId: string; definitionVersion: number; period: string; consented: boolean; dataCompletenessBps: number }
export interface CohortSpec { market: string; product: string; sizeBand: string; metricId: string; definitionVersion: number; period: string }
export interface Options { minCohort: number; minCompletenessBps: number }
export const DEFAULTS: Options = { minCohort: 10, minCompletenessBps: 8_000 };

export type Suppressed = { status: "SUPPRESSED"; reason: "GATE_CLOSED" | "COHORT_TOO_SMALL" | "MIXED_DEFINITIONS" | "DIFFERENCING_RISK" | "NO_CONSENTED_DATA" | "SELF_NOT_IN_COHORT"; detail?: string };
export type Result = {
  status: "OK"; cohort: CohortSpec; participants: "10-19" | "20-49" | "50+"; median: number; p25: number; p75: number;
  self: { value: number; percentile: number }; notes: string[];
};

function band(n: number): Result["participants"] { return n >= 50 ? "50+" : n >= 20 ? "20-49" : "10-19"; }
/** Nearest-rank percentile over a sorted copy; p in 0..100. */
export function percentile(values: readonly number[], p: number): number {
  if (!values.length) throw new RangeError("no values");
  const s = [...values].sort((a, b) => a - b);
  const rank = Math.min(s.length, Math.max(1, Math.ceil((p / 100) * s.length)));
  return s[rank - 1];
}

/** Remembers the participant sets already answered per metric and refuses a new answer that differs from an earlier one by fewer than minCohort organisations. */
export class DifferencingGuard {
  private readonly answered = new Map<string, Set<string>[]>();
  private readonly minDelta: number;
  constructor(minDelta: number = DEFAULTS.minCohort) { this.minDelta = minDelta; }
  check(key: string, orgs: ReadonlySet<string>): boolean {
    const seen = this.answered.get(key) ?? [];
    for (const prev of seen) {
      let diff = 0;
      for (const o of orgs) if (!prev.has(o)) diff++;
      for (const o of prev) if (!orgs.has(o)) diff++;
      if (diff > 0 && diff < this.minDelta) return false;
    }
    return true;
  }
  record(key: string, orgs: ReadonlySet<string>): void { const seen = this.answered.get(key) ?? []; seen.push(new Set(orgs)); this.answered.set(key, seen); }
}

export function benchmark(gate: BenchmarkGate, obs: readonly Observation[], cohort: CohortSpec, selfOrg: string, guard: DifferencingGuard, opt: Options = DEFAULTS): Result | Suppressed {
  const g = gateOpen(gate);
  if (!g.open) return { status: "SUPPRESSED", reason: "GATE_CLOSED", detail: g.missing.join(", ") };
  const inCohort = obs.filter((o) => o.metricId === cohort.metricId && o.period === cohort.period);
  if (inCohort.some((o) => o.definitionVersion !== cohort.definitionVersion)) return { status: "SUPPRESSED", reason: "MIXED_DEFINITIONS", detail: "observations use a different metric definition version" };
  const usable = inCohort.filter((o) => o.consented && o.dataCompletenessBps >= opt.minCompletenessBps && Number.isFinite(o.value));
  if (!usable.length) return { status: "SUPPRESSED", reason: "NO_CONSENTED_DATA" };
  const byOrg = new Map<string, number>();
  for (const o of usable) byOrg.set(o.orgRef, o.value); // one value per organisation
  if (byOrg.size < opt.minCohort) return { status: "SUPPRESSED", reason: "COHORT_TOO_SMALL" };
  if (!byOrg.has(selfOrg)) return { status: "SUPPRESSED", reason: "SELF_NOT_IN_COHORT" };
  const orgs = new Set(byOrg.keys());
  const key = `${cohort.market}|${cohort.product}|${cohort.sizeBand}|${cohort.metricId}|${cohort.definitionVersion}`;
  if (!guard.check(key, orgs)) return { status: "SUPPRESSED", reason: "DIFFERENCING_RISK" };
  guard.record(key, orgs);
  const values = [...byOrg.values()];
  const selfValue = byOrg.get(selfOrg)!;
  const below = values.filter((v) => v < selfValue).length;
  return {
    status: "OK", cohort, participants: band(values.length), median: percentile(values, 50), p25: percentile(values, 25), p75: percentile(values, 75),
    self: { value: selfValue, percentile: Math.round((below * 100) / values.length) },
    notes: ["Peer median is not a clinical or commercial optimum.", "Observed, historical, aggregated values only; no organisation is identifiable from this result."],
  };
}
