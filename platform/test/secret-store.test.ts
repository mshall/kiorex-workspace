// Kiorly Pay WS4 (G15, mandate 27/28, scenario J): cloud-neutral secret store port, adapters, caching, rotation, redaction, fail-closed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import {
  AwsSecretsManagerStore, EnvStore, HuaweiCsmsStore, LocalDevStore, SecretResolver, SecretStoreError, bindingFromEnv, createSecretResolver, isCloudPinned, looksLikeSecretValue,
  neutralRef, parseSecretRef, redact, redactText, type SecretEvent, type SecretStorePort, type StoredSecret,
} from "../engines/secret-store.ts";
import type { HttpRequest, HttpResponse } from "../engines/provider-transport.ts";

const FAKE = "fixture-value-not-a-real-secret-123"; // fixture only
const T0 = Date.parse("2027-01-01T00:00:00Z");

class FakeStore implements SecretStorePort {
  calls = 0; fail = false; data = new Map<string, StoredSecret>(); prev = new Map<string, StoredSecret>();
  readonly kind: SecretStorePort["kind"];
  constructor(kind: SecretStorePort["kind"]) { this.kind = kind; }
  async get(p: string) { this.calls++; if (this.fail) throw new Error("backend down"); return this.data.get(p) ?? null; }
  async getPrevious(p: string) { return this.prev.get(p) ?? null; }
}
const mk = (o: Partial<ConstructorParameters<typeof SecretResolver>[1]> = {}, kind: SecretStorePort["kind"] = "huawei-csms") => {
  let now = T0; const events: SecretEvent[] = []; const s = new FakeStore(kind);
  const r = new SecretResolver([s], { bound: kind, environment: "prod", now: () => now, onEvent: (e) => events.push(e), ...o });
  return { r, s, events, tick: (ms: number) => { now += ms; } };
};
const code = async (p: Promise<unknown>) => { try { await p; return "OK"; } catch (e) { assert.ok(e instanceof SecretStoreError); assert.ok(!String(e.message).includes(FAKE)); return e.code; } };

test("reference grammar: neutral, bare, pinned, local, env, json key; platform references keep parsing", () => {
  assert.deepEqual(parseSecretRef("secret:/kiorex/prod/stripe-secret-key"), { store: "bound", path: "/kiorex/prod/stripe-secret-key", raw: "secret:/kiorex/prod/stripe-secret-key" });
  assert.equal(parseSecretRef("/kiorex/prod/paymob-hmac-secret")?.store, "bound");
  assert.equal(parseSecretRef("aws-sm:/kiorex/prod/x")?.store, "aws-sm");
  assert.equal(parseSecretRef("huawei-csms:/kiorex/prod/x#key")?.jsonKey, "key");
  assert.equal(parseSecretRef("env:STRIPE_SECRET_KEY")?.store, "env");
  assert.equal(parseSecretRef("env:STRIPE_SECRET_KEY#k"), null);
  assert.equal(parseSecretRef("sk_test_abc"), null);
  assert.equal(parseSecretRef("/a/b"), null);
  assert.equal(neutralRef("kiorex", "prod", "paymob-secret-key"), "secret:/kiorex/prod/paymob-secret-key");
  assert.equal(isCloudPinned("aws-sm:/kiorex/prod/x"), true);
  assert.equal(isCloudPinned("secret:/kiorex/prod/x"), false);
  assert.equal(looksLikeSecretValue("sk_live_123"), true);
  assert.equal(looksLikeSecretValue("secret:/kiorex/prod/x"), false);
});

test("the neutral reference resolves through the store bound to the environment (AWS on kx-test, Huawei in Egypt production): same config, different cloud", async () => {
  for (const kind of ["aws-sm", "huawei-csms", "local"] as const) {
    const { r, s } = mk(kind === "local" ? { productionClass: false } : {}, kind);
    s.data.set("/kiorex/prod/paymob-secret-key", { value: FAKE, versionId: "v1" });
    const h = await r.resolve("secret:/kiorex/prod/paymob-secret-key");
    assert.equal(h.reveal(), FAKE); assert.equal(h.store, kind);
  }
});

