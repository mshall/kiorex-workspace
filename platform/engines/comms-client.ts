// E38/E39 single communication layer, product side (ADR-101; wire contract @kiorex/contracts 1.28.0, SUPPLIER_ORDER since 1.32.0, WEB_PUSH since 1.40.0 openapi/kiorex-communications.v1.openapi.json).
// Every product calls the Kiorex MessagingHub through THIS client instead of its own SMS / WhatsApp / e-mail / push sender:
//   - signCommsRequest: the existing product-key HMAC (byte-identical to signControlPlaneRequest in @kiorex/contracts; no new crypto, the secret is never sent),
//   - CommsClient: one signed call with a bounded in-request retry (full jitter) behind a circuit breaker, mapped to three outcomes (accepted | rejected | retry),
//   - CommsDispatcher over a CommsOutboxStore port: durable product-side outbox with a claim lease, backoff with jitter, expiry, breaker-aware ticks, so a product keeps
//     working (and keeps every message) while Kiorex is unreachable, and sends each message once when it comes back (idempotency key end to end),
//   - verifyCommsCallback: status callbacks (signWebhook scheme) with key rotation (current and previous secret) and a replay window,
//   - sendWithLocalFallback: SAFETY purposes raise the product's local in-app/staff-dashboard alert FIRST and never wait on the hub.
// Pure and I/O-free (ADR-100): the product injects the HTTP transport, the store, the clock, randomness and sleep.
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { CircuitBreaker } from "./provider-breaker.ts";
import { fullJitterDelay } from "./provider-retry.ts";
import { ProviderCallError } from "./provider-types.ts";

export const COMMS_CONTRACT_VERSION = "1.40.0";
export const COMMS_PATHS = {
  requests: "/api/v1/comms/v1/requests",
  request: (id: string) => `/api/v1/comms/v1/requests/${encodeURIComponent(id)}`,
  byKey: (key: string) => `/api/v1/comms/v1/requests/by-key/${encodeURIComponent(key)}`,
  cancel: (id: string) => `/api/v1/comms/v1/requests/${encodeURIComponent(id)}/cancel`,
  optOuts: "/api/v1/comms/v1/opt-outs",
} as const;
/** Default product-side receiver paths (configurable per product key at the hub). */
export const COMMS_RECEIVER_PATHS = { status: "/api/v1/webhooks/kiorex/communications", replies: "/api/v1/webhooks/kiorex/communications/replies", recipientLookup: "/api/v1/comms/recipients/:contactRef" } as const;

export type CommsChannel = "WHATSAPP" | "SMS" | "EMAIL" | "PUSH" | "WEB_PUSH";
/** Purpose code (the closed catalogue is COMMS_PURPOSES in @kiorex/contracts; the hub refuses unknown codes). */
export type CommsPurposeCode = string;
/** Default expiry and the local-fallback rule per purpose; MUST equal the contracts catalogue (parity test in platform/test/comms-client.test.ts). */
export const PURPOSE_RUNTIME: Readonly<Record<string, { ttlSeconds: number; localFallbackRequired: boolean }>> = {
  OTP: { ttlSeconds: 300, localFallbackRequired: false }, ACCOUNT_SECURITY: { ttlSeconds: 3600, localFallbackRequired: false },
  APPOINTMENT_CONFIRMATION: { ttlSeconds: 86400, localFallbackRequired: false }, APPOINTMENT_REMINDER: { ttlSeconds: 86400, localFallbackRequired: false },
  APPOINTMENT_CHANGE: { ttlSeconds: 86400, localFallbackRequired: false }, WAITLIST_OFFER: { ttlSeconds: 3600, localFallbackRequired: false },
  RESULT_READY: { ttlSeconds: 172800, localFallbackRequired: false }, ORDER_UPDATE: { ttlSeconds: 86400, localFallbackRequired: false },
  PRESCRIPTION_UPDATE: { ttlSeconds: 86400, localFallbackRequired: false }, SAFETY_ALERT: { ttlSeconds: 900, localFallbackRequired: true },
  STAFF_ALERT: { ttlSeconds: 86400, localFallbackRequired: false }, RECEIPT: { ttlSeconds: 604800, localFallbackRequired: false },
  PAYMENT_REMINDER: { ttlSeconds: 259200, localFallbackRequired: false }, REPORT_DELIVERY: { ttlSeconds: 604800, localFallbackRequired: false },
  FI_BRIEFING_DAILY: { ttlSeconds: 86400, localFallbackRequired: false }, FI_BRIEFING_WEEKLY: { ttlSeconds: 259200, localFallbackRequired: false },
  RECALL_REMINDER: { ttlSeconds: 604800, localFallbackRequired: false }, FAMILY_UPDATE: { ttlSeconds: 86400, localFallbackRequired: false },
  CONVERSATIONAL_REPLY: { ttlSeconds: 600, localFallbackRequired: false }, REVIEW_INVITATION: { ttlSeconds: 604800, localFallbackRequired: false },
  SUPPLIER_ORDER: { ttlSeconds: 604800, localFallbackRequired: false }, MARKETING: { ttlSeconds: 604800, localFallbackRequired: false },
};

