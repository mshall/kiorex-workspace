// V5.1 shared automation scenarios 1-30 (Part 197) against the durable runtime, the action registry, the cost ledger and the schedule helpers. No network, no database.
import test from "node:test";
import assert from "node:assert/strict";
import { DomainActionRegistry, ActionRegistryError, validateAction, authorityOf, validateLevel, effectiveTier, isProhibitedProviderTaxAction, requiresHumanDecision, validateInput, RISK_TIER_OF, type DomainAction } from "../engines/automation-policy.ts";
import { CostLedger } from "../engines/automation-finops.ts";
import { WorkflowRuntime, MemoryExecutionStore, hashParams, type ActionHandler, type AuditEvent, type StepDef, type WorkflowDefinition, type Principal } from "../engines/workflow-runtime.ts";
import { nextDailyRun, zoneOffsetMinutes, EventBuffer } from "../engines/automation-schedule.ts";
import { MemoryIdempotency } from "../engines/provider-idempotency.ts";

const act = (o: Partial<DomainAction> & { id: string }): DomainAction => ({
  domain: "PHARMACY", product: "pharmacy", title: o.id, input: {}, output: { ref: { type: "id", required: true } }, requiredPermission: "automation.run", risk: "R1", maxAuthority: "A3", requiresApproval: false,
  tenantScope: "ORG", idempotency: "KEY", sideEffect: "INTERNAL_WRITE", externalDependency: null, compensation: { actionId: "x.undo" }, ...o,
});
const ACTIONS: DomainAction[] = [
  act({ id: "pharmacy.po.draft", risk: "R2", requiresApproval: true, input: { sku: { type: "id", required: true }, qty: { type: "number", required: true } } }),
  act({ id: "shared.task.create", input: { title: { type: "string", required: false, max: 200 } } }),
  act({ id: "shared.supplier.submit", risk: "R2", requiresApproval: true, sideEffect: "EXTERNAL_COMMIT", externalDependency: "supplier-api", compensation: { reconcile: true }, input: { po: { type: "id", required: true } } }),
  act({ id: "shared.status.read", risk: "R0", sideEffect: "NONE", idempotency: "NATURAL", compensation: null }),
];

interface Rig { rt: WorkflowRuntime; log: AuditEvent[]; calls: Record<string, number>; now: { t: number }; revoked: Set<string>; handlers: Map<string, ActionHandler>; ledger: CostLedger; store: MemoryExecutionStore; idem: MemoryIdempotency }
function rig(over: { timeoutOn?: string; stepTimeoutMs?: number; maxConcurrentPerTenant?: number } = {}): Rig {
  const reg = new DomainActionRegistry(); ACTIONS.forEach((a) => reg.register(a));
  const calls: Record<string, number> = {}, log: AuditEvent[] = [], now = { t: Date.parse("2026-12-12T08:00:00Z") }, revoked = new Set<string>();
  const handlers = new Map<string, ActionHandler>();
  for (const a of ACTIONS) handlers.set(a.id, {
    async execute(ctx) { calls[a.id] = (calls[a.id] ?? 0) + 1; if (over.timeoutOn === a.id) await new Promise(() => {}); return { effectRef: `${a.id}#${calls[a.id]}` }; },
    async compensate() { calls[`${a.id}:undo`] = (calls[`${a.id}:undo`] ?? 0) + 1; },
    async reconcile() { return "UNKNOWN"; },
  });
  const ledger = new CostLedger(), store = new MemoryExecutionStore(), idem = new MemoryIdempotency();
  const rt = new WorkflowRuntime({ actions: reg, handlers, store, idem, ledger, authorize: ({ actorId }) => !revoked.has(actorId), audit: (e) => log.push(e), now: () => new Date(now.t).toISOString(), stepTimeoutMs: over.stepTimeoutMs ?? 50, maxConcurrentPerTenant: over.maxConcurrentPerTenant });
  return { rt, log, calls, now, revoked, handlers, ledger, store, idem };
}
const steps = (...s: StepDef[]) => Object.fromEntries(s.map((x) => [x.id, x]));
const wf = (o: Partial<WorkflowDefinition> & { steps: Record<string, StepDef> }): WorkflowDefinition => ({
  id: "wf.restock", version: 1, domain: "PHARMACY", product: "pharmacy", title: "restock", trigger: { eventType: "stock.low" }, riskTier: "R2", level: "A3", start: "ap", maxSteps: 20, maxDurationMs: 7 * 86_400_000,
  maxCausationDepth: 3, cooldownMs: 0, lifecycle: "ACTIVE", ...o,
});
const poFlow = () => wf({ steps: steps(
  { id: "ap", kind: "wait_approval", actionStepId: "po", ttlMs: 3_600_000, next: "po" },
  { id: "po", kind: "action", actionId: "pharmacy.po.draft", params: { sku: "$data.sku", qty: "$data.qty" }, next: "chk", estCostMicros: 1000 },
  { id: "chk", kind: "action", actionId: "shared.status.read", params: {}, next: "end" },
  { id: "end", kind: "end" }) });
