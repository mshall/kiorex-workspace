// V5 Business Autopilot: playbook validation, levels, real execution through an adapter, duplicates, kill switch, expiry, breaker, compensation, outcome measurement.
import test from "node:test";
import assert from "node:assert/strict";
import * as A from "../engines/fi-action-center.ts";
import * as P from "../engines/autopilot.ts";
import { MemoryIdempotency } from "../engines/provider-idempotency.ts";
import type { Finding } from "../engines/fi-detectors.ts";
import { ownedTaskAdapter, type OwnedTaskPort } from "../engines/autopilot-adapters.ts";

const finding: Finding = {
  ar: { facts: [], possibleCauses: [], recommendedActions: [] }, ruleId: "STOCKOUT", ruleVersion: 1, dedupeKey: "STOCKOUT:org1:sku9", category: "operational", severity: "P1", ownerRole: "pharmacist",
  title: { en: "Stockout", ar: "نفاد" }, facts: ["SKU 9 at zero"], possibleCauses: ["late order"], recommendedActions: ["draft PO"], evidence: [{ sourceType: "stock", sourceId: "sku9" }], impact: { amountMinor: 50_000, currency: "EGP", kind: "ESTIMATED" },
};
const NOW = "2026-12-12T10:00:00.000Z";
const base: P.Playbook = {
  id: "pharmacy.stockout.draft-po", version: 1, domain: "PHARMACY", productRef: "pharmacy", title: { en: "Draft replenishment PO", ar: "مسودة أمر شراء" }, trigger: { ruleId: "STOCKOUT" },
  requiredEvidence: ["stock"], preconditions: ["sku active"], eligibility: ["supplier exists"], severity: "P1", recommendedAction: "Create a draft purchase order", expectedOutcome: "stock restored",
  riskClass: "MEDIUM", level: "A3", requiredPermissions: ["fi.action.execute"], requiresApproval: true, executionAdapterId: "pharmacy.po.draft", idempotencyScope: "ACTION", compensation: "Cancel the draft PO", timeoutMs: 200,
  measurement: { windowDays: 7, metric: "lost sales", direction: "DECREASE", verificationRule: "sales ledger vs baseline" }, escalation: { afterHours: 24, toRole: "owner" }, auditEventType: "autopilot.pharmacy.stockout",
};
const maker: A.Actor = { id: "maker", orgRef: "org1", permissions: ["fi.action.investigate"] };
const boss: A.Actor = { id: "boss", orgRef: "org1", permissions: ["fi.action.approve", "fi.action.assign"] };
const worker: A.Actor = { id: "worker", orgRef: "org1", permissions: ["fi.action.execute"] };

function assigned(): A.ActionItem {
  let it = A.openAction(finding, { id: "a1", orgRef: "org1", now: NOW });
  for (const [a, c] of [[maker, { type: "investigate" }], [maker, { type: "analyze", facts: ["zero stock"], causes: ["late order"] }], [maker, { type: "recommend", recommendation: "draft PO" }], [boss, { type: "approve" }], [boss, { type: "assign", assigneeId: "worker" }]] as Array<[A.Actor, A.Command]>)
    it = A.applyCommand(it, c, a, NOW).item;
  return it;
}
const okAdapter = (calls: { n: number }): P.ExecutionAdapter => ({ id: "pharmacy.po.draft", async execute() { calls.n++; return { effectRef: { sourceType: "purchase_order", sourceId: "po-1" }, summary: "draft PO created" }; }, async compensate() { calls.n += 100; } });
const deps = (calls: { n: number }, extra: Partial<P.RunDeps> = {}): P.RunDeps => ({ adapters: new Map([["pharmacy.po.draft", okAdapter(calls)]]), switches: new P.AutopilotSwitches(), idem: new MemoryIdempotency(), ...extra });

