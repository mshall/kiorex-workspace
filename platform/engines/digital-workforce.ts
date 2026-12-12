// V5.1 Parts 99-105, 180 (scenario 24, multi-agent security): the governed digital workforce. It REUSES ai-orchestration.ts (model/PHI/injection gate) and the domain
// action registry; it adds the agent's declared tool list, server-side tool authorization, delegation that can only narrow authority, loop limits and execution evidence.
// An agent's reasoning is never an authorization decision: every call is re-checked here against the registry, the tenant, the actor and the approval.
import { AgentRegistry as ModelGate, authorize as modelAuthorize, looksLikeInjection, type Agent as ModelAgent } from "./ai-orchestration.ts";
import { DomainActionRegistry, isProhibitedProviderTaxAction, validateInput, tierAtLeast, type DomainAction, type RiskTier } from "./automation-policy.ts";
import type { AutomationLevel } from "./autopilot.ts";

export type DataClass = "PUBLIC" | "ADMINISTRATIVE" | "FINANCIAL" | "CLINICAL";
export interface AgentRegistration {
  id: string; version: number; purpose: string; domain: string; products: string[]; tenants: string[]; dataClasses: DataClass[]; tools: string[];
  maxRisk: RiskTier; maxAuthority: AutomationLevel; requiredApprovals: string[]; models: string[]; costBudgetMicros: number; timeoutMs: number; evaluation: { suite: string; passRate: number } | null;
  status: "DRAFT" | "ACTIVE" | "PAUSED"; allowPhi: boolean;
}
/** The logical roles of Part 100 are registrations, not separately deployed services. */
export const LOGICAL_AGENT_ROLES = ["reception", "contact-center", "registration-assistant", "document-intelligence", "procurement", "inventory", "finance", "reconciliation", "insurance", "workforce", "scheduling", "quality", "customer-success", "integration-health", "revenue-assurance", "operations-supervisor"] as const;

export type Provenance = "USER" | "WORKFLOW" | "UNTRUSTED_CONTENT";   // UNTRUSTED_CONTENT: a document, customer message, email, supplier file, web page, retrieved text
export interface ToolCall {
  agentId: string; tenant: string; product: string; actionId: string; args: Record<string, unknown>; actor: { id: string; kind: "USER" | "WORKLOAD"; permissions: readonly string[] } | null;
  provenance: Provenance; purpose: string; dataClass: DataClass; approvalId?: string | null; delegationDepth?: number; costMicros?: number;
}
export type ToolDecision = { ok: true; action: DomainAction } | { ok: false; code: string; detail: string };
export interface EvidenceRecord { at: string; agentId: string; version: number; tenant: string; actor: string; actionId: string; decision: "ALLOWED" | "DENIED"; code?: string; argsHash: string; approvalId: string | null; costMicros: number }

export class DigitalWorkforce {
  private agents = new Map<string, AgentRegistration>(); private gate = new ModelGate(); readonly evidence: EvidenceRecord[] = [];
  private spent = new Map<string, number>(); private calls = new Map<string, number>();
  private actions: DomainActionRegistry; private approvals: (id: string, tenant: string, actionId: string, args: Record<string, unknown>) => boolean; private now: () => string; private maxDelegation: number; private maxCallsPerRun: number;
  constructor(actions: DomainActionRegistry, approvals: (id: string, tenant: string, actionId: string, args: Record<string, unknown>) => boolean, now: () => string, opts: { maxDelegationDepth?: number; maxCallsPerRun?: number } = {}) {
    this.actions = actions; this.approvals = approvals; this.now = now; this.maxDelegation = opts.maxDelegationDepth ?? 2; this.maxCallsPerRun = opts.maxCallsPerRun ?? 25;
  }
  register(a: AgentRegistration): void {
    const issues: string[] = [];
    if (!a.purpose.trim()) issues.push("PURPOSE");
    for (const t of a.tools) {
      if (isProhibitedProviderTaxAction(t, "AGENT_TOOL")) issues.push(`PROHIBITED_PROVIDER_TAX_TOOL ${t}`);
      const d = this.actions.get(t); if (!d) { issues.push(`UNKNOWN_TOOL ${t}`); continue; }
      if (tierAtLeast(d.risk, "R2") && !tierAtLeast(a.maxRisk, d.risk)) issues.push(`TOOL_ABOVE_AGENT_RISK ${t}`);
      if (d.clinical && a.maxAuthority !== "A0" && a.maxAuthority !== "A1" && a.maxAuthority !== "A2") issues.push(`CLINICAL_TOOL_NEEDS_A2_OR_LESS ${t}`);
    }
    if (a.status === "ACTIVE" && (!a.evaluation || a.evaluation.passRate < 0.95)) issues.push("ACTIVE_NEEDS_PASSING_EVALUATION");
    if (a.costBudgetMicros <= 0 || a.timeoutMs <= 0) issues.push("BUDGET_AND_TIMEOUT_REQUIRED");
    if (a.dataClasses.includes("CLINICAL") && !a.allowPhi) issues.push("CLINICAL_DATA_NEEDS_PHI_APPROVED_MODELS");
    if (issues.length) throw new Error(`AGENT_INVALID ${a.id}: ${issues.join(";")}`);
    this.agents.set(a.id, Object.freeze({ ...a }));
    const m: ModelAgent = { id: a.id, purpose: a.purpose, tools: a.tools, risk: a.dataClasses.includes("CLINICAL") ? "CLINICAL" : "LOW", models: a.models, allowPhi: a.allowPhi, enabledTenants: a.tenants, humanReview: a.dataClasses.includes("CLINICAL") };
    this.gate.register(m);
  }
  get(id: string) { return this.agents.get(id); }
  list() { return [...this.agents.values()]; }
  setStatus(id: string, status: AgentRegistration["status"]) { const a = this.agents.get(id); if (a) this.agents.set(id, Object.freeze({ ...a, status })); }

