// V5.1 Parts 22-28, 110, 197: the durable workflow runtime. It is NOT a second source of truth and NOT a second state machine for actions:
// every consequential step calls a registered DomainAction handler (the domain owns the effect); item state for people stays in fi-action-center.
// Executions are pinned to a workflow definition version, persisted after every step, resumable after a crash, and safe to replay (idempotent per execution+step).
import { createHash } from "node:crypto";
import { DomainActionRegistry, validateInput, isProhibitedProviderTaxAction, tierAtLeast, type DomainAction } from "./automation-policy.ts";
import { CostLedger, type CostKind } from "./automation-finops.ts";
import { MemoryIdempotency, type IdempotencyStore } from "./provider-idempotency.ts";

export type Cond = { path: string; op: "eq" | "neq" | "gt" | "lt" | "exists"; value?: unknown };
export type StepDef =
  | { id: string; kind: "action"; actionId: string; params: Record<string, unknown>; next: string; estCostMicros?: number; costKind?: CostKind; onFail?: "FAIL" | "COMPENSATE" }
  | { id: string; kind: "wait_timer"; ms: number; next: string }
  | { id: string; kind: "wait_approval"; actionStepId: string; ttlMs: number; next: string }
  | { id: string; kind: "wait_external"; event: string; timeoutMs: number; next: string }
  | { id: string; kind: "branch"; when: Cond; then: string; else: string }
  | { id: string; kind: "end" };
export type Lifecycle = "DRAFT" | "VALIDATED" | "TESTED" | "PENDING_APPROVAL" | "PUBLISHED" | "ACTIVE" | "PAUSED" | "RETIRED";
export interface WorkflowDefinition {
  id: string; version: number; domain: string; product: string; title: string; trigger: { eventType: string };
  riskTier: "R0" | "R1" | "R2" | "R3" | "R4"; level: "A0" | "A1" | "A2" | "A3" | "A4" | "A5"; start: string; steps: Record<string, StepDef>;
  maxSteps: number; maxDurationMs: number; maxCausationDepth: number; cooldownMs: number; lifecycle: Lifecycle;
}
export type ExecStatus = "RUNNING" | "WAITING_TIMER" | "WAITING_APPROVAL" | "WAITING_EXTERNAL" | "PAUSED" | "COMPLETED" | "FAILED" | "CANCELLED" | "COMPENSATED" | "UNKNOWN_OUTCOME" | "KILLED";
export interface Effect { stepId: string; actionId: string; effectRef: string; compensated: boolean }
export interface Execution {
  id: string; tenant: string; product: string; workflowId: string; workflowVersion: number; startedBy: string; dryRun: boolean; status: ExecStatus; cursor: string;
  data: Record<string, unknown>; stepCount: number; startedAt: string; wakeAt: string | null; deadline: string; causation: { depth: number; chain: string[] };
  approval: { stepId: string; paramsHash: string; approvedBy: string | null; expiresAt: string; approvedAt: string | null } | null;
  effects: Effect[]; failure: string | null; pendingUnknown: { stepId: string; actionId: string; key: string } | null; wouldHave: string[];
}
export interface AuditEvent { execId: string; tenant: string; type: string; at: string; workflowId: string; workflowVersion: number; actor: string; stepId?: string; detail?: Record<string, unknown> }
export interface ExecutionStore { get(id: string): Execution | undefined; put(e: Execution): void; list(): Execution[] }
export class MemoryExecutionStore implements ExecutionStore {
  private m = new Map<string, string>();
  get(id: string) { const s = this.m.get(id); return s ? (JSON.parse(s) as Execution) : undefined; }   // stored as JSON: what survives a restart is only what is serialisable
  put(e: Execution) { this.m.set(e.id, JSON.stringify(e)); }
  list() { return [...this.m.values()].map((s) => JSON.parse(s) as Execution); }
}