test("registry validates: A3 needs adapter, approval, measurement, compensation; clinical never above A2; A4 only low-risk with policy", () => {
  const codes = (p: P.Playbook) => P.validatePlaybook(p).map((i) => i.code);
  assert.deepEqual(codes(base), []);
  assert.ok(codes({ ...base, executionAdapterId: null }).includes("ADAPTER"));
  assert.ok(codes({ ...base, measurement: null }).includes("MEASUREMENT"));
  assert.ok(codes({ ...base, compensation: null }).includes("COMPENSATION"));
  assert.ok(codes({ ...base, requiresApproval: false }).includes("APPROVAL"));
  assert.ok(codes({ ...base, riskClass: "CLINICAL", level: "A3" }).includes("LEVEL_ABOVE_CAP"));
  assert.ok(codes({ ...base, riskClass: "CLINICAL", level: "A2", executionAdapterId: null, measurement: null, requiredPermissions: [], requiresApproval: true, compensation: null }).length === 0);
  assert.ok(codes({ ...base, level: "A4", requiresApproval: false }).includes("A4_RISK"));
  assert.ok(codes({ ...base, level: "A4", riskClass: "LOW_REVERSIBLE", requiresApproval: false }).includes("A4_POLICY"));
  const a4 = { ...base, level: "A4" as const, riskClass: "LOW_REVERSIBLE" as const, requiresApproval: false, standingPolicy: { policyId: "p1", approvedBy: "owner", approvedAt: NOW, expiresAt: "2027-01-01T00:00:00Z", maxPerDay: 5 } };
  assert.deepEqual(codes(a4), []);
  assert.throws(() => new P.PlaybookRegistry().register({ ...base, executionAdapterId: null }), /PLAYBOOK_INVALID/);
  const r = new P.PlaybookRegistry(); r.register(base); assert.throws(() => r.register(base), /PLAYBOOK_DUPLICATE/);
  r.register({ ...base, version: 2 }); assert.equal(r.get(base.id)?.version, 2); assert.equal(r.forRule("STOCKOUT").length, 2);
});

test("approved + assigned item executes through the adapter: real effect recorded as evidence, state EXECUTED, not VERIFIED", async () => {
  const calls = { n: 0 }; const r = await P.runPlaybook(assigned(), base, worker, NOW, deps(calls));
  assert.ok(r.ok); if (!r.ok) return;
  assert.equal(calls.n, 1); assert.equal(r.item.status, "EXECUTED"); assert.equal(r.item.realisedMinor, null);
  assert.deepEqual(r.item.evidence.at(-1), { sourceType: "purchase_order", sourceId: "po-1" });
});

test("duplicate run is suppressed: the adapter runs once", async () => {
  const calls = { n: 0 }, d = deps(calls); const item = assigned();
  assert.ok((await P.runPlaybook(item, base, worker, NOW, d)).ok);
  const again = await P.runPlaybook(item, base, worker, NOW, d);
  assert.ok(!again.ok && again.code === "DUPLICATE"); assert.equal(calls.n, 1);
});

test("blocked: not approved, wrong actor, no permission, kill switch, below A3, expired approval, failed precondition", async () => {
  const calls = { n: 0 };
  const fresh = A.openAction(finding, { id: "a2", orgRef: "org1", now: NOW });
  const r1 = await P.runPlaybook(fresh, base, worker, NOW, deps(calls)); assert.ok(!r1.ok && r1.code === "NOT_APPROVED");
  const r2 = await P.runPlaybook(assigned(), base, { ...worker, id: "other" }, NOW, deps(calls)); assert.ok(!r2.ok && r2.code === "ITEM_NOT_ASSIGNED");
  const r3 = await P.runPlaybook(assigned(), base, { ...worker, permissions: [] }, NOW, deps(calls)); assert.ok(!r3.ok && r3.code === "ACTOR_LACKS_PERMISSION");
  const sw = new P.AutopilotSwitches(); sw.killAll();
  const r4 = await P.runPlaybook(assigned(), base, worker, NOW, deps(calls, { switches: sw })); assert.ok(!r4.ok && r4.code === "KILL_SWITCH");
  const sw2 = new P.AutopilotSwitches(); sw2.killOrg("org1"); const r4b = await P.runPlaybook(assigned(), base, worker, NOW, deps(calls, { switches: sw2 })); assert.ok(!r4b.ok && r4b.code === "KILL_SWITCH");
  const r5 = await P.runPlaybook(assigned(), { ...base, level: "A2", executionAdapterId: null, measurement: null }, worker, NOW, deps(calls)); assert.ok(!r5.ok && r5.code === "LEVEL_NOT_EXECUTABLE");
  const r6 = await P.runPlaybook(assigned(), base, worker, "2026-12-20T10:00:00.000Z", deps(calls, { approvedAt: () => NOW })); assert.ok(!r6.ok && r6.code === "APPROVAL_EXPIRED");
  const r7 = await P.runPlaybook(assigned(), base, worker, NOW, deps(calls, { checkPreconditions: () => ["supplier suspended"] })); assert.ok(!r7.ok && r7.code === "PRECONDITION_FAILED");
  assert.equal(calls.n, 0, "no adapter call happened for any blocked case");
});