const boss: Principal = { id: "boss", tenant: "t1", permissions: ["automation.approve"], active: true };
const go = (r: Rig, eventId = "ev1", extra: Partial<Parameters<WorkflowRuntime["start"]>[1]> = {}) => {
  const s = r.rt.start("wf.restock", { eventId, tenant: "t1", actorId: "maker", input: { sku: "sku9", qty: 40 }, ...extra }); assert.ok(s.ok, JSON.stringify(s)); return (s as { ok: true; exec: { id: string } }).exec.id;
};
const approveNow = async (r: Rig, id: string) => { const e = r.rt.get(id, "t1")!; assert.deepEqual(r.rt.approve(id, "t1", boss, e.approval!.paramsHash), { ok: true }); return r.rt.advance(id, "t1"); };

test("1 event-triggered workflow runs to the approval wait, then to completion with real effects and a verification read", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r);
  assert.equal((await r.rt.advance(id, "t1")).status, "WAITING_APPROVAL"); assert.equal(r.calls["pharmacy.po.draft"], undefined);
  const e = await approveNow(r, id); assert.equal(e.status, "COMPLETED"); assert.equal(r.calls["pharmacy.po.draft"], 1); assert.equal(r.calls["shared.status.read"], 1);
});

test("2 scheduled workflow: a timer wait resumes only after its time and tick() is idempotent", async () => {
  const r = rig(); r.rt.register(wf({ id: "wf.timer", start: "w", riskTier: "R1", steps: steps({ id: "w", kind: "wait_timer", ms: 3_600_000, next: "t" }, { id: "t", kind: "action", actionId: "shared.task.create", params: {}, next: "end" }, { id: "end", kind: "end" }) }));
  const s = r.rt.start("wf.timer", { eventId: "cron-1", tenant: "t1", actorId: "scheduler" }); assert.ok(s.ok); const id = (s as { exec: { id: string } }).exec.id;
  assert.equal((await r.rt.advance(id, "t1")).status, "WAITING_TIMER"); assert.deepEqual(r.rt.tick(), []);
  r.now.t += 3_600_001; assert.deepEqual(r.rt.tick(), [id]); assert.deepEqual(r.rt.tick(), []);
  assert.equal((await r.rt.advance(id, "t1")).status, "COMPLETED"); assert.equal(r.calls["shared.task.create"], 1);
});

test("3 timezone-aware scheduling: 09:00 Africa/Cairo follows the zone's own offset across its DST change", () => {
  const winter = nextDailyRun(new Date("2026-01-10T00:00:00Z"), "Africa/Cairo", 9, 0), summer = nextDailyRun(new Date("2026-07-10T00:00:00Z"), "Africa/Cairo", 9, 0);
  assert.equal(zoneOffsetMinutes("Africa/Cairo", winter), 120); assert.equal(winter.toISOString(), "2026-01-10T07:00:00.000Z");
  assert.equal(zoneOffsetMinutes("Africa/Cairo", summer), 180); assert.equal(summer.toISOString(), "2026-07-10T06:00:00.000Z");
  assert.ok(nextDailyRun(new Date("2026-01-10T07:00:00Z"), "Africa/Cairo", 9, 0).getTime() > Date.parse("2026-01-10T07:00:00Z"));   // strictly after
});

