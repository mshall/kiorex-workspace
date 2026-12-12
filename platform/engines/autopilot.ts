// V5 Business Autopilot (Part 12): governed playbooks, automation levels A0-A4, execution adapters, safety controls and outcome measurement.
// It does NOT add a second state machine. Every step goes through fi-action-center `applyCommand`; this file decides whether a step is allowed and performs
// (through an adapter) the real domain operation that the state machine only records. A recommendation is not an execution; an execution is not a verified outcome.
import { findViolations } from "./tax-boundary.ts";
import { applyCommand, type ActionItem, type ActionEvent, type Actor, type Measurement, ActionError } from "./fi-action-center.ts";
import type { SourceRef } from "./fi-metrics.ts";
import { hashKey, MemoryIdempotency, type IdempotencyStore } from "./provider-idempotency.ts";
import { CircuitBreaker } from "./provider-breaker.ts";

export type AutomationLevel = "A0" | "A1" | "A2" | "A3" | "A4";
const ORDER: readonly AutomationLevel[] = ["A0", "A1", "A2", "A3", "A4"];
export const levelAtLeast = (l: AutomationLevel, min: AutomationLevel) => ORDER.indexOf(l) >= ORDER.indexOf(min);

/** What the action touches. It caps the highest level a playbook may declare (and the registry refuses anything above the cap). */
export type RiskClass = "LOW_REVERSIBLE" | "MEDIUM" | "FINANCIAL_COMMITMENT" | "IDENTITY" | "REGULATED" | "CLINICAL";
export const LEVEL_CAP: Record<RiskClass, AutomationLevel> = {
  LOW_REVERSIBLE: "A4", MEDIUM: "A3", FINANCIAL_COMMITMENT: "A3", IDENTITY: "A3", REGULATED: "A3",
  CLINICAL: "A2", // clinical decisions: the engine may draft, a qualified human decides and signs. Never executed by Autopilot.
};

export type Domain = "CLINIC" | "PHARMACY" | "LABORATORY" | "RADIOLOGY" | "DENTAL" | "NURSE" | "SURGICAL" | "MEDICAL_TRAVEL" | "SHARED";
export interface Playbook {
  id: string; version: number; domain: Domain; productRef: string; title: { en: string; ar: string };
  trigger: { ruleId: string }; requiredEvidence: string[]; preconditions: string[]; eligibility: string[]; severity: "P0" | "P1" | "P2" | "P3";
  recommendedAction: string; expectedOutcome: string;
  riskClass: RiskClass; level: AutomationLevel; requiredPermissions: string[]; requiresApproval: boolean;
  executionAdapterId: string | null; idempotencyScope: "ACTION" | "ACTION_AND_TARGET"; compensation: string | null; timeoutMs: number;
  measurement: { windowDays: number; metric: string; direction: "INCREASE" | "DECREASE"; verificationRule: string } | null;
  escalation: { afterHours: number; toRole: string } | null; auditEventType: string;
  /** A4 only: the standing policy that stands in for per-item approval. */
  standingPolicy?: { policyId: string; approvedBy: string; approvedAt: string; expiresAt: string; maxPerDay: number } | null;
}