/** The request body (CommunicationRequest in the contract). Kept structural so products pass what the contract allows; the hub validates fully. */
export interface CommsRequest {
  idempotencyKey: string; orgId: string; branchId?: string; market?: string; purpose: CommsPurposeCode; templateKey: string; templateVersion?: number; locale?: "ar" | "en";
  recipient: { ref: string; kind: string; subjectRef?: string; phone?: string; email?: string; push?: Array<{ deviceRef: string; token: string; platform: string; app?: string }>;
    /** Browser Web Push (contracts 1.40.0). Endpoint and keys only ever travel in this signed request; events return subscriptionRef. */ webPush?: Array<{ subscriptionRef: string; endpoint: string; keys: { p256dh: string; auth: string } }>; contactRef?: string; firstName?: string; preferredChannels?: CommsChannel[]; quietHours?: { start?: string; end?: string; timezone?: string } };
  variables?: Record<string, string | number>; consent: { basis: string; consentRef?: string; capturedAt?: string }; channels?: CommsChannel[];
  notBefore?: string; expiresAt?: string; dedupe?: { key: string; windowSeconds?: number }; deepLink?: { kind: string; ref?: string };
  correlationId?: string; causationId?: string; dryRun?: boolean;
}

// ───────────────────────────────── signing (product -> hub) ─────────────────────────────────
const sha256Hex = (body: string) => createHash("sha256").update(body).digest("hex");
/** TIMESTAMP \n NONCE \n METHOD \n PATH(without query) \n sha256hex(BODY), HMAC-SHA256, base64url. Same bytes as @kiorex/contracts signControlPlaneRequest. */
export function signCommsRequest(i: { productKey: string; secret: string; method: string; path: string; body?: string; timestamp?: number; nonce?: string }): Record<string, string> {
  const timestamp = String(i.timestamp ?? Date.now());
  const nonce = i.nonce ?? randomUUID();
  const canonical = `${timestamp}\n${nonce}\n${i.method.toUpperCase()}\n${i.path.split("?")[0]}\n${sha256Hex(i.body ?? "")}`;
  return {
    "X-Kiorex-Product-Key": i.productKey, "X-Kiorly-Timestamp": timestamp, "X-Kiorly-Nonce": nonce,
    "X-Kiorly-Signature": createHmac("sha256", i.secret).update(canonical).digest("base64url"), "X-Kiorex-Contract-Version": COMMS_CONTRACT_VERSION,
  };
}

// ───────────────────────────────── callbacks (hub -> product) ─────────────────────────────────
export type CallbackCheck = { ok: true; secretIndex: number } | { ok: false; reason: "missing_headers" | "stale_timestamp" | "bad_signature" };
const header = (h: Record<string, string | string[] | undefined>, name: string) => { const l = name.toLowerCase(); for (const [k, v] of Object.entries(h)) if (k.toLowerCase() === l) return (Array.isArray(v) ? v[0] : v)?.trim(); return undefined; };
/**
 * Verify a hub callback on the RAW body: X-Kiorly-Signature = sha256=hex(HMAC(secret, `${ts}.${body}`)), ts in SECONDS inside the window. `secrets` = [current, previous]
 * during a rotation (secretIndex tells which matched, so the product can alert when the old one is still used after the overlap). Replays inside the window are
 * caught by de-duplicating on X-Kiorly-Event-Id (the product's inbox, E46).
 */
