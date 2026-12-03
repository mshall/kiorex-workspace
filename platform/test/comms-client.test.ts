// ADR-101 single communication layer: the product-side client (signing, outcomes, retries, breaker, durable outbox, callbacks, safety fallback).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COMMS_CONTRACT_VERSION, CommsClient, CommsDispatcher, MemoryCommsOutbox, PURPOSE_RUNTIME, classifyCommsResponse, localProblem, parseCommsStatusEvent,
  sendWithLocalFallback, shadowDiff, signCommsRequest, verifyCommsCallback, type CommsHttp, type CommsHttpRequest, type CommsRequest,
} from "../engines/comms-client.ts";

const CONTRACTS = join(import.meta.dirname, "..", "..", "kiorex-contracts");
const NOW = Date.parse("2027-03-04T09:00:00.000Z");
const req = (over: Partial<CommsRequest> = {}): CommsRequest => ({
  idempotencyKey: "appt_01:reminder:24h", orgId: "org_1", purpose: "APPOINTMENT_REMINDER", templateKey: "clinic.appointment_reminder", locale: "ar",
  recipient: { ref: "pat_1", kind: "PATIENT", phone: "+201001234567" }, variables: { time: "10:30" }, consent: { basis: "TRANSACTIONAL" }, ...over,
});
const ok = (id = "cm_1", status = "ACCEPTED") => ({ status: status === "DUPLICATE" ? 200 : 202, headers: {}, body: JSON.stringify({ communicationId: id, idempotencyKey: "k", status, plannedChannels: ["WHATSAPP", "SMS"] }) });
const fail = (status: number, code: string, headers: Record<string, string> = {}) => ({ status, headers, body: JSON.stringify({ code, message: "x" }) });
/** Scripted transport: each call pops the next response (or throws for "NET"). Records every request. */
function scripted(seq: Array<ReturnType<typeof ok> | "NET">) {
  const calls: CommsHttpRequest[] = [];
  const http: CommsHttp = async (r) => { calls.push(r); const n = seq.length > 1 ? seq.shift()! : seq[0]!; if (n === "NET") throw new Error("ECONNREFUSED"); return n; };
  return { http, calls };
}
const client = (http: CommsHttp, clock = { t: NOW }, extra: Partial<ConstructorParameters<typeof CommsClient>[0]> = {}) =>
  new CommsClient({ baseUrl: "http://kx.local/", productKey: "pk_clinic", secret: "s3cret", http, now: () => clock.t, random: () => 0.5, sleep: async () => undefined, ...extra });

test("signing is byte-identical to @kiorex/contracts signControlPlaneRequest and verifies with verifyControlPlaneRequest; the secret is never sent", { skip: !existsSync(join(CONTRACTS, "src/hmac.ts")) }, async () => {
  const { signControlPlaneRequest, verifyControlPlaneRequest } = await import(join(CONTRACTS, "src/hmac.ts"));
  const body = JSON.stringify(req());
  const mine = signCommsRequest({ productKey: "pk", secret: "s3cret", method: "post", path: "/api/v1/comms/v1/requests?x=1", body, timestamp: NOW, nonce: "n-0123456789abcdef" });
  const theirs = signControlPlaneRequest({ productKey: "pk", productSecret: "s3cret", method: "POST", path: "/api/v1/comms/v1/requests", body, timestamp: NOW, nonce: "n-0123456789abcdef" });
  assert.equal(mine["X-Kiorly-Signature"], theirs.signature);
  assert.equal(mine["X-Kiorex-Product-Key"], "pk");
  assert.ok(!Object.values(mine).includes("s3cret"));
  assert.equal(verifyControlPlaneRequest({ headers: mine, method: "POST", path: "/api/v1/comms/v1/requests", body, secret: "s3cret", now: NOW }).ok, true);
  assert.equal(verifyControlPlaneRequest({ headers: mine, method: "POST", path: "/api/v1/comms/v1/requests", body: body.replace("10:30", "11:30"), secret: "s3cret", now: NOW }).ok, false);
});

