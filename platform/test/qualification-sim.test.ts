// Injected-problem qualification (V4.3 §98 to §100) of the shared detector engine over twelve synthetic months, and the synthetic-business oracle.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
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

test('the problem types without an engine rule have reproducible labelled data whose oracle matches the injection', async () => {
  const { generateExtra } = await import('../qualification/sim/business-extra.mjs');
  for (const seed of [20261210, 1, 777]) {
    const g = generateExtra(seed);
    assert.deepEqual(g.oracle, g.truth);
    assert.deepEqual(g.truth, generateExtra(seed).truth);
    assert.ok(g.controls.every((c: string) => !g.oracle.includes(c)));
  }
});

test('the coverage map names every injected problem type and cites only workspace files that exist', async () => {
  const { WORKFLOWS, NEGATIVES, PROBLEMS } = await import('../qualification/coverage.mjs');
  assert.equal(PROBLEMS.length, 21);
  assert.equal(NEGATIVES.length, 25);
  for (const f of [...WORKFLOWS, ...NEGATIVES].flatMap((r: any[]) => r[2] as string[])) if (f.startsWith('ws:')) assert.ok(existsSync(new URL(`../../${f.slice(3)}`, import.meta.url)), f);
});
