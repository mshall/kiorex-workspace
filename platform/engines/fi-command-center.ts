// V4.2 Executive Command Center: the one adapter each product implements, and the view model every product's UI renders (AR/EN, RTL/LTR).
// The product resolves the viewer from ITS authentication; never from request input. Authorisation is checked before any record is read.
import { computeMetrics, compareMetrics, METRICS, type Coverage, type FiFact, type FiScope, type MetricChange, type MetricValue } from "./fi-metrics.ts";
import { runDetectors, type DetectorInput, type Finding, type RuleId, type Thresholds } from "./fi-detectors.ts";
import { valueSummary, type ActionItem, type Permission } from "./fi-action-center.ts";
import type { Locale } from "./fi-briefing.ts";

export interface FiAdapter {
  product: "clinic" | "pharmacy" | "lab" | "radiology" | "dental" | "nurse" | "kiorex";
  /** Read-only, tenant-scoped queries over the product's own records. `coverage` states honestly what is supplied. */
  facts(scope: FiScope): Promise<{ facts: FiFact[]; coverage: Coverage }>;
  detectorInput(scope: FiScope): Promise<DetectorInput>;
  actions(scope: FiScope): Promise<ActionItem[]>;
}
export interface Viewer { orgRef: string; permissions: readonly Permission[]; branchRefs?: readonly string[] }

export interface CommandCenter {
  product: FiAdapter["product"]; locale: Locale; dir: "rtl" | "ltr"; scope: FiScope; priorScope: FiScope;
  sections: {
    howIsBusiness: Array<MetricValue & { label: string }>;
    whatChanged: Array<MetricChange & { label: string }>;
    moneyLost: Finding[];
    waste: Finding[];
    needsAttention: Finding[];
    evidence: Array<{ ruleId: RuleId; facts: string[]; sources: Finding["evidence"] }>;
    causes: Array<{ ruleId: RuleId; possibleCauses: string[] }>;
    actions: ActionItem[];
    owners: Array<{ actionId: string; ownerRole: string; assigneeId: string | null; dueAt: string | null; escalationLevel: number }>;
    valueDelivered: ReturnType<typeof valueSummary>;
  };
  notChecked: RuleId[];
  skippedRecords: number;
}

export function authorise(viewer: Viewer, scope: FiScope): void {
  if (viewer.orgRef !== scope.orgRef) throw new Error("WRONG_ORGANISATION");
  if (!viewer.permissions.includes("fi.view")) throw new Error("FORBIDDEN");
  if (viewer.branchRefs && (scope.branchRef === undefined || !viewer.branchRefs.includes(scope.branchRef))) throw new Error("WRONG_BRANCH");
}

const day = 86_400_000;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * day).toISOString().slice(0, 10);
/** The immediately preceding period of the same length. */
export function priorPeriod(scope: FiScope): FiScope {
  const length = Math.round((Date.parse(scope.to) - Date.parse(scope.from)) / day) + 1;
  return { ...scope, from: shift(scope.from, -length), to: shift(scope.from, -1) };
}

export async function buildCommandCenter(adapter: FiAdapter, viewer: Viewer, scope: FiScope, locale: Locale, thresholds: Thresholds = {}): Promise<CommandCenter> {
  authorise(viewer, scope);
  const priorScope = priorPeriod(scope);
  const [now, before, input, actions] = await Promise.all([adapter.facts(scope), adapter.facts(priorScope), adapter.detectorInput(scope), adapter.actions(scope)]);
  const metrics = computeMetrics(scope, now.facts, now.coverage);
  const detected = runDetectors({ orgRef: scope.orgRef, currency: scope.currency, asOf: scope.to }, input, thresholds);
  const findings = detected.findings
    .filter((f) => scope.branchRef === undefined || f.branchRef === scope.branchRef)
    .map((f) => (locale === "ar" ? { ...f, ...f.ar } : f))
    .sort((a, b) => a.severity.localeCompare(b.severity) || (b.impact?.amountMinor ?? 0) - (a.impact?.amountMinor ?? 0));
  const mine = actions.filter((a) => a.orgRef === scope.orgRef && (scope.branchRef === undefined || a.branchRef === scope.branchRef));
  const label = (id: string) => METRICS[id].name[locale];
  return {
    product: adapter.product, locale, dir: locale === "ar" ? "rtl" : "ltr", scope, priorScope,
    sections: {
      howIsBusiness: metrics.map((m) => ({ ...m, label: label(m.id) })),
      whatChanged: compareMetrics(metrics, computeMetrics(priorScope, before.facts, before.coverage)).map((c) => ({ ...c, label: label(c.id) })),
      moneyLost: findings.filter((f) => f.category === "financial" || (f.category === "inventory" && f.impact !== null)),
      waste: findings.filter((f) => f.category === "operational" || f.category === "inventory"),
      needsAttention: findings,
      evidence: findings.map((f) => ({ ruleId: f.ruleId, facts: f.facts, sources: f.evidence })),
      causes: findings.map((f) => ({ ruleId: f.ruleId, possibleCauses: f.possibleCauses })),
      actions: mine,
      owners: mine.map((a) => ({ actionId: a.id, ownerRole: a.ownerRole, assigneeId: a.assigneeId, dueAt: a.dueAt, escalationLevel: a.escalationLevel })),
      valueDelivered: valueSummary(mine, scope.currency),
    },
    notChecked: detected.notChecked,
    skippedRecords: detected.skipped.length,
  };
}
