// Engines extracted from Pharmacy P0 work (ADR-100): audit chain + seal/verify, async inbox runner, request stats + SLO report, maker-checker, policy parity.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GENESIS, MemoryAuditStore, canonicalRow, chainOver, sealAudit, verifyAudit, type ChainRow } from "../engines/audit-chain.ts";
import { InboxRunner, MemoryInboxRunnerStore } from "../engines/inbox-runner.ts";
import { defaultRetry } from "../engines/event-inbox.ts";
import { ApiStats, availabilityReport, pct } from "../engines/request-stats.ts";
import { decideMakerChecker } from "../engines/maker-checker.ts";
import { ConfigError, ConfigRunner, type StoredEntry } from "../engines/config-store.ts";
import { parityMismatches, policiesFromRoles, decide } from "../engines/policy.ts";

const row = (n: number, over: Partial<ChainRow> = {}): ChainRow => ({ id: `id${n}`, orgId: "o1", actorId: "u1", action: "sale.void", entityType: "Sale", entityId: `s${n}`, meta: { b: 2, a: { y: 1, x: [1, 2] } }, at: new Date(1_700_000_000_000 + n * 1000), ...over });
const rows = [1, 2, 3, 4].map((n) => row(n));

test("audit chain: deterministic, order-independent keys, any field change, removal, insertion, reorder all change the hash", () => {
  const base = chainOver(GENESIS, rows).hash;
  assert.equal(chainOver(GENESIS, rows.map((r) => ({ ...r, meta: { a: { x: [1, 2], y: 1 }, b: 2 } }))).hash, base);
  for (const f of [{ id: "x" }, { orgId: "o2" }, { actorId: null }, { action: "z" }, { meta: null }, { at: new Date(1_700_000_009_000) }] as Array<Partial<ChainRow>>)
    assert.notEqual(chainOver(GENESIS, rows.map((r, i) => (i === 2 ? { ...r, ...f } : r))).hash, base);
  assert.notEqual(chainOver(GENESIS, [rows[0]!, rows[2]!, rows[3]!]).hash, base);
  assert.notEqual(chainOver(GENESIS, [...rows, row(5)]).hash, base);
  assert.notEqual(chainOver(GENESIS, [rows[1]!, rows[0]!, rows[2]!, rows[3]!]).hash, base);
  assert.equal(canonicalRow(row(1)), '["id1","o1","u1","sale.void","Sale","s1",{"a":{"x":[1,2],"y":1},"b":2},"2023-11-14T22:13:21.000Z"]');
  const a = chainOver(GENESIS, rows.slice(0, 2)); assert.equal(chainOver(a.hash, rows.slice(2)).hash, base);
});
test("audit seal/verify over a store port: seals in segments, detects edit, delete, insert-in-range and checkpoint tampering, reports unsealed rows", async () => {
  const s = new MemoryAuditStore(); s.log = [...rows]; const t = (n: number) => () => new Date(1_700_000_000_000 + n * 1000);
  assert.deepEqual(await sealAudit(s, "o1", { marginMs: 0, now: () => new Date(0) }), { sealed: false, reason: "NOTHING_TO_SEAL", seq: 0 });
  const a = await sealAudit(s, "o1", { marginMs: 1000, now: t(3) }); assert.ok(a.sealed && a.rows === 2 && a.seq === 1);
  s.log.push(row(5)); const b = await sealAudit(s, "o1", { marginMs: 0, now: t(10) }); assert.ok(b.sealed && b.rows === 3 && b.seq === 2);
  s.log.push(row(6));
  const ok = await verifyAudit(s, "o1"); assert.equal(ok.ok, true); assert.equal(ok.sealedRows, 5); assert.equal(ok.unsealedRows, 1);
  const edit = new MemoryAuditStore(); edit.log = rows.map((r, i) => (i === 1 ? { ...r, action: "tampered" } : r)); edit.cps = s.cps.slice(0, 1).map((c) => ({ ...c }));
  assert.deepEqual((await verifyAudit(edit, "o1")).failures, [{ seq: 1, reason: "HASH_MISMATCH" }]);
  const del = new MemoryAuditStore(); del.log = s.log.filter((r) => r.id !== "id2"); del.cps = s.cps.map((c) => ({ ...c }));
  assert.ok((await verifyAudit(del, "o1")).failures.some((f) => f.reason === "ROW_COUNT_MISMATCH"));
  const cp = new MemoryAuditStore(); cp.log = [...s.log]; cp.cps = s.cps.map((c) => ({ ...c })); cp.cps[1]!.prevChainHash = "f".repeat(64);
  assert.ok((await verifyAudit(cp, "o1")).failures.some((f) => f.reason === "CHECKPOINT_CHAIN_BROKEN"));
  const gap = new MemoryAuditStore(); gap.log = [...s.log]; gap.cps = [{ ...s.cps[1]! }];
  assert.ok((await verifyAudit(gap, "o1")).failures.some((f) => f.reason === "SEQ_GAP"));
  await assert.rejects(sealAudit(s, "o1", { marginMs: -1 }), RangeError);
});
test("audit seal: a concurrent seal that took the seq makes the engine recompute from the new tip, and gives up as CONFLICT after the attempts", async () => {
  const s = new MemoryAuditStore(); s.log = [...rows]; let first = true; const orig = s.insertCheckpoint.bind(s);
  s.insertCheckpoint = async (o, cp) => { if (first) { first = false; await orig(o, { ...cp, rowCount: 1, upToId: "id1", upToAt: rows[0]!.at, chainHash: chainOver(GENESIS, [rows[0]!]).hash }); return "CONFLICT"; } return orig(o, cp); };
  const r = await sealAudit(s, "o1", { marginMs: 0, now: () => new Date(2_000_000_000_000) }); assert.ok(r.sealed && r.seq === 2 && r.rows === 3);
  assert.equal((await verifyAudit(s, "o1")).ok, true);
  const always = new MemoryAuditStore(); always.log = [...rows]; always.insertCheckpoint = async () => "CONFLICT";
  assert.equal((await sealAudit(always, "o1", { marginMs: 0, now: () => new Date(2_000_000_000_000) })).sealed, false);
});