export function verifyCommsCallback(i: { secrets: string[]; rawBody: string; headers: Record<string, string | string[] | undefined>; nowSeconds?: number; toleranceSeconds?: number }): CallbackCheck {
  const ts = header(i.headers, "X-Kiorly-Timestamp"); const sig = header(i.headers, "X-Kiorly-Signature");
  if (!ts || !sig) return { ok: false, reason: "missing_headers" };
  const now = i.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!/^\d+$/.test(ts) || Math.abs(now - Number(ts)) > (i.toleranceSeconds ?? 300)) return { ok: false, reason: "stale_timestamp" };
  const got = Buffer.from(sig);
  for (const [n, secret] of i.secrets.filter(Boolean).entries()) {
    const want = Buffer.from(`sha256=${createHmac("sha256", secret).update(`${ts}.${i.rawBody}`).digest("hex")}`);
    if (want.length === got.length && timingSafeEqual(want, got)) return { ok: true, secretIndex: n };
  }
  return { ok: false, reason: "bad_signature" };
}
export const COMMS_STATUS_EVENTS = ["CommunicationDelivered", "CommunicationRead", "CommunicationFailed", "CommunicationOptOutRecorded"] as const;
export type CommsStatusEvent = { eventId: string; type: (typeof COMMS_STATUS_EVENTS)[number]; occurredAt: string; data: Record<string, unknown> & { communicationId?: string; idempotencyKey?: string; orgId?: string } };
/** Parse a VERIFIED callback body. Unknown types return null (acknowledge and ignore: forward compatible); full schema validation is validateEvent in @kiorex/contracts. */
export function parseCommsStatusEvent(rawBody: string): CommsStatusEvent | null {
  let e: unknown; try { e = JSON.parse(rawBody); } catch { return null; }
  const o = e as Partial<CommsStatusEvent>;
  if (!o || typeof o.eventId !== "string" || typeof o.type !== "string" || !(COMMS_STATUS_EVENTS as readonly string[]).includes(o.type) || typeof o.data !== "object" || !o.data) return null;
  return o as CommsStatusEvent;
}

// ───────────────────────────────── client ─────────────────────────────────
export interface CommsHttpRequest { method: "GET" | "POST"; url: string; headers: Record<string, string>; body?: string; timeoutMs: number }
export interface CommsHttpResponse { status: number; headers: Record<string, string | undefined>; body: string }
/** The product supplies this (wrap fetch with AbortSignal.timeout); a thrown error = network failure or timeout. */
export type CommsHttp = (r: CommsHttpRequest) => Promise<CommsHttpResponse>;

export type CommsOutcome =
  | { kind: "accepted"; status: "ACCEPTED" | "SCHEDULED" | "SUPPRESSED" | "DUPLICATE"; communicationId: string; plannedChannels?: CommsChannel[]; suppressedReason?: string; dryRun?: boolean }
  | { kind: "rejected"; code: string; httpStatus: number }
  | { kind: "retry"; code: string; httpStatus?: number; retryAfterMs?: number };

/** Codes that are transient even though the status is 4xx (resign or wait). */
const RETRYABLE_4XX = new Set(["HMAC_STALE_TIMESTAMP", "NONCE_REUSED", "RATE_LIMITED"]);
export function classifyCommsResponse(r: CommsHttpResponse): CommsOutcome {
  let b: Record<string, unknown> = {}; try { b = JSON.parse(r.body || "{}"); } catch { b = {}; }
  if (r.status === 200 || r.status === 202) {
    if (typeof b.communicationId !== "string" || !["ACCEPTED", "SCHEDULED", "SUPPRESSED", "DUPLICATE"].includes(String(b.status))) return { kind: "retry", code: "BAD_RESPONSE", httpStatus: r.status };
    return { kind: "accepted", status: b.status as "ACCEPTED", communicationId: b.communicationId, ...(Array.isArray(b.plannedChannels) ? { plannedChannels: b.plannedChannels as CommsChannel[] } : {}), ...(typeof b.suppressedReason === "string" ? { suppressedReason: b.suppressedReason } : {}), ...(b.dryRun === true ? { dryRun: true } : {}) };
  }
  const code = typeof b.code === "string" ? b.code : `HTTP_${r.status}`;
  const ra = Number(r.headers["retry-after"] ?? r.headers["Retry-After"]);
  if (r.status === 429 || r.status >= 500 || RETRYABLE_4XX.has(code) || b.retryable === true) return { kind: "retry", code, httpStatus: r.status, ...(Number.isFinite(ra) && ra > 0 ? { retryAfterMs: ra * 1000 } : {}) };
  return { kind: "rejected", code, httpStatus: r.status };
}