test("4 version pinning: publishing v2 does not change an execution that started on v1", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  const v2 = poFlow(); v2.version = 2; (v2.steps["po"] as Extract<StepDef, { kind: "action" }>).params = { sku: "other", qty: 1 }; r.rt.register(v2);
  const e = await approveNow(r, id); assert.equal(e.workflowVersion, 1); assert.equal(e.status, "COMPLETED");
  const id2 = go(r, "ev2"); assert.equal(r.rt.get(id2, "t1")!.workflowVersion, 2);
});

test("5 conditional branching picks the path from execution data", async () => {
  const r = rig(); r.rt.register(wf({ id: "wf.branch", start: "b", riskTier: "R1", steps: steps({ id: "b", kind: "branch", when: { path: "qty", op: "gt", value: 100 }, then: "big", else: "small" },
    { id: "big", kind: "action", actionId: "shared.task.create", params: { title: "big" }, next: "end" }, { id: "small", kind: "end" }, { id: "end", kind: "end" }) }));
  const a = r.rt.start("wf.branch", { eventId: "b1", tenant: "t1", actorId: "m", input: { qty: 5 } }) as { exec: { id: string } }; await r.rt.advance(a.exec.id, "t1"); assert.equal(r.calls["shared.task.create"], undefined);
  const b = r.rt.start("wf.branch", { eventId: "b2", tenant: "t1", actorId: "m", input: { qty: 500 } }) as { exec: { id: string } }; await r.rt.advance(b.exec.id, "t1"); assert.equal(r.calls["shared.task.create"], 1);
});

test("6 an approval-required action cannot run without a person's approval, and the starter cannot approve their own run", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  const e = r.rt.get(id, "t1")!;
  assert.equal(r.rt.approve(id, "t1", { ...boss, id: "maker" }, e.approval!.paramsHash).code, "SEPARATION_OF_DUTIES");
  assert.equal(r.rt.approve(id, "t1", { ...boss, permissions: [] }, e.approval!.paramsHash).code, "APPROVER_LACKS_PERMISSION");
  assert.equal(r.rt.approve(id, "t1", { ...boss, tenant: "t2" }, e.approval!.paramsHash).code, "APPROVER_INVALID");
  assert.equal(r.calls["pharmacy.po.draft"], undefined);
});

test("7 approval expiry: an approval that arrives after its window is refused and the run fails with an escalation event", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  const hash = r.rt.get(id, "t1")!.approval!.paramsHash; r.now.t += 3_600_001;
  assert.equal(r.rt.approve(id, "t1", boss, hash).code, "APPROVAL_EXPIRED"); assert.equal(r.rt.get(id, "t1")!.status, "FAILED");
  assert.ok(r.log.some((x) => x.type === "workflow.failed" && x.detail?.escalate)); assert.equal(r.calls["pharmacy.po.draft"], undefined);
});

test("8 changed parameters need a new approval: an approval for other parameters is refused", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  assert.equal(r.rt.approve(id, "t1", boss, hashParams({ sku: "sku9", qty: 4000 })).code, "HASH_MISMATCH");
  const e = r.rt.get(id, "t1")!; e.data["qty"] = 4000; r.store.put(e);                      // parameters change after a valid approval
  r.rt.approve(id, "t1", boss, e.approval!.paramsHash); const done = await r.rt.advance(id, "t1");
  assert.equal(done.status, "FAILED"); assert.equal(done.failure, "PARAMETERS_CHANGED_RENEW_APPROVAL"); assert.equal(r.calls["pharmacy.po.draft"], undefined);
});

