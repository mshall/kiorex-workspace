// Injected-problem qualification (V4.3 §98 to §100) of the shared detector engine over twelve synthetic months, and the synthetic-business oracle.
import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain JavaScript harness
import { run, month } from "../qualification/sim/longitudinal.mjs";
// @ts-expect-error plain JavaScript harness
import { BUSINESSES, generate } from "../qualification/sim/business.mjs";

test("longitudinal simulation: every injected problem found once, with the expected amount, and no finding on normal or boundary rows", () => {
  const r = run();
  assert.deepEqual(r.notChecked, []);
  for (const [rule, s] of Object.entries(r.rules) as Array<[string, Record<string, number>]>) {
    assert.equal(s.truePositive, s.injected, `${rule}: missed`);
    assert.equal(s.detected, s.injected, `${rule}: false positive`);
    assert.equal(s.wrongAmount, 0, `${rule}: amount`);
    assert.equal(s.missingExplanation, 0, `${rule}: explanation`);
  }
});

test("simulation is reproducible from the seed", () => {
  assert.deepEqual(month("2026-03", 7), month("2026-03", 7));
});

test("synthetic businesses: the independent oracle agrees with what was injected", () => {
  for (const name of Object.keys(BUSINESSES)) {
    const g = generate(name, 20261209);
    assert.deepEqual([...g.oracle].sort(), g.truth, name);
  }
});
