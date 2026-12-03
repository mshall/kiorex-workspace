// E39/E46 transactional outbox, async runtime over a store port (G-P1-04: one outbox state machine instead of a copy per product).
// A product enqueues INSIDE the transaction of its state change (the event exists iff the change committed), once per (orgId, dedupeKey),
// and never writes an envelope that fails its contract check. Delivery claims each due row with a lease (parallel workers never send the
// same row twice; a crash lets the lease expire), retries with capped exponential backoff and parks the row as FAILED after maxAttempts
// (the outbound dead-letter queue). An operator replay resets only FAILED rows of ONE organisation. Receivers de-duplicate on eventId.
// Pure logic: no framework, no database client, no network. The product keeps a store adapter and its sender (signing, transport).

export type OutboxState = "PENDING" | "SENT" | "FAILED";
export interface OutboxEnvelope { eventId: string; type: string; aggregateType: string; aggregateId: string; target: string; occurredAt: string; data: Record<string, unknown> }
export interface OutboxRow { id: string; orgId: string; type: string; payload: unknown; attempts: number }
export interface OutboxInsert { id: string; orgId: string; type: string; aggregateType: string; aggregateId: string; target: string; dedupeKey: string; payload: OutboxEnvelope }

export interface OutboxStore<Tx = unknown> {
  /** The row already stored for (orgId, dedupeKey), read in `tx` when given. */
  findByDedupe(orgId: string, dedupeKey: string, tx?: Tx): Promise<{ id: string } | null>;
  /** Insert one PENDING row in `tx` when given (the caller's business transaction). */
  insert(row: OutboxInsert, tx?: Tx): Promise<void>;
  /** PENDING rows due at `now` (nextAttemptAt null or <= now), oldest first. */
  findDue(now: Date, limit: number): Promise<OutboxRow[]>;
  /** Compare-and-set claim: push nextAttemptAt to `leaseUntil` only if the row is still PENDING and due at `now`. True when this caller won. */
  claim(id: string, now: Date, leaseUntil: Date): Promise<boolean>;
  markSent(id: string, at: Date, attempts: number): Promise<void>;
  markFailed(id: string, attempts: number, nextAttemptAt: Date, error: string, dead: boolean): Promise<void>;
  /** Reset FAILED rows of this org among `ids` to PENDING, attempts 0, due now. Returns how many. */
  resetFailed(orgId: string, ids: string[], now: Date): Promise<number>;
  /** True when an error is a unique violation on (orgId, dedupeKey) (a concurrent enqueue won). Optional. */
  isDuplicateError?(err: unknown): boolean;
}

export interface OutboxPolicy { maxAttempts: number; leaseMs: number; backoffMs: (attempts: number) => number; claim: boolean }
/** Pharmacy's historical policy: 8 attempts, 2^n seconds capped at 10 minutes, 2-minute claim lease. */
export const defaultOutboxPolicy = (): OutboxPolicy => ({ maxAttempts: 8, leaseMs: 120_000, backoffMs: (a) => Math.min(2 ** a, 600) * 1000, claim: true });

export type Validate = (type: string, envelope: OutboxEnvelope) => { valid: boolean; errors?: unknown };
export class OutboxContractViolation extends Error {
  readonly type: string; readonly errors: unknown;
  constructor(type: string, errors: unknown) { super(`Outbound ${type} does not match the event contract`); this.name = "OutboxContractViolation"; this.type = type; this.errors = errors; }
}

export interface EnqueueInput { orgId: string; type: string; aggregateType: string; aggregateId: string; target: string; dedupeKey: string; data: Record<string, unknown> }

/** Enqueue once per (orgId, dedupeKey), fail closed on a contract violation (nothing is written). Run it inside the business transaction. */
export async function enqueueOnce<Tx>(store: OutboxStore<Tx>, input: EnqueueInput, deps: { validate: Validate; newId: () => string; now?: () => Date }, tx?: Tx): Promise<{ id: string; created: boolean }> {
  const existing = await store.findByDedupe(input.orgId, input.dedupeKey, tx);
  if (existing) return { id: existing.id, created: false };
  const id = deps.newId();
  const envelope: OutboxEnvelope = { eventId: id, type: input.type, aggregateType: input.aggregateType, aggregateId: input.aggregateId, target: input.target, occurredAt: (deps.now?.() ?? new Date()).toISOString(), data: input.data };
  const v = deps.validate(input.type, envelope);
  if (!v.valid) throw new OutboxContractViolation(input.type, v.errors);
  try {
    await store.insert({ id, orgId: input.orgId, type: input.type, aggregateType: input.aggregateType, aggregateId: input.aggregateId, target: input.target, dedupeKey: input.dedupeKey, payload: envelope }, tx);
  } catch (err) {
    if (!store.isDuplicateError?.(err)) throw err;
    const won = await store.findByDedupe(input.orgId, input.dedupeKey);
    if (!won) throw err;
    return { id: won.id, created: false };
  }
  return { id, created: true };
}