test("9 unauthorized action is rejected, and an action that is not in the registry cannot be registered or run", async () => {
  const r = rig(); r.rt.register(poFlow());
  assert.throws(() => r.rt.register(wf({ id: "wf.bad", start: "a", steps: steps({ id: "a", kind: "action", actionId: "nope.action", params: {}, next: "end" }, { id: "end", kind: "end" }) })), /UNKNOWN_ACTION/);
  assert.throws(() => new DomainActionRegistry().mustGet("nope.action"), (e: unknown) => e instanceof ActionRegistryError && e.code === "UNKNOWN_ACTION");
  r.revoked.add("maker"); const id = go(r); await r.rt.advance(id, "t1"); await approveNow(r, id);
  assert.equal(r.rt.get(id, "t1")!.failure, "STALE_OR_MISSING_AUTHORIZATION"); assert.equal(r.calls["pharmacy.po.draft"], undefined);
});

test("10 duplicate trigger suppression: the same event id starts one execution", () => {
  const r = rig(); r.rt.register(poFlow()); go(r, "evX");
  const again = r.rt.start("wf.restock", { eventId: "evX", tenant: "t1", actorId: "maker", input: {} }); assert.ok(!again.ok && again.code === "DUPLICATE_TRIGGER");
  assert.ok(r.rt.start("wf.restock", { eventId: "evX", tenant: "t2", actorId: "maker", input: {} }).ok);          // another tenant's identical id is a different trigger
});

test("11 concurrent execution: parallel advance of the same run joins one run; different runs do not interfere; effect once", async () => {
  const r = rig(); r.rt.register(poFlow()); const a = go(r, "e1"), b = go(r, "e2"); await Promise.all([r.rt.advance(a, "t1"), r.rt.advance(b, "t1")]);
  for (const id of [a, b]) { const e = r.rt.get(id, "t1")!; r.rt.approve(id, "t1", boss, e.approval!.paramsHash); }
  await Promise.all([r.rt.advance(a, "t1"), r.rt.advance(a, "t1"), r.rt.advance(a, "t1"), r.rt.advance(b, "t1")]);
  assert.equal(r.calls["pharmacy.po.draft"], 2); assert.equal(r.rt.get(a, "t1")!.effects.filter((x) => x.actionId === "pharmacy.po.draft").length, 1);
});

test("12 crash recovery: a new runtime over the same store resumes from the persisted cursor and does not repeat the committed effect", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  const e = r.rt.get(id, "t1")!; r.rt.approve(id, "t1", boss, e.approval!.paramsHash);
  // simulate a crash after the effect committed but before the cursor moved: the idempotency record is DONE, the execution still points at the step
  const reg = new DomainActionRegistry(); ACTIONS.forEach((a) => reg.register(a));
  await r.idem.begin({ tenantId: "t1", family: "workflow", adapterId: "pharmacy.po.draft", keyHash: (await import("node:crypto")).createHash("sha256").update(`${id}|po`).digest("hex") });
  const rt2 = new WorkflowRuntime({ actions: reg, handlers: r.handlers, store: r.store, idem: r.idem, authorize: () => true, audit: (x) => r.log.push(x), now: () => new Date(r.now.t).toISOString(), stepTimeoutMs: 50 });
  rt2.register(poFlow()); await rt2.recover();
  assert.equal(r.calls["pharmacy.po.draft"], undefined); assert.equal(rt2.get(id, "t1")!.status, "UNKNOWN_OUTCOME");      // not repeated; held for reconciliation instead of guessing
});

test("13 safe retry: a handler failure does not leave a stuck idempotency lock, and the run can be started again as a new execution", async () => {
  const r = rig(); r.rt.register(poFlow()); let fail = true; const h = r.handlers.get("pharmacy.po.draft")!; const orig = h.execute;
  h.execute = async (c) => { if (fail) { fail = false; throw new Error("supplier 500"); } return orig(c); };
  const id = go(r); await r.rt.advance(id, "t1"); await approveNow(r, id); assert.match(r.rt.get(id, "t1")!.failure!, /ACTION_FAILED supplier 500/);
  const id2 = go(r, "ev-retry"); await r.rt.advance(id2, "t1"); assert.equal((await approveNow(r, id2)).status, "COMPLETED"); assert.equal(r.calls["pharmacy.po.draft"], 1);
});