const mkRunner = (max = 3) => { let t = Date.now(); const store = new MemoryInboxRunnerStore(); const runner = new InboxRunner(store, { retry: { ...defaultRetry(() => 0.5), maxAttempts: max }, now: () => new Date(t) }); return { runner, store, advance: (ms: number) => { t += ms; } }; };
const ev = (eventId: string, orgId = "o1") => ({ orgId, consumer: "c", eventId, eventType: "X", payload: { n: 1 } });
test("inbox runner.run: apply once, duplicate re-run reports DUPLICATE, failures back off then dead-letter, passThrough leaves no trace", async () => {
  const { runner, store, advance } = mkRunner(3);
  assert.equal((await runner.run(ev("a"), async () => 7)).outcome, "APPLIED");
  assert.equal((await runner.run(ev("a"), async () => 7)).outcome, "DUPLICATE_IGNORED");
  assert.equal((await runner.run(ev("a", "o2"), async () => 7)).outcome, "DUPLICATE_IGNORED", "an event id never crosses organisations");
  const boom = async () => { throw new Error("boom"); };
  assert.equal((await runner.run(ev("f"), boom)).outcome, "RETRY_SCHEDULED");
  assert.equal((await runner.run(ev("f"), boom)).outcome, "NOT_DUE");
  advance(120_000); assert.equal((await runner.run(ev("f"), boom)).outcome, "RETRY_SCHEDULED");
  advance(120_000); assert.equal((await runner.run(ev("f"), boom)).outcome, "DEAD_LETTERED");
  assert.equal((await runner.run(ev("f"), async () => 1)).outcome, "DEAD_LETTERED", "only a replay revives a dead event");
  await assert.rejects(runner.run(ev("p"), async () => { throw new Error("422"); }, { passThrough: () => true }), /422/);
  assert.equal(await store.find("o1", "c", "p"), null);
});
test("inbox runner.deliver: handler and claim are atomic; duplicates apply once; failure rolls back; duplicate error maps to DUPLICATE_IGNORED", async () => {
  const { runner, store } = mkRunner(2); let effects = 0;
  assert.equal(await runner.deliver(ev("d"), async () => { effects++; }), "APPLIED");
  assert.equal(await runner.deliver(ev("d"), async () => { effects++; }), "DUPLICATE_IGNORED");
  assert.equal(effects, 1);
  assert.equal(await runner.deliver(ev("e"), async () => { throw new Error("x"); }), "RETRY_SCHEDULED");
  assert.equal((await store.find("o1", "c", "e"))?.state, "FAILED");
  store.isDuplicateError = (e) => (e as { code?: string }).code === "P2002";
  assert.equal(await runner.deliver(ev("g"), async () => { throw Object.assign(new Error("dup"), { code: "P2002" }); }), "DUPLICATE_IGNORED");
});
test("inbox runner.replayAndApply: only DEAD rows of the same org are reset and re-applied through the registered consumer", async () => {
  const { runner, store } = mkRunner(1); let ok = false; const seen: unknown[] = [];
  runner.register("c", async (_o, payload) => { seen.push(payload); if (!ok) throw new Error("still down"); });
  assert.equal((await runner.run(ev("x"), async () => { throw new Error("down"); })).outcome, "DEAD_LETTERED");
  assert.equal((await runner.replayAndApply("o2", "c", ["x"])).reset, 0, "another org cannot replay");
  assert.deepEqual((await runner.replayAndApply("o1", "c", ["x"])).results, [{ eventId: "x", outcome: "DEAD_LETTERED" }]);
  ok = true; store.rows.set("c\u0000x", { ...(await store.find("o1", "c", "x"))!, state: "DEAD" });
  assert.deepEqual((await runner.replayAndApply("o1", "c", ["x"])).results, [{ eventId: "x", outcome: "APPLIED" }]);
  assert.deepEqual((await runner.replayAndApply("o1", "nobody", ["x"])).results, [{ eventId: "x", outcome: "NO_CONSUMER" }]);
});