export type ReconcileState = "APPLIED" | "NOT_APPLIED" | "UNKNOWN";
export interface ActionHandler {
  execute(ctx: { tenant: string; params: Record<string, unknown>; idempotencyKey: string; execId: string }): Promise<{ effectRef: string }>;
  /** Ask the authoritative system whether a key already took effect. Required before any retry after a timeout. */
  reconcile?(ctx: { tenant: string; idempotencyKey: string; params: Record<string, unknown> }): Promise<ReconcileState>;
  compensate?(ctx: { tenant: string; effectRef: string; idempotencyKey: string }): Promise<void>;
}
export interface Switches { global: boolean; tenants: Set<string>; products: Set<string>; workflows: Set<string>; integrations: Set<string> }
export const newSwitches = (): Switches => ({ global: true, tenants: new Set(), products: new Set(), workflows: new Set(), integrations: new Set() });
export interface Principal { id: string; tenant: string; permissions: readonly string[]; active: boolean }

export interface RuntimeDeps {
  actions: DomainActionRegistry; handlers: Map<string, ActionHandler>; store?: ExecutionStore; idem?: IdempotencyStore; ledger?: CostLedger; switches?: Switches;
  /** Re-evaluated at every action step: identity, membership, permission, entitlement, flag, policy (Part 178). Never trusts what was true at start. */
  authorize: (p: { actorId: string; tenant: string; product: string; action: DomainAction }) => boolean | Promise<boolean>;
  audit: (e: AuditEvent) => void; now: () => string; stepTimeoutMs?: number; maxConcurrentPerTenant?: number; flagOn?: (flag: string, tenant: string) => boolean;
}

const canon = (v: unknown): string => Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v) ?? "null";
const sha = (v: unknown) => createHash("sha256").update(canon(v)).digest("hex");
export const hashParams = (p: Record<string, unknown>) => sha(p);
const getPath = (o: Record<string, unknown>, path: string): unknown => path.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
const evalCond = (c: Cond, data: Record<string, unknown>) => { const v = getPath(data, c.path); return c.op === "exists" ? v !== undefined : c.op === "eq" ? v === c.value : c.op === "neq" ? v !== c.value : c.op === "gt" ? Number(v) > Number(c.value) : Number(v) < Number(c.value); };
const resolveParams = (p: Record<string, unknown>, data: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" && v.startsWith("$data.") ? getPath(data, v.slice(6)) : v]));
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("TIMEOUT")), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

export type StartResult = { ok: true; exec: Execution } | { ok: false; code: "KILL_SWITCH" | "NOT_ACTIVE" | "DUPLICATE_TRIGGER" | "COOLDOWN" | "LOOP_DETECTED" | "TENANT_CONCURRENCY" | "UNKNOWN_WORKFLOW" | "PROHIBITED" | "INVALID_DEFINITION" | "TENANT_MISMATCH"; detail: string };

export class WorkflowRuntime {
  private defs = new Map<string, WorkflowDefinition>(); private store: ExecutionStore; private idem: IdempotencyStore; readonly switches: Switches;
  private seenTriggers = new Set<string>(); private lastStart = new Map<string, number>(); private seq = 0;
  private d: RuntimeDeps;
  constructor(d: RuntimeDeps) { this.d = d; this.store = d.store ?? new MemoryExecutionStore(); this.idem = d.idem ?? new MemoryIdempotency(); this.switches = d.switches ?? newSwitches(); }

