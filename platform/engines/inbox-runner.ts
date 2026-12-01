// E46 Event and Messaging, async runtime over a store port: idempotent consumer with retry, dead-letter and controlled replay, persisted.
// event-inbox.ts is the synchronous reference contract; this is the same state machine over an asynchronous InboxStore a product implements on its own database.
// Exactly-once BUSINESS effect comes from the (consumer, eventId) unique key, never from the transport. Pure logic: no framework, no database client.
import { backoffMs, defaultRetry, type RetryPolicy } from "./event-inbox.ts";

export type InboxOutcome = "APPLIED" | "DUPLICATE_IGNORED" | "RETRY_SCHEDULED" | "DEAD_LETTERED" | "NOT_DUE";
export type InboxRecordState = "PROCESSED" | "FAILED" | "DEAD";
export interface InboxEventIn { orgId: string; consumer: string; eventId: string; eventType: string; payload: unknown }
export interface InboxRecord { orgId: string; consumer: string; eventId: string; eventType: string; state: InboxRecordState; attempts: number; nextAttemptAt: Date; lastError: string | null; payload: unknown }

export interface InboxStore<Tx = unknown> {
  find(consumer: string, eventId: string): Promise<InboxRecord | null>;
  /** Upsert by (consumer, eventId): create the whole record when missing, otherwise update state, attempts, nextAttemptAt and lastError. */
  save(rec: InboxRecord): Promise<void>;
  /**
   * ONE transaction: claim the row first (insert as PROCESSED, or move FAILED -> PROCESSED guarded by `prev.attempts`), then run `handler(tx)`.
   * The unique key serialises concurrent duplicates, so the handler runs for exactly one of them. Return "DUPLICATE" when the claim is lost;
   * a handler error must roll the claim back and propagate.
   */
  applyOnce(e: InboxEventIn, prev: InboxRecord | null, attempts: number, handler: (tx: Tx) => Promise<void>): Promise<"APPLIED" | "DUPLICATE">;
  /** Reset only DEAD rows of this org and consumer to FAILED, due now, attempts 0. Returns how many. */
  resetDead(orgId: string, consumer: string, eventIds: string[]): Promise<number>;
  /** True when an error means "the unique key already exists" (e.g. a database unique violation). Optional. */
  isDuplicateError?(err: unknown): boolean;
}

export interface RunOptions { retry?: RetryPolicy; now?: () => Date; passThrough?: (err: unknown) => boolean }
export type RunResult<T> = { outcome: InboxOutcome; value?: T; retryAfterMs?: number };
const errText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 500);

export class InboxRunner<Tx = unknown> {
  private readonly consumers = new Map<string, (orgId: string, payload: unknown) => Promise<unknown>>();
  private readonly store: InboxStore<Tx>; private readonly defaults: { retry?: RetryPolicy; now?: () => Date };
  constructor(store: InboxStore<Tx>, defaults: { retry?: RetryPolicy; now?: () => Date } = {}) { this.store = store; this.defaults = defaults; }

  /** A flow registers how its dead-lettered events are re-applied by an operator replay (the effect must be idempotent by its natural key). */
  register(consumer: string, effect: (orgId: string, payload: unknown) => Promise<unknown>) { this.consumers.set(consumer, effect); }

  private async fail(e: InboxEventIn, prev: InboxRecord | null, attempts: number, err: unknown, retry: RetryPolicy, now: () => Date) {
    const dead = attempts >= retry.maxAttempts;
    const backoff = backoffMs(attempts, retry);
    await this.store.save({ orgId: e.orgId, consumer: e.consumer, eventId: e.eventId, eventType: e.eventType, state: dead ? "DEAD" : "FAILED", attempts, nextAttemptAt: new Date(now().getTime() + backoff), lastError: errText(err), payload: prev?.payload ?? e.payload });
    return { dead, backoff };
  }

  /** Business effect and inbox row in ONE transaction (the store's applyOnce), so a duplicate or a crash never applies an effect twice. */
  async deliver(e: InboxEventIn, handler: (tx: Tx) => Promise<void>, opts: RunOptions = {}): Promise<InboxOutcome> {
    const retry = opts.retry ?? this.defaults.retry ?? defaultRetry(); const now = opts.now ?? this.defaults.now ?? (() => new Date());
    const prev = await this.store.find(e.consumer, e.eventId);
    if (prev?.state === "PROCESSED") return "DUPLICATE_IGNORED";
    if (prev?.state === "DEAD") return "DEAD_LETTERED";
    if (prev && prev.nextAttemptAt.getTime() > now().getTime()) return "NOT_DUE";
    const attempts = (prev?.attempts ?? 0) + 1;
    try {
      return (await this.store.applyOnce(e, prev, attempts, handler)) === "APPLIED" ? "APPLIED" : "DUPLICATE_IGNORED";
    } catch (err) {
      if (this.store.isDuplicateError?.(err)) return "DUPLICATE_IGNORED";
      const { dead } = await this.fail(e, prev, attempts, err, retry, now);
      return dead ? "DEAD_LETTERED" : "RETRY_SCHEDULED";
    }
  }