export interface CommsClientOptions {
  baseUrl: string; productKey: string; secret: string; http: CommsHttp;
  timeoutMs?: number; inlineRetries?: number; baseMs?: number; capMs?: number;
  breaker?: { threshold: number; cooldownMs: number }; now?: () => number; random?: () => number; sleep?: (ms: number) => Promise<void>; nonce?: () => string;
}
export class CommsClient {
  readonly breaker: CircuitBreaker;
  private readonly cooldownMs: number;
  private readonly o: Required<Omit<CommsClientOptions, "breaker" | "nonce">> & { nonce?: () => string };
  constructor(o: CommsClientOptions) {
    this.o = { timeoutMs: 5000, inlineRetries: 1, baseMs: 200, capMs: 2000, now: Date.now, random: Math.random, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), ...o, baseUrl: o.baseUrl.replace(/\/+$/, "") };
    this.cooldownMs = o.breaker?.cooldownMs ?? 30_000;
    this.breaker = new CircuitBreaker("kiorex-comms", { threshold: o.breaker?.threshold ?? 5, cooldownMs: this.cooldownMs, now: () => this.o.now() });
  }
  /** True while the breaker is OPEN and still cooling down: a dispatcher skips the tick instead of hammering a down hub. */
  get circuitOpen(): boolean { const s = this.breaker.snapshot(); return s.state === "OPEN" && this.o.now() - Date.parse(s.openedAt ?? "0") < this.cooldownMs; }

  private async call(method: "GET" | "POST", path: string, body?: unknown, extra: Record<string, string> = {}): Promise<CommsOutcome> {
    const text = body === undefined ? "" : JSON.stringify(body);
    let last: CommsOutcome = { kind: "retry", code: "NOT_ATTEMPTED" };
    for (let attempt = 0; attempt <= this.o.inlineRetries; attempt++) {
      if (attempt > 0) await this.o.sleep(Math.max(fullJitterDelay(attempt - 1, this.o.baseMs, this.o.capMs, this.o.random), last.kind === "retry" && last.retryAfterMs && last.retryAfterMs <= this.o.capMs ? last.retryAfterMs : 0));
      try {
        // fresh timestamp and nonce on every attempt (a reused nonce is refused by the hub)
        const res = await this.breaker.exec(async () => {
          const headers = { "Content-Type": "application/json", ...signCommsRequest({ productKey: this.o.productKey, secret: this.o.secret, method, path, body: text, timestamp: this.o.now(), ...(this.o.nonce ? { nonce: this.o.nonce() } : {}) }), ...extra };
          let r: CommsHttpResponse;
          try { r = await this.o.http({ method, url: `${this.o.baseUrl}${path}`, headers, ...(body === undefined ? {} : { body: text }), timeoutMs: this.o.timeoutMs }); }
          catch { throw new ProviderCallError("TIMEOUT", true); }
          if (r.status >= 500) throw Object.assign(new ProviderCallError("PROVIDER_UNAVAILABLE", true, r.status), { response: r }); // counts toward the breaker
          return r;
        });
        last = classifyCommsResponse(res);
      } catch (e) {
        const r = (e as { response?: CommsHttpResponse }).response;
        last = r ? classifyCommsResponse(r) : { kind: "retry", code: e instanceof ProviderCallError && e.code === "CIRCUIT_OPEN" ? "CIRCUIT_OPEN" : "NETWORK" };
        if (last.kind === "retry" && last.code === "CIRCUIT_OPEN") return last; // no inline retry against an open breaker
      }
      if (last.kind !== "retry") return last;
    }
    return last;
  }
  /** POST /requests. The Idempotency-Key header always equals body.idempotencyKey. */
  send(req: CommsRequest): Promise<CommsOutcome> {
    const problem = localProblem(req);
    if (problem) return Promise.resolve({ kind: "rejected", code: problem, httpStatus: 0 });
    return this.call("POST", COMMS_PATHS.requests, req, { "Idempotency-Key": req.idempotencyKey, ...(req.correlationId ? { "X-Correlation-Id": req.correlationId } : {}) });
  }
  status(communicationId: string) { return this.raw("GET", COMMS_PATHS.request(communicationId)); }
  statusByKey(idempotencyKey: string, orgId: string) { return this.raw("GET", `${COMMS_PATHS.byKey(idempotencyKey)}?orgId=${encodeURIComponent(orgId)}`); }
  cancel(communicationId: string) { return this.raw("POST", COMMS_PATHS.cancel(communicationId), {}); }
  optOut(body: { orgId: string; market?: string; recipient: { ref: string; phone?: string; email?: string }; channel: CommsChannel | "ALL"; scope: "MARKETING" | "ALL_NON_ESSENTIAL"; source: string; lifted?: boolean }) { return this.raw("POST", COMMS_PATHS.optOuts, body); }
  /** Non-send calls: the parsed JSON body (or the error code) without the accept mapping. */
  private async raw(method: "GET" | "POST", path: string, body?: unknown): Promise<{ ok: boolean; status?: number; code?: string; body?: Record<string, unknown> }> {
    const text = body === undefined ? "" : JSON.stringify(body);
    try {
      const r = await this.breaker.exec(async () => {
        const res = await this.o.http({ method, url: `${this.o.baseUrl}${path}`, headers: { "Content-Type": "application/json", ...signCommsRequest({ productKey: this.o.productKey, secret: this.o.secret, method, path, body: text, timestamp: this.o.now(), ...(this.o.nonce ? { nonce: this.o.nonce() } : {}) }) }, ...(body === undefined ? {} : { body: text }), timeoutMs: this.o.timeoutMs }).catch(() => { throw new ProviderCallError("TIMEOUT", true); });
        if (res.status >= 500) throw new ProviderCallError("PROVIDER_UNAVAILABLE", true, res.status);
        return res;
      });
      let b: Record<string, unknown> = {}; try { b = JSON.parse(r.body || "{}"); } catch { b = {}; }
      return r.status < 300 ? { ok: true, status: r.status, body: b } : { ok: false, status: r.status, code: typeof b.code === "string" ? b.code : `HTTP_${r.status}`, body: b };
    } catch (e) { return { ok: false, code: e instanceof ProviderCallError ? e.code : "NETWORK" }; }
  }
}

