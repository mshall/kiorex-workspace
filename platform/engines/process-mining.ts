// V5.1 Part 11 (57-62): process mining over authorised operational events. Privacy by construction: the event type has no field for keystrokes, screenshots or an individual
// employee identity (only a role), and any event that carries one is rejected. Findings are opportunities and deviations to REVIEW; nothing here activates anything.
export interface ProcessEvent { caseId: string; activity: string; at: string; product: string; org: string; branch?: string; actorRole: string; automated: boolean; outcome: "OK" | "EXCEPTION" | "REWORK"; exceptionReason?: string; durationMs: number }
const FORBIDDEN_FIELDS = ["screenshot", "keystrokes", "keylog", "employeeId", "userId", "ip", "mouse", "clipboard", "location"];
/** Reject (never silently strip) events that carry surveillance-type data. */
export function acceptEvents(raw: Array<Record<string, unknown>>): { accepted: ProcessEvent[]; rejected: Array<{ index: number; field: string }> } {
  const accepted: ProcessEvent[] = [], rejected: Array<{ index: number; field: string }> = [];
  raw.forEach((e, index) => { const f = FORBIDDEN_FIELDS.find((k) => k in e); if (f) rejected.push({ index, field: f }); else accepted.push(e as unknown as ProcessEvent); });
  return { accepted, rejected };
}
export interface Opportunity {
  activity: string; org: string; occurrences: number; manualCount: number; manualMinutes: number; reworkRate: number; exceptionRate: number; handovers: number;
  riskTier: "R0" | "R1" | "R2" | "R3" | "R4"; judgmentRequired: boolean; dataReadiness: number /* 0..1 */; complexity: number /* 1..5 */; score: number; recommend: boolean; reason: string; autoActivate: false;
}
export interface ActivityProfile { riskTier: Opportunity["riskTier"]; judgmentRequired: boolean; dataReadiness: number; complexity: number }
/** Ranked by frequency x manual time x (1 + error/rework) x readiness, divided by complexity. Judgement-heavy and R4 work is listed but never recommended for automation. */
export function discover(events: ProcessEvent[], profiles: Record<string, ActivityProfile>, minManualCount = 5): Opportunity[] {
  const by = new Map<string, ProcessEvent[]>();
  for (const e of events) { const k = `${e.org}|${e.activity}`; (by.get(k) ?? by.set(k, []).get(k)!).push(e); }
  const caseRoles = new Map<string, string[]>(); for (const e of [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) (caseRoles.get(e.caseId) ?? caseRoles.set(e.caseId, []).get(e.caseId)!).push(e.actorRole);
  const handovers = [...caseRoles.values()].reduce((n, r) => n + r.filter((x, i) => i > 0 && x !== r[i - 1]).length, 0);
  const out: Opportunity[] = [];
  for (const [k, list] of by) {
    const [org, activity] = k.split("|") as [string, string];
    const manual = list.filter((e) => !e.automated), p = profiles[activity] ?? { riskTier: "R2", judgmentRequired: false, dataReadiness: 0.5, complexity: 3 };
    const manualMinutes = manual.reduce((s, e) => s + e.durationMs, 0) / 60_000, rework = list.filter((e) => e.outcome === "REWORK").length / list.length, exc = list.filter((e) => e.outcome === "EXCEPTION").length / list.length;
    const score = Math.round((manual.length * manualMinutes * (1 + rework + exc) * p.dataReadiness) / p.complexity * 100) / 100;
    const recommend = !p.judgmentRequired && p.riskTier !== "R4" && manual.length >= minManualCount && p.dataReadiness >= 0.5;
    out.push({ activity, org, occurrences: list.length, manualCount: manual.length, manualMinutes: Math.round(manualMinutes * 10) / 10, reworkRate: rework, exceptionRate: exc, handovers, riskTier: p.riskTier, judgmentRequired: p.judgmentRequired, dataReadiness: p.dataReadiness, complexity: p.complexity, score, recommend,
      reason: p.judgmentRequired ? "human judgement is essential" : p.riskTier === "R4" ? "clinical, identity or regulated: not an automation candidate" : manual.length < minManualCount ? "too few manual occurrences" : p.dataReadiness < 0.5 ? "data not ready" : "repeated manual work", autoActivate: false });
  }
  return out.sort((a, b) => Number(b.recommend) - Number(a.recommend) || b.score - a.score);
}
export interface Bottleneck { from: string; to: string; avgWaitMinutes: number; cases: number }
export function bottlenecks(events: ProcessEvent[], topN = 5): Bottleneck[] {
  const cases = new Map<string, ProcessEvent[]>(); for (const e of events) (cases.get(e.caseId) ?? cases.set(e.caseId, []).get(e.caseId)!).push(e);
  const acc = new Map<string, { sum: number; n: number }>();
  for (const l of cases.values()) { l.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); for (let i = 1; i < l.length; i++) { const k = `${l[i - 1]!.activity}>${l[i]!.activity}`, w = Date.parse(l[i]!.at) - Date.parse(l[i - 1]!.at) - l[i - 1]!.durationMs; const a = acc.get(k) ?? { sum: 0, n: 0 }; a.sum += Math.max(0, w); a.n++; acc.set(k, a); } }
  return [...acc].map(([k, a]) => ({ from: k.split(">")[0]!, to: k.split(">")[1]!, avgWaitMinutes: Math.round(a.sum / a.n / 600) / 100, cases: a.n })).sort((a, b) => b.avgWaitMinutes - a.avgWaitMinutes).slice(0, topN);
}
export interface Deviation { caseId: string; kind: "MISSING_STEP" | "REPEATED_STEP" | "APPROVAL_BYPASS" | "UNUSUAL_DELAY" | "MISSING_EVIDENCE"; detail: string; interpretation: "REQUIRES_REVIEW" }
/** A deviation is a prompt to look, never a finding of misconduct (Part 61). `approvalActivity` must precede `guardedActivity`. */
export function conformance(events: ProcessEvent[], model: { sequence: string[]; approvalActivity?: string; guardedActivity?: string; maxGapMinutes?: number }): Deviation[] {
  const cases = new Map<string, ProcessEvent[]>(); for (const e of events) (cases.get(e.caseId) ?? cases.set(e.caseId, []).get(e.caseId)!).push(e);
  const out: Deviation[] = [], d = (caseId: string, kind: Deviation["kind"], detail: string) => out.push({ caseId, kind, detail, interpretation: "REQUIRES_REVIEW" });
  for (const [caseId, l] of cases) {
    l.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); const seen = l.map((e) => e.activity);
    for (const s of model.sequence) if (!seen.includes(s)) d(caseId, "MISSING_STEP", s);
    for (const s of new Set(seen)) if (seen.filter((x) => x === s).length > 1 && l.some((e) => e.activity === s && e.outcome === "REWORK") === false) d(caseId, "REPEATED_STEP", s);
    if (model.approvalActivity && model.guardedActivity) { const g = seen.indexOf(model.guardedActivity), a = seen.indexOf(model.approvalActivity); if (g >= 0 && (a < 0 || a > g)) d(caseId, "APPROVAL_BYPASS", `${model.guardedActivity} before ${model.approvalActivity}`); }
    if (model.maxGapMinutes) for (let i = 1; i < l.length; i++) if ((Date.parse(l[i]!.at) - Date.parse(l[i - 1]!.at)) / 60_000 > model.maxGapMinutes) d(caseId, "UNUSUAL_DELAY", `${l[i - 1]!.activity}>${l[i]!.activity}`);
    if (l.some((e) => e.outcome === "EXCEPTION" && !e.exceptionReason)) d(caseId, "MISSING_EVIDENCE", "exception without a recorded reason");
  }
  return out;
}
export interface AutomationPackSuggestion { pack: string; because: string; estimatedMinutesSaved: number; requiresReview: true; autoActivate: false }
export const suggestPacks = (ops: Opportunity[], packFor: Record<string, string>): AutomationPackSuggestion[] =>
  ops.filter((o) => o.recommend && packFor[o.activity]).map((o) => ({ pack: packFor[o.activity]!, because: `${o.manualCount} manual runs, ${o.manualMinutes} min`, estimatedMinutesSaved: o.manualMinutes, requiresReview: true, autoActivate: false }));
