// E46 Event and Messaging: idempotent consumer (inbox), retry with backoff and jitter, dead-letter queue, controlled replay.
// Design rule: no exactly-once delivery is assumed. Exactly-once BUSINESS effect comes from (consumer, eventId) dedupe in the same
// store transaction as the handler's effect. This module is the pure reference contract and test oracle for product adapters; it has no I/O.
export interface InboundEvent { id: string; type: string; tenantId: string; correlationId: string; payload: unknown }
export type InboxState = "PROCESSED" | "FAILED" | "DEAD";
export interface InboxRow { consumer: string; eventId: string; state: InboxState; attempts: number; nextAttemptAt: number; lastError?: string; event: InboundEvent }
export interface InboxStore { // a product implements this over its own DB; `run` must make handler effect + inbox write one transaction
  get(consumer: string, eventId: string): InboxRow | undefined;
  run<T>(fn: () => T): T;
  put(row: InboxRow): void;
  dead(consumer: string): InboxRow[];
}
export interface RetryPolicy { maxAttempts: number; baseMs: number; capMs: number; random: () => number }
export const defaultRetry = (random: () => number = Math.random): RetryPolicy => ({ maxAttempts: 5, baseMs: 1000, capMs: 60_000, random });
/** Full-jitter exponential backoff. */
export function backoffMs(attempt: number, p: RetryPolicy): number { return Math.floor(p.random() * Math.min(p.capMs, p.baseMs * 2 ** (attempt - 1))); }

export type Outcome = "APPLIED" | "DUPLICATE_IGNORED" | "RETRY_SCHEDULED" | "DEAD_LETTERED" | "NOT_DUE";
export class Inbox {
  private store: InboxStore; private consumer: string; private handler: (e: InboundEvent) => void; private retry: RetryPolicy; private now: () => number;
  constructor(store: InboxStore, consumer: string, handler: (e: InboundEvent) => void, retry: RetryPolicy, now: () => number = Date.now) {
    this.store = store; this.consumer = consumer; this.handler = handler; this.retry = retry; this.now = now;
  }
  deliver(e: InboundEvent): Outcome {
    const prev = this.store.get(this.consumer, e.id);
    if (prev?.state === "PROCESSED") return "DUPLICATE_IGNORED";
    if (prev?.state === "DEAD") return "DEAD_LETTERED"; // only an explicit replay revives a dead event
    if (prev && prev.nextAttemptAt > this.now()) return "NOT_DUE";
    const attempts = (prev?.attempts ?? 0) + 1;
    try {
      this.store.run(() => { this.handler(e); this.store.put({ consumer: this.consumer, eventId: e.id, state: "PROCESSED", attempts, nextAttemptAt: 0, event: e }); });
      return "APPLIED";
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempts >= this.retry.maxAttempts) { this.store.put({ consumer: this.consumer, eventId: e.id, state: "DEAD", attempts, nextAttemptAt: 0, lastError: msg, event: e }); return "DEAD_LETTERED"; }
      this.store.put({ consumer: this.consumer, eventId: e.id, state: "FAILED", attempts, nextAttemptAt: this.now() + backoffMs(attempts, this.retry), lastError: msg, event: e });
      return "RETRY_SCHEDULED";
    }
  }
  /** Controlled replay: an operator names the event ids (and the actor, recorded by the caller's audit). Resets only DEAD rows; processed rows stay deduped. */
  replay(eventIds: string[], opts: { tenantId?: string } = {}): { revived: string[]; skipped: string[] } {
    const revived: string[] = [], skipped: string[] = [];
    for (const id of eventIds) {
      const r = this.store.get(this.consumer, id);
      if (!r || r.state !== "DEAD" || (opts.tenantId && r.event.tenantId !== opts.tenantId)) { skipped.push(id); continue; }
      this.store.put({ ...r, state: "FAILED", attempts: 0, nextAttemptAt: 0 }); revived.push(id);
    }
    return { revived, skipped };
  }
}
export class MemoryInboxStore implements InboxStore {
  private rows = new Map<string, InboxRow>();
  private k(c: string, id: string) { return `${c}\u0000${id}`; }
  get(c: string, id: string) { return this.rows.get(this.k(c, id)); }
  put(r: InboxRow) { this.rows.set(this.k(r.consumer, r.eventId), r); }
  run<T>(fn: () => T): T { const snap = new Map(this.rows); try { return fn(); } catch (e) { this.rows = snap; throw e; } }
  dead(c: string) { return [...this.rows.values()].filter((r) => r.consumer === c && r.state === "DEAD"); }
}