/** Cheap local checks so a malformed row fails at enqueue time, not after a day of retries. The hub runs the full schema (validateCommunicationRequest). */
export function localProblem(r: CommsRequest): string | null {
  if (!r || typeof r !== "object") return "VALIDATION_FAILED";
  if (typeof r.idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{8,128}$/.test(r.idempotencyKey)) return "VALIDATION_FAILED";
  if (!r.orgId || !r.templateKey || !r.recipient?.ref || !r.consent?.basis) return "VALIDATION_FAILED";
  if (!(r.purpose in PURPOSE_RUNTIME)) return "VALIDATION_FAILED";
  if ("body" in (r as unknown as Record<string, unknown>) || "text" in (r as unknown as Record<string, unknown>)) return "VALIDATION_FAILED"; // products never send rendered text
  const rc = r.recipient; if (!rc.phone && !rc.email && !rc.push?.length && !rc.webPush?.length && !rc.contactRef && !rc.subjectRef) return "RECIPIENT_UNREACHABLE";
  return null;
}

// ───────────────────────────────── durable product outbox ─────────────────────────────────
export type CommsOutboxState = "PENDING" | "SENT" | "FAILED" | "EXPIRED";
export interface CommsOutboxRow { id: string; orgId: string; idempotencyKey: string; purpose: string; request: CommsRequest; state: CommsOutboxState; attempts: number; nextAttemptAt: number; expiresAt: number; leaseUntil: number; communicationId?: string; acceptStatus?: string; lastError?: string; createdAt: number }
/** Port the product implements over its own database (Prisma model or the DDL below). Every method is tenant-safe by construction (rows carry orgId). */
export interface CommsOutboxStore {
  /** Insert unless (orgId, idempotencyKey) exists; same-transaction with the domain write is the point (transactional outbox). */
  enqueue(row: CommsOutboxRow): Promise<{ id: string; duplicate: boolean }>;
  /** Atomically claim up to `limit` PENDING rows with nextAttemptAt <= now and leaseUntil <= now, setting leaseUntil = now + leaseMs (FOR UPDATE SKIP LOCKED). */
  claimDue(now: number, limit: number, leaseMs: number): Promise<CommsOutboxRow[]>;
  /** Final or rescheduled state for a claimed row; also clears the lease. */
  update(id: string, patch: Partial<Pick<CommsOutboxRow, "state" | "attempts" | "nextAttemptAt" | "leaseUntil" | "communicationId" | "acceptStatus" | "lastError">>): Promise<void>;
}
export class MemoryCommsOutbox implements CommsOutboxStore {
  rows: CommsOutboxRow[] = [];
  async enqueue(row: CommsOutboxRow) { const d = this.rows.find((r) => r.orgId === row.orgId && r.idempotencyKey === row.idempotencyKey); if (d) return { id: d.id, duplicate: true }; this.rows.push({ ...row }); return { id: row.id, duplicate: false }; }
  async claimDue(now: number, limit: number, leaseMs: number) {
    const due = this.rows.filter((r) => r.state === "PENDING" && r.nextAttemptAt <= now && r.leaseUntil <= now).sort((a, b) => a.nextAttemptAt - b.nextAttemptAt || a.createdAt - b.createdAt).slice(0, limit);
    for (const r of due) r.leaseUntil = now + leaseMs;
    return due.map((r) => ({ ...r }));
  }
  async update(id: string, patch: Partial<CommsOutboxRow>) { const r = this.rows.find((x) => x.id === id); if (r) Object.assign(r, patch); }
}
/** Reference DDL for products on raw SQL (Radiology, Dental); Nest/Prisma products mirror it as a model. RLS like PROVIDER_STORE_RLS. */
export const COMMS_OUTBOX_DDL = `
create table if not exists comms_outbox (
  id text primary key, org_id text not null, idempotency_key text not null, purpose text not null, request jsonb not null,
  state text not null default 'PENDING' check (state in ('PENDING','SENT','FAILED','EXPIRED')), attempts int not null default 0,
  next_attempt_at timestamptz not null default now(), expires_at timestamptz not null, lease_until timestamptz not null default 'epoch',
  communication_id text, accept_status text, last_error text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (org_id, idempotency_key));
create index if not exists comms_outbox_due on comms_outbox (next_attempt_at) where state = 'PENDING';
-- contact data lives in request.recipient: purge request->'recipient' and request->'variables' when a row is final + 7 days (retention job).
`;

