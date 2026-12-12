// V5.1 Parts 10, 33, 153-164: the controlled Automation Studio (template catalogue, configuration limits, publication lifecycle with separation of duties) and the
// two control centres' read models. It composes WorkflowRuntime and the action registry; it never executes anything itself. P0 scope: approved templates + controlled
// configuration, not free-form authoring. A template that is not qualified cannot become ACTIVE, and installing a template never grants a permission.
import { tierAtLeast, effectiveTier, isProhibitedProviderTaxAction, type RiskTier } from "./automation-policy.ts";
import type { Execution, Lifecycle, WorkflowDefinition } from "./workflow-runtime.ts";

export type Qualification = "DRAFT" | "FIXTURE_TESTED" | "SANDBOX_QUALIFIED" | "PARTNER_VERIFIED" | "AUTHORIZED_LIVE";
const QUAL_ORDER: Qualification[] = ["DRAFT", "FIXTURE_TESTED", "SANDBOX_QUALIFIED", "PARTNER_VERIFIED", "AUTHORIZED_LIVE"];
export interface ConfigField { key: string; type: "number" | "string" | "boolean" | "duration_ms" | "role"; min?: number; max?: number; locked?: boolean; default: unknown }
export interface AutomationTemplate {
  id: string; version: number; name: { en: string; ar: string }; description: string; product: string; pack: string; prerequisites: string[]; requiredIntegrations: Array<{ id: string; minState: Qualification }>;
  config: ConfigField[]; riskTier: RiskTier; approvals: string[]; expectedOutcomes: string[]; estimatedCostPerRunMicros: number; workflowId: string; qualification: Qualification; executableActions: string[];
  lifecycle: Lifecycle; authorId: string; reviews: Array<{ role: ReviewRole; by: string; at: string }>; publishedBy: string | null; priority: "P0" | "P1" | "P2";
}
export type ReviewRole = "template-reviewer" | "security" | "clinical" | "finance";
/** Which reviews a template needs before it can be published (Part 158). Consequential tiers cannot be published on the author's say-so. */
export function requiredReviews(t: Pick<AutomationTemplate, "riskTier" | "product" | "executableActions">): ReviewRole[] {
  const r: ReviewRole[] = ["template-reviewer"];
  if (tierAtLeast(t.riskTier, "R2")) r.push("security");
  if (t.riskTier === "R3" || t.executableActions.some((a) => a.startsWith("finance."))) r.push("finance");
  if (t.riskTier === "R4" || ["clinic", "lab", "radiology", "dental", "nurse", "surgical"].includes(t.product) && tierAtLeast(t.riskTier, "R2")) r.push("clinical");
  return [...new Set(r)];
}
export type Gate = { ok: true } | { ok: false; code: string; detail: string };
const NEXT: Record<Lifecycle, Lifecycle[]> = { DRAFT: ["VALIDATED", "RETIRED"], VALIDATED: ["TESTED", "DRAFT", "RETIRED"], TESTED: ["PENDING_APPROVAL", "DRAFT", "RETIRED"], PENDING_APPROVAL: ["PUBLISHED", "DRAFT"], PUBLISHED: ["ACTIVE", "RETIRED"], ACTIVE: ["PAUSED", "RETIRED"], PAUSED: ["ACTIVE", "RETIRED"], RETIRED: [] };