test("purpose runtime table equals the contracts catalogue (ttl, local fallback) and the version is pinned", { skip: !existsSync(join(CONTRACTS, "src/generated/communications.ts")) }, async () => {
  const c = await import(join(CONTRACTS, "src/generated/communications.ts"));
  assert.deepEqual(Object.keys(PURPOSE_RUNTIME).sort(), c.COMMS_PURPOSES.map((p: { code: string }) => p.code).sort());
  for (const p of c.COMMS_PURPOSES) assert.deepEqual(PURPOSE_RUNTIME[p.code], { ttlSeconds: p.ttlSeconds, localFallbackRequired: p.localFallbackRequired }, p.code);
  const [maj, min] = JSON.parse(readFileSync(join(CONTRACTS, "package.json"), "utf8")).version.split(".").map(Number);
  assert.ok(maj > 1 || (maj === 1 && min >= 40), "contracts carry the communications contract with WEB_PUSH (>= 1.40.0)");
  assert.equal(COMMS_CONTRACT_VERSION, "1.40.0");
});

test("send: Idempotency-Key header equals the body key; 202/200 map to accepted, 4xx to rejected, 429/5xx/stale/nonce/network to retry", async () => {
  const s = scripted([ok()]); const c = client(s.http);
  const out = await c.send(req());
  assert.deepEqual(out, { kind: "accepted", status: "ACCEPTED", communicationId: "cm_1", plannedChannels: ["WHATSAPP", "SMS"] });
  assert.equal(s.calls[0]!.headers["Idempotency-Key"], "appt_01:reminder:24h");
  assert.equal(JSON.parse(s.calls[0]!.body!).idempotencyKey, "appt_01:reminder:24h");
  assert.equal(s.calls[0]!.url, "http://kx.local/api/v1/comms/v1/requests");
  assert.equal(classifyCommsResponse(ok("cm_2", "DUPLICATE")).kind, "accepted");
  for (const [st, code] of [[409, "IDEMPOTENCY_KEY_REUSED"], [422, "PHI_NOT_ALLOWED"], [403, "PURPOSE_NOT_ALLOWED"], [400, "VALIDATION_FAILED"]] as const) assert.deepEqual(classifyCommsResponse(fail(st, code)), { kind: "rejected", code, httpStatus: st });
  assert.deepEqual(classifyCommsResponse(fail(429, "RATE_LIMITED", { "retry-after": "7" })), { kind: "retry", code: "RATE_LIMITED", httpStatus: 429, retryAfterMs: 7000 });
  for (const code of ["HMAC_STALE_TIMESTAMP", "NONCE_REUSED"]) assert.equal(classifyCommsResponse(fail(401, code)).kind, "retry");
  assert.equal(classifyCommsResponse(fail(503, "HUB_UNAVAILABLE")).kind, "retry");
  assert.equal(classifyCommsResponse({ status: 202, headers: {}, body: "{}" }).kind, "retry"); // a 2xx without an id is never taken as accepted
});

test("send retries inline once with a FRESH nonce and timestamp, then gives up as retry; local problems never reach the network", async () => {
  let n = 0; const s = scripted(["NET", ok("cm_9")]); const c = client(s.http, { t: NOW }, { nonce: () => `nonce-${++n}-0123456789` });
  assert.equal((await c.send(req())).kind, "accepted");
  assert.equal(s.calls.length, 2);
  assert.notEqual(s.calls[0]!.headers["X-Kiorly-Nonce"], s.calls[1]!.headers["X-Kiorly-Nonce"]);
  const down = scripted(["NET"]); const c2 = client(down.http);
  assert.deepEqual(await c2.send(req()), { kind: "retry", code: "NETWORK" });
  const none = scripted([ok()]); const c3 = client(none.http);
  assert.equal((await c3.send(req({ idempotencyKey: "x" }))).kind, "rejected");
  assert.deepEqual(await c3.send(req({ recipient: { ref: "p", kind: "PATIENT" } })), { kind: "rejected", code: "RECIPIENT_UNREACHABLE", httpStatus: 0 });
  assert.equal(await c3.send({ ...req(), body: "Your result: HbA1c 9.1" } as unknown as CommsRequest).then((o) => o.kind), "rejected");
  assert.equal(none.calls.length, 0);
  assert.equal(localProblem(req({ purpose: "NOT_A_PURPOSE" })), "VALIDATION_FAILED");
});

