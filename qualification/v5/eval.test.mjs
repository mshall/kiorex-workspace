import { test } from "node:test";
import assert from "node:assert/strict";
import { rng, confusion, metrics, preregister, verdict, split, checkAssignment } from "./eval.mjs";

const cases = (pos, neg) => [
  ...Array.from({ length: pos }, (_, i) => ({ id: `p${i}`, defect: true })),
  ...Array.from({ length: neg }, (_, i) => ({ id: `n${i}`, defect: false })),
];
const T = preregister({ minPrecision: 0.8, minRecall: 0.8, maxFalsePositiveRate: 0.1, minPositives: 10, minNegatives: 10 });

test("rng is deterministic per seed", () => {
  const a = rng(7), b = rng(7), c = rng(8);
  assert.equal(a(), b());
  assert.notEqual(rng(7)(), c());
});

test("confusion counts and metrics", () => {
  const c = cases(10, 10);
  const flagged = [...c.slice(0, 9).map((x) => x.id), "n0"]; // 9 true positives, 1 false positive
  const m = metrics(confusion(c, flagged));
  assert.deepEqual([m.tp, m.fp, m.fn, m.tn], [9, 1, 1, 9]);
  assert.equal(m.precision, 0.9);
  assert.equal(m.recall, 0.9);
  assert.equal(m.falsePositiveRate, 0.1);
});

test("duplicate ids and unknown predictions are rejected", () => {
  assert.throws(() => confusion([{ id: "a", defect: true }, { id: "a", defect: false }], []), /duplicate/);
  assert.throws(() => confusion(cases(1, 1), ["zzz"]), /unknown case/);
});

test("undefined ratios are null, not 0 or 1", () => {
  const m = metrics(confusion(cases(0, 5), []));
  assert.equal(m.recall, null);
  assert.equal(m.precision, null);
});

test("verdict: PASS, FAIL, and INCONCLUSIVE never counts as PASS", () => {
  const c = cases(20, 20);
  const perfect = metrics(confusion(c, c.filter((x) => x.defect).map((x) => x.id)));
  assert.equal(verdict(perfect, T), "PASS");
  const noisy = metrics(confusion(c, c.map((x) => x.id))); // flags everything
  assert.equal(verdict(noisy, T), "FAIL");
  const tiny = metrics(confusion(cases(2, 2), ["p0", "p1"]));
  assert.equal(verdict(tiny, T), "INCONCLUSIVE_TOO_FEW_CASES");
  const noNeg = preregister({ ...T, minNegatives: 0 });
  assert.equal(verdict(metrics(confusion(cases(20, 0), [])), noNeg), "INCONCLUSIVE_UNDEFINED_RATIO");
});

test("thresholds are frozen and complete", () => {
  assert.throws(() => { T.minPrecision = 0; }, TypeError);
  assert.throws(() => preregister({ minPrecision: 0.9 }), /missing/);
});

test("split is deterministic, disjoint, stratified", () => {
  const c = cases(20, 40);
  const a = split(c, 11), b = split(c, 11);
  assert.deepEqual(a.held.map((x) => x.id), b.held.map((x) => x.id));
  const heldIds = new Set(a.held.map((x) => x.id));
  assert.ok(a.dev.every((x) => !heldIds.has(x.id)));
  assert.equal(a.dev.length + a.held.length, 60);
  assert.equal(a.held.filter((x) => x.defect).length, 10);
  assert.equal(a.held.filter((x) => !x.defect).length, 20);
});

test("assignment check: ineligible assignment is a violation, not a cost", () => {
  const tasks = [{ id: "t1" }, { id: "t2" }, { id: "t3" }];
  const res = [{ id: "nurseA" }, { id: "nurseB" }];
  const eligible = (t, r) => !(t === "t2" && r === "nurseA");
  const ok = checkAssignment([{ taskId: "t1", resourceId: "nurseA" }, { taskId: "t2", resourceId: "nurseB" }], tasks, res, eligible);
  assert.equal(ok.feasible, true);
  assert.deepEqual(ok.unassigned, ["t3"]);
  const bad = checkAssignment([{ taskId: "t2", resourceId: "nurseA" }], tasks, res, eligible);
  assert.equal(bad.feasible, false);
  assert.equal(bad.violations[0].kind, "ineligible_assignment");
  const dup = checkAssignment([{ taskId: "t1", resourceId: "nurseA" }, { taskId: "t1", resourceId: "nurseB" }], tasks, res, eligible);
  assert.ok(dup.violations.some((v) => v.kind === "duplicate_assignment"));
  const unk = checkAssignment([{ taskId: "x", resourceId: "nurseA" }, { taskId: "t1", resourceId: "ghost" }], tasks, res, eligible);
  assert.deepEqual(unk.violations.map((v) => v.kind), ["unknown_task", "unknown_resource"]);
});