  // ---- definitions: versioned, immutable once registered; running executions stay pinned to the version they started with --------------------------------------
  validateDefinition(w: WorkflowDefinition): string[] {
    const e: string[] = [];
    if (!w.steps[w.start]) e.push("START_MISSING");
    let ends = 0;
    for (const s of Object.values(w.steps)) {
      if (s.kind === "end") ends++;
      const nexts = s.kind === "branch" ? [s.then, s.else] : s.kind === "end" ? [] : [s.next];
      for (const n of nexts) if (!w.steps[n]) e.push(`DANGLING ${s.id}->${n}`);
      if (s.kind === "action") {
        if (isProhibitedProviderTaxAction(s.actionId)) e.push(`PROHIBITED_PROVIDER_TAX_ACTION ${s.actionId}`);
        const a = this.d.actions.get(s.actionId); if (!a) e.push(`UNKNOWN_ACTION ${s.actionId}`);
        else if (tierAtLeast(a.risk, w.riskTier) && a.risk !== w.riskTier) e.push(`WORKFLOW_TIER_BELOW_ACTION ${s.actionId}`);
        else if (a.requiresApproval && !Object.values(w.steps).some((x) => x.kind === "wait_approval" && x.actionStepId === s.id)) e.push(`APPROVAL_STEP_MISSING ${s.id}`);
      }
      if (s.kind === "wait_approval" && s.ttlMs <= 0) e.push(`APPROVAL_TTL ${s.id}`);
    }
    if (!ends) e.push("NO_END_STATE");
    if (w.maxSteps < 1 || w.maxDurationMs < 1 || w.maxCausationDepth < 1) e.push("BUDGETS_REQUIRED");
    return e;
  }
  register(w: WorkflowDefinition): void {
    const issues = this.validateDefinition(w); if (issues.length) throw new Error(`WORKFLOW_INVALID ${w.id}@${w.version}: ${issues.join(";")}`);
    const k = `${w.id}@${w.version}`; if (this.defs.has(k)) throw new Error(`WORKFLOW_DUPLICATE ${k}`);
    this.defs.set(k, JSON.parse(JSON.stringify(w)) as WorkflowDefinition);
  }
  setLifecycle(id: string, version: number, l: Lifecycle) { const w = this.defs.get(`${id}@${version}`); if (!w) throw new Error("UNKNOWN_WORKFLOW"); w.lifecycle = l; }
  private latestActive(id: string) { let b: WorkflowDefinition | undefined; for (const w of this.defs.values()) if (w.id === id && w.lifecycle === "ACTIVE" && (!b || w.version > b.version)) b = w; return b; }
  private def(e: Execution) { return this.defs.get(`${e.workflowId}@${e.workflowVersion}`)!; }
  private emit(e: Execution, type: string, actor: string, stepId?: string, detail?: Record<string, unknown>) {
    this.d.audit({ execId: e.id, tenant: e.tenant, type, at: this.d.now(), workflowId: e.workflowId, workflowVersion: e.workflowVersion, actor, stepId, detail });
  }
  private blocked(tenant: string, product: string, workflowId: string): string | null {
    const s = this.switches;
    return !s.global ? "global kill switch" : s.tenants.has(tenant) ? "tenant paused" : s.products.has(product) ? "product paused" : s.workflows.has(workflowId) ? "workflow paused" : null;
  }

  // ---- start ----------------------------------------------------------------------------------------------------------------------------------------------
  start(workflowId: string, trig: { eventId: string; tenant: string; actorId: string; causationChain?: string[]; input?: Record<string, unknown>; dryRun?: boolean }): StartResult {
    const w = this.latestActive(workflowId); if (!w) return { ok: false, code: "NOT_ACTIVE", detail: "no ACTIVE version" };
    const b = this.blocked(trig.tenant, w.product, w.id); if (b) return { ok: false, code: "KILL_SWITCH", detail: b };
    const dk = `${trig.tenant}|${w.id}|${trig.eventId}`; if (this.seenTriggers.has(dk)) return { ok: false, code: "DUPLICATE_TRIGGER", detail: trig.eventId };
    const chain = trig.causationChain ?? [];
    if (chain.length >= w.maxCausationDepth || chain.includes(`${w.id}`)) return { ok: false, code: "LOOP_DETECTED", detail: `depth ${chain.length}, chain ${chain.join(">")}` };
    const nowMs = Date.parse(this.d.now()), ck = `${trig.tenant}|${w.id}`;
    if (w.cooldownMs && nowMs - (this.lastStart.get(ck) ?? -Infinity) < w.cooldownMs) return { ok: false, code: "COOLDOWN", detail: `${w.cooldownMs}ms` };
    const live = this.store.list().filter((x) => x.tenant === trig.tenant && !["COMPLETED", "FAILED", "CANCELLED", "COMPENSATED", "KILLED"].includes(x.status)).length;
    if (live >= (this.d.maxConcurrentPerTenant ?? 50)) return { ok: false, code: "TENANT_CONCURRENCY", detail: `${live} live` };
    this.seenTriggers.add(dk); this.lastStart.set(ck, nowMs);
    const exec: Execution = {
      id: `ex-${++this.seq}-${sha([dk]).slice(0, 8)}`, tenant: trig.tenant, product: w.product, workflowId: w.id, workflowVersion: w.version, startedBy: trig.actorId, dryRun: !!trig.dryRun,
      status: "RUNNING", cursor: w.start, data: { ...(trig.input ?? {}) }, stepCount: 0, startedAt: this.d.now(), wakeAt: null, deadline: new Date(nowMs + w.maxDurationMs).toISOString(),
      causation: { depth: chain.length + 1, chain: [...chain, w.id] }, approval: null, effects: [], failure: null, pendingUnknown: null, wouldHave: [],
    };
    this.store.put(exec); this.emit(exec, "workflow.started", trig.actorId, undefined, { dryRun: exec.dryRun, trigger: trig.eventId });
    return { ok: true, exec };
  }
  get(id: string, tenant: string): Execution | undefined { const e = this.store.get(id); return e && e.tenant === tenant ? e : undefined; } // never another tenant's execution