test("circuit breaker: opens after consecutive failures, short-circuits without network calls, half-opens after the cooldown and closes on success", async () => {
  const clock = { t: NOW }; const s = scripted([fail(503, "HUB_UNAVAILABLE")]);
  const c = client(s.http, clock, { inlineRetries: 0, breaker: { threshold: 3, cooldownMs: 30_000 } });
  for (let i = 0; i < 3; i++) await c.send(req());
  assert.equal(c.circuitOpen, true);
  const before = s.calls.length;
  assert.deepEqual(await c.send(req()), { kind: "retry", code: "CIRCUIT_OPEN" });
  assert.equal(s.calls.length, before);
  clock.t += 30_001; s.calls.length = 0;
  const s2 = scripted([ok()]); (c as unknown as { o: { http: CommsHttp } }).o.http = s2.http;
  assert.equal(c.circuitOpen, false);
  assert.equal((await c.send(req())).kind, "accepted");
  assert.equal(c.breaker.snapshot().state, "CLOSED");
  // a 4xx is a rejection, not an outage: it never opens the breaker
  const r = scripted([fail(422, "TEMPLATE_VARIABLE_MISSING")]); const c4 = client(r.http, clock, { inlineRetries: 0, breaker: { threshold: 2, cooldownMs: 1000 } });
  for (let i = 0; i < 5; i++) await c4.send(req());
  assert.equal(c4.breaker.snapshot().state, "CLOSED");
});

test("standalone: with Kiorex down the product keeps queueing, keeps every row with jittered backoff, and delivers each exactly once when the hub returns", async () => {
  const clock = { t: NOW }; const store = new MemoryCommsOutbox(); let hubUp = false; const received: string[] = [];
  let downCalls = 0;
  const http: CommsHttp = async (r) => { if (!hubUp) { downCalls++; throw new Error("ECONNREFUSED"); } const k = JSON.parse(r.body!).idempotencyKey; const dup = received.includes(k); received.push(k); return ok(`cm_${k}`, dup ? "DUPLICATE" : "ACCEPTED"); };
  const c = client(http, clock, { inlineRetries: 0, breaker: { threshold: 3, cooldownMs: 10_000 } });
  let id = 0; const d = new CommsDispatcher(store, c, { now: () => clock.t, random: () => 0.5, newId: () => `row_${++id}`, baseMs: 1000, capMs: 60_000 });
  for (let i = 0; i < 5; i++) await d.enqueue(req({ idempotencyKey: `appt_${i}:reminder:24h`, expiresAt: new Date(NOW + 86_400_000).toISOString() }));
  assert.equal((await d.enqueue(req({ idempotencyKey: "appt_0:reminder:24h" }))).duplicate, true); // re-run scheduler: no second row
  for (let i = 0; i < 20; i++) { await d.tick(); clock.t += 5_000; }
  assert.equal(store.rows.filter((r) => r.state === "PENDING").length, 5);
  assert.ok(store.rows.every((r) => r.attempts < 12), "the open breaker stops attempts being spent");
  assert.ok(downCalls <= 3 + 10, `a down hub is probed, not hammered (${downCalls} calls in 100 s for 5 rows)`);
  hubUp = true; clock.t += 60_000;
  for (let i = 0; i < 10; i++) { await d.tick(); clock.t += 70_000; }
  assert.equal(store.rows.filter((r) => r.state === "SENT").length, 5);
  assert.deepEqual([...new Set(received)].length, 5);
  assert.ok(store.rows.every((r) => r.communicationId === `cm_${r.idempotencyKey}`));
});