test("redaction: the handle never prints its value (String, JSON, inspect, template); errors carry the reference only", async () => {
  const { r, s } = mk();
  s.data.set("/kiorex/prod/k", { value: FAKE, versionId: "v3" });
  const h = await r.resolve("secret:/kiorex/prod/k");
  for (const shown of [String(h), `${h}`, JSON.stringify(h), inspect(h), inspect({ h })]) assert.ok(!shown.includes(FAKE), shown);
  assert.equal(redact(FAKE), `[redacted:${FAKE.length}]`);
  assert.equal(redactText(`vendor said bad key ${FAKE}.`, [h]), "vendor said bad key [redacted].");
});

test("cache: hit within ttl, refetch after ttl, never past the store-reported expiry", async () => {
  const { r, s, tick } = mk({ ttlMs: 60_000 });
  s.data.set("/kiorex/prod/k", { value: FAKE, versionId: "v1", expiresAt: T0 + 90_000 });
  await r.resolve("secret:/kiorex/prod/k"); await r.resolve("secret:/kiorex/prod/k");
  assert.equal(s.calls, 1);
  tick(61_000); await r.resolve("secret:/kiorex/prod/k"); assert.equal(s.calls, 2);
  tick(30_000); // now past expiresAt although inside ttl of the second fetch
  assert.equal(await code(r.resolve("secret:/kiorex/prod/k")), "EXPIRED");
});

test("fail closed: missing, backend error, unknown store, bad ref, wrong environment, local store in production, CSMS name over 64", async () => {
  const { r, s } = mk();
  assert.equal(await code(r.resolve("secret:/kiorex/prod/missing")), "NOT_FOUND");
  s.data.set("/kiorex/prod/k", { value: "" }); assert.equal(await code(r.resolve("secret:/kiorex/prod/k")), "NOT_FOUND");
  s.data.set("/kiorex/prod/k", { value: "__UNSET__", versionId: "v1" }); assert.equal(await code(r.resolve("secret:/kiorex/prod/k")), "NOT_FOUND"); // empty IaC container
  s.fail = true; assert.equal(await code(r.resolve("secret:/kiorex/prod/other")), "BACKEND_ERROR");
  assert.equal(await code(r.resolve("aws-sm:/kiorex/prod/k")), "NO_STORE");
  assert.equal(await code(r.resolve("sk_live_xxx")), "BAD_REF");
  assert.equal(await code(r.resolve("secret:/kiorex/staging/k")), "WRONG_ENVIRONMENT");
  const local = mk({}, "local"); local.s.data.set("/kiorex/prod/k", { value: FAKE });
  assert.equal(await code(local.r.resolve("secret:/kiorex/prod/k")), "LOCAL_STORE_REFUSED");
  assert.equal(await code(r.resolve(`secret:/kiorex/prod/${"x".repeat(60)}`)), "NAME_TOO_LONG");
});

test("after a backend error a cached value is NOT served by default; served only within an explicit maxStaleMs, with an event", async () => {
  const strict = mk({ ttlMs: 1000 }); strict.s.data.set("/kiorex/prod/k", { value: FAKE });
  await strict.r.resolve("secret:/kiorex/prod/k"); strict.tick(2000); strict.s.fail = true;
  assert.equal(await code(strict.r.resolve("secret:/kiorex/prod/k")), "BACKEND_ERROR");
  const lenient = mk({ ttlMs: 1000, maxStaleMs: 60_000 }); lenient.s.data.set("/kiorex/prod/k", { value: FAKE });
  await lenient.r.resolve("secret:/kiorex/prod/k"); lenient.tick(2000); lenient.s.fail = true;
  assert.equal((await lenient.r.resolve("secret:/kiorex/prod/k")).reveal(), FAKE);
  assert.ok(lenient.events.some((e) => e.type === "stale_served"));
  lenient.tick(120_000); assert.equal(await code(lenient.r.resolve("secret:/kiorex/prod/k")), "BACKEND_ERROR");
});

