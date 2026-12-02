// Host contract for the provider layer: stores, secret references, adapter choice. Part 1 runs on a SQL fake; part 2 runs the SAME stores on a real Postgres when PG_TEST_URL is set
// (and `pg` can be resolved from a sibling product's node_modules): PG_TEST_URL=postgres://... node --test test/provider-host.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
import * as H from "../engines/provider-host.ts";
import { FixtureTransport } from "../engines/provider-fixture-transport.ts";
import { pacsFamily } from "../engines/provider-pacs.ts";
import { assertLive } from "../engines/provider-runtime.ts";

function fakeSql() {
  const audit: unknown[][] = []; const idem = new Map<string, { state: string; vendor_ref: string | null }>(); const receipts = new Set<string>(); const settings = new Map<string, any>();
  const q: H.Sql = async (text, p = []) => {
    const k4 = p.slice(0, 4).join("|");
    if (text.startsWith("insert into provider_audit")) { audit.push(p); return { rows: [], rowCount: 1 }; }
    if (text.startsWith("insert into provider_idempotency")) { if (idem.has(k4)) return { rows: [], rowCount: 0 }; idem.set(k4, { state: "IN_FLIGHT", vendor_ref: null }); return { rows: [], rowCount: 1 }; }
    if (text.startsWith("update provider_idempotency set state='IN_FLIGHT'")) { const r = idem.get(k4); if (r?.state === "FAILED") { r.state = "IN_FLIGHT"; return { rows: [], rowCount: 1 }; } return { rows: [], rowCount: 0 }; }
    if (text.startsWith("select state")) { const r = idem.get(k4); return { rows: r ? [r] : [], rowCount: r ? 1 : 0 }; }
    if (text.startsWith("update provider_idempotency set state=$5")) { idem.set(k4, { state: String(p[4]), vendor_ref: (p[5] as string | null) ?? null }); return { rows: [], rowCount: 1 }; }
    if (text.startsWith("insert into provider_webhook_receipt")) { const k = p.join("|"); if (receipts.has(k)) return { rows: [], rowCount: 0 }; receipts.add(k); return { rows: [], rowCount: 1 }; }
    if (text.startsWith("select mode, adapter, settings")) { const r = settings.get(`${p[0]}|${p[1]}`); return { rows: r ? [r] : [], rowCount: r ? 1 : 0 }; }
    if (text.startsWith("insert into provider_settings")) { settings.set(`${p[0]}|${p[1]}`, { mode: p[2], adapter: p[3], settings: JSON.parse(String(p[4])) }); return { rows: [], rowCount: 1 }; }
    throw new Error(`unexpected sql ${text}`);
  };
  const t: H.TenantSql = (_o, fn) => fn(q); return { t, audit, idem, receipts, settings };
}
const cfg = (c: Partial<H.ProviderConfig>) => async (): Promise<H.ProviderConfig | null> => ({ enabled: true, mode: "simulated", adapter: "", settings: {}, ...c });

