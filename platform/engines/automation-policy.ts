// V5.1 (Parts 6, 30, 31, 52): canonical automation levels A0-A5, risk tiers R0-R4 and the domain action registry.
// It EXTENDS the V5.0 model in autopilot.ts (A0-A4 and RiskClass keep their identifiers); it never raises an existing playbook's authority.
// A5 (closed-loop) is an operational-maturity label: it never grants more authority than the underlying A3 or A4 execution policy.
// The provider tax-submission prohibition (Part 3) is enforced here at registration time and again at call time by the runtime and the agent gateway.
import { LEVEL_CAP, type AutomationLevel, type RiskClass } from "./autopilot.ts";

export type Level = AutomationLevel | "A5";
export const LEVELS: readonly Level[] = ["A0", "A1", "A2", "A3", "A4", "A5"];
export type RiskTier = "R0" | "R1" | "R2" | "R3" | "R4";
const TIERS: readonly RiskTier[] = ["R0", "R1", "R2", "R3", "R4"];

/** R0 read-only; R1 low-risk routine; R2 material operational; R3 financially consequential; R4 clinical, identity or regulated. */
export const RISK_TIER_OF: Record<RiskClass, RiskTier> = { LOW_REVERSIBLE: "R1", MEDIUM: "R2", FINANCIAL_COMMITMENT: "R3", IDENTITY: "R4", REGULATED: "R4", CLINICAL: "R4" };
/** Highest *authority* (A0-A4) an action of this tier may be given. Nothing above R1 executes unattended. R4 identity/regulated actions execute only after a specific approval (A3, as in V5.0 LEVEL_CAP); a CLINICAL action (`clinical: true`) is capped at A2: the engine drafts or escalates and a qualified person decides and signs. */
export const TIER_AUTHORITY_CAP: Record<RiskTier, AutomationLevel> = { R0: "A4", R1: "A4", R2: "A3", R3: "A3", R4: "A3" };
export const tierAtLeast = (t: RiskTier, min: RiskTier) => TIERS.indexOf(t) >= TIERS.indexOf(min);
export const maxTier = (a: RiskTier, b: RiskTier): RiskTier => (tierAtLeast(a, b) ? a : b);

/** A customer-configured rule may raise a tier but never lower the mandatory one. */
export const effectiveTier = (mandatory: RiskTier, configured: RiskTier | undefined): RiskTier => (configured ? maxTier(mandatory, configured) : mandatory);

/** A5 needs a declared underlying authority (A3 or A4); it executes with exactly that authority and no more. */
export function authorityOf(level: Level, underlying?: AutomationLevel): AutomationLevel {
  if (level !== "A5") return level;
  if (underlying !== "A3" && underlying !== "A4") throw new Error("A5_NEEDS_UNDERLYING_A3_OR_A4");
  return underlying;
}

export const authorityCap = (tier: RiskTier, clinical = false): AutomationLevel => (clinical ? "A2" : TIER_AUTHORITY_CAP[tier]);
export function validateLevel(level: Level, tier: RiskTier, underlying?: AutomationLevel, clinical = false): string[] {
  const issues: string[] = [];
  let authority: AutomationLevel;
  try { authority = authorityOf(level, underlying); } catch (e) { return [(e as Error).message]; }
  if (LEVELS.indexOf(authority) > LEVELS.indexOf(authorityCap(tier, clinical))) issues.push(`LEVEL_ABOVE_TIER_CAP ${tier}${clinical ? " (clinical)" : ""} caps authority at ${authorityCap(tier, clinical)}`);
  return issues;
}

/** Part 31: actions that always keep a human decision-maker. Matching ids are pinned to R4 whatever a template or a customer says. */
const MANDATORY_HUMAN = /(diagnos|prescrib|treatment[-_.]?decision|clinical[-_.]?sign|surgical[-_.]?readiness|privilege[-_.]?approv|result[-_.]?release[-_.]?unqualified|radiology[-_.]?interpret|identity[-_.]?merge|financial[-_.]?correction|purchase[-_.]?commit|disburse|access[-_.]?grant)/i;
export const requiresHumanDecision = (actionId: string) => MANDATORY_HUMAN.test(actionId);

// ---- Provider tax boundary (Part 3, 8, 16): these capabilities do not exist in Kiorly, so they cannot be registered, scheduled or given to an agent. -------------
const TAX_TERM = /(tax|fiscal|vat|\beta\b|e[-_.]?invoice|e[-_.]?receipt|zatca|fatoora|revenue[-_.]?authority)/i;
const SUBMIT_TERM = /(submit|submission|transmit|file|filing|pay(ment)?|sign|portal|declar|return|login|credential|upload[-_.]?to|send[-_.]?to|authority)/i;
/** The only tax-related ids that exist: internal preparation, export and recording an externally obtained reference. Exact ids, never patterns. */
export const PERMITTED_TAX_ADJACENT_ACTIONS: ReadonlySet<string> = new Set([
  "finance.accounting.export", "finance.tax.summary.export", "finance.tax.calculate", "finance.fiscal-reference.record", "finance.invoice.internal.create",
]);
export const isProhibitedProviderTaxAction = (idOrDescription: string): boolean =>
  !PERMITTED_TAX_ADJACENT_ACTIONS.has(idOrDescription) && TAX_TERM.test(idOrDescription) && SUBMIT_TERM.test(idOrDescription);