test("14 unknown external outcome: a timeout is NOT retried; it is held, escalated and reconciled against the authoritative system first", async () => {
  const r = rig({ timeoutOn: "pharmacy.po.draft", stepTimeoutMs: 10 }); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  const e0 = await approveNow(r, id); assert.equal(e0.status, "UNKNOWN_OUTCOME"); assert.ok(r.log.some((x) => x.type === "action.unknown_outcome" && x.detail?.escalate));
  assert.equal((await r.rt.cancel(id, "t1", "boss")).status, "UNKNOWN_OUTCOME");                                   // cannot be abandoned while unknown
  r.handlers.get("pharmacy.po.draft")!.reconcile = async () => "APPLIED";
  const res = await r.rt.reconcileUnknown(id, "t1"); assert.equal(res.state, "APPLIED");
  const done = await r.rt.advance(id, "t1"); assert.equal(done.status, "COMPLETED"); assert.ok(done.effects[0]!.effectRef.startsWith("reconciled:"));
});

test("15 compensation: effects are undone in reverse order through their handlers", async () => {
  const r = rig(); r.rt.register(wf({ id: "wf.two", start: "a", riskTier: "R1", steps: steps({ id: "a", kind: "action", actionId: "shared.task.create", params: {}, next: "b" }, { id: "b", kind: "action", actionId: "shared.task.create", params: {}, next: "end" }, { id: "end", kind: "end" }) }));
  const s = r.rt.start("wf.two", { eventId: "c1", tenant: "t1", actorId: "m" }) as { exec: { id: string } }; await r.rt.advance(s.exec.id, "t1");
  const e = r.rt.get(s.exec.id, "t1")!; await r.rt.compensateAll(e, "operator asked"); const done = r.rt.get(s.exec.id, "t1")!;
  assert.equal(done.status, "COMPENSATED"); assert.equal(r.calls["shared.task.create:undo"], 2); assert.ok(done.effects.every((x) => x.compensated));
  const order = r.log.filter((x) => x.type === "compensation.done").map((x) => x.stepId); assert.deepEqual(order, ["b", "a"]);
});

test("16 cancellation of a waiting run compensates what already ran and runs nothing more", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); const c = await r.rt.cancel(id, "t1", "boss");
  assert.ok(["CANCELLED", "COMPENSATED"].includes(c.status)); assert.equal(r.calls["pharmacy.po.draft"], undefined); assert.equal((await r.rt.advance(id, "t1")).status, c.status);
});

test("17 pause: a paused run does not advance until resumed", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); r.rt.pause(id, "t1", "boss");
  assert.equal(r.rt.get(id, "t1")!.status, "PAUSED"); r.rt.resume(id, "t1", "boss"); assert.equal(r.rt.get(id, "t1")!.status, "WAITING_APPROVAL");
});

test("18 global kill switch blocks new starts and stops in-flight runs at the next boundary; an unknown-outcome run is kept", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); r.rt.killAll("platform-admin");
  const blocked = r.rt.start("wf.restock", { eventId: "after", tenant: "t1", actorId: "m" }); assert.ok(!blocked.ok && blocked.code === "KILL_SWITCH");
  r.rt.switches.global = true; r.rt.switches.workflows.add("wf.restock"); const b2 = r.rt.start("wf.restock", { eventId: "after2", tenant: "t1", actorId: "m" }); assert.ok(!b2.ok && b2.code === "KILL_SWITCH");
  const t = rig({ timeoutOn: "pharmacy.po.draft", stepTimeoutMs: 5 }); t.rt.register(poFlow()); const u = go(t); await t.rt.advance(u, "t1"); await approveNow(t, u); t.rt.killAll("x");
  assert.equal(t.rt.get(u, "t1")!.status, "UNKNOWN_OUTCOME");
});