test("OFF means ProviderFlagOff: no call, no audit row, no fallback", async () => {
  const m = fakeSql(); const h = new H.ProviderHost({ tenantSql: m.t, environment: "dev", resolveConfig: async () => null });
  await assert.rejects(h.call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "ACC1" })), (e: unknown) => e instanceof H.ProviderFlagOff);
  assert.equal(m.audit.length, 0); assert.equal(await h.enabled("pacs", "o1"), false);
});
test("simulated runs the fixture stamped SIMULATED and audits ids only; requireReal refuses it", async () => {
  const m = fakeSql(); const h = new H.ProviderHost({ tenantSql: m.t, environment: "dev", resolveConfig: cfg({}) });
  const r = await h.call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "ACC123" }));
  assert.equal(r.provenance, "SIMULATED"); assert.equal(m.audit.length, 1); assert.throws(() => H.requireReal(r)); assert.equal(H.requireReal, assertLive);
});
test("sandbox uses the named vendor adapter with secrets resolved from references; a missing adapter or secret is NOT_CONFIGURED, never a fallback", async () => {
  const m = fakeSql(); const ft = new FixtureTransport([{ method: "GET", url: "/studies", reply: { json: [{ "0020000D": { vr: "UI", Value: ["1.2.3"] }, "00080050": { vr: "SH", Value: ["ACC9"] } }] } }]);
  const base = { mode: "sandbox" as const, adapter: "dicomweb", settings: { baseUrl: "https://pacs.example.test/dicom-web", bearerToken: "env:PACS_TOKEN" } };
  const h = new H.ProviderHost({ tenantSql: m.t, environment: "staging", env: { PACS_TOKEN: "t0k" }, http: ft.transport, resolveConfig: cfg(base) });
  const r = await h.call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "ACC9" }));
  assert.equal(r.provenance, "SANDBOX"); assert.equal(ft.last().headers.Authorization ?? ft.last().headers.authorization, "Bearer t0k");
  const call = (o: Partial<H.HostOptions>, c = cfg(base)) => new H.ProviderHost({ tenantSql: m.t, environment: "staging", http: ft.transport, resolveConfig: c, ...o }).call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "A" }));
  await assert.rejects(call({ env: {} }), (e: unknown) => e instanceof H.ProviderNotConfigured);
  await assert.rejects(call({ env: { PACS_TOKEN: "x" } }, cfg({ ...base, adapter: "nope" })), (e: unknown) => e instanceof H.ProviderNotConfigured);
  await assert.rejects(new H.ProviderHost({ tenantSql: m.t, environment: "staging", env: { PACS_TOKEN: "x" }, resolveConfig: cfg(base) }).call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "A" })), /PROVIDER_NOT_CONFIGURED/);
});
test("engine guards still apply through the host: a fixture is never live, a sandbox adapter never runs in prod", async () => {
  const m = fakeSql();
  await assert.rejects(new H.ProviderHost({ tenantSql: m.t, environment: "prod", resolveConfig: cfg({ mode: "live", adapter: "dicomweb", settings: { baseUrl: "https://x.test" } }), http: new FixtureTransport([]).transport }).call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "A" })));
  await assert.rejects(new H.ProviderHost({ tenantSql: m.t, environment: "prod", resolveConfig: cfg({ mode: "sandbox", adapter: "dicomweb", settings: { baseUrl: "https://x.test" } }), http: new FixtureTransport([]).transport }).call(pacsFamily, { orgId: "o1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "A" })));
});
test("idempotency store: same key once; FAILED may be retried by exactly one caller; replay store: first sight only", async () => {
  const m = fakeSql(); const s = new H.PgProviderIdempotency(m.t); const k = { tenantId: "o1", family: "f", adapterId: "a", keyHash: "h" };
  assert.deepEqual(await s.begin(k), { isNew: true }); assert.deepEqual(await s.begin(k), { isNew: false, record: { state: "IN_FLIGHT" } });
  await s.finish(k, "FAILED"); assert.deepEqual(await s.begin(k), { isNew: true }); assert.equal((await s.begin(k) as any).isNew, false);
  await s.finish(k, "DONE", "ref1"); assert.deepEqual(await s.begin(k), { isNew: false, record: { state: "DONE", vendorRef: "ref1" } });
  const r = new H.PgProviderReplay(m.t); assert.equal(await r.firstSeen({ family: "f", adapterId: "a", eventHash: "e", tenantId: "o1" }), true); assert.equal(await r.firstSeen({ family: "f", adapterId: "a", eventHash: "e", tenantId: "o1" }), false);
  await assert.rejects(r.firstSeen({ family: "f", adapterId: "a", eventHash: "e" }));
});
test("settings store: no row = simulated, off = null; save validates; secrets only as references; chained resolvers", async () => {
  const m = fakeSql(); const on = async () => true; const store = H.pgConfigStore(m.t, on);
  assert.deepEqual(await store("o1", "pacs"), { enabled: true, mode: "simulated", adapter: "", settings: {} });
  assert.equal(await H.pgConfigStore(m.t, async () => false)("o1", "pacs"), null);
  await H.savePgSettings(m.t, "o1", "pacs", { mode: "sandbox", adapter: "dicomweb", settings: { baseUrl: "https://x", bearerToken: "env:PACS_T" } }, "u1", ["pacs"]);
  assert.equal((await store("o1", "pacs"))?.mode, "sandbox");
  await assert.rejects(H.savePgSettings(m.t, "o1", "pacs", { mode: "sandbox", adapter: "dicomweb", settings: { bearerToken: "plain-secret-value" } }, "u1", ["pacs"]), /references/);
  await assert.rejects(H.savePgSettings(m.t, "o1", "pacs", { mode: "live" }, "u1", ["pacs"]), /adapter is required/);
  assert.deepEqual(H.validateProviderDocument({ pacs: { mode: "simulated" } }, ["pacs"]), []); assert.equal(H.validateProviderDocument({ nope: {} }, ["pacs"]).length, 1);
  assert.deepEqual(H.validateProviderDocument({ pacs: { mode: "sandbox", adapter: "x", settings: { apiKey: "aws:sm/x" } } }, ["pacs"], { secretRef: /^(env|aws):/ }), []);
  const aws: H.SecretResolver = { resolve: (r) => (r.startsWith("aws:") ? "from-aws" : r) };
  assert.equal(await H.chainSecrets(new H.EnvSecrets({ AB: "1" }), aws).resolve("aws:sm/x"), "from-aws"); assert.equal(await H.chainSecrets(new H.EnvSecrets({ AB: "1" }), aws).resolve("env:AB"), "1");
  assert.ok(H.PROVIDER_STORE_DDL.includes("provider_audit") && H.PROVIDER_STORE_RLS().includes("tenant_isolation"));
});
test("makeFetchTransport maps a fetch-like call, refuses redirects and never calls a global", async () => {
  let seen: any; const t = H.makeFetchTransport(async (url, init) => { seen = { url, init }; return { status: 201, headers: new Map([["x-a", "b"]]), text: async () => "ok" }; });
  assert.deepEqual(await t({ method: "POST", url: "https://x.test/y", headers: { a: "1" }, body: "{}", timeoutMs: 1000 }), { status: 201, headers: { "x-a": "b" }, body: "ok" });
  assert.equal(seen.init.redirect, "error");
});

// ---- the same stores on a real Postgres (optional)
const url = process.env.PG_TEST_URL;
function loadPg(): any { for (const r of ["kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "clinics-management"]) { try { return createRequire(join(WORKSPACE, r, "x.js"))("pg"); } catch { /* next */ } } return null; }
test("real Postgres: DDL applies twice, tenant-scoped stores behave, concurrent callers get exactly one winner", { skip: !url ? "PG_TEST_URL not set" : false }, async () => {
  const pg = loadPg(); assert.ok(pg, "pg not found in a sibling product"); const pool = new pg.Pool({ connectionString: url, max: 8 });
  try {
    await pool.query("drop table if exists provider_audit, provider_idempotency, provider_webhook_receipt, provider_settings cascade");
    await pool.query(H.PROVIDER_STORE_DDL); await pool.query(H.PROVIDER_STORE_DDL);
    const t: H.TenantSql = async (org, fn) => { const c = await pool.connect(); try { await c.query("begin"); await c.query("select set_config('app.org_id', $1, true)", [org]); const r = await fn((text, params) => c.query(text, params)); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); } };
    const idem = new H.PgProviderIdempotency(t); const k = { tenantId: "o1", family: "f", adapterId: "a", keyHash: "h1" };
    const wins = (await Promise.all(Array.from({ length: 12 }, () => idem.begin(k)))).filter((r) => r.isNew).length; assert.equal(wins, 1, "exactly one concurrent first caller");
    assert.deepEqual(await idem.begin({ ...k, tenantId: "o2" }), { isNew: true }, "tenant B never collides with tenant A");
    await idem.finish(k, "FAILED"); const again = (await Promise.all(Array.from({ length: 12 }, () => idem.begin(k)))).filter((r) => r.isNew).length; assert.equal(again, 1, "exactly one takeover of a FAILED key");
    await idem.finish(k, "DONE", "v1"); assert.deepEqual(await idem.begin(k), { isNew: false, record: { state: "DONE", vendorRef: "v1" } });
    const rep = new H.PgProviderReplay(t); assert.equal((await Promise.all(Array.from({ length: 8 }, () => rep.firstSeen({ family: "f", adapterId: "a", eventHash: "e", tenantId: "o1" })))).filter(Boolean).length, 1);
    const host = new H.ProviderHost({ tenantSql: t, environment: "dev", resolveConfig: H.pgConfigStore(t, async () => true) });
    const r = await host.call(pacsFamily, { orgId: "o1", correlationId: "c1" }, "searchStudies", (p) => p.searchStudies({ accessionNumber: "ACC1" }));
    assert.equal(r.provenance, "SIMULATED");
    const rows = (await pool.query("select org_id, family, outcome, provenance from provider_audit where operation='searchStudies'")).rows; assert.deepEqual(rows, [{ org_id: "o1", family: "pacs", outcome: "OK", provenance: "SIMULATED" }]);
    await H.savePgSettings(t, "o1", "pacs", { mode: "sandbox", adapter: "dicomweb", settings: { baseUrl: "https://x", bearerToken: "env:PACS_T" } }, "u1", ["pacs"]);
    assert.equal((await H.pgConfigStore(t, async () => true)("o1", "pacs"))?.adapter, "dicomweb"); assert.equal((await H.pgConfigStore(t, async () => true)("o2", "pacs"))?.mode, "simulated");
  } finally { await pool.end(); }
});