test("dispatcher: lease stops two instances double-sending; crash after send re-sends with the same key (hub DUPLICATE); expiry and permanent rejection are final", async () => {
  const clock = { t: NOW }; const store = new MemoryCommsOutbox(); const seen: string[] = [];
  const http: CommsHttp = async (r) => { const k = JSON.parse(r.body!).idempotencyKey; const dup = seen.includes(k); seen.push(k); return k.startsWith("bad") ? fail(422, "PHI_NOT_ALLOWED") : ok("cm_" + k, dup ? "DUPLICATE" : "ACCEPTED"); };
  const finals: string[] = [];
  let id = 0; const mk = () => new CommsDispatcher(store, client(http, clock), { now: () => clock.t, newId: () => `r${++id}`, onFinal: (row, o) => { finals.push(`${row.idempotencyKey}:${o.kind}`); } });
  const a = mk(); const b = mk();
  await a.enqueue(req({ idempotencyKey: "one_key:1" }));
  await a.enqueue(req({ idempotencyKey: "bad_key:1" }));
  await a.enqueue(req({ idempotencyKey: "otp_key:1", purpose: "OTP", templateKey: "passport.otp" }));
  const [sa, sb] = await Promise.all([a.tick(), b.tick()]);
  assert.equal(sa.claimed + sb.claimed, 3);
  assert.equal(seen.filter((k) => k === "one_key:1").length, 1);
  assert.deepEqual(finals.sort(), ["bad_key:1:rejected", "one_key:1:accepted", "otp_key:1:accepted"]);
  // crash simulation: the row is back to PENDING after its lease although the hub accepted it
  const row = store.rows.find((r) => r.idempotencyKey === "one_key:1")!; Object.assign(row, { state: "PENDING", leaseUntil: 0 });
  await a.tick();
  assert.equal(store.rows.find((r) => r.idempotencyKey === "one_key:1")!.acceptStatus, "DUPLICATE");
  // OTP expires after 300 s: a row still queued after that is never sent
  await a.enqueue(req({ idempotencyKey: "otp_key:2", purpose: "OTP", templateKey: "passport.otp" }));
  clock.t += 301_000; const before = seen.length;
  const st = await a.tick();
  assert.equal(st.expired, 1); assert.equal(seen.length, before);
  await assert.rejects(a.enqueue(req({ idempotencyKey: "short" })), /COMMS_VALIDATION_FAILED/);
});

test("status callbacks: signWebhook bytes verify, previous secret accepted during rotation, stale and tampered refused; parse ignores unknown types", { skip: !existsSync(join(CONTRACTS, "src/hmac.ts")) }, async () => {
  const { signWebhook } = await import(join(CONTRACTS, "src/hmac.ts"));
  const body = JSON.stringify({ eventId: "ev1", type: "CommunicationDelivered", aggregateType: "Communication", aggregateId: "cm_1", occurredAt: "2027-03-04T09:00:00.000Z", data: { communicationId: "cm_1", idempotencyKey: "appt_01:reminder:24h", orgId: "org_1", purpose: "APPOINTMENT_REMINDER", channel: "WHATSAPP", deliveredAt: "2027-03-04T09:00:00.000Z", eventVersion: 1 } });
  const nowS = Math.floor(NOW / 1000);
  const signedOld = signWebhook({ secret: "old", body, timestamp: nowS, eventType: "CommunicationDelivered", eventId: "ev1" });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new", "old"], rawBody: body, headers: signedOld.headers, nowSeconds: nowS }), { ok: true, secretIndex: 1 });
  const signedNew = signWebhook({ secret: "new", body, timestamp: nowS });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new", "old"], rawBody: body, headers: signedNew.headers, nowSeconds: nowS }), { ok: true, secretIndex: 0 });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new"], rawBody: body, headers: signedOld.headers, nowSeconds: nowS }), { ok: false, reason: "bad_signature" });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new"], rawBody: body + " ", headers: signedNew.headers, nowSeconds: nowS }), { ok: false, reason: "bad_signature" });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new"], rawBody: body, headers: signedNew.headers, nowSeconds: nowS + 301 }), { ok: false, reason: "stale_timestamp" });
  assert.deepEqual(verifyCommsCallback({ secrets: ["new"], rawBody: body, headers: {}, nowSeconds: nowS }), { ok: false, reason: "missing_headers" });
  assert.equal(parseCommsStatusEvent(body)!.data.communicationId, "cm_1");
  assert.equal(parseCommsStatusEvent(body.replace("CommunicationDelivered", "SomethingNew")), null);
  assert.equal(parseCommsStatusEvent("not json"), null);
});