  // ---- run -------------------------------------------------------------------------------------------------------------------------------------------------
  /** Runs until the execution waits or ends. Safe to call again at any time (after a crash, a timer, an approval). */
  private inflight = new Map<string, Promise<Execution>>();
  /** One advance per execution at a time: a concurrent caller joins the running one instead of racing it (no double effect). */
  advance(id: string, tenant: string): Promise<Execution> {
    const k = `${tenant}|${id}`, cur = this.inflight.get(k); if (cur) return cur;
    const p = this.advanceInner(id, tenant).finally(() => this.inflight.delete(k)); this.inflight.set(k, p); return p;
  }
  private async advanceInner(id: string, tenant: string): Promise<Execution> {
    let e = this.get(id, tenant); if (!e) throw new Error("UNKNOWN_EXECUTION");
    const w = this.def(e);
    for (;;) {
      e = this.store.get(id)!;
      if (e.status !== "RUNNING") return e;
      const b = this.blocked(e.tenant, e.product, e.workflowId);
      if (b) { e.status = "PAUSED"; this.store.put(e); this.emit(e, "workflow.paused", "system", e.cursor, { reason: b }); return e; }
      const nowMs = Date.parse(this.d.now());
      if (nowMs > Date.parse(e.deadline)) return this.fail(e, "MAX_DURATION_EXCEEDED");
      if (e.stepCount >= w.maxSteps) return this.fail(e, "MAX_STEPS_EXCEEDED");
      const s = w.steps[e.cursor]!; e.stepCount++;
      if (s.kind === "end") { e.status = "COMPLETED"; this.store.put(e); this.emit(e, "workflow.completed", "system"); return e; }
      if (s.kind === "branch") { e.cursor = evalCond(s.when, e.data) ? s.then : s.else; this.store.put(e); continue; }
      if (s.kind === "wait_timer") { e.status = "WAITING_TIMER"; e.wakeAt = new Date(nowMs + s.ms).toISOString(); e.cursor = s.next; this.store.put(e); this.emit(e, "workflow.timer", "system", s.id); return e; }
      if (s.kind === "wait_external") { e.status = "WAITING_EXTERNAL"; e.wakeAt = new Date(nowMs + s.timeoutMs).toISOString(); e.cursor = s.next; e.data["$awaiting"] = s.event; this.store.put(e); return e; }
      if (s.kind === "wait_approval" && e.dryRun) { e.wouldHave.push(`approval required before ${s.actionStepId}`); e.cursor = s.next; this.store.put(e); continue; }
      if (s.kind === "wait_approval") {
        const act = w.steps[s.actionStepId] as Extract<StepDef, { kind: "action" }>;
        e.approval = { stepId: s.actionStepId, paramsHash: hashParams(resolveParams(act.params, e.data)), approvedBy: null, expiresAt: new Date(nowMs + s.ttlMs).toISOString(), approvedAt: null };
        e.status = "WAITING_APPROVAL"; e.cursor = s.next; this.store.put(e); this.emit(e, "approval.requested", "system", s.id, { paramsHash: e.approval.paramsHash }); return e;
      }
      const r = await this.runAction(e, w, s); if (r) return r;
    }
  }
  private fail(e: Execution, why: string): Execution { e.status = "FAILED"; e.failure = why; this.store.put(e); this.emit(e, "workflow.failed", "system", e.cursor, { why, escalate: true }); return e; }