/** Capabilities a provider user must never reach, whatever the tax angle (Part 52: no shell, no raw SQL, no arbitrary outbound HTTP, no executable code). */
const FORBIDDEN_CAPABILITY = /(^|[.:_-])(shell|exec|eval|raw[-_.]?sql|sql[-_.]?query|arbitrary[-_.]?http|http[-_.]?request|fetch[-_.]?url|run[-_.]?code|script)([.:_-]|$)/i;

export type SideEffect = "NONE" | "INTERNAL_WRITE" | "EXTERNAL_MESSAGE" | "EXTERNAL_COMMIT";
export type FieldType = "string" | "number" | "boolean" | "id" | "money_minor" | "iso_date";
export interface FieldSpec { type: FieldType; required: boolean; max?: number }
export type Schema = Record<string, FieldSpec>;
export interface DomainAction {
  id: string; domain: string; product: string; title: string;
  input: Schema; output: Schema; requiredPermission: string; risk: RiskTier; maxAuthority: AutomationLevel; requiresApproval: boolean;
  /** A clinical decision or signature: capped at A2 whatever the tier. */ clinical?: boolean;
  tenantScope: "ORG" | "BRANCH"; idempotency: "KEY" | "NATURAL" | "NONE"; sideEffect: SideEffect; externalDependency: string | null;
  compensation: { actionId: string } | { reconcile: true } | null;
}

export class ActionRegistryError extends Error { code: string; constructor(code: string, detail: string) { super(`${code}: ${detail}`); this.code = code; } }

export function validateAction(a: DomainAction): string[] {
  const e: string[] = [];
  if (!/^[a-z0-9_]+([.-][a-z0-9_]+)+$/.test(a.id)) e.push("ID_FORMAT");
  if (isProhibitedProviderTaxAction(a.id) || isProhibitedProviderTaxAction(a.title)) e.push("PROHIBITED_PROVIDER_TAX_ACTION");
  if (FORBIDDEN_CAPABILITY.test(a.id)) e.push("FORBIDDEN_CAPABILITY");
  if (!a.requiredPermission.trim()) e.push("PERMISSION_REQUIRED");
  if (requiresHumanDecision(a.id) && a.risk !== "R4") e.push("MANDATORY_HUMAN_TIER");
  if (LEVELS.indexOf(a.maxAuthority) > LEVELS.indexOf(authorityCap(a.risk, a.clinical))) e.push("AUTHORITY_ABOVE_TIER_CAP");
  if (a.sideEffect !== "NONE" && a.idempotency === "NONE") e.push("WRITE_NEEDS_IDEMPOTENCY");
  if (a.sideEffect === "NONE" && a.risk !== "R0") e.push("READ_ONLY_IS_R0");
  if (a.risk !== "R0" && a.risk !== "R1" && !a.requiresApproval) e.push("R2_PLUS_NEEDS_APPROVAL");
  if (a.sideEffect === "EXTERNAL_COMMIT" && !a.compensation) e.push("EXTERNAL_COMMIT_NEEDS_COMPENSATION_OR_RECONCILIATION");
  if (a.sideEffect !== "NONE" && a.risk !== "R0" && a.risk !== "R1" && !a.compensation) e.push("CONSEQUENTIAL_NEEDS_COMPENSATION");
  return e;
}

export class DomainActionRegistry {
  private byId = new Map<string, DomainAction>();
  register(a: DomainAction): void {
    const issues = validateAction(a);
    if (issues.length) throw new ActionRegistryError(issues[0]!, `${a.id}: ${issues.join(",")}`);
    if (this.byId.has(a.id)) throw new ActionRegistryError("DUPLICATE", a.id);
    this.byId.set(a.id, Object.freeze({ ...a }));
  }
  get(id: string) { return this.byId.get(id); }
  list() { return [...this.byId.values()]; }
  /** Every call-time path asks the registry again: an id that was never registered cannot run, whatever a workflow or an agent claims. */
  mustGet(id: string): DomainAction {
    if (isProhibitedProviderTaxAction(id)) throw new ActionRegistryError("PROHIBITED_PROVIDER_TAX_ACTION", id);
    const a = this.byId.get(id); if (!a) throw new ActionRegistryError("UNKNOWN_ACTION", id); return a;
  }
}

/** Server-side input validation: the same function guards workflow steps and agent tool calls. Unknown fields are rejected, never ignored. */
export function validateInput(schema: Schema, args: Record<string, unknown>): string[] {
  const e: string[] = [];
  for (const k of Object.keys(args)) if (!(k in schema)) e.push(`UNKNOWN_FIELD ${k}`);
  for (const [k, spec] of Object.entries(schema)) {
    const v = args[k];
    if (v === undefined || v === null) { if (spec.required) e.push(`MISSING ${k}`); continue; }
    const ok = spec.type === "string" ? typeof v === "string" && (!spec.max || v.length <= spec.max)
      : spec.type === "boolean" ? typeof v === "boolean"
      : spec.type === "number" ? typeof v === "number" && Number.isFinite(v)
      : spec.type === "money_minor" ? typeof v === "number" && Number.isSafeInteger(v)
      : spec.type === "id" ? typeof v === "string" && /^[A-Za-z0-9:_-]{1,128}$/.test(v)
      : typeof v === "string" && !Number.isNaN(Date.parse(v));
    if (!ok) e.push(`INVALID ${k}:${spec.type}`);
  }
  return e;
}

export { LEVEL_CAP };