test("safety rule: SAFETY_ALERT writes the local alert first and still succeeds when the hub queue throws; other purposes just queue", async () => {
  const order: string[] = [];
  const r = await sendWithLocalFallback(req({ purpose: "SAFETY_ALERT", consent: { basis: "SAFETY" }, recipient: { ref: "u1", kind: "STAFF", phone: "+201001234567" } }), { localAlert: async () => { order.push("local"); }, queue: async () => { order.push("queue"); throw new Error("hub down"); } });
  assert.deepEqual(order, ["local", "queue"]);
  assert.deepEqual(r, { local: true, queued: false, queueError: "hub down" });
  const order2: string[] = [];
  assert.deepEqual(await sendWithLocalFallback(req(), { localAlert: async () => { order2.push("local"); }, queue: async () => { order2.push("queue"); } }), { local: false, queued: true });
  assert.deepEqual(order2, ["queue"]);
  await assert.rejects(sendWithLocalFallback(req(), { localAlert: async () => undefined, queue: async () => { throw new Error("db"); } }));
});

test("shadow diff: same channel and suppression match; a hub error or another channel is a mismatch", () => {
  assert.equal(shadowDiff({ channel: "WHATSAPP", suppressed: false }, { kind: "accepted", status: "ACCEPTED", communicationId: "c", plannedChannels: ["WHATSAPP", "SMS"], dryRun: true }).match, true);
  assert.equal(shadowDiff({ channel: "SMS", suppressed: false }, { kind: "accepted", status: "ACCEPTED", communicationId: "c", plannedChannels: ["WHATSAPP"] }).match, false);
  assert.equal(shadowDiff({ channel: null, suppressed: true }, { kind: "accepted", status: "SUPPRESSED", communicationId: "c" }).match, true);
  assert.equal(shadowDiff({ channel: "SMS", suppressed: false }, { kind: "rejected", code: "TEMPLATE_UNKNOWN", httpStatus: 404 }).hubError, "TEMPLATE_UNKNOWN");
});

test("WEB_PUSH (contracts 1.40.0): a web-push-only recipient is reachable and the subscription reaches the hub only in the signed body", async () => {
  const s = scripted([ok()]); const c = client(s.http);
  const r = req({ purpose: "STAFF_ALERT", templateKey: "clinic.staff_alert", recipient: { ref: "usr_1", kind: "STAFF", webPush: [{ subscriptionRef: "psub_1", endpoint: "https://push.example/abc", keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } }] }, channels: ["WEB_PUSH"] });
  assert.equal(localProblem(r), null);
  assert.equal((await c.send(r)).kind, "accepted");
  assert.equal(JSON.parse(s.calls[0]!.body!).recipient.webPush[0].subscriptionRef, "psub_1");
  assert.ok(!Object.values(s.calls[0]!.headers).some((v) => v.includes("push.example")), "endpoint never in a header");
});