  private async runAction(e: Execution, w: WorkflowDefinition, s: Extract<StepDef, { kind: "action" }>): Promise<Execution | null> {
    const action = this.d.actions.require(s.actionId);             // throws for unknown and for prohibited provider-tax ids, even if a stored definition contained one
    const params = resolveParams(s.params, e.data);
    const bad = validateInput(action.input, params); if (bad.length) return this.fail(e, `INVALID_INPUT ${bad.join(",")}`);
    if (!(await this.d.authorize({ actorId: e.startedBy, tenant: e.tenant, product: e.product, action }))) return this.fail(e, "STALE_OR_MISSING_AUTHORIZATION");
    if (this.switches.integrations.has(action.externalDependency ?? "\u0000")) { e.status = "PAUSED"; this.store.put(e); this.emit(e, "workflow.paused", "system", s.id, { reason: "integration paused" }); return e; }
    if (action.requiresApproval && !e.dryRun) {
      const ap = e.approval;
      if (!ap || ap.stepId !== s.id || !ap.approvedBy) return this.fail(e, "APPROVAL_REQUIRED");
      if (Date.parse(this.d.now()) > Date.parse(ap.expiresAt)) return this.fail(e, "APPROVAL_EXPIRED");
      if (ap.paramsHash !== hashParams(params)) { e.approval = null; return this.fail(e, "PARAMETERS_CHANGED_RENEW_APPROVAL"); }
    }
    const key = createHash("sha256").update(`${e.id}|${s.id}`).digest("hex");
    if (e.dryRun) { e.wouldHave.push(`${action.id} ${JSON.stringify(params)}`); e.cursor = s.next; this.store.put(e); this.emit(e, "dryrun.step", "system", s.id); return null; }
    let token: string | null = null;
    if (this.d.ledger && s.estCostMicros) {
      const r = this.d.ledger.reserve([{ kind: "tenant", id: e.tenant }, { kind: "workflow", id: w.id }, { kind: "product", id: e.product }], s.estCostMicros, { kind: s.costKind ?? "COMPUTE", workflowId: w.id, tenant: e.tenant });
      if (!r.ok) return this.fail(e, `BUDGET_EXHAUSTED ${r.scope ? `${r.scope.kind}:${r.scope.id}` : ""}`);
      token = r.token;
    }
    const h = this.d.handlers.get(action.id); if (!h) { if (token) this.d.ledger!.release(token); return this.fail(e, `NO_HANDLER ${action.id}`); }
    const ik = { tenantId: e.tenant, family: "workflow", adapterId: action.id, keyHash: key };
    const begun = await this.idem.begin(ik);
    if (!begun.isNew) {                                                      // replay after a crash: the effect may already exist. Never run it twice.
      if (token) this.d.ledger!.release(token);
      const prior = e.effects.find((x) => x.stepId === s.id);
      if (prior) { e.cursor = s.next; this.store.put(e); return null; }
      return this.markUnknown(e, s, action, key);
    }
    try {
      const out = await withTimeout(h.execute({ tenant: e.tenant, params, idempotencyKey: key, execId: e.id }), this.d.stepTimeoutMs ?? 5_000);
      if (!out?.effectRef) throw new Error("NO_EFFECT_REF");
      await this.idem.finish(ik, "DONE", out.effectRef);
      if (token) this.d.ledger!.settle(token, s.estCostMicros!);
      e.effects.push({ stepId: s.id, actionId: action.id, effectRef: out.effectRef, compensated: false }); e.cursor = s.next; this.store.put(e);
      this.emit(e, "action.executed", e.startedBy, s.id, { actionId: action.id, effectRef: out.effectRef });
      return null;
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      if (token) this.d.ledger!.settle(token, 0, { billable: false });
      if (m === "TIMEOUT") return this.markUnknown(e, s, action, key);     // may have succeeded: reconcile before any retry
      await this.idem.finish(ik, "FAILED");
      this.emit(e, "action.failed", e.startedBy, s.id, { actionId: action.id, error: m });
      if (s.onFail === "COMPENSATE") { await this.compensateAll(e, "action failed"); return this.store.get(e.id)!; }
      return this.fail(e, `ACTION_FAILED ${m}`);
    }
  }
  private markUnknown(e: Execution, s: Extract<StepDef, { kind: "action" }>, a: DomainAction, key: string): Execution {
    e.status = "UNKNOWN_OUTCOME"; e.pendingUnknown = { stepId: s.id, actionId: a.id, key }; this.store.put(e); this.emit(e, "action.unknown_outcome", "system", s.id, { actionId: a.id, escalate: true }); return e;
  }
  /** Resolve an unknown outcome by asking the authoritative system. APPLIED -> continue without repeating; NOT_APPLIED -> safe to retry once; UNKNOWN -> stays escalated. */
  async reconcileUnknown(id: string, tenant: string): Promise<{ state: ReconcileState; exec: Execution }> {
    const e = this.get(id, tenant); if (!e?.pendingUnknown) throw new Error("NOT_UNKNOWN");
    const w = this.def(e), s = w.steps[e.pendingUnknown.stepId] as Extract<StepDef, { kind: "action" }>, h = this.d.handlers.get(e.pendingUnknown.actionId);
    if (!h?.reconcile) { this.emit(e, "reconcile.unsupported", "system", s.id); return { state: "UNKNOWN", exec: e }; }
    const params = resolveParams(s.params, e.data), st = await h.reconcile({ tenant, idempotencyKey: e.pendingUnknown.key, params });
    if (st === "APPLIED") { e.effects.push({ stepId: s.id, actionId: e.pendingUnknown.actionId, effectRef: `reconciled:${e.pendingUnknown.key.slice(0, 12)}`, compensated: false }); e.cursor = s.next; e.status = "RUNNING"; e.pendingUnknown = null; }
    else if (st === "NOT_APPLIED") { await this.idem.finish({ tenantId: tenant, family: "workflow", adapterId: e.pendingUnknown.actionId, keyHash: e.pendingUnknown.key }, "FAILED"); e.status = "RUNNING"; e.pendingUnknown = null; }
    this.store.put(e); this.emit(e, "reconcile.result", "system", s.id, { state: st }); return { state: st, exec: e };
  }

