// V5 Quality and Compliance (Part 16): a CAPA is closed only by an effective, independently reviewed outcome; confidential by default.
import test from "node:test";
import assert from "node:assert/strict";
import * as Q from "../engines/quality-capa.ts";

function run(c: Q.Capa, events: Q.CapaEvent[]): Q.Capa { let cur = c; for (const e of events) { const r = Q.step(cur, e); assert.ok(r.ok, `${e.type} failed: ${JSON.stringify(r)}`); cur = (r as { ok: true; capa: Q.Capa }).capa; } return cur; }
const plan: Q.CapaAction[] = [{ id: "a1", ownerId: "u-act", done: false, dueOn: "2026-12-20" }, { id: "a2", ownerId: "u-act2", done: false, dueOn: "2026-12-25" }];
const upToWork = (): Q.Capa => run(Q.newCapa("c1", "u-owner", "HIGH"), [{ type: "START_INVESTIGATION" }, { type: "RECORD_ROOT_CAUSE", rootCause: "analyzer calibration skipped" }, { type: "PLAN_ACTIONS", actions: plan }, { type: "APPROVE_PLAN", approverId: "u-qm" }, { type: "START_WORK" }]);

test("the full lifecycle: closes only after every action is done and an independent effective review", () => {
  let c = upToWork();
  c = run(c, [{ type: "COMPLETE_ACTION", actionId: "a1" }]);
  assert.equal(c.state, "IN_PROGRESS");
  assert.equal((Q.step(c, { type: "CLOSE" }) as { ok: false; code: string }).code, "BAD_STATE");
  c = run(c, [{ type: "COMPLETE_ACTION", actionId: "a2" }]);
  assert.equal(c.state, "EFFECTIVENESS_REVIEW");
  assert.equal((Q.step(c, { type: "CLOSE" }) as { ok: false; code: string }).code, "NO_REVIEW", "creating and finishing tasks is not a resolution");
  c = run(c, [{ type: "REVIEW_EFFECTIVENESS", reviewerId: "u-qm", outcome: "EFFECTIVE" }, { type: "CLOSE" }]);
  assert.equal(c.state, "CLOSED");
});

test("an ineffective review reopens the plan and counts the reopening", () => {
  let c = upToWork();
  c = run(c, [{ type: "COMPLETE_ACTION", actionId: "a1" }, { type: "COMPLETE_ACTION", actionId: "a2" }, { type: "REVIEW_EFFECTIVENESS", reviewerId: "u-qm", outcome: "INEFFECTIVE" }]);
  assert.equal(c.state, "ACTION_PLANNED");
  assert.equal(c.reopenCount, 1);
  assert.equal(c.approvedBy, undefined);
});

test("separation of duties: the owner cannot approve the plan; an action owner cannot review effectiveness", () => {
  const planned = run(Q.newCapa("c2", "u-owner", "LOW"), [{ type: "START_INVESTIGATION" }, { type: "RECORD_ROOT_CAUSE", rootCause: "x" }, { type: "PLAN_ACTIONS", actions: plan }]);
  assert.equal((Q.step(planned, { type: "APPROVE_PLAN", approverId: "u-owner" }) as { ok: false; code: string }).code, "APPROVER_IS_OWNER");
  let c = upToWork();
  c = run(c, [{ type: "COMPLETE_ACTION", actionId: "a1" }, { type: "COMPLETE_ACTION", actionId: "a2" }]);
  assert.equal((Q.step(c, { type: "REVIEW_EFFECTIVENESS", reviewerId: "u-act", outcome: "EFFECTIVE" }) as { ok: false; code: string }).code, "REVIEWER_IS_ACTION_OWNER");
});

test("steps cannot be skipped and inputs are checked", () => {
  const c = Q.newCapa("c3", "o", "LOW");
  assert.equal((Q.step(c, { type: "RECORD_ROOT_CAUSE", rootCause: "x" }) as { ok: false; code: string }).code, "BAD_STATE");
  const inv = run(c, [{ type: "START_INVESTIGATION" }]);
  assert.equal((Q.step(inv, { type: "RECORD_ROOT_CAUSE", rootCause: "  " }) as { ok: false; code: string }).code, "NO_ROOT_CAUSE");
  const rc = run(inv, [{ type: "RECORD_ROOT_CAUSE", rootCause: "y" }]);
  assert.equal((Q.step(rc, { type: "PLAN_ACTIONS", actions: [] }) as { ok: false; code: string }).code, "NO_ACTIONS");
  const w = upToWork();
  assert.equal((Q.step(w, { type: "COMPLETE_ACTION", actionId: "zz" }) as { ok: false; code: string }).code, "UNKNOWN_ACTION");
});

test("confidentiality: only the same organisation's quality role, owner and action owners can see an incident", () => {
  const c = upToWork();
  const a = (over: object) => ({ id: "x", orgRef: "o1", capaOrgRef: "o1", hasQualityRole: false, ...over });
  assert.equal(Q.canViewCapa(c, a({ hasQualityRole: true })), true);
  assert.equal(Q.canViewCapa(c, a({ id: "u-owner" })), true);
  assert.equal(Q.canViewCapa(c, a({ id: "u-act" })), true);
  assert.equal(Q.canViewCapa(c, a({})), false, "an unrelated colleague");
  assert.equal(Q.canViewCapa(c, a({ orgRef: "o2", hasQualityRole: true })), false, "another organisation");
});

test("overdue actions are reported until the CAPA is closed", () => {
  const c = upToWork();
  assert.deepEqual(Q.overdue(c, "2026-12-21").map((x) => x.id), ["a1"]);
  assert.deepEqual(Q.overdue(c, "2026-12-01"), []);
});