export class TemplateCatalogue {
  private t = new Map<string, AutomationTemplate>();
  private integrationState: (id: string) => Qualification;
  constructor(integrationState: (id: string) => Qualification) { this.integrationState = integrationState; }
  add(x: AutomationTemplate): void {
    if (this.t.has(`${x.id}@${x.version}`)) throw new Error("TEMPLATE_DUPLICATE");
    if (x.executableActions.some((a) => isProhibitedProviderTaxAction(a, "ACTION_ID"))) throw new Error("PROHIBITED_PROVIDER_TAX_ACTION");
    if (!x.executableActions.length) throw new Error("EMPTY_TEMPLATE: a template with no executable action is not a template");
    this.t.set(`${x.id}@${x.version}`, { ...x, lifecycle: "DRAFT", reviews: [], publishedBy: null });
  }
  get(id: string, v: number) { return this.t.get(`${id}@${v}`); }
  list() { return [...this.t.values()]; }
  move(id: string, v: number, to: Lifecycle, actor: string, evidence: { validated?: boolean; testedOk?: boolean } = {}): Gate {
    const x = this.t.get(`${id}@${v}`); if (!x) return { ok: false, code: "UNKNOWN", detail: id };
    if (!NEXT[x.lifecycle].includes(to)) return { ok: false, code: "BAD_TRANSITION", detail: `${x.lifecycle}->${to}` };
    if (to === "VALIDATED" && !evidence.validated) return { ok: false, code: "NOT_VALIDATED", detail: "workflow definition validation has not passed" };
    if (to === "TESTED" && !evidence.testedOk) return { ok: false, code: "NOT_TESTED", detail: "dry run / fixture test has not passed" };
    if (to === "PENDING_APPROVAL" && QUAL_ORDER.indexOf(x.qualification) < 1) return { ok: false, code: "NOT_QUALIFIED", detail: x.qualification };
    if (to === "PUBLISHED") {
      const have = new Set(x.reviews.map((r) => r.role)), missing = requiredReviews(x).filter((r) => !have.has(r));
      if (missing.length) return { ok: false, code: "REVIEWS_MISSING", detail: missing.join(",") };
      if (x.reviews.some((r) => r.by === x.authorId) || actor === x.authorId) return { ok: false, code: "AUTHOR_CANNOT_REVIEW_OR_PUBLISH", detail: x.authorId };
      if (new Set(x.reviews.map((r) => r.by)).size < Math.min(2, x.reviews.length) && tierAtLeast(x.riskTier, "R2")) return { ok: false, code: "ONE_PERSON_CANNOT_COVER_ALL_REVIEWS", detail: "" };
      x.publishedBy = actor;
    }
    if (to === "ACTIVE") { const g = this.activationGate(x); if (!g.ok) return g; }
    x.lifecycle = to; return { ok: true };
  }
  review(id: string, v: number, role: ReviewRole, by: string, at: string): Gate {
    const x = this.t.get(`${id}@${v}`); if (!x) return { ok: false, code: "UNKNOWN", detail: id };
    if (by === x.authorId) return { ok: false, code: "AUTHOR_CANNOT_REVIEW_OR_PUBLISH", detail: by };
    x.reviews.push({ role, by, at }); return { ok: true };
  }
  /** Active requires: published, qualification at least FIXTURE_TESTED, and every required integration at or above its declared minimum (no unverified integration is activated by a template). */
  activationGate(x: AutomationTemplate): Gate {
    if (QUAL_ORDER.indexOf(x.qualification) < 1) return { ok: false, code: "NOT_QUALIFIED", detail: x.qualification };
    for (const r of x.requiredIntegrations) if (QUAL_ORDER.indexOf(this.integrationState(r.id)) < QUAL_ORDER.indexOf(r.minState)) return { ok: false, code: "INTEGRATION_NOT_QUALIFIED", detail: `${r.id} is ${this.integrationState(r.id)}, needs ${r.minState}` };
    return { ok: true };
  }
  /** Installing copies the configuration defaults into a tenant record. It grants NO permission, enables NO integration and starts NOTHING. */
  install(id: string, v: number, tenant: string, overrides: Record<string, unknown> = {}): { ok: true; install: { tenant: string; templateId: string; version: number; config: Record<string, unknown>; grantedPermissions: never[]; enabled: false } } | { ok: false; errors: string[] } {
    const x = this.t.get(`${id}@${v}`); if (!x || !["PUBLISHED", "ACTIVE", "PAUSED"].includes(x.lifecycle)) return { ok: false, errors: ["NOT_PUBLISHED"] };
    const errors = validateConfig(x, overrides); if (errors.length) return { ok: false, errors };
    return { ok: true, install: { tenant, templateId: id, version: v, config: { ...Object.fromEntries(x.config.map((c) => [c.key, c.default])), ...overrides }, grantedPermissions: [], enabled: false } };
  }
}
/** Provider administrators tune thresholds and routing inside the declared bounds. They cannot touch locked policy fields, lower the risk tier or weaken approval. */
export function validateConfig(t: AutomationTemplate, o: Record<string, unknown>): string[] {
  const e: string[] = [], keys = new Map(t.config.map((c) => [c.key, c]));
  for (const [k, v] of Object.entries(o)) {
    const c = keys.get(k);
    if (!c) { e.push(`UNKNOWN_SETTING ${k}`); continue; }
    if (c.locked) { e.push(`LOCKED_SETTING ${k}`); continue; }
    if (c.type === "number" || c.type === "duration_ms") { if (typeof v !== "number" || !Number.isFinite(v) || (c.min !== undefined && v < c.min) || (c.max !== undefined && v > c.max)) e.push(`OUT_OF_BOUNDS ${k}`); }
    else if (c.type === "boolean" ? typeof v !== "boolean" : typeof v !== "string") e.push(`WRONG_TYPE ${k}`);
  }
  if ("riskTier" in o || "requiresApproval" in o || "approvals" in o || "taxSubmission" in o || "auditEnabled" in o) e.push("POLICY_FIELDS_ARE_NOT_CONFIGURABLE");
  return e;
}
export const tierAfterCustomisation = (t: AutomationTemplate, configured?: RiskTier) => effectiveTier(t.riskTier, configured);