export interface DispatcherOptions { batch?: number; leaseMs?: number; maxAttempts?: number; baseMs?: number; capMs?: number; now?: () => number; random?: () => number; newId?: () => string; onFinal?: (row: CommsOutboxRow, outcome: CommsOutcome | { kind: "expired" }) => void | Promise<void> }
export interface TickStats { claimed: number; sent: number; rejected: number; retried: number; expired: number; skippedCircuitOpen: number }
export class CommsDispatcher {
  private readonly o: Required<Omit<DispatcherOptions, "onFinal">> & Pick<DispatcherOptions, "onFinal">;
  private readonly store: CommsOutboxStore;
  private readonly client: Pick<CommsClient, "send" | "circuitOpen">;
  constructor(store: CommsOutboxStore, client: Pick<CommsClient, "send" | "circuitOpen">, o: DispatcherOptions = {}) {
    this.store = store; this.client = client;
    this.o = { batch: 25, leaseMs: 60_000, maxAttempts: 12, baseMs: 2_000, capMs: 15 * 60_000, now: Date.now, random: Math.random, newId: randomUUID, ...o };
  }
  /** Queue one request (call it inside the domain transaction's store). Fails fast on a malformed request; expiresAt defaults to now + purpose ttl. */
  async enqueue(req: CommsRequest): Promise<{ id: string; duplicate: boolean }> {
    const problem = localProblem(req); if (problem) throw new Error(`COMMS_${problem}`);
    const now = this.o.now();
    const expiresAt = req.expiresAt ? Date.parse(req.expiresAt) : now + (PURPOSE_RUNTIME[req.purpose]?.ttlSeconds ?? 86400) * 1000;
    const notBefore = req.notBefore ? Date.parse(req.notBefore) : now;
    return this.store.enqueue({ id: this.o.newId(), orgId: req.orgId, idempotencyKey: req.idempotencyKey, purpose: req.purpose, request: { ...req, expiresAt: new Date(expiresAt).toISOString() }, state: "PENDING", attempts: 0, nextAttemptAt: Math.min(notBefore, now), expiresAt, leaseUntil: 0, createdAt: now });
  }
  /** One dispatch pass. Safe to run from several instances at once (claim lease); a crash mid-send re-sends after the lease with the SAME idempotency key (hub answers DUPLICATE). */
  async tick(): Promise<TickStats> {
    const st: TickStats = { claimed: 0, sent: 0, rejected: 0, retried: 0, expired: 0, skippedCircuitOpen: 0 };
    const now = this.o.now();
    const rows = await this.store.claimDue(now, this.o.batch, this.o.leaseMs);
    st.claimed = rows.length;
    for (const row of rows) {
      if (row.expiresAt <= this.o.now()) { await this.store.update(row.id, { state: "EXPIRED", leaseUntil: 0, lastError: "EXPIRED" }); st.expired++; await this.o.onFinal?.(row, { kind: "expired" }); continue; }
      if (this.client.circuitOpen) { await this.store.update(row.id, { leaseUntil: 0, nextAttemptAt: this.o.now() + this.o.baseMs }); st.skippedCircuitOpen++; continue; } // hub known down: no attempt spent
      const out = await this.client.send(row.request);
      if (out.kind === "accepted") { await this.store.update(row.id, { state: "SENT", leaseUntil: 0, communicationId: out.communicationId, acceptStatus: out.status, attempts: row.attempts + 1 }); st.sent++; await this.o.onFinal?.(row, out); continue; }
      if (out.kind === "rejected") { await this.store.update(row.id, { state: "FAILED", leaseUntil: 0, lastError: out.code, attempts: row.attempts + 1 }); st.rejected++; await this.o.onFinal?.(row, out); continue; }
      const attempts = row.attempts + 1;
      if (out.code === "CIRCUIT_OPEN") { await this.store.update(row.id, { leaseUntil: 0, nextAttemptAt: this.o.now() + this.o.baseMs, lastError: out.code }); st.skippedCircuitOpen++; continue; }
      if (attempts >= this.o.maxAttempts) { await this.store.update(row.id, { state: "FAILED", leaseUntil: 0, attempts, lastError: `RETRIES_EXHAUSTED:${out.code}` }); st.rejected++; await this.o.onFinal?.(row, out); continue; }
      const delay = Math.max(fullJitterDelay(attempts, this.o.baseMs, this.o.capMs, this.o.random), out.retryAfterMs ?? 0, 1000);
      await this.store.update(row.id, { leaseUntil: 0, attempts, nextAttemptAt: this.o.now() + delay, lastError: out.code }); st.retried++;
    }
    return st;
  }
}