test("request stats: route classes, 5xx vs 4xx, percentiles, expiry; availability report pages on a fast burn", () => {
  assert.equal(ApiStats.routeClass("get", "/api/v1/pos/sales/cmx2fo1bp0011ygs3il3t0dg1/receipt?x=1"), "GET /pos/sales/:id/receipt");
  const s = new ApiStats(); const now = Date.now();
  for (let i = 0; i < 98; i++) s.record("POST", "/api/v1/orders", 201, 10 + i, now);
  s.record("POST", "/api/v1/orders", 422, 5, now); s.record("POST", "/api/v1/orders", 500, 900, now);
  const r = s.summary((k) => k === "POST /orders", 60, now);
  assert.deepEqual([r.requests, r.serverErrors, r.clientErrors, r.successRate], [100, 1, 1, 0.99]);
  assert.equal(s.summary(() => true, 60, now + 2 * 3_600_000).requests, 0);
  assert.equal(pct([], 90), null);
  const e = new ApiStats(); for (let i = 0; i < 200; i++) e.record("GET", "/api/v1/o", i % 10 === 0 ? 503 : 200, 20, now - 120_000);
  const rep = availabilityReport(e, { name: "x", target: 0.999 }, now); assert.equal(rep.alert.severity, "PAGE"); assert.equal(rep.alert.burn.h1, 100);
});
test("maker-checker: state, role and maker checks in that order", () => {
  const item = { state: "DRAFT", makerId: "a" };
  assert.deepEqual(decideMakerChecker(item, { id: "b", qualified: true }, "DRAFT"), { ok: true });
  assert.deepEqual(decideMakerChecker({ ...item, state: "APPROVED" }, { id: "a", qualified: false }, "DRAFT"), { ok: false, code: "NOT_PENDING" });
  assert.deepEqual(decideMakerChecker(item, { id: "a", qualified: false }, "DRAFT"), { ok: false, code: "CHECKER_LACKS_ROLE" });
  assert.deepEqual(decideMakerChecker(item, { id: "a", qualified: true }, "DRAFT"), { ok: false, code: "MAKER_CANNOT_CHECK" });
});
test("policy parity helper: a faithful role table has no mismatches; an engine that disagrees is reported", () => {
  const roles = { OWNER: new Set(["a", "b"]), CASHIER: new Set(["a"]) };
  assert.deepEqual(parityMismatches(roles, ["a", "b"]), []);
  const wrong = policiesFromRoles({ OWNER: ["a", "b"], CASHIER: ["a", "b"] });
  assert.ok(parityMismatches(roles, ["a", "b"], wrong).some((m) => m.startsWith("CASHIER b")));
  assert.equal(decide(policiesFromRoles(roles), { id: "x", tenantId: "t1", roles: ["OWNER"], attrs: {} }, "a", { type: "t", tenantId: "t2" }).allowed, false);
});