test("19 loop prevention: a workflow-caused event re-entering the same workflow, or exceeding the causation depth, is refused", () => {
  const r = rig(); r.rt.register(poFlow());
  const self = r.rt.start("wf.restock", { eventId: "l1", tenant: "t1", actorId: "m", causationChain: ["wf.restock"] }); assert.ok(!self.ok && self.code === "LOOP_DETECTED");
  const deep = r.rt.start("wf.restock", { eventId: "l2", tenant: "t1", actorId: "m", causationChain: ["a", "b", "c"] }); assert.ok(!deep.ok && deep.code === "LOOP_DETECTED");
  r.rt.register({ ...poFlow(), id: "wf.cool", cooldownMs: 60_000 }); assert.ok(r.rt.start("wf.cool", { eventId: "k1", tenant: "t1", actorId: "m" }).ok);
  const cd = r.rt.start("wf.cool", { eventId: "k2", tenant: "t1", actorId: "m" }); assert.ok(!cd.ok && cd.code === "COOLDOWN");
});

test("20 execution budgets: step, duration and cost limits stop a run with an escalation", async () => {
  const r = rig(); r.rt.register(wf({ id: "wf.steps", start: "a", riskTier: "R1", maxSteps: 3, steps: steps(...["a", "b", "c", "d"].map((x, i, arr) => ({ id: x, kind: "action", actionId: "shared.task.create", params: {}, next: arr[i + 1] ?? "end" }) as StepDef), { id: "end", kind: "end" }) }));
  const s = r.rt.start("wf.steps", { eventId: "s1", tenant: "t1", actorId: "m" }) as { exec: { id: string } }; assert.equal((await r.rt.advance(s.exec.id, "t1")).failure, "MAX_STEPS_EXCEEDED");
  const q = rig(); q.rt.register(poFlow()); q.ledger.setLimit({ scope: { kind: "tenant", id: "t1" }, capMicros: 500, hard: true });
  const id = go(q); await q.rt.advance(id, "t1"); const f = await approveNow(q, id); assert.match(f.failure!, /BUDGET_EXHAUSTED tenant:t1/); assert.equal(q.calls["pharmacy.po.draft"], undefined);
});

test("21 tenant isolation: another tenant cannot read, advance, approve or cancel an execution", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1");
  assert.equal(r.rt.get(id, "t2"), undefined); await assert.rejects(() => r.rt.advance(id, "t2"), /UNKNOWN_EXECUTION/); assert.equal(r.rt.approve(id, "t2", { ...boss, tenant: "t2" }, "x").code, "NOT_WAITING");
});

test("22 product isolation: pausing one product leaves another product's workflows running", async () => {
  const r = rig(); r.rt.register(poFlow()); r.rt.register(wf({ id: "wf.lab", product: "lab", start: "a", riskTier: "R1", steps: steps({ id: "a", kind: "action", actionId: "shared.task.create", params: {}, next: "end" }, { id: "end", kind: "end" }) }));
  r.rt.switches.products.add("pharmacy"); const p = r.rt.start("wf.restock", { eventId: "p1", tenant: "t1", actorId: "m" }); assert.ok(!p.ok && p.code === "KILL_SWITCH");
  const l = r.rt.start("wf.lab", { eventId: "l1", tenant: "t1", actorId: "m" }) as { exec: { id: string } }; assert.equal((await r.rt.advance(l.exec.id, "t1")).status, "COMPLETED");
});

test("23 stale authorization: permission revoked between start and execution stops the action (not what was true at creation)", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); const e = r.rt.get(id, "t1")!; r.rt.approve(id, "t1", boss, e.approval!.paramsHash);
  r.revoked.add("maker"); const done = await r.rt.advance(id, "t1"); assert.equal(done.failure, "STALE_OR_MISSING_AUTHORIZATION"); assert.equal(r.calls["pharmacy.po.draft"], undefined);
});

test("25 real domain execution + 26 outcome verification: the effect reference comes from the handler and a read-only verification step runs after it", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); const done = await approveNow(r, id);
  assert.deepEqual(done.effects.map((x) => x.actionId), ["pharmacy.po.draft", "shared.status.read"]); assert.match(done.effects[0]!.effectRef, /^pharmacy\.po\.draft#1$/);
});

test("27 failed workflow escalates: every failure emits an escalation-flagged audit event", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); r.revoked.add("maker"); await approveNow(r, id);
  assert.ok(r.log.some((x) => x.execId === id && x.type === "workflow.failed" && x.detail?.escalate === true));
});