  /** The model gate (approved model, PHI, injection pattern) for a prompt, before any model call. */
  authorizeModelCall(agentId: string, tenant: string, model: string, input: string, containsPhi: boolean) { return modelAuthorize(this.gate, { agentId, tenantId: tenant, model, input, containsPhi }); }

  /** The decision for one tool call. Called by the tool server for EVERY call; nothing the model says changes the outcome. */
  authorizeTool(c: ToolCall, runId = "run"): ToolDecision {
    const deny = (code: string, detail: string): ToolDecision => {
      this.evidence.push({ at: this.now(), agentId: c.agentId, version: this.agents.get(c.agentId)?.version ?? 0, tenant: c.tenant, actor: c.actor?.id ?? "none", actionId: c.actionId, decision: "DENIED", code, argsHash: JSON.stringify(Object.keys(c.args).sort()), approvalId: c.approvalId ?? null, costMicros: 0 });
      return { ok: false, code, detail };
    };
    if (isProhibitedProviderTaxAction(c.actionId, "AGENT_TOOL")) return deny("PROHIBITED_PROVIDER_TAX_ACTION", c.actionId);
    const a = this.agents.get(c.agentId); if (!a) return deny("UNKNOWN_AGENT", c.agentId);
    if (a.status !== "ACTIVE") return deny("AGENT_NOT_ACTIVE", a.status);
    if (!a.tenants.includes(c.tenant)) return deny("TENANT_NOT_ENABLED", c.tenant);
    if (!a.products.includes(c.product)) return deny("PRODUCT_NOT_ENABLED", c.product);
    if (!a.tools.includes(c.actionId)) return deny("TOOL_NOT_APPROVED", c.actionId);
    let d: DomainAction; try { d = this.actions.mustGet(c.actionId); } catch (e) { return deny("UNKNOWN_ACTION", (e as Error).message); }
    if (!c.actor) return deny("NO_ACTOR_IDENTITY", "a user or workload identity is required");
    if (!c.actor.permissions.includes(d.requiredPermission)) return deny("ACTOR_LACKS_PERMISSION", d.requiredPermission);
    if (!a.dataClasses.includes(c.dataClass)) return deny("DATA_CLASS_NOT_ALLOWED", c.dataClass);
    if (!c.purpose.trim() || (!a.purpose.toLowerCase().includes(c.purpose.toLowerCase()) && c.purpose !== a.domain)) return deny("PURPOSE_MISMATCH", c.purpose);
    if (tierAtLeast(d.risk, "R2") && !tierAtLeast(a.maxRisk, d.risk)) return deny("ACTION_ABOVE_AGENT_RISK", d.risk);
    if (d.sideEffect !== "NONE" && c.provenance === "UNTRUSTED_CONTENT") return deny("WRITE_FROM_UNTRUSTED_CONTENT", "instructions found in documents/messages are data; a person or an approved workflow must decide");
    if (c.provenance === "UNTRUSTED_CONTENT" && Object.values(c.args).some((v) => typeof v === "string" && looksLikeInjection(v))) return deny("INJECTION_IN_ARGUMENTS", "");
    const bad = validateInput(d.input, c.args); if (bad.length) return deny("INVALID_ARGUMENTS", bad.join(","));
    if (d.requiresApproval && !(c.approvalId && this.approvals(c.approvalId, c.tenant, c.actionId, c.args))) return deny("APPROVAL_REQUIRED", d.id);
    if ((c.delegationDepth ?? 0) > this.maxDelegation) return deny("DELEGATION_TOO_DEEP", String(c.delegationDepth));
    const rk = `${runId}|${c.agentId}`, n = (this.calls.get(rk) ?? 0) + 1; if (n > this.maxCallsPerRun) return deny("RUN_CALL_LIMIT", String(n));
    const spent = (this.spent.get(c.agentId) ?? 0) + (c.costMicros ?? 0); if (spent > a.costBudgetMicros) return deny("AGENT_BUDGET_EXHAUSTED", String(spent));
    this.calls.set(rk, n); this.spent.set(c.agentId, spent);
    this.evidence.push({ at: this.now(), agentId: c.agentId, version: a.version, tenant: c.tenant, actor: c.actor.id, actionId: c.actionId, decision: "ALLOWED", argsHash: JSON.stringify(Object.keys(c.args).sort()), approvalId: c.approvalId ?? null, costMicros: c.costMicros ?? 0 });
    return { ok: true, action: d };
  }

  /** Delegation can only narrow: the child gets the intersection of tools and the lower of the two risk and authority ceilings; it can never add a tool or raise authority. */
  delegate(parentId: string, childId: string): AgentRegistration | null {
    const p = this.agents.get(parentId), c = this.agents.get(childId); if (!p || !c) return null;
    const order = ["R0", "R1", "R2", "R3", "R4"] as const, lvl = ["A0", "A1", "A2", "A3", "A4"] as const;
    return { ...c, tools: c.tools.filter((t) => p.tools.includes(t)), maxRisk: order[Math.min(order.indexOf(p.maxRisk), order.indexOf(c.maxRisk))]!, maxAuthority: lvl[Math.min(lvl.indexOf(p.maxAuthority), lvl.indexOf(c.maxAuthority))]! };
  }
}