test("request stats: latencyCounts is the sampled share of requests at or under a threshold, within the window", () => {
  const s = new ApiStats(); const now = Date.now();
  for (const ms of [10, 20, 30, 400, 900]) s.record("GET", "/api/v1/a", 200, ms, now);
  s.record("GET", "/api/v1/b", 200, 5000, now);
  assert.deepEqual(s.latencyCounts((k) => k === "GET /a", 500, 60, now), { good: 4, total: 5 });
  assert.deepEqual(s.latencyCounts(() => true, 500, 60, now), { good: 4, total: 6 });
  assert.deepEqual(s.latencyCounts(() => true, 500, 60, now + 2 * 3_600_000), { good: 0, total: 0 });
});
class Rejection extends Error { status = 422; }
test("inbox runner: a permanent business rejection is rethrown and records nothing (deliver and run); onPermanent dead dead-letters at once; onDead hook fires", async () => {
  const dead: string[] = []; let t = Date.now(); const store = new MemoryInboxRunnerStore();
  const runner = new InboxRunner(store, { retry: { ...defaultRetry(() => 0.5), maxAttempts: 5 }, now: () => new Date(t), permanent: (e) => e instanceof Rejection, onDead: async (e, i) => { dead.push(`${e.eventId}:${i.permanent}`); } });
  const bad = async () => { throw new Rejection("422"); };
  await assert.rejects(runner.deliver(ev("p1"), bad), /422/); assert.equal(await store.find("o1", "c", "p1"), null);
  await assert.rejects(runner.run(ev("p2"), bad), /422/); assert.equal(await store.find("o1", "c", "p2"), null);
  assert.equal(await runner.deliver(ev("p3"), bad, { onPermanent: "dead" }), "DEAD_LETTERED"); assert.equal((await store.find("o1", "c", "p3"))?.state, "DEAD");
  assert.deepEqual(dead, ["p3:true"]);
  const d = await runner.deliverDetailed(ev("ok"), async () => "res"); assert.deepEqual([d.outcome, d.result, d.attempts], ["APPLIED", "res", 1]);
  const f = await runner.deliverDetailed(ev("tr"), async () => { throw new Error("db down"); }); assert.equal(f.outcome, "RETRY_SCHEDULED"); assert.ok(f.nextAttemptAt);
  // replay: a transient row fails permanently on replay -> dead at once
  store.rows.set("c\u0000r", { orgId: "o1", consumer: "c", eventId: "r", eventType: "X", state: "DEAD", attempts: 5, nextAttemptAt: new Date(), lastError: "x", payload: {} });
  runner.register("c", async () => { throw new Rejection("gone"); });
  assert.deepEqual((await runner.replayAndApply("o1", "c", ["r"])).results, [{ eventId: "r", outcome: "DEAD_LETTERED" }]); assert.ok(dead.includes("r:true"));
});
test("config runner: registered keys only, validation, lock check, scope check, audit hook, unset", async () => {
  const keys = [{ key: "a.n", type: "number" as const, default: 5, min: 1, max: 10, note: "" }, { key: "a.s", type: "string" as const, default: "", maxLength: 3, note: "" }, { key: "a.lock", type: "boolean" as const, default: true, locked: true, note: "" }];
  const rows: Array<StoredEntry & { id: string }> = []; const log: string[] = [];
  const store = { entries: async (o: string, k?: string) => rows.filter((r) => r.orgId === o && (!k || r.key === k)), upsert: async (e: StoredEntry & { actorId: string }) => { const i = rows.findIndex((r) => r.orgId === e.orgId && r.key === e.key && r.level === e.level && r.scope === e.scope); const row = { ...e, id: `id${rows.length}` }; if (i >= 0) rows[i] = row; else rows.push(row); return { id: row.id, lock: e.lock }; }, remove: async (o: string, k: string, l: string, sc: string) => { const n = rows.length; const keep = rows.filter((r) => !(r.orgId === o && r.key === k && r.level === l && r.scope === sc)); rows.length = 0; rows.push(...keep); return n - keep.length; }, scopeExists: async (_o: string, _l: string, scope: string) => scope !== "ghost" };
  const cfg = new ConfigRunner(store, keys, async (r) => { log.push(r.action); }); const u = { orgId: "o1", userId: "u1" };
  const kind = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return (e as ConfigError).kind; } };
  assert.equal((await cfg.resolve("o1", "a.n", {})).value, 5);
  assert.equal(await kind(cfg.resolve("o1", "nope", {})), "UNKNOWN_KEY");
  assert.equal(await kind(cfg.set(u, { key: "a.n", level: "org", value: 99 })), "INVALID_VALUE");
  assert.equal(await kind(cfg.set(u, { key: "a.s", level: "org", value: "toolong" })), "INVALID_VALUE");
  assert.equal(await kind(cfg.set(u, { key: "a.n", level: "branch", value: 3 })), "BRANCH_REQUIRED");
  assert.equal(await kind(cfg.set(u, { key: "a.n", level: "branch", branchId: "ghost", value: 3 })), "SCOPE_NOT_FOUND");
  assert.equal(await kind(cfg.set(u, { key: "a.lock", level: "org", value: false })), "LOCKED");
  await cfg.set(u, { key: "a.n", level: "org", value: 7 }); await cfg.set(u, { key: "a.n", level: "branch", branchId: "b1", value: 2 });
  assert.equal((await cfg.resolve("o1", "a.n", { branchId: "b1" })).value, 2); assert.equal((await cfg.resolve("o1", "a.n", {})).value, 7);
  assert.equal((await cfg.resolve("o2", "a.n", {})).value, 5, "another org sees only the default");
  assert.deepEqual(await cfg.unset(u, "a.n", "branch", "b1"), { removed: 1 }); assert.deepEqual(await cfg.unset(u, "a.n", "branch", "b1"), { removed: 0 });
  assert.deepEqual(log, ["config.set", "config.set", "config.unset"]);
});