test("adapter failure leaves the item EXECUTING (no EXECUTED, no value) and can be retried; timeout is reported", async () => {
  const bad: P.ExecutionAdapter = { id: "pharmacy.po.draft", async execute() { throw new Error("supplier api down"); } };
  const d = { adapters: new Map([["pharmacy.po.draft", bad]]), switches: new P.AutopilotSwitches(), idem: new MemoryIdempotency() };
  const r = await P.runPlaybook(assigned(), base, worker, NOW, d); assert.ok(!r.ok && r.code === "ADAPTER_FAILED" && r.item.status === "EXECUTING");
  const calls = { n: 0 };
  const retry = await P.runPlaybook(r.item, base, worker, NOW, { adapters: new Map([["pharmacy.po.draft", okAdapter(calls)]]), switches: new P.AutopilotSwitches(), idem: d.idem });
  assert.ok(retry.ok && retry.item.status === "EXECUTED" && calls.n === 1, "a failed attempt can be retried once and then executes exactly once");
  const slow: P.ExecutionAdapter = { id: "pharmacy.po.draft", execute: () => new Promise(() => {}) };
  const t = await P.runPlaybook(assigned(), base, worker, NOW, { ...d, idem: new MemoryIdempotency(), adapters: new Map([["pharmacy.po.draft", slow]]) }); assert.ok(!t.ok && t.code === "TIMEOUT");
  const noRef: P.ExecutionAdapter = { id: "pharmacy.po.draft", async execute() { return { effectRef: { sourceType: "x", sourceId: "" }, summary: "" }; } };
  const n = await P.runPlaybook(assigned(), base, worker, NOW, { ...d, idem: new MemoryIdempotency(), adapters: new Map([["pharmacy.po.draft", noRef]]) }); assert.ok(!n.ok && n.code === "ADAPTER_FAILED");
});

test("circuit breaker opens after repeated failures", async () => {
  const bad: P.ExecutionAdapter = { id: "pharmacy.po.draft", async execute() { throw new Error("down"); } };
  const d: P.RunDeps = { adapters: new Map([["pharmacy.po.draft", bad]]), switches: new P.AutopilotSwitches(), breakers: new Map() };
  let last = "";
  for (let i = 0; i < 5; i++) { const it = { ...assigned(), id: `b${i}`, dedupeKey: `k${i}` }; const r = await P.runPlaybook(it, base, worker, NOW, { ...d, idem: new MemoryIdempotency() }); last = r.ok ? "ok" : r.code; }
  assert.equal(last, "CIRCUIT_OPEN");
});

test("compensation undoes the effect through the adapter and records COMPENSATED (value withdrawn)", async () => {
  const calls = { n: 0 }, d = deps(calls); const run = await P.runPlaybook(assigned(), base, worker, NOW, d); assert.ok(run.ok); if (!run.ok) return;
  const c = await P.compensatePlaybook(run.item, base, run.effect, boss, "wrong supplier", NOW, d);
  assert.equal(c.item.status, "COMPENSATED"); assert.equal(calls.n, 101);
});

test("A4: standing policy replaces per-item approval but still goes through the state machine; expired policy blocks", async () => {
  const a4: P.Playbook = { ...base, id: "x.a4", level: "A4", riskClass: "LOW_REVERSIBLE", requiresApproval: false, standingPolicy: { policyId: "p1", approvedBy: "owner", approvedAt: NOW, expiresAt: "2027-01-01T00:00:00Z", maxPerDay: 1 } };
  const act = P.policyActors(a4, "org1"); let it = A.openAction(finding, { id: "p-1", orgRef: "org1", now: NOW });
  for (const [a, c] of [[act.system, { type: "investigate" }], [act.system, { type: "analyze", facts: ["zero"], causes: ["late"] }], [act.system, { type: "recommend", recommendation: "draft" }], [act.policy, { type: "approve" }], [act.policy, { type: "assign", assigneeId: act.runner.id }]] as Array<[A.Actor, A.Command]>) it = A.applyCommand(it, c, a, NOW).item;
  const calls = { n: 0 };
  const r = await P.runPlaybook(it, a4, act.runner, NOW, deps(calls, { approvedAt: () => null, adapters: new Map([["pharmacy.po.draft", okAdapter(calls)]]) })); assert.ok(r.ok);
  const cap = await P.runPlaybook({ ...it, id: "p-2" }, a4, act.runner, NOW, deps(calls, { executedToday: () => 1 })); assert.ok(!cap.ok && cap.code === "RATE_LIMITED");
  const old = { ...a4, standingPolicy: { ...a4.standingPolicy!, expiresAt: "2026-01-01T00:00:00Z" } };
  const exp = await P.runPlaybook(it, old, act.runner, NOW, deps(calls)); assert.ok(!exp.ok && exp.code === "POLICY_EXPIRED");
});