export type PlaybookIssue = { code: string; detail: string };
/** Static validation: the rules that make a playbook safe to register. */
export function validatePlaybook(p: Playbook): PlaybookIssue[] {
  const e: PlaybookIssue[] = [];
  const bad = (code: string, detail: string) => e.push({ code, detail });
  for (const v of [...findViolations(p.id, "ACTION_ID"), ...findViolations(p.trigger.ruleId, "ACTION_ID"), ...(p.executionAdapterId ? findViolations(p.executionAdapterId, "ADAPTER") : []), ...findViolations(p.recommendedAction, "ACTION_ID"), ...p.requiredPermissions.flatMap((x) => findViolations(x, "ACTION_ID"))]) bad("TAX_BOUNDARY", `${v.capability}: ${v.why}`);
  if (!p.id.trim() || !Number.isInteger(p.version) || p.version < 1) bad("ID_VERSION", "id and positive integer version are required");
  if (!p.trigger.ruleId.trim()) bad("TRIGGER", "a trigger rule id is required");
  if (!p.requiredEvidence.length) bad("EVIDENCE", "a playbook must name its required evidence");
  if (!p.auditEventType.trim()) bad("AUDIT", "an audit event type is required");
  if (levelAtLeast(p.level, "A1") && !p.recommendedAction.trim()) bad("RECOMMENDATION", "A1+ needs a recommended action");
  if (levelAtLeast(p.level, "A3") && !p.executionAdapterId) bad("ADAPTER", "A3+ needs a real execution adapter; a state flip is not an execution");
  if (levelAtLeast(p.level, "A3") && p.timeoutMs <= 0) bad("TIMEOUT", "an execution timeout is required");
  if (levelAtLeast(p.level, "A3") && !p.measurement) bad("MEASUREMENT", "an executed action must define how its outcome is measured");
  if (levelAtLeast(p.level, "A3") && !p.requiredPermissions.length) bad("PERMISSIONS", "required permissions must be listed");
  if (levelAtLeast(p.level, "A3") && p.riskClass !== "LOW_REVERSIBLE" && !p.compensation) bad("COMPENSATION", "a consequential action needs a compensation");
  if (!levelAtLeast(p.level, "A3") && p.executionAdapterId) bad("ADAPTER_BELOW_A3", "an adapter is only used from A3");
  if (ORDER.indexOf(p.level) > ORDER.indexOf(LEVEL_CAP[p.riskClass])) bad("LEVEL_ABOVE_CAP", `${p.riskClass} is capped at ${LEVEL_CAP[p.riskClass]}`);
  if (p.level === "A4") {
    if (p.riskClass !== "LOW_REVERSIBLE") bad("A4_RISK", "A4 is only for narrowly defined, low-risk, reversible operations");
    if (p.requiresApproval) bad("A4_APPROVAL", "A4 replaces per-item approval with a standing policy; set requiresApproval=false");
    if (!p.standingPolicy || !p.standingPolicy.approvedBy || !p.standingPolicy.expiresAt || p.standingPolicy.maxPerDay < 1) bad("A4_POLICY", "A4 needs an approved, expiring standing policy with a daily cap");
    if (!p.compensation) bad("A4_COMPENSATION", "A4 needs a compensation");
  } else if (levelAtLeast(p.level, "A3") && !p.requiresApproval) bad("APPROVAL", "A3 executes only what a person approved");
  return e;
}

export class PlaybookRegistry {
  private byKey = new Map<string, Playbook>();
  register(p: Playbook): void {
    const issues = validatePlaybook(p);
    if (issues.length) throw new Error(`PLAYBOOK_INVALID ${p.id}@${p.version}: ${issues.map((i) => i.code).join(",")}`);
    const k = `${p.id}@${p.version}`;
    if (this.byKey.has(k)) throw new Error(`PLAYBOOK_DUPLICATE ${k}`);
    this.byKey.set(k, Object.freeze({ ...p }));
  }
  get(id: string, version?: number): Playbook | undefined {
    if (version) return this.byKey.get(`${id}@${version}`);
    let best: Playbook | undefined;
    for (const p of this.byKey.values()) if (p.id === id && (!best || p.version > best.version)) best = p;
    return best;
  }
  forRule(ruleId: string): Playbook[] { return [...this.byKey.values()].filter((p) => p.trigger.ruleId === ruleId); }
  list(): Playbook[] { return [...this.byKey.values()]; }
}

/** The domain operation behind a playbook. The adapter owns the real effect (create the draft PO, issue the invitation); it must be idempotent on `idempotencyKey`. */
export interface ExecutionContext { item: ActionItem; playbook: Playbook; idempotencyKey: string; now: string }
export interface ExecutionResult { effectRef: SourceRef; summary: string }
export interface ExecutionAdapter {
  id: string;
  execute(ctx: ExecutionContext): Promise<ExecutionResult>;
  /** Undo (or neutralise) a committed effect. Optional only for LOW_REVERSIBLE playbooks without compensation. */
  compensate?(ctx: ExecutionContext, effect: ExecutionResult): Promise<void>;
}

export class AutopilotSwitches {
  private global = true; private blockedPlaybooks = new Set<string>(); private blockedOrgs = new Set<string>();
  killAll() { this.global = false; } resume() { this.global = true; }
  killPlaybook(id: string) { this.blockedPlaybooks.add(id); } resumePlaybook(id: string) { this.blockedPlaybooks.delete(id); }
  killOrg(orgRef: string) { this.blockedOrgs.add(orgRef); } resumeOrg(orgRef: string) { this.blockedOrgs.delete(orgRef); }
  allows(orgRef: string, playbookId: string) { return this.global && !this.blockedPlaybooks.has(playbookId) && !this.blockedOrgs.has(orgRef); }
}

export type BlockCode =
  | "KILL_SWITCH" | "LEVEL_NOT_EXECUTABLE" | "NOT_APPROVED" | "APPROVAL_EXPIRED" | "ITEM_NOT_ASSIGNED" | "ACTOR_LACKS_PERMISSION" | "PRECONDITION_FAILED"
  | "RATE_LIMITED" | "DUPLICATE" | "CIRCUIT_OPEN" | "POLICY_EXPIRED" | "ADAPTER_MISSING" | "ADAPTER_FAILED" | "TIMEOUT" | "ADAPTER_MISMATCH";