  /**
   * Retry bookkeeping for a flow whose effect is ALREADY idempotent by its own natural key and runs in its own transactions, so it cannot join the inbox
   * transaction. The effect runs outside; the outcome is recorded after. Business rejections (`passThrough`, e.g. HTTP 4xx) are NOT failures: they propagate
   * untouched and leave no trace, so the sender's corrected retry is evaluated afresh.
   */
  async run<T>(e: InboxEventIn, effect: () => Promise<T>, opts: RunOptions = {}): Promise<RunResult<T>> {
    const retry = opts.retry ?? this.defaults.retry ?? defaultRetry(); const now = opts.now ?? this.defaults.now ?? (() => new Date());
    const prev = await this.store.find(e.consumer, e.eventId);
    if (prev && prev.orgId !== e.orgId) return { outcome: "DUPLICATE_IGNORED" }; // an event id never crosses organisations
    if (prev?.state === "DEAD") return { outcome: "DEAD_LETTERED" };
    if (prev?.state === "FAILED" && prev.nextAttemptAt.getTime() > now().getTime()) return { outcome: "NOT_DUE", retryAfterMs: prev.nextAttemptAt.getTime() - now().getTime() };
    const attempts = (prev?.attempts ?? 0) + 1;
    try {
      const value = await effect();
      await this.store.save({ orgId: e.orgId, consumer: e.consumer, eventId: e.eventId, eventType: e.eventType, state: "PROCESSED", attempts, nextAttemptAt: prev?.nextAttemptAt ?? now(), lastError: null, payload: prev?.payload ?? e.payload });
      return { outcome: prev?.state === "PROCESSED" ? "DUPLICATE_IGNORED" : "APPLIED", value };
    } catch (err) {
      if (opts.passThrough?.(err)) throw err;
      const { dead, backoff } = await this.fail(e, prev, attempts, err, retry, now);
      return { outcome: dead ? "DEAD_LETTERED" : "RETRY_SCHEDULED", retryAfterMs: backoff };
    }
  }

  /** Controlled replay: the operator names the event ids; only DEAD rows of that org are reset. The caller records who did it in the audit log. */
  replay(orgId: string, consumer: string, eventIds: string[]): Promise<number> { return this.store.resetDead(orgId, consumer, eventIds); }

  /** Reset the named DEAD events of THIS org and re-apply each through its registered consumer; a failure counts as a fresh attempt. */
  async replayAndApply(orgId: string, consumer: string, eventIds: string[], opts: { now?: () => Date } = {}): Promise<{ reset: number; results: Array<{ eventId: string; outcome: InboxOutcome | "NO_CONSUMER" }> }> {
    const effect = this.consumers.get(consumer);
    const reset = await this.replay(orgId, consumer, eventIds);
    if (!effect) return { reset, results: eventIds.map((eventId) => ({ eventId, outcome: "NO_CONSUMER" as const })) };
    const clock = opts.now ?? this.defaults.now ?? (() => new Date());
    const results: Array<{ eventId: string; outcome: InboxOutcome | "NO_CONSUMER" }> = [];
    for (const eventId of eventIds) {
      const row = await this.store.find(consumer, eventId);
      if (!row || row.orgId !== orgId || row.state !== "FAILED") continue;
      const r = await this.run({ orgId, consumer, eventId, eventType: row.eventType, payload: row.payload }, () => effect(orgId, row.payload), { now: () => new Date(clock().getTime() + 86_400_000) });
      results.push({ eventId, outcome: r.outcome });
    }
    return { reset, results };
  }
}

/** In-memory store: test oracle and reference for adapters (no real transaction: a failing handler leaves no row because the claim is written after it). */
export class MemoryInboxRunnerStore implements InboxStore<undefined> {
  rows = new Map<string, InboxRecord>();
  private k(c: string, id: string) { return `${c}\u0000${id}`; }
  async find(c: string, id: string) { const r = this.rows.get(this.k(c, id)); return r ? { ...r } : null; }
  async save(r: InboxRecord) { this.rows.set(this.k(r.consumer, r.eventId), { ...r }); }
  async applyOnce(e: InboxEventIn, prev: InboxRecord | null, attempts: number, handler: (tx: undefined) => Promise<void>) {
    const cur = this.rows.get(this.k(e.consumer, e.eventId));
    if (cur && (!prev || cur.state !== "FAILED" || cur.attempts !== prev.attempts)) return "DUPLICATE" as const;
    this.rows.set(this.k(e.consumer, e.eventId), { orgId: e.orgId, consumer: e.consumer, eventId: e.eventId, eventType: e.eventType, state: "PROCESSED", attempts, nextAttemptAt: new Date(0), lastError: null, payload: e.payload });
    try { await handler(undefined); } catch (err) { if (cur) this.rows.set(this.k(e.consumer, e.eventId), cur); else this.rows.delete(this.k(e.consumer, e.eventId)); throw err; }
    return "APPLIED" as const;
  }
  async resetDead(orgId: string, consumer: string, eventIds: string[]) {
    let n = 0;
    for (const id of eventIds) { const r = this.rows.get(this.k(consumer, id)); if (r && r.orgId === orgId && r.state === "DEAD") { this.rows.set(this.k(consumer, id), { ...r, state: "FAILED", attempts: 0, nextAttemptAt: new Date(), lastError: null }); n++; } }
    return n;
  }
}