test("rotation awareness: version change raises 'rotated', invalidate forces refetch, verification gets current + previous, expiry warning", async () => {
  const { r, s, events, tick } = mk({ ttlMs: 1000, expiryWarningMs: 86_400_000 });
  s.data.set("/kiorex/prod/hmac", { value: "old-hmac-fixture-1", versionId: "v1" });
  await r.resolve("secret:/kiorex/prod/hmac");
  s.data.set("/kiorex/prod/hmac", { value: "new-hmac-fixture-2", versionId: "v2", expiresAt: T0 + 3_600_000 });
  r.invalidate("secret:/kiorex/prod/hmac");
  assert.equal((await r.resolve("secret:/kiorex/prod/hmac")).reveal(), "new-hmac-fixture-2");
  assert.ok(events.some((e) => e.type === "rotated" && e.fromVersion === "v1" && e.toVersion === "v2"));
  assert.ok(events.some((e) => e.type === "expiring"));
  s.prev.set("/kiorex/prod/hmac", { value: "old-hmac-fixture-1", versionId: "v1" });
  const both = await r.resolveForVerification("secret:/kiorex/prod/hmac");
  assert.deepEqual(both.map((h) => h.versionId), ["v2", "v1"]);
  tick(5000); s.prev.clear();
  assert.equal((await r.resolveForVerification("secret:/kiorex/prod/hmac")).length, 1);
});

test("describe / assertAll report state, never values (readiness gate)", async () => {
  const { r, s } = mk(); s.data.set("/kiorex/prod/a", { value: FAKE, versionId: "v9" });
  const d = await r.describe("secret:/kiorex/prod/a");
  assert.deepEqual(d, { ref: "secret:/kiorex/prod/a", store: "huawei-csms", state: "SET", versionId: "v9" });
  const all = await r.assertAll(["secret:/kiorex/prod/a", "secret:/kiorex/prod/b", "secret:/kiorex/test/a"]);
  assert.equal(all.ok, false);
  assert.deepEqual(all.failures, [{ ref: "secret:/kiorex/prod/b", state: "MISSING" }, { ref: "secret:/kiorex/test/a", state: "REFUSED" }]);
  assert.ok(!JSON.stringify(all).includes(FAKE));
});

test("an observer that throws never breaks resolution", async () => {
  const s = new FakeStore("aws-sm"); s.data.set("/kiorex/prod/k", { value: FAKE });
  const r = new SecretResolver([s], { bound: "aws-sm", onEvent: () => { throw new Error("x"); } });
  assert.equal((await r.resolve("/kiorex/prod/k")).reveal(), FAKE);
});

// ---- adapters against recorded wire shapes (no network) ----
const transport = (handler: (r: HttpRequest) => HttpResponse) => { const seen: HttpRequest[] = []; return { seen, t: async (r: HttpRequest) => { seen.push(r); return handler(r); } }; };

test("AWS Secrets Manager adapter: SigV4 GetSecretValue, version and stage, not-found, errors, AWSPREVIOUS", async () => {
  const { seen, t } = transport((r) => {
    const b = JSON.parse(r.body ?? "{}");
    if (b.SecretId === "kiorex/prod/missing") return { status: 400, headers: {}, body: JSON.stringify({ __type: "ResourceNotFoundException" }) };
    if (b.SecretId === "kiorex/prod/boom") return { status: 500, headers: {}, body: "" };
    return { status: 200, headers: {}, body: JSON.stringify({ SecretString: FAKE, VersionId: b.VersionStage ? "prev-id" : "cur-id", CreatedDate: 1767225600.5, VersionStages: [b.VersionStage ?? "AWSCURRENT"] }) };
  });
  const s = new AwsSecretsManagerStore({ region: "eu-central-1", transport: t, credentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "fixture" }), now: () => new Date(T0) });
  const v = await s.get("/kiorex/prod/stripe-secret-key");
  assert.equal(v?.versionId, "cur-id"); assert.equal(v?.createdAt, 1767225600500);
  assert.equal(seen[0].url, "https://secretsmanager.eu-central-1.amazonaws.com");
  assert.equal(seen[0].headers["x-amz-target"], "secretsmanager.GetSecretValue");
  assert.match(seen[0].headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20270101\/eu-central-1\/secretsmanager\/aws4_request/);
  assert.equal((await s.getPrevious("/kiorex/prod/stripe-secret-key"))?.versionId, "prev-id");
  assert.equal(await s.get("/kiorex/prod/missing"), null);
  await assert.rejects(s.get("/kiorex/prod/boom"));
});