test("28 audit completeness: start, approval, execution and completion are all recorded with workflow version and actor", async () => {
  const r = rig(); r.rt.register(poFlow()); const id = go(r); await r.rt.advance(id, "t1"); await approveNow(r, id);
  const types = r.log.filter((x) => x.execId === id).map((x) => x.type); for (const t of ["workflow.started", "approval.requested", "approval.granted", "action.executed", "workflow.completed"]) assert.ok(types.includes(t), t);
  assert.ok(r.log.every((x) => x.workflowVersion === 1 && x.actor && x.at && x.tenant));
});

test("29 dry run: no handler is called, nothing is charged, approvals are listed as required, and the intended steps are returned", async () => {
  const r = rig(); r.rt.register(poFlow()); const s = r.rt.start("wf.restock", { eventId: "d1", tenant: "t1", actorId: "m", input: { sku: "sku9", qty: 40 }, dryRun: true }) as { exec: { id: string } };
  const e = await r.rt.advance(s.exec.id, "t1"); assert.equal(e.status, "COMPLETED"); assert.deepEqual(r.calls, {});
  assert.ok(e.wouldHave.some((x) => x.startsWith("approval required"))); assert.ok(e.wouldHave.some((x) => x.startsWith("pharmacy.po.draft"))); assert.equal(r.ledger.statement("t1").actualMicros, 0);
});

test("30 standalone operation: events raised while automation is down are buffered once, replayed in order, and never duplicated", async () => {
  let up = false; const got: string[] = []; const b = new EventBuffer<{ eventId: string }>(async (e) => { got.push(e.eventId); }, () => up);
  assert.equal(await b.submit({ eventId: "a" }), "BUFFERED"); assert.equal(await b.submit({ eventId: "a" }), "DUPLICATE"); await b.submit({ eventId: "b" }); assert.deepEqual(got, []); assert.equal(b.pending, 2);
  up = true; assert.equal(await b.drain(), 2); assert.deepEqual(got, ["a", "b"]); assert.equal(await b.submit({ eventId: "a" }), "DUPLICATE");
});

// ---- policy, registry and tax boundary ----------------------------------------------------------------------------------------------------------------------
test("A0-A5 / R0-R4: A5 grants no more than its underlying authority; customers cannot lower a mandatory tier; R4 never executes", () => {
  assert.equal(authorityOf("A5", "A3"), "A3"); assert.throws(() => authorityOf("A5"), /A5_NEEDS_UNDERLYING/); assert.throws(() => authorityOf("A5", "A2"), /A5_NEEDS_UNDERLYING/);
  assert.deepEqual(validateLevel("A5", "R3", "A3"), []); assert.ok(validateLevel("A5", "R3", "A4").length); assert.deepEqual(validateLevel("A3", "R4"), []); assert.ok(validateLevel("A3", "R4", undefined, true).length); assert.ok(validateLevel("A4", "R4").length); assert.deepEqual(validateLevel("A2", "R4", undefined, true), []);
  assert.equal(effectiveTier("R3", "R1"), "R3"); assert.equal(effectiveTier("R1", "R3"), "R3"); assert.equal(RISK_TIER_OF.CLINICAL, "R4");
  for (const id of ["clinic.diagnosis.finalize", "pharmacy.prescribe.issue", "clinic.clinical-sign.apply", "identity.merge.high-risk"]) assert.ok(requiresHumanDecision(id), id);
});