export type RunOutcome =
  | { ok: true; item: ActionItem; events: ActionEvent[]; effect: ExecutionResult; idempotencyKey: string }
  | { ok: false; code: BlockCode; detail: string; item: ActionItem; events: ActionEvent[] };

export interface RunDeps {
  adapters: ReadonlyMap<string, ExecutionAdapter>; switches: AutopilotSwitches; idem?: IdempotencyStore;
  /** Current business context: return a list of failed precondition names (empty = fine). Evaluated at execution time, not when approved. */
  checkPreconditions?: (ctx: { item: ActionItem; playbook: Playbook }) => string[] | Promise<string[]>;
  approvalTtlHours?: number; executedToday?: (orgRef: string, playbookId: string, day: string) => number;
  breakers?: Map<string, CircuitBreaker>; approvedAt?: (item: ActionItem) => string | null;
}

export const idempotencyKeyFor = (item: ActionItem, p: Playbook, target = ""): string =>
  hashKey(item.orgRef, "autopilot", `${p.id}@${p.version}`, p.idempotencyScope === "ACTION_AND_TARGET" ? `${item.id}|${target}` : item.id);

export const withTimeout = <T,>(pr: Promise<T>, ms: number): Promise<T> =>
  new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("TIMEOUT")), ms); pr.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

/**
 * Executes one approved, assigned action through its adapter and records it through the existing state machine.
 * Order: gates (kill switch, level, approval, expiry, permission, current preconditions, rate limit, duplicate, breaker) -> start -> adapter -> complete(evidence = the effect).
 * The item only reaches EXECUTED when the adapter returned a committed effect. On failure it stays EXECUTING (no value, no EXECUTED).
 */
export async function runPlaybook(item: ActionItem, playbook: Playbook, actor: Actor, now: string, deps: RunDeps): Promise<RunOutcome> {
  const stop = (code: BlockCode, detail: string): RunOutcome => ({ ok: false, code, detail, item, events: [] });
  if (!deps.switches.allows(item.orgRef, playbook.id)) return stop("KILL_SWITCH", "autopilot is switched off for this scope");
  if (!levelAtLeast(playbook.level, "A3")) return stop("LEVEL_NOT_EXECUTABLE", `${playbook.level} never executes`);
  if (item.ruleId !== playbook.trigger.ruleId) return stop("PRECONDITION_FAILED", "item does not belong to this playbook");
  if (playbook.level === "A4") {
    const sp = playbook.standingPolicy; if (!sp || sp.expiresAt <= now) return stop("POLICY_EXPIRED", "standing policy missing or expired");
  } else {
    const resuming = item.status === "EXECUTING" && item.executorId === actor.id; // retry after an adapter failure: the effect never committed
    if (!item.approverId || (item.status !== "ASSIGNED" && !resuming)) return stop(item.approverId ? "ITEM_NOT_ASSIGNED" : "NOT_APPROVED", `status ${item.status}`);
    const at = deps.approvedAt?.(item), ttl = (deps.approvalTtlHours ?? 72) * 3_600_000;
    if (at && Date.parse(now) - Date.parse(at) > ttl) return stop("APPROVAL_EXPIRED", "approval older than the allowed window; re-approve");
  }
  if (item.assigneeId !== actor.id) return stop("ITEM_NOT_ASSIGNED", "only the assignee executes");
  const missing = playbook.requiredPermissions.filter((p) => !(actor.permissions as readonly string[]).includes(p));
  if (missing.length) return stop("ACTOR_LACKS_PERMISSION", missing.join(","));
  const failed = await deps.checkPreconditions?.({ item, playbook });
  if (failed?.length) return stop("PRECONDITION_FAILED", failed.join(","));
  const day = now.slice(0, 10), cap = playbook.standingPolicy?.maxPerDay;
  if (cap && (deps.executedToday?.(item.orgRef, playbook.id, day) ?? 0) >= cap) return stop("RATE_LIMITED", `daily cap ${cap}`);
  const adapter = playbook.executionAdapterId ? deps.adapters.get(playbook.executionAdapterId) : undefined;
  if (!adapter) return stop("ADAPTER_MISSING", String(playbook.executionAdapterId));
  if (adapter.id !== playbook.executionAdapterId) return stop("ADAPTER_MISMATCH", adapter.id);

  const idem = deps.idem ?? new MemoryIdempotency(), key = idempotencyKeyFor(item, playbook);
  const ik = { tenantId: item.orgRef, family: "autopilot", adapterId: adapter.id, keyHash: key };
  const begun = await idem.begin(ik);
  if (!begun.isNew) return stop("DUPLICATE", "this action was already executed or is in flight");
  const breaker = (deps.breakers ??= new Map()).get(adapter.id) ?? deps.breakers.set(adapter.id, new CircuitBreaker(adapter.id, { threshold: 3, cooldownMs: 60_000 })).get(adapter.id)!;

  const events: ActionEvent[] = [];
  let cur = item;
  if (cur.status === "ASSIGNED") { const started = applyCommand(cur, { type: "start" }, actor, now); cur = started.item; events.push(started.event); }
  const ctx: ExecutionContext = { item: cur, playbook, idempotencyKey: key, now };
  let effect: ExecutionResult;
  try { effect = await breaker.exec(() => withTimeout(adapter.execute(ctx), playbook.timeoutMs)); }
  catch (err) {
    await idem.finish(ik, "FAILED");
    const m = err instanceof Error ? err.message : String(err);
    const code: BlockCode = m === "TIMEOUT" ? "TIMEOUT" : /CIRCUIT_OPEN/.test(m) ? "CIRCUIT_OPEN" : "ADAPTER_FAILED";
    return { ok: false, code, detail: m, item: cur, events };
  }
  if (!effect?.effectRef?.sourceId) { await idem.finish(ik, "FAILED"); return { ok: false, code: "ADAPTER_FAILED", detail: "adapter returned no committed effect reference", item: cur, events }; }
  await idem.finish(ik, "DONE", effect.effectRef.sourceId);
  const done = applyCommand(cur, { type: "complete", evidence: [effect.effectRef] }, actor, now); cur = done.item; events.push(done.event);
  return { ok: true, item: cur, events, effect, idempotencyKey: key };
}

