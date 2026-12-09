// V4.2 Business Action Center: Detect-Investigate-Analyze-Recommend-Approve-Assign-Execute-Measure-Verify. Part 2 runs on a real Postgres when PG_TEST_URL is set.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
import * as A from "../engines/fi-action-center.ts";
import * as S from "../engines/fi-action-store.ts";
import type { Finding } from "../engines/fi-detectors.ts";

const finding: Finding = {
  ar: { facts: [], possibleCauses: [], recommendedActions: [] },
  ruleId: "UNBILLED_SERVICE", ruleVersion: 1, dedupeKey: "UNBILLED_SERVICE:t:svc1", category: "financial", severity: "P1", ownerRole: "billing",
  title: { en: "Unbilled service", ar: "خدمة غير مفوترة" }, facts: ["Service svc1 performed 2026-12-01 has no invoice"], possibleCauses: ["Missed billing step"],
  recommendedActions: ["Raise the invoice"], evidence: [{ sourceType: "t", sourceId: "svc1" }], impact: { amountMinor: 30_000, currency: "EGP", kind: "ESTIMATED" },
};
const actor = (id: string, ...permissions: A.Permission[]): A.Actor => ({ id, orgRef: "org1", permissions });
const ALL: A.Permission[] = ["fi.action.investigate", "fi.action.approve", "fi.action.assign", "fi.action.execute", "fi.action.verify"];
const maker = actor("maker", "fi.action.investigate"), boss = actor("boss", "fi.action.approve", "fi.action.assign"), worker = actor("worker", "fi.action.execute"), auditor = actor("auditor", "fi.action.verify");
const NOW = "2026-12-07T10:00:00.000Z";
const open = () => A.openAction(finding, { id: "a1", orgRef: "org1", now: NOW });
const steps: Array<[A.Actor, A.Command]> = [
  [maker, { type: "investigate", note: "looking" }],
  [maker, { type: "analyze", facts: ["No invoice line"], causes: ["Front desk skipped billing"] }],
  [maker, { type: "recommend", recommendation: "Raise invoice" }],
  [boss, { type: "approve" }],
  [boss, { type: "assign", assigneeId: "worker", dueAt: "2026-12-10T00:00:00.000Z" }],
  [worker, { type: "start" }],
  [worker, { type: "complete", evidence: [{ sourceType: "invoice", sourceId: "i9" }] }],
  [worker, { type: "measure", measurement: { method: "invoice total", baselineMinor: 0, observedMinor: 25_000, currency: "EGP", sources: [{ sourceType: "invoice", sourceId: "i9" }] } }],
  [auditor, { type: "verify" }],
];
const upTo = (k: number): A.ActionItem => steps.slice(0, k).reduce((item, [who, cmd]) => A.applyCommand(item, cmd, who, NOW).item, open());
const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as A.ActionError).code; } return "NO_ERROR"; };

test("the full lifecycle; realised value exists only after independent verification and comes from the measurement, not the estimate", () => {
  for (let k = 0; k < steps.length; k++) assert.equal(upTo(k).realisedMinor, null, `step ${k}`);
  const done = upTo(steps.length);
  assert.equal(done.status, "VERIFIED");
  assert.equal(done.estimatedImpactMinor, 30_000);
  assert.equal(done.realisedMinor, 25_000);
  assert.equal(done.version, steps.length + 1);
});

test("skipping stages, unapproved execution and acting on another organisation are refused", () => {
  assert.equal(code(() => A.applyCommand(open(), { type: "start" }, worker, NOW)), "ILLEGAL_TRANSITION");
  assert.equal(code(() => A.applyCommand(upTo(3), { type: "assign", assigneeId: "worker" }, boss, NOW)), "ILLEGAL_TRANSITION");
  assert.equal(code(() => A.applyCommand(open(), { type: "investigate" }, { ...maker, orgRef: "org2" }, NOW)), "WRONG_ORGANISATION");
  assert.equal(code(() => A.applyCommand(open(), { type: "investigate" }, actor("nobody"), NOW)), "FORBIDDEN");
  assert.equal(code(() => A.applyCommand({ ...open(), branchRef: "b2" }, { type: "investigate" }, { ...maker, branchRefs: ["b1"] }, NOW)), "WRONG_BRANCH");
});

test("segregation of duties: recommender cannot approve, executor cannot verify, only the assignee executes", () => {
  assert.equal(code(() => A.applyCommand(upTo(3), { type: "approve" }, actor("maker", ...ALL), NOW)), "MAKER_CANNOT_CHECK");
  assert.equal(code(() => A.applyCommand(upTo(5), { type: "start" }, actor("other", "fi.action.execute"), NOW)), "NOT_ASSIGNEE");
  assert.equal(code(() => A.applyCommand(upTo(8), { type: "verify" }, actor("worker", ...ALL), NOW)), "EXECUTOR_CANNOT_VERIFY");
});