test("Huawei CSMS adapter: ShowSecretVersion latest with X-Auth-Token, name mapping, metadata, 404, stage-based previous, endpoint required", async () => {
  const { seen, t } = transport((r) => {
    if (r.url.includes("/secrets/kiorex-prod-missing/")) return { status: 404, headers: {}, body: "{}" };
    if (r.url.endsWith("/stages/SYSPREVIOUS")) return { status: 200, headers: {}, body: JSON.stringify({ stage: { name: "SYSPREVIOUS", version_id: "v5" } }) };
    const id = r.url.endsWith("/versions/v5") ? "v5" : "v6";
    return { status: 200, headers: {}, body: JSON.stringify({ version: { version_metadata: { id, create_time: 1767225600000, expire_time: 1798761600000, version_stages: ["SYSCURRENT"] }, secret_string: FAKE } }) };
  });
  const s = new HuaweiCsmsStore({ endpoint: "https://csms.example-region.invalid", projectId: "0123abcd", transport: t, token: async () => "fixture-token", previousStage: "SYSPREVIOUS" });
  const v = await s.get("/kiorex/prod/paymob-secret-key");
  assert.equal(seen[0].url, "https://csms.example-region.invalid/v1/0123abcd/secrets/kiorex-prod-paymob-secret-key/versions/latest");
  assert.equal(seen[0].method, "GET"); assert.equal(seen[0].headers["x-auth-token"], "fixture-token");
  assert.deepEqual({ ...v, value: "x" }, { value: "x", versionId: "v6", createdAt: 1767225600000, expiresAt: 1798761600000, stages: ["SYSCURRENT"] });
  assert.equal(await s.get("/kiorex/prod/missing"), null);
  assert.equal((await s.getPrevious("/kiorex/prod/paymob-secret-key"))?.versionId, "v5");
  assert.equal(await new HuaweiCsmsStore({ endpoint: "https://x.invalid", projectId: "p", transport: t, token: async () => "t" }).getPrevious("/kiorex/prod/k"), null);
  assert.throws(() => new HuaweiCsmsStore({ endpoint: "http://evil.example", projectId: "p", transport: t, token: async () => "t" }));
  assert.equal(HuaweiCsmsStore.secretName("/kiorex/prod/stripe-webhook-secret"), "kiorex-prod-stripe-webhook-secret");
});

test("local and env stores; binding from deployment variables; local cannot bind in production; missing binding config fails at boot", async () => {
  const l = new LocalDevStore({ "/kiorex/dev/k": FAKE }); l.put("/kiorex/dev/k", "rotated-fixture");
  assert.equal((await l.get("/kiorex/dev/k"))?.versionId, "v2");
  assert.equal((await new EnvStore({ A_B: FAKE }).get("A_B"))?.value, FAKE);
  const { t } = transport(() => ({ status: 500, headers: {}, body: "" }));
  const b = bindingFromEnv({ SECRET_STORE: "huawei-csms", SECRET_ENVIRONMENT: "prod", HUAWEI_CSMS_ENDPOINT: "https://csms.example.invalid", HUAWEI_PROJECT_ID: "p1", AWS_REGION: "eu-central-1" });
  assert.equal(b.store, "huawei-csms"); assert.equal(b.productionClass, true);
  const r = createSecretResolver(b, { transport: t, huaweiToken: async () => "t", env: {} }); // AWS region present but no AWS credentials: AWS store simply absent
  assert.equal(r.storeFor("secret:/kiorex/prod/x"), "huawei-csms");
  assert.throws(() => bindingFromEnv({ SECRET_STORE: "vault", SECRET_ENVIRONMENT: "prod" }));
  assert.throws(() => bindingFromEnv({ SECRET_STORE: "aws-sm" }));
  assert.throws(() => createSecretResolver({ store: "local", environment: "prod", productionClass: true }, { transport: t }));
  assert.throws(() => createSecretResolver({ store: "huawei-csms", environment: "prod", productionClass: true }, { transport: t }));
  const dev = createSecretResolver({ store: "local", environment: "dev", productionClass: false }, { transport: t, localSeed: { "/kiorex/dev/k": FAKE } });
  assert.equal((await dev.resolve("secret:/kiorex/dev/k")).reveal(), FAKE);
});