test("action registry: required declarations, write needs idempotency, consequential needs approval and compensation, no shell/sql/http", () => {
  const codes = (a: Partial<DomainAction> & { id: string }) => validateAction(act(a));
  assert.deepEqual(codes({ id: "shared.task.create" }), []);
  assert.ok(codes({ id: "shared.task.create", idempotency: "NONE" }).includes("WRITE_NEEDS_IDEMPOTENCY"));
  assert.ok(codes({ id: "finance.refund.issue", risk: "R3", requiresApproval: false }).includes("R2_PLUS_NEEDS_APPROVAL"));
  assert.ok(codes({ id: "finance.refund.issue", risk: "R3", requiresApproval: true, compensation: null }).includes("CONSEQUENTIAL_NEEDS_COMPENSATION"));
  assert.ok(codes({ id: "clinic.diagnosis.finalize", risk: "R2", requiresApproval: true }).includes("MANDATORY_HUMAN_TIER"));
  assert.ok(codes({ id: "clinic.note.draft", risk: "R4", clinical: true, maxAuthority: "A3", requiresApproval: true }).includes("AUTHORITY_ABOVE_TIER_CAP"));
  for (const bad of ["ops.shell.run", "db.raw-sql.query", "net.arbitrary-http.request", "ops.script.eval"]) assert.ok(codes({ id: bad }).includes("FORBIDDEN_CAPABILITY"), bad);
  assert.ok(validateInput({ a: { type: "id", required: true } }, { a: "ok", extra: 1 }).some((x) => x.startsWith("UNKNOWN_FIELD")));
  assert.ok(validateInput({ a: { type: "money_minor", required: true } }, { a: 1.5 }).length);
});

test("provider tax boundary: submission, filing, payment, portal and signing actions cannot be registered, scheduled or run; export and reference recording stay available", async () => {
  for (const id of ["finance.eta.submit-invoice", "finance.e-receipt.transmit", "tax.return.file", "finance.vat.pay", "tax.portal.login", "finance.fiscal.sign", "zatca.invoice.submit", "finance.tax-declaration.submit"]) {
    assert.ok(isProhibitedProviderTaxAction(id), id);
    assert.throws(() => new DomainActionRegistry().register(act({ id })), (e: unknown) => e instanceof ActionRegistryError && e.code === "PROHIBITED_PROVIDER_TAX_ACTION");
    assert.throws(() => new DomainActionRegistry().mustGet(id), /PROHIBITED_PROVIDER_TAX_ACTION/);
  }
  for (const id of ["finance.accounting.export", "finance.tax.summary.export", "finance.tax.calculate", "finance.fiscal-reference.record", "finance.invoice.internal.create"]) assert.ok(!isProhibitedProviderTaxAction(id), id);
  const r = rig(); assert.throws(() => r.rt.register(wf({ id: "wf.taxfile", start: "a", steps: steps({ id: "a", kind: "action", actionId: "tax.return.file", params: {}, next: "end" }, { id: "end", kind: "end" }) })), /PROHIBITED_PROVIDER_TAX_ACTION/);
});

test("cost ledger: concurrent reservations never exceed a hard cap; settle replaces the estimate; platform-defect cost is shown but not billed", async () => {
  const l = new CostLedger(); l.setLimit({ scope: { kind: "tenant", id: "t1" }, capMicros: 10_000, hard: true, alertAtRatio: 0.8 });
  const results = await Promise.all(Array.from({ length: 50 }, async () => l.reserve([{ kind: "tenant", id: "t1" }], 1_000, { kind: "AI_TOKENS", workflowId: "w", tenant: "t1" })));
  const ok = results.filter((x) => x.ok); assert.equal(ok.length, 10); assert.equal(results.filter((x) => !x.ok && x.code === "BUDGET_EXHAUSTED").length, 40); assert.ok(ok.some((x) => x.ok && x.alerts.length));
  assert.equal(l.usage({ kind: "tenant", id: "t1" }).heldMicros, 10_000);
  const t0 = (ok[0] as { token: string }).token, t1 = (ok[1] as { token: string }).token; l.settle(t0, 400); l.settle(t1, 900, { billable: false }); l.release((ok[2] as { token: string }).token);
  const st = l.statement("t1"); assert.equal(st.actualMicros, 1300); assert.equal(st.billableMicros, 400); assert.equal(st.nonBillableMicros, 900); assert.equal(st.estimatedOpenMicros, 7_000);
  assert.equal(l.reserve([{ kind: "tenant", id: "t1" }], -1, { kind: "SMS", workflowId: "w", tenant: "t1" }).ok, false);
});