test("a saving measured as a reduction is positive; a result that got worse is reported as negative", () => {
  const measure = (direction: "DECREASE" | "INCREASE", baselineMinor: number, observedMinor: number) => A.applyCommand(A.applyCommand(upTo(7), { type: "measure", measurement: { method: "monthly cost", direction, baselineMinor, observedMinor, currency: "EGP", sources: [{ sourceType: "a", sourceId: "b" }] } }, worker, NOW).item, { type: "verify" }, auditor, NOW).item.realisedMinor;
  assert.equal(measure("DECREASE", 100, 60), 40);
  assert.equal(measure("DECREASE", 60, 100), -40);
  assert.equal(measure("INCREASE", 60, 100), 40);
});

test("completion and measurement need evidence; a measurement in another currency is refused", () => {
  assert.equal(code(() => A.applyCommand(upTo(6), { type: "complete", evidence: [] }, worker, NOW)), "EVIDENCE_REQUIRED");
  assert.equal(code(() => A.applyCommand(upTo(7), { type: "measure", measurement: { method: "x", baselineMinor: 0, observedMinor: 1, currency: "EGP", sources: [] } }, worker, NOW)), "EVIDENCE_REQUIRED");
  assert.equal(code(() => A.applyCommand(upTo(7), { type: "measure", measurement: { method: "x", baselineMinor: 0, observedMinor: 1, currency: "SAR", sources: [{ sourceType: "a", sourceId: "b" }] } }, worker, NOW)), "CURRENCY_MISMATCH");
});

test("reopening withdraws the realised value and clears approval; compensation and escalation are recorded", () => {
  const verified = upTo(steps.length);
  assert.equal(code(() => A.applyCommand(verified, { type: "reopen", reason: " " }, auditor, NOW)), "REASON_REQUIRED");
  const r = A.applyCommand(verified, { type: "reopen", reason: "invoice voided" }, auditor, NOW);
  assert.equal(r.item.status, "INVESTIGATING");
  assert.equal(r.item.realisedMinor, null);
  assert.equal(r.item.approverId, null);
  assert.equal(r.item.reopenCount, 1);
  assert.equal(r.event.data.withdrawnRealisedMinor, 25_000);
  const comp = A.applyCommand(upTo(6), { type: "compensate", reason: "wrong invoice", compensation: "credit note cn1" }, boss, NOW);
  assert.equal(comp.item.status, "COMPENSATED");
  assert.equal(code(() => A.applyCommand(open(), { type: "compensate", reason: "r", compensation: "c" }, boss, NOW)), "ILLEGAL_TRANSITION");
  const late = A.escalateIfOverdue(upTo(6), "2026-12-12T00:00:00.000Z");
  assert.equal(late!.item.escalationLevel, 1);
  assert.equal(late!.item.status, "EXECUTING", "escalation never changes the work state");
  assert.equal(A.escalateIfOverdue(late!.item, "2026-12-12T00:00:00.000Z"), null, "once per day");
  assert.equal(A.escalateIfOverdue(verified, "2026-12-30T00:00:00.000Z"), null);
});

test("nothing is auto-executed and the realised total counts only verified items", () => {
  assert.equal(open().autoExecute, false);
  assert.deepEqual(A.valueSummary([open(), upTo(8), upTo(steps.length)], "EGP"), { openEstimatedMinor: 60_000, awaitingVerificationCount: 1, verifiedRealisedMinor: 25_000, verifiedCount: 1 });
});