/** Undo a committed effect through the adapter, then record the compensation. Needs `fi.action.approve` on the actor (state machine rule). */
export async function compensatePlaybook(item: ActionItem, playbook: Playbook, effect: ExecutionResult, actor: Actor, reason: string, now: string, deps: Pick<RunDeps, "adapters">) {
  const adapter = playbook.executionAdapterId ? deps.adapters.get(playbook.executionAdapterId) : undefined;
  if (!adapter?.compensate || !playbook.compensation) throw new ActionError("REASON_REQUIRED", "no compensation defined");
  // The state machine is pure: apply first so an unauthorised or invalid compensation throws BEFORE the adapter undoes anything.
  const result = applyCommand(item, { type: "compensate", reason, compensation: playbook.compensation }, actor, now);
  await adapter.compensate({ item, playbook, idempotencyKey: idempotencyKeyFor(item, playbook), now }, effect);
  return result;
}

/** A4: the standing policy stands in for per-item approval. The recommender is the system, the approver is the policy, the assignee is the autopilot actor. Still goes through the state machine. */
export const policyActors = (p: Playbook, orgRef: string) => ({
  system: { id: "system:autopilot", orgRef, permissions: ["fi.action.investigate"] } as Actor,
  policy: { id: `policy:${p.standingPolicy?.policyId ?? "none"}`, orgRef, permissions: ["fi.action.approve", "fi.action.assign"] } as Actor,
  runner: { id: `autopilot:${p.id}`, orgRef, permissions: p.requiredPermissions as Actor["permissions"] } as Actor,
});

/**
 * Outcome measurement: the value comes from source readings, never a typed-in saving. The window must have elapsed; the same currency and integer minor units are enforced by the state machine.
 * Returns null while the window is still open (no early claims). A person who did not execute still has to `verify`.
 */
export function buildMeasurement(playbook: Playbook, o: { executedAt: string; now: string; baselineMinor: number; observedMinor: number; currency: string; sources: SourceRef[]; confounders?: string[] }): Measurement | null {
  if (!playbook.measurement) return null;
  const elapsedDays = (Date.parse(o.now) - Date.parse(o.executedAt)) / 86_400_000;
  if (elapsedDays < playbook.measurement.windowDays) return null;
  const conf = o.confounders?.length ? ` | confounders: ${o.confounders.join("; ")}` : "";
  return { method: `${playbook.measurement.metric} over ${playbook.measurement.windowDays}d: ${playbook.measurement.verificationRule}${conf}`, direction: playbook.measurement.direction, baselineMinor: o.baselineMinor, observedMinor: o.observedMinor, currency: o.currency, sources: o.sources };
}

/** Aggregate value without double counting: one finding counts once, across playbook versions and re-runs. */
export function dedupeVerifiedValue(items: readonly ActionItem[], currency: string): { totalMinor: number; counted: number; skippedDuplicates: number } {
  const seen = new Set<string>(); let total = 0, counted = 0, dup = 0;
  for (const i of items) {
    if (i.status !== "VERIFIED" || i.currency !== currency || i.realisedMinor === null) continue;
    const k = `${i.orgRef}|${i.dedupeKey}`; if (seen.has(k)) { dup++; continue; } seen.add(k); total += i.realisedMinor; counted++;
  }
  return { totalMinor: total, counted, skippedDuplicates: dup };
}
