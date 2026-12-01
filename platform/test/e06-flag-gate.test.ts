// E06 shared flag gate (platform/engines/flag-gate.ts): invariants the products rely on (Phase 0 estimate-engine test pass).
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, evaluateEntitlement, isEnabled, SafetyControlNotAFlagError, type FlagDefinition, type FlagSnapshot, type SnapshotFlag } from "../engines/flag-gate.ts";

const defs: FlagDefinition[] = [
  { key: "a.module", dependsOn: [], launchLocked: false },
  { key: "a.child", dependsOn: ["a.module"], launchLocked: false },
  { key: "a.locked", dependsOn: ["a.module"], launchLocked: true },
];
const snap = (flags: SnapshotFlag[]): FlagSnapshot => ({ product: "p", version: 1, generatedAt: "2026-12-01T00:00:00Z", flags });

test("any OFF at global, market or org wins; other markets and orgs are unaffected", () => {
  const s = snap([{ key: "a.module", values: { markets: { EG: "OFF" }, orgs: { o1: "OFF" } } }]);
  assert.deepEqual(evaluate(s, defs, "a.module", { market: "EG" }), { key: "a.module", enabled: false, scope: "market" });
  assert.equal(evaluate(s, defs, "a.module", { orgId: "o1" }).scope, "org");
  assert.equal(isEnabled(s, defs, "a.module", { market: "SA", orgId: "o2" }), true);
  assert.equal(evaluate(snap([{ key: "a.module", values: { global: "OFF" } }]), defs, "a.module").scope, "global");
});

test("market codes are compared case-insensitively on both sides (a missed OFF would fail open)", () => {
  assert.equal(isEnabled(snap([{ key: "a.module", values: { markets: { EG: "OFF" } } }]), defs, "a.module", { market: "eg" }), false);
  assert.equal(isEnabled(snap([{ key: "a.module", values: { markets: { eg: "OFF" } } }]), defs, "a.module", { market: "EG" }), false);
});

test("a parent that is OFF switches every dependent OFF with scope 'dependency'", () => {
  const s = snap([{ key: "a.module", values: { global: "OFF" } }]);
  assert.equal(evaluate(s, defs, "a.child").scope, "dependency");
  assert.equal(evaluate(s, defs, "a.locked").scope, "dependency");
});

test("a launch-locked flag is OFF until gate evidence, with or without a snapshot row; expiry never re-locks it", () => {
  assert.equal(isEnabled(null, defs, "a.locked"), false);
  assert.equal(isEnabled(snap([{ key: "a.locked", launchLocked: true, gateSatisfied: false }]), defs, "a.locked"), false);
  assert.equal(isEnabled(snap([{ key: "a.locked", launchLocked: true, gateSatisfied: true }]), defs, "a.locked"), true);
  assert.equal(isEnabled(null, defs, "a.child"), true, "no snapshot: ON by code default");
});

test("an OFF override stops applying exactly at its expiry instant", () => {
  const at = Date.parse("2026-12-01T12:00:00Z");
  const s = snap([{ key: "a.module", values: { global: "OFF" }, expiresAt: "2026-12-01T12:00:00Z" }]);
  assert.equal(isEnabled(s, defs, "a.module", {}, { now: () => at - 1 }), false);
  assert.equal(isEnabled(s, defs, "a.module", {}, { now: () => at }), true, "contract treats expiresAt <= now as expired");
  assert.equal(isEnabled(s, defs, "a.module", {}, { now: () => at + 1 }), true);
});

test("safety controls can never be evaluated as flags; unknown keys throw instead of defaulting ON", () => {
  assert.throws(() => evaluate(null, defs, "safety.kill_switch"), SafetyControlNotAFlagError);
  assert.throws(() => evaluate(null, defs, "a.custom", {}, { safetyKeys: ["a.custom"] }), SafetyControlNotAFlagError);
  assert.throws(() => evaluate(null, defs, "a.unknown"), /Unknown flag key/);
});

test("a dependency cycle fails closed instead of overflowing the stack", () => {
  const cyc: FlagDefinition[] = [{ key: "x", dependsOn: ["y"], launchLocked: false }, { key: "y", dependsOn: ["x"], launchLocked: false }];
  assert.equal(isEnabled(null, cyc, "x"), false);
});

test("entitlement keys use the same layers, default ON, and reject flag and safety keys", () => {
  const s = snap([{ key: "e.k", values: { orgs: { o1: "OFF" } } }]);
  assert.equal(evaluateEntitlement(s, ["e.k"], "e.k", { orgId: "o1" }).enabled, false);
  assert.equal(evaluateEntitlement(s, ["e.k"], "e.k", { orgId: "o2" }).enabled, true);
  assert.throws(() => evaluateEntitlement(s, ["e.k"], "a.module"), /not an entitlement key/);
  assert.throws(() => evaluateEntitlement(s, ["e.k"], "safety.x"));
});