// ───── store: memory always, Postgres when PG_TEST_URL is set ─────
async function storeContract(store: S.ActionStore) {
  const first = await store.detect("org1", finding, { id: "a1", now: NOW });
  assert.equal(first.created, true);
  assert.deepEqual(await store.detect("org1", finding, { id: "a2", now: NOW }), { id: "a1", created: false, reopened: false }, "one item per finding");
  assert.equal((await store.detect("org2", finding, { id: "a3", now: NOW })).created, true, "tenants never collide");
  assert.equal(await store.get("org2", "a1"), null, "no cross-tenant read");
  await assert.rejects(store.run("org2", "a1", { type: "investigate" }, { ...maker, orgRef: "org2" }, NOW), /NOT_FOUND/);
  // concurrent writers on the same version: exactly one wins
  const race = await Promise.allSettled(Array.from({ length: 8 }, () => store.run("org1", "a1", { type: "investigate" }, maker, NOW, 1)));
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  for (const [who, cmd] of steps.slice(1)) await store.run("org1", "a1", cmd, who, NOW);
  const done = (await store.get("org1", "a1"))!;
  assert.equal(done.status, "VERIFIED");
  assert.equal(done.realisedMinor, 25_000);
  const events = await store.events("org1", "a1");
  assert.deepEqual(events.map((e) => e.seq), events.map((_, i) => i + 1));
  assert.equal(events.length, steps.length + 1);
  assert.equal(events[4].actorId, "boss");
  assert.equal((await store.detect("org1", finding, { id: "a4", now: "2026-12-07T11:00:00.000Z" })).reopened, false, "the same evidence does not reopen");
  assert.deepEqual(await store.detect("org1", { ...finding, evidence: [{ sourceType: "t", sourceId: "svc-new" }] }, { id: "a5", now: NOW }), { id: "a1", created: false, reopened: true }, "new evidence after verification reopens");
  assert.equal((await store.get("org1", "a1"))!.realisedMinor, null);
  assert.equal((await store.list("org1")).length, 1);
  // overdue work is escalated durably, once per day, per organisation
  await store.detect("org1", { ...finding, dedupeKey: "overdue" }, { id: "b1", now: NOW });
  for (const [who, cmd] of steps.slice(0, 5)) await store.run("org1", "b1", cmd, who, NOW);
  const later = "2026-12-12T00:00:00.000Z";
  assert.equal(await store.escalateOverdue("org2", later), 0);
  const parallel = await Promise.all([store.escalateOverdue("org1", later), store.escalateOverdue("org1", later)]);
  assert.equal(parallel[0] + parallel[1], 1);
  assert.equal((await store.get("org1", "b1"))!.escalationLevel, 1);
  assert.equal((await store.events("org1", "b1")).at(-1)!.type, "escalate");
}

test("memory store honours the contract", () => storeContract(new S.MemoryActionStore()));

const url = process.env.PG_TEST_URL;
function loadPg(): any { for (const r of ["kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "clinics-management"]) { try { return createRequire(join(process.env.PG_MODULE_ROOT ?? join(WORKSPACE, r), "x.js"))("pg"); } catch { /* next */ } } return null; }

test("real Postgres: same contract, row level security, append-only history and database invariants", { skip: !url ? "PG_TEST_URL not set" : false }, async () => {
  const pg = loadPg(); assert.ok(pg, "pg not found");
  const admin = new pg.Pool({ connectionString: url, max: 2 });
  await admin.query("drop table if exists fi_action_event, fi_action cascade");
  await admin.query(S.FI_ACTION_DDL); await admin.query(S.FI_ACTION_DDL);
  await admin.query(S.FI_ACTION_RLS()); await admin.query(S.FI_ACTION_RLS());
  await admin.query("drop role if exists fi_app").catch(() => undefined);
  await admin.query("do $$ begin create role fi_app login password 'fi_app_local'; exception when duplicate_object then null; end $$");
  await admin.query("grant select, insert, update on fi_action to fi_app; grant select, insert on fi_action_event to fi_app");
  const appUrl = new URL(url!); appUrl.username = "fi_app"; appUrl.password = "fi_app_local";
  const pool = new pg.Pool({ connectionString: appUrl.toString(), max: 8 });
  try {
    const t = async <T>(org: string, fn: (q: (text: string, params?: unknown[]) => Promise<any>) => Promise<T>): Promise<T> => {
      const c = await pool.connect();
      try { await c.query("begin"); await c.query("select set_config('app.org_id', $1, true)", [org]); const r = await fn((text, params) => c.query(text, params)); await c.query("commit"); return r; }
      catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
    };
    const store = new S.PgActionStore(t);
    await storeContract(store);
    assert.equal((await t("org2", (q) => q("select * from fi_action where org_id='org1'"))).rows.length, 0, "RLS hides other tenants even without a where clause");
    await assert.rejects(t("org2", (q) => q("insert into fi_action_event(org_id,action_id,seq,type,actor_id,at,data) values('org1','a1',99,'x','y',now(),'{}')")), /row-level security/);
    await assert.rejects(admin.query("update fi_action_event set actor_id='someone else'"), /append-only/);
    await assert.rejects(admin.query("delete from fi_action_event"), /append-only/);
    await assert.rejects(admin.query("update fi_action set realised_minor=1 where org_id='org1'"), /fi_action_realised_only_verified/);
    await assert.rejects(admin.query("update fi_action set approver_id='m', recommender_id='m' where org_id='org1'"), /fi_action_maker_checker/);
    // a failing event insert rolls the state change back with it
    await store.detect("org1", { ...finding, dedupeKey: "k2" }, { id: "a9", now: NOW });
    await admin.query("insert into fi_action_event(org_id,action_id,seq,type,actor_id,at,data) values('org1','a9',2,'squat','x',now(),'{}')");
    await assert.rejects(store.run("org1", "a9", { type: "investigate" }, maker, NOW));
    assert.equal((await store.get("org1", "a9"))!.status, "DETECTED");
  } finally { await pool.end(); await admin.end(); }
});