test("measurement: no early claims, value from sources, verification still needs a different person; no double counting", async () => {
  const calls = { n: 0 }; const run = await P.runPlaybook(assigned(), base, worker, NOW, deps(calls)); assert.ok(run.ok); if (!run.ok) return;
  const src = [{ sourceType: "sales_ledger", sourceId: "w50" }];
  assert.equal(P.buildMeasurement(base, { executedAt: NOW, now: "2026-12-14T00:00:00Z", baselineMinor: 90_000, observedMinor: 40_000, currency: "EGP", sources: src }), null, "window still open");
  const m = P.buildMeasurement(base, { executedAt: NOW, now: "2026-12-20T00:00:00Z", baselineMinor: 90_000, observedMinor: 40_000, currency: "EGP", sources: src, confounders: ["Ramadan demand"] })!;
  assert.match(m.method, /confounders: Ramadan demand/);
  let it = A.applyCommand(run.item, { type: "measure", measurement: m }, worker, NOW).item;
  assert.throws(() => A.applyCommand(it, { type: "verify" }, { ...worker, permissions: ["fi.action.verify"] }, NOW), /EXECUTOR_CANNOT_VERIFY/);
  it = A.applyCommand(it, { type: "verify" }, { id: "auditor", orgRef: "org1", permissions: ["fi.action.verify"] }, NOW).item;
  assert.equal(it.status, "VERIFIED"); assert.equal(it.realisedMinor, 50_000);
  const dup = { ...it, id: "a9" };
  assert.deepEqual(P.dedupeVerifiedValue([it, dup], "EGP"), { totalMinor: 50_000, counted: 1, skippedDuplicates: 1 });
});

test("owned-task adapter: real task created once per key, EXECUTED with the task as evidence, measured after the window, verified by another person, compensated by cancelling the task", async () => {
  const tasks = new Map<string, { id: string; open: boolean }>();
  const port: OwnedTaskPort = {
    async createTask(i) { const ex = tasks.get(i.idempotencyKey); if (ex) return { taskId: ex.id }; const t = { id: `t${tasks.size + 1}`, open: true }; tasks.set(i.idempotencyKey, t); return { taskId: t.id }; },
    async cancelTask(id) { for (const t of tasks.values()) if (t.id === id) t.open = false; },
  };
  const pb: P.Playbook = { ...base, id: "surgical.quotation.expiring", executionAdapterId: "task.chase" };
  const d: P.RunDeps = { adapters: new Map([["task.chase", ownedTaskAdapter("task.chase", port, { ownerRole: "coordinator", dueInHours: 24 })]]), switches: new P.AutopilotSwitches(), idem: new MemoryIdempotency() };
  const run = await P.runPlaybook(assigned(), pb, worker, NOW, d); assert.ok(run.ok); if (!run.ok) return;
  assert.equal(tasks.size, 1); assert.equal(run.item.status, "EXECUTED"); assert.deepEqual(run.item.evidence.at(-1), { sourceType: "task", sourceId: "t1" });
  const dup = await P.runPlaybook(assigned(), pb, worker, NOW, d); assert.ok(!dup.ok && dup.code === "DUPLICATE"); assert.equal(tasks.size, 1);
  const m = P.buildMeasurement(pb, { executedAt: NOW, now: "2026-12-20T00:00:00Z", baselineMinor: 90_000, observedMinor: 60_000, currency: "EGP", sources: [{ sourceType: "quotation_ledger", sourceId: "w50" }] })!;
  let it = A.applyCommand(run.item, { type: "measure", measurement: m }, worker, NOW).item;
  it = A.applyCommand(it, { type: "verify" }, { id: "auditor", orgRef: "org1", permissions: ["fi.action.verify"] }, NOW).item;
  assert.equal(it.status, "VERIFIED"); assert.equal(it.realisedMinor, 30_000);
  const run2 = await P.runPlaybook(assigned(), { ...pb, id: "surgical.quotation.expiring2" }, worker, NOW, { ...d, adapters: new Map([["task.chase", ownedTaskAdapter("task.chase", port, { ownerRole: "coordinator", dueInHours: 24 })]]), idem: new MemoryIdempotency() });
  assert.ok(run2.ok); if (!run2.ok) return;
  const eff = { effectRef: { sourceType: "task", sourceId: "t2" }, summary: "" };
  await assert.rejects(P.compensatePlaybook(run2.item, pb, eff, worker, "wrong target", NOW, d), /FORBIDDEN/);
  assert.ok([...tasks.values()].find((t) => t.id === "t2")!.open, "unauthorised compensation must not undo the effect");
  const c = await P.compensatePlaybook(run2.item, pb, eff, boss, "wrong target", NOW, d);
  assert.equal(c.item.status, "COMPENSATED"); assert.ok([...tasks.values()].some((t) => t.id === "t2" && !t.open));
});