/** The catalogue count that may be quoted: templates that are bound to at least one executable action AND have reached at least FIXTURE_TESTED. */
export function catalogueCounts(list: AutomationTemplate[]) {
  const executable = list.filter((t) => t.executableActions.length > 0), qualified = executable.filter((t) => QUAL_ORDER.indexOf(t.qualification) >= 1);
  return { total: list.length, executable: executable.length, qualified: qualified.length, active: list.filter((t) => t.lifecycle === "ACTIVE").length, byPack: Object.fromEntries([...new Set(list.map((t) => t.pack))].map((p) => [p, list.filter((t) => t.pack === p).length])) };
}

// ---- Organisation and Platform Automation Centers: read models over execution records (aggregate, never tenant payloads, for the platform view) --------------------
export interface OrgCenter { tenant: string; active: number; waitingApproval: number; failed: number; unknownOutcome: number; completed: number; stp: { numerator: number; denominator: number; rate: number | null }; pendingApprovals: Array<{ id: string; workflowId: string; expiresAt: string }>; failures: Array<{ id: string; workflowId: string; reason: string | null }> }
export function orgCenter(tenant: string, execs: Execution[]): OrgCenter {
  const mine = execs.filter((e) => e.tenant === tenant && !e.dryRun), done = mine.filter((e) => ["COMPLETED", "FAILED", "COMPENSATED", "CANCELLED", "UNKNOWN_OUTCOME"].includes(e.status));
  // straight-through = completed with no approval wait and no failure; failed/abandoned attempts stay in the denominator (Part 174)
  const stp = done.filter((e) => e.status === "COMPLETED" && !e.approval).length;
  return { tenant, active: mine.filter((e) => ["RUNNING", "WAITING_TIMER", "WAITING_EXTERNAL", "PAUSED"].includes(e.status)).length, waitingApproval: mine.filter((e) => e.status === "WAITING_APPROVAL").length, failed: mine.filter((e) => e.status === "FAILED").length,
    unknownOutcome: mine.filter((e) => e.status === "UNKNOWN_OUTCOME").length, completed: mine.filter((e) => e.status === "COMPLETED").length, stp: { numerator: stp, denominator: done.length, rate: done.length ? stp / done.length : null },
    pendingApprovals: mine.filter((e) => e.status === "WAITING_APPROVAL" && e.approval).map((e) => ({ id: e.id, workflowId: e.workflowId, expiresAt: e.approval!.expiresAt })), failures: mine.filter((e) => e.status === "FAILED").map((e) => ({ id: e.id, workflowId: e.workflowId, reason: e.failure })) };
}
export interface PlatformCenter { workflows: Array<{ workflowId: string; version: number; runs: number; failed: number; failureRate: number; unknown: number }>; tenants: number; killSwitches: { global: boolean; tenants: number; products: number; workflows: number } }
/** Aggregated telemetry only: counts and rates per workflow version. No execution data, parameters or tenant names leave this function. */
export function platformCenter(execs: Execution[], sw: { global: boolean; tenants: Set<string>; products: Set<string>; workflows: Set<string> }): PlatformCenter {
  const m = new Map<string, { runs: number; failed: number; unknown: number; workflowId: string; version: number }>();
  for (const e of execs.filter((x) => !x.dryRun)) { const k = `${e.workflowId}@${e.workflowVersion}`, a = m.get(k) ?? { runs: 0, failed: 0, unknown: 0, workflowId: e.workflowId, version: e.workflowVersion }; a.runs++; if (e.status === "FAILED") a.failed++; if (e.status === "UNKNOWN_OUTCOME") a.unknown++; m.set(k, a); }
  return { workflows: [...m.values()].map((a) => ({ workflowId: a.workflowId, version: a.version, runs: a.runs, failed: a.failed, failureRate: a.runs ? a.failed / a.runs : 0, unknown: a.unknown })), tenants: new Set(execs.map((e) => e.tenant)).size, killSwitches: { global: sw.global, tenants: sw.tenants.size, products: sw.products.size, workflows: sw.workflows.size } };
}
export type { WorkflowDefinition };