// ───────────────────────────────── safety rule ─────────────────────────────────
/**
 * ADR-101 safety rule: for a purpose with localFallbackRequired (SAFETY_ALERT) the product's own in-app/staff-dashboard alert is written FIRST and awaited; the hub
 * request is only queued (never awaited by the clinical path), so a down hub, an open breaker or a slow provider can never delay or block the local alert.
 * For any other purpose this is simply `queue(req)`. Returns what happened, for the product's audit row.
 */
export async function sendWithLocalFallback(req: CommsRequest, deps: { localAlert: () => Promise<void>; queue: (r: CommsRequest) => Promise<unknown> }): Promise<{ local: boolean; queued: boolean; queueError?: string }> {
  const needsLocal = PURPOSE_RUNTIME[req.purpose]?.localFallbackRequired === true;
  if (needsLocal) await deps.localAlert();
  try { await deps.queue(req); return { local: needsLocal, queued: true }; }
  catch (e) { if (!needsLocal) throw e; return { local: true, queued: false, queueError: e instanceof Error ? e.message.slice(0, 120) : "QUEUE_FAILED" }; }
}

/** Shadow-mode comparison (migration): what the legacy sender would do vs what the hub decided with dryRun=true. Values are channel names and codes only. */
export function shadowDiff(legacy: { channel: CommsChannel | null; suppressed: boolean }, hub: CommsOutcome): { match: boolean; legacyChannel: CommsChannel | null; hubChannel: CommsChannel | null; legacySuppressed: boolean; hubSuppressed: boolean; hubError?: string } {
  if (hub.kind !== "accepted") return { match: false, legacyChannel: legacy.channel, hubChannel: null, legacySuppressed: legacy.suppressed, hubSuppressed: false, hubError: hub.code };
  const hubSuppressed = hub.status === "SUPPRESSED"; const hubChannel = hubSuppressed ? null : (hub.plannedChannels?.[0] ?? null);
  return { match: hubSuppressed === legacy.suppressed && (hubSuppressed || hubChannel === legacy.channel), legacyChannel: legacy.channel, hubChannel, legacySuppressed: legacy.suppressed, hubSuppressed };
}