import * as fg from "../engines/flag-gate.ts";
test("flag gate: layers, dependency, launch lock, expiry, missing snapshot defaults, safety controls, unknown keys, entitlement keys", () => {
  const defs = [{ key: "m", dependsOn: [], launchLocked: false }, { key: "child", dependsOn: ["m"], launchLocked: false }, { key: "locked", dependsOn: [], launchLocked: true }];
  const snap = (flags: fg.SnapshotFlag[]): fg.FlagSnapshot => ({ product: "p", version: 1, generatedAt: "x", flags });
  assert.deepEqual(fg.evaluate(null, defs, "child"), { key: "child", enabled: true });
  assert.deepEqual(fg.evaluate(null, defs, "locked"), { key: "locked", enabled: false, scope: "launch-locked" });
  assert.equal(fg.evaluate(snap([{ key: "locked", gateSatisfied: true }]), defs, "locked").enabled, true);
  assert.equal(fg.evaluate(snap([{ key: "m", values: { global: "OFF" } }]), defs, "m").scope, "global");
  assert.equal(fg.evaluate(snap([{ key: "m", values: { global: "OFF" } }]), defs, "child").scope, "dependency");
  assert.equal(fg.evaluate(snap([{ key: "m", values: { markets: { EG: "OFF" } } }]), defs, "m", { market: "EG" }).scope, "market");
  assert.equal(fg.evaluate(snap([{ key: "m", values: { markets: { EG: "OFF" } } }]), defs, "m", { market: "SA" }).enabled, true);
  assert.equal(fg.evaluate(snap([{ key: "m", values: { orgs: { o1: "OFF" } } }]), defs, "m", { orgId: "o1" }).scope, "org");
  assert.equal(fg.evaluate(snap([{ key: "m", values: { orgs: { o1: "OFF" } } }]), defs, "m", { orgId: "o2" }).enabled, true);
  assert.equal(fg.evaluate(snap([{ key: "m", values: { global: "OFF" }, expiresAt: "2000-01-01T00:00:00Z" }]), defs, "m").enabled, true, "expired override");
  assert.equal(fg.evaluate(snap([{ key: "m", values: { global: "OFF" }, expiresAt: "2000-01-01T00:00:00Z" }]), defs, "m", {}, { now: () => 0 }).enabled, false);
  assert.throws(() => fg.evaluate(null, defs, "safety.x"), fg.SafetyControlNotAFlagError);
  assert.throws(() => fg.evaluate(null, defs, "m", {}, { safetyKeys: ["m"] }), fg.SafetyControlNotAFlagError);
  assert.throws(() => fg.evaluate(null, defs, "nope"), /Unknown flag key/);
  assert.equal(fg.evaluateEntitlement(snap([{ key: "e", values: { global: "OFF" } }]), ["e"], "e").scope, "global");
  assert.throws(() => fg.evaluateEntitlement(null, ["e"], "x"));
  assert.equal(fg.isEnabled(null, defs, "m"), true);
});