export interface DeliverReport { sent: number; failed: number; dead: number; skipped: number }
const errText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 500);

/** Deliver due rows with `send` (throws = failure). Each row is claimed first, so concurrent runs deliver it once. */
export async function deliverDue(store: OutboxStore, send: (row: OutboxRow) => Promise<void>, opts: { policy?: Partial<OutboxPolicy>; now?: () => Date; limit?: number; onDead?: (row: OutboxRow, attempts: number) => Promise<void> } = {}): Promise<DeliverReport> {
  const p = { ...defaultOutboxPolicy(), ...opts.policy }; const now = opts.now ?? (() => new Date());
  const r: DeliverReport = { sent: 0, failed: 0, dead: 0, skipped: 0 };
  for (const row of await store.findDue(now(), opts.limit ?? 50)) {
    if (p.claim) {
      const t = now();
      if (!(await store.claim(row.id, t, new Date(t.getTime() + p.leaseMs)))) { r.skipped++; continue; }
    }
    const attempts = row.attempts + 1;
    try {
      await send(row);
      await store.markSent(row.id, now(), attempts); r.sent++;
    } catch (err) {
      const dead = attempts >= p.maxAttempts;
      await store.markFailed(row.id, attempts, new Date(now().getTime() + p.backoffMs(attempts)), errText(err), dead);
      r.failed++; if (dead) { r.dead++; await opts.onDead?.(row, attempts); }
    }
  }
  return r;
}

/** Operator replay of the outbound dead-letter queue, scoped to one organisation. The caller audits the result. */
export async function replayFailed(store: OutboxStore, orgId: string, ids: string[], now: () => Date = () => new Date()): Promise<{ reset: number; requested: number }> {
  const unique = [...new Set(ids)];
  return { reset: unique.length ? await store.resetFailed(orgId, unique, now()) : 0, requested: ids.length };
}

/** In-memory store for tests and the reference behaviour. */
export class MemoryOutboxStore implements OutboxStore {
  readonly rows = new Map<string, OutboxInsert & { status: OutboxState; attempts: number; nextAttemptAt: Date | null; lastError: string | null; sentAt: Date | null }>();
  async findByDedupe(orgId: string, dedupeKey: string) { for (const r of this.rows.values()) if (r.orgId === orgId && r.dedupeKey === dedupeKey) return { id: r.id }; return null; }
  async insert(row: OutboxInsert) {
    for (const r of this.rows.values()) if (r.orgId === row.orgId && r.dedupeKey === row.dedupeKey) throw Object.assign(new Error("duplicate"), { code: "DUP" });
    this.rows.set(row.id, { ...row, status: "PENDING", attempts: 0, nextAttemptAt: null, lastError: null, sentAt: null });
  }
  isDuplicateError(err: unknown) { return (err as { code?: string })?.code === "DUP"; }
  async findDue(now: Date, limit: number) {
    return [...this.rows.values()].filter((r) => r.status === "PENDING" && (!r.nextAttemptAt || r.nextAttemptAt <= now)).slice(0, limit).map((r) => ({ id: r.id, orgId: r.orgId, type: r.type, payload: r.payload, attempts: r.attempts }));
  }
  async claim(id: string, now: Date, leaseUntil: Date) {
    const r = this.rows.get(id); if (!r || r.status !== "PENDING" || (r.nextAttemptAt && r.nextAttemptAt > now)) return false;
    r.nextAttemptAt = leaseUntil; return true;
  }
  async markSent(id: string, at: Date, attempts: number) { const r = this.rows.get(id)!; Object.assign(r, { status: "SENT", sentAt: at, attempts, lastError: null }); }
  async markFailed(id: string, attempts: number, nextAttemptAt: Date, error: string, dead: boolean) { const r = this.rows.get(id)!; Object.assign(r, { attempts, nextAttemptAt, lastError: error, status: dead ? "FAILED" : "PENDING" }); }
  async resetFailed(orgId: string, ids: string[], now: Date) {
    let n = 0; for (const id of ids) { const r = this.rows.get(id); if (r && r.orgId === orgId && r.status === "FAILED") { Object.assign(r, { status: "PENDING", attempts: 0, nextAttemptAt: now, lastError: null }); n++; } }
    return n;
  }
}