  // ---- people and time ------------------------------------------------------------------------------------------------------------------------------------
  /** Approval binds to the exact parameter hash and to an approver other than the starter (separation of duties). */
  approve(id: string, tenant: string, approver: Principal, paramsHash: string): { ok: boolean; code?: string } {
    const e = this.get(id, tenant); if (!e || e.status !== "WAITING_APPROVAL" || !e.approval) return { ok: false, code: "NOT_WAITING" };
    if (approver.tenant !== tenant || !approver.active) return { ok: false, code: "APPROVER_INVALID" };
    if (approver.id === e.startedBy) return { ok: false, code: "SEPARATION_OF_DUTIES" };
    if (!approver.permissions.includes("automation.approve")) return { ok: false, code: "APPROVER_LACKS_PERMISSION" };
    if (Date.parse(this.d.now()) > Date.parse(e.approval.expiresAt)) { this.fail(e, "APPROVAL_EXPIRED"); return { ok: false, code: "APPROVAL_EXPIRED" }; }
    if (paramsHash !== e.approval.paramsHash) return { ok: false, code: "HASH_MISMATCH" };
    e.approval.approvedBy = approver.id; e.approval.approvedAt = this.d.now(); e.status = "RUNNING"; this.store.put(e); this.emit(e, "approval.granted", approver.id, e.approval.stepId, { paramsHash }); return { ok: true };
  }
  deliverExternal(id: string, tenant: string, event: string, payload: Record<string, unknown>) {
    const e = this.get(id, tenant); if (!e || e.status !== "WAITING_EXTERNAL" || e.data["$awaiting"] !== event) return false;
    e.data = { ...e.data, [event]: payload }; delete e.data["$awaiting"]; e.status = "RUNNING"; e.wakeAt = null; this.store.put(e); return true;
  }
  /** Wake timers and expire waits. Called by the scheduler; idempotent. */
  tick(): string[] {
    const woken: string[] = [], now = Date.parse(this.d.now());
    for (const e of this.store.list()) {
      if (e.status === "WAITING_TIMER" && e.wakeAt && Date.parse(e.wakeAt) <= now) { e.status = "RUNNING"; e.wakeAt = null; this.store.put(e); woken.push(e.id); }
      else if (e.status === "WAITING_EXTERNAL" && e.wakeAt && Date.parse(e.wakeAt) <= now) { this.fail(e, "EXTERNAL_RESPONSE_TIMEOUT"); }
      else if (e.status === "WAITING_APPROVAL" && e.approval && Date.parse(e.approval.expiresAt) < now) { this.fail(e, "APPROVAL_EXPIRED"); }
    }
    return woken;
  }
  /** After a restart: everything non-terminal resumes from its persisted cursor. Effects are protected by idempotency keys. */
  async recover(): Promise<string[]> {
    const ids: string[] = [];
    for (const e of this.store.list()) if (e.status === "RUNNING") { await this.advance(e.id, e.tenant); ids.push(e.id); }
    return ids;
  }
  pause(id: string, tenant: string, actor: string) { const e = this.get(id, tenant); if (e && e.status !== "COMPLETED" && e.status !== "FAILED") { e.data["$pausedFrom"] = e.status; e.status = "PAUSED"; this.store.put(e); this.emit(e, "workflow.paused", actor); } }
  resume(id: string, tenant: string, actor: string) {
    const e = this.get(id, tenant); if (!e || e.status !== "PAUSED") return;
    const from = (e.data["$pausedFrom"] as ExecStatus | undefined) ?? "RUNNING"; delete e.data["$pausedFrom"]; e.status = from === "UNKNOWN_OUTCOME" ? "UNKNOWN_OUTCOME" : from; this.store.put(e); this.emit(e, "workflow.resumed", actor);
  }
  /** Global kill: in-flight executions stop at the next step boundary; an execution with an unknown consequential outcome is kept (never abandoned) and escalated. */
  killAll(actor: string) { this.switches.global = false; for (const e of this.store.list()) if (["RUNNING", "WAITING_TIMER", "WAITING_EXTERNAL"].includes(e.status)) { e.status = "PAUSED"; this.store.put(e); this.emit(e, "workflow.killed", actor); } }
  async cancel(id: string, tenant: string, actor: string): Promise<Execution> {
    const e = this.get(id, tenant); if (!e) throw new Error("UNKNOWN_EXECUTION");
    if (e.status === "UNKNOWN_OUTCOME") return e;                                  // cannot be abandoned until reconciled
    await this.compensateAll(e, `cancelled by ${actor}`, "CANCELLED"); return this.store.get(id)!;
  }
  /** Undo completed effects in reverse order, only through handlers that can compensate. Effects that cannot be undone are reported, not hidden. */
  async compensateAll(e: Execution, reason: string, finalStatus: ExecStatus = "COMPENSATED") {
    let stuck = 0;
    for (const f of [...e.effects].reverse()) {
      if (f.compensated) continue;
      const h = this.d.handlers.get(f.actionId);
      if (!h?.compensate) { stuck++; this.emit(e, "compensation.unavailable", "system", f.stepId, { actionId: f.actionId }); continue; }
      await h.compensate({ tenant: e.tenant, effectRef: f.effectRef, idempotencyKey: `${e.id}|${f.stepId}|comp` });
      f.compensated = true; this.emit(e, "compensation.done", "system", f.stepId, { effectRef: f.effectRef });
    }
    e.status = stuck ? "FAILED" : finalStatus; e.failure = stuck ? `COMPENSATION_INCOMPLETE ${stuck}` : reason; this.store.put(e);
    this.emit(e, stuck ? "workflow.failed" : "workflow.compensated", "system", undefined, { reason, stuck });
  }
  all(tenant?: string) { return this.store.list().filter((e) => !tenant || e.tenant === tenant); }
}
