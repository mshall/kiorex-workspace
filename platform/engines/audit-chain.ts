// E48 Audit and Compliance: tamper-evident hash chain over an append-only audit log, with sealing and verification over an AuditStore port.
// Pure logic: the only import is the std-lib hash. A product implements AuditStore over its own table (rows in (at, id) order, checkpoints in seq order).
import { createHash } from "node:crypto";

export const GENESIS = "0".repeat(64);

export interface ChainRow { id: string; orgId: string; actorId: string | null; action: string; entityType: string; entityId: string; meta: unknown; at: Date }
export interface Cursor { at: Date; id: string }
export interface Checkpoint { seq: number; upToAt: Date; upToId: string; rowCount: number; chainHash: string; prevChainHash: string }

/** JSON with sorted keys, so the same row always serialises to the same bytes regardless of how the database returned the jsonb. */
export function stableJson(v: unknown): string {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`).join(",")}}`;
}
export const canonicalRow = (r: ChainRow): string => stableJson([r.id, r.orgId, r.actorId, r.action, r.entityType, r.entityId, r.meta ?? null, r.at.toISOString()]);
export const chainStep = (prev: string, r: ChainRow): string => createHash("sha256").update(prev).update("\n").update(canonicalRow(r)).digest("hex");
export function chainOver(start: string, rows: Iterable<ChainRow>): { hash: string; count: number } {
  let h = start, n = 0;
  for (const r of rows) { h = chainStep(h, r); n++; }
  return { hash: h, count: n };
}

/** Storage port. `rows` yields the rows of one org strictly after `after` and up to and including `upTo` (null = unbounded), ordered by (at, id). */
export interface AuditStore {
  checkpoints(orgId: string): Promise<Checkpoint[]>; // ordered by seq ascending
  latestCheckpoint(orgId: string): Promise<Checkpoint | null>;
  rows(orgId: string, after: Cursor | null, upTo: Cursor | null): AsyncIterable<ChainRow>;
  /** Persist the next checkpoint. Return "CONFLICT" when a concurrent seal already took this seq (unique index), so the engine can recompute from the new tip. */
  insertCheckpoint(orgId: string, cp: Checkpoint): Promise<"CREATED" | "CONFLICT">;
}

export type VerifyFailure = { seq: number; reason: "HASH_MISMATCH" | "ROW_COUNT_MISMATCH" | "CHECKPOINT_CHAIN_BROKEN" | "SEQ_GAP" };
export type SealResult =
  | { sealed: true; seq: number; rows: number; upTo: Date; chainHash: string }
  | { sealed: false; reason: "NOTHING_TO_SEAL"; seq: number }
  | { sealed: false; reason: "CONFLICT"; seq: number };

/**
 * Seals every audit row older than `marginMs` (a transaction that started before the cutoff but commits after it would otherwise land inside a sealed range).
 * The caller records its own "audit.seal" audit row from the result.
 */
export async function sealAudit(store: AuditStore, orgId: string, opts: { marginMs: number; now?: () => Date; attempts?: number }): Promise<SealResult> {
  if (!Number.isFinite(opts.marginMs) || opts.marginMs < 0) throw new RangeError("marginMs must be >= 0");
  const now = opts.now ?? (() => new Date());
  let lastSeq = 0;
  for (let attempt = 0; attempt < (opts.attempts ?? 3); attempt++) {
    const prev = await store.latestCheckpoint(orgId);
    lastSeq = prev?.seq ?? 0;
    const cutoff = new Date(now().getTime() - opts.marginMs);
    let h = prev?.chainHash ?? GENESIS, n = 0; let last: ChainRow | null = null;
    for await (const r of store.rows(orgId, prev ? { at: prev.upToAt, id: prev.upToId } : null, null)) {
      if (r.at > cutoff) break;
      h = chainStep(h, r); n++; last = r;
    }
    if (!last) return { sealed: false, reason: "NOTHING_TO_SEAL", seq: lastSeq };
    const cp: Checkpoint = { seq: lastSeq + 1, upToAt: last.at, upToId: last.id, rowCount: n, chainHash: h, prevChainHash: prev?.chainHash ?? GENESIS };
    if ((await store.insertCheckpoint(orgId, cp)) === "CREATED") return { sealed: true, seq: cp.seq, rows: n, upTo: last.at, chainHash: h };
  }
  return { sealed: false, reason: "CONFLICT", seq: lastSeq };
}

/** Recomputes every sealed segment and compares. Rows newer than the last seal are reported as unsealed, never as valid. */
export async function verifyAudit(store: AuditStore, orgId: string, now: () => Date = () => new Date()) {
  const cps = await store.checkpoints(orgId);
  const failures: VerifyFailure[] = []; let sealedRows = 0;
  let prev: Checkpoint | null = null;
  for (const cp of cps) {
    if (cp.seq !== (prev?.seq ?? 0) + 1) failures.push({ seq: cp.seq, reason: "SEQ_GAP" });
    if (cp.prevChainHash !== (prev?.chainHash ?? GENESIS)) failures.push({ seq: cp.seq, reason: "CHECKPOINT_CHAIN_BROKEN" });
    let h = cp.prevChainHash, n = 0;
    for await (const r of store.rows(orgId, prev ? { at: prev.upToAt, id: prev.upToId } : null, { at: cp.upToAt, id: cp.upToId })) { h = chainStep(h, r); n++; }
    if (n !== cp.rowCount) failures.push({ seq: cp.seq, reason: "ROW_COUNT_MISMATCH" });
    else if (h !== cp.chainHash) failures.push({ seq: cp.seq, reason: "HASH_MISMATCH" });
    sealedRows += cp.rowCount; prev = cp;
  }
  let unsealedRows = 0;
  for await (const _ of store.rows(orgId, prev ? { at: prev.upToAt, id: prev.upToId } : null, null)) unsealedRows++;
  return { ok: failures.length === 0, checkpoints: cps.length, sealedRows, unsealedRows, failures, lastSealedAt: prev?.upToAt ?? null, verifiedAt: now().toISOString() };
}

/** In-memory store: test oracle and the reference for product adapters. `tamper` helpers let tests prove detection. */
export class MemoryAuditStore implements AuditStore {
  log: ChainRow[] = []; cps: Array<Checkpoint & { orgId: string }> = [];
  async checkpoints(orgId: string) { return this.cps.filter((c) => c.orgId === orgId).sort((a, b) => a.seq - b.seq); }
  async latestCheckpoint(orgId: string) { const l = await this.checkpoints(orgId); return l[l.length - 1] ?? null; }
  async *rows(orgId: string, after: Cursor | null, upTo: Cursor | null) {
    const gt = (r: ChainRow, c: Cursor) => r.at > c.at || (r.at.getTime() === c.at.getTime() && r.id > c.id);
    for (const r of this.log.filter((x) => x.orgId === orgId).sort((a, b) => a.at.getTime() - b.at.getTime() || (a.id < b.id ? -1 : 1))) {
      if (after && !gt(r, after)) continue;
      if (upTo && gt(r, upTo)) continue;
      yield r;
    }
  }
  async insertCheckpoint(orgId: string, cp: Checkpoint) {
    if (this.cps.some((c) => c.orgId === orgId && c.seq === cp.seq)) return "CONFLICT" as const;
    this.cps.push({ ...cp, orgId }); return "CREATED" as const;
  }
}
