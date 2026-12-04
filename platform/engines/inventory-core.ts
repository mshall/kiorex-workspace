// S10 inventory core for clinic consumables (Dental, Radiology, Nurse, Physio): items, lots with expiry, an append-only movement ledger, FEFO picking,
// usage per procedure (kits), min/max reorder suggestions that feed procurement (E27). Pharmacy keeps its own inventory until it is merged (gap table S10).
// Safety: an expired or quarantined lot is never picked or consumed (a safety control, never a flag, ADR-025). Quantities are integers in the item's base unit.
import { addDays, assertIsoDate, compareDates } from "./day-math.ts";
import type { Line } from "./procurement.ts";

export interface StockItem { sku: string; orgRef: string; name: string; unit: string; tracksLots: boolean; tracksExpiry: boolean; min: number; max: number; unitCostMinor?: number; supplierRef?: string }
export type LotState = "AVAILABLE" | "QUARANTINED";
export interface Lot { lotId: string; sku: string; orgRef: string; locationRef: string; lotNo?: string; expiresOn?: string; state: LotState }
export type MovementKind = "RECEIVE" | "CONSUME" | "ADJUST" | "TRANSFER_OUT" | "TRANSFER_IN" | "EXPIRE" | "RETURN_TO_SUPPLIER";
export interface Movement { seq: number; orgRef: string; lotId: string; sku: string; locationRef: string; kind: MovementKind; qty: number; at: string; byRef: string; reason?: string; procedureRef?: string; idempotencyKey: string }

export class InventoryError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "InventoryError"; this.code = code; }
}
const bad = (code: string, m: string): never => { throw new InventoryError(code, m); };
const posInt = (n: number, what: string) => { if (!Number.isSafeInteger(n) || n <= 0) bad("INVENTORY_BAD_QTY", `${what} must be a positive integer`); };

/** Kit (bill of materials) for one procedure: what one performance consumes. */
export interface Kit { procedureCode: string; orgRef: string; lines: Array<{ sku: string; qty: number }> }

export class Inventory {
  private items = new Map<string, StockItem>();
  private lots = new Map<string, Lot>();
  private ledger: Movement[] = [];
  private keys = new Set<string>();
  private seq = 0;
  private k = (orgRef: string, sku: string) => `${orgRef}\u0000${sku}`;
  defineItem(i: StockItem): void {
    if (!Number.isInteger(i.min) || !Number.isInteger(i.max) || i.min < 0 || i.max < i.min) bad("INVENTORY_BAD_LEVELS", "0 <= min <= max, integers");
    if (i.tracksExpiry && !i.tracksLots) bad("INVENTORY_BAD_ITEM", "expiry is tracked per lot");
    this.items.set(this.k(i.orgRef, i.sku), { ...i });
  }
  item(orgRef: string, sku: string): StockItem | undefined { return this.items.get(this.k(orgRef, sku)); }
  lot(orgRef: string, lotId: string): Lot | undefined { const l = this.lots.get(lotId); return l && l.orgRef === orgRef ? l : undefined; }
  movements(orgRef: string): readonly Movement[] { return this.ledger.filter((m) => m.orgRef === orgRef); }
  /** On hand per lot from the ledger (the ledger is the only truth; nothing stores a running balance that could drift). */
  onHandLot(orgRef: string, lotId: string): number { let q = 0; for (const m of this.ledger) if (m.orgRef === orgRef && m.lotId === lotId) q += m.qty; return q; }
  onHand(orgRef: string, sku: string, locationRef?: string): number {
    let q = 0; for (const m of this.ledger) if (m.orgRef === orgRef && m.sku === sku && (!locationRef || m.locationRef === locationRef)) q += m.qty; return q;
  }
  private post(m: Omit<Movement, "seq">): Movement | null {
    const key = `${m.orgRef}\u0000${m.idempotencyKey}`; if (this.keys.has(key)) return null; // retried request: nothing posted twice
    this.keys.add(key); const mv = { ...m, seq: ++this.seq }; this.ledger.push(mv); return mv;
  }
  /** Goods received into a location; lot number and expiry are required when the item tracks them. */
  receive(r: { orgRef: string; sku: string; locationRef: string; qty: number; lotNo?: string; expiresOn?: string; at: string; byRef: string; idempotencyKey: string; lotId: string }): Lot {
    const it = this.item(r.orgRef, r.sku) ?? bad("INVENTORY_UNKNOWN_ITEM", r.sku); posInt(r.qty, "qty");
    if (it.tracksLots && !r.lotNo) bad("INVENTORY_LOT_REQUIRED", `${r.sku} needs a lot number`);
    if (it.tracksExpiry) { if (!r.expiresOn) bad("INVENTORY_EXPIRY_REQUIRED", `${r.sku} needs an expiry date`); assertIsoDate(r.expiresOn, "expiresOn"); }
    if (this.keys.has(`${r.orgRef}\u0000${r.idempotencyKey}`)) return this.lots.get(r.lotId)!;
    const lot: Lot = { lotId: r.lotId, sku: r.sku, orgRef: r.orgRef, locationRef: r.locationRef, ...(r.lotNo ? { lotNo: r.lotNo } : {}), ...(r.expiresOn ? { expiresOn: r.expiresOn } : {}), state: "AVAILABLE" };
    if (this.lots.has(r.lotId)) bad("INVENTORY_DUPLICATE_LOT", r.lotId);
    this.lots.set(lot.lotId, lot);
    this.post({ orgRef: r.orgRef, lotId: lot.lotId, sku: r.sku, locationRef: r.locationRef, kind: "RECEIVE", qty: r.qty, at: r.at, byRef: r.byRef, idempotencyKey: r.idempotencyKey });
    return lot;
  }
  setLotState(orgRef: string, lotId: string, state: LotState): void { const l = this.lot(orgRef, lotId) ?? bad("INVENTORY_UNKNOWN_LOT", lotId); l.state = state; }
  private usable(l: Lot, on: string): boolean { return l.state === "AVAILABLE" && (!l.expiresOn || compareDates(on, l.expiresOn) <= 0); }
  /** First-expiry-first-out pick across usable lots in a location; lots without expiry come last, oldest receipt first. Refuses when stock is short. */
  pickFefo(orgRef: string, sku: string, locationRef: string, qty: number, on: string): Array<{ lotId: string; qty: number }> {
    posInt(qty, "qty"); assertIsoDate(on, "on");
    const lots = [...this.lots.values()].filter((l) => l.orgRef === orgRef && l.sku === sku && l.locationRef === locationRef && this.usable(l, on));
    const firstSeq = (id: string) => this.ledger.find((m) => m.lotId === id)?.seq ?? 0;
    lots.sort((a, b) => (a.expiresOn && b.expiresOn ? compareDates(a.expiresOn, b.expiresOn) : a.expiresOn ? -1 : b.expiresOn ? 1 : 0) || firstSeq(a.lotId) - firstSeq(b.lotId));
    const out: Array<{ lotId: string; qty: number }> = []; let left = qty;
    for (const l of lots) { if (!left) break; const have = this.onHandLot(orgRef, l.lotId); if (have <= 0) continue; const take = Math.min(have, left); out.push({ lotId: l.lotId, qty: take }); left -= take; }
    if (left > 0) bad("INVENTORY_SHORT", `${sku}: ${qty - left} usable of ${qty} needed at ${locationRef}`);
    return out;
  }
  /** Consume from a named lot (barcode scan) or by FEFO. An expired or quarantined lot is refused, never consumed. */
  consume(c: { orgRef: string; sku: string; locationRef: string; qty: number; on: string; at: string; byRef: string; idempotencyKey: string; lotId?: string; procedureRef?: string }): Movement[] {
    posInt(c.qty, "qty");
    if (this.keys.has(`${c.orgRef}\u0000${c.idempotencyKey}:0`)) return this.ledger.filter((m) => m.orgRef === c.orgRef && m.idempotencyKey.startsWith(`${c.idempotencyKey}:`));
    let picks: Array<{ lotId: string; qty: number }>;
    if (c.lotId) {
      const l = this.lot(c.orgRef, c.lotId) ?? bad("INVENTORY_UNKNOWN_LOT", c.lotId);
      if (l.sku !== c.sku || l.locationRef !== c.locationRef) bad("INVENTORY_LOT_MISMATCH", "lot is another item or location");
      if (l.state !== "AVAILABLE") bad("INVENTORY_LOT_QUARANTINED", `lot ${l.lotNo ?? l.lotId} is quarantined`);
      if (l.expiresOn && compareDates(c.on, l.expiresOn) > 0) bad("INVENTORY_LOT_EXPIRED", `lot ${l.lotNo ?? l.lotId} expired on ${l.expiresOn}`);
      if (this.onHandLot(c.orgRef, l.lotId) < c.qty) bad("INVENTORY_SHORT", `lot ${l.lotNo ?? l.lotId} has ${this.onHandLot(c.orgRef, l.lotId)}`);
      picks = [{ lotId: l.lotId, qty: c.qty }];
    } else picks = this.pickFefo(c.orgRef, c.sku, c.locationRef, c.qty, c.on);
    return picks.map((p, n) => this.post({ orgRef: c.orgRef, lotId: p.lotId, sku: c.sku, locationRef: c.locationRef, kind: "CONSUME", qty: -p.qty, at: c.at, byRef: c.byRef, idempotencyKey: `${c.idempotencyKey}:${n}`, ...(c.procedureRef ? { procedureRef: c.procedureRef } : {}) })!);
  }
  /** Consumes one procedure's kit (all lines or none: shortage on any line refuses the whole kit before anything is posted). */
  consumeKit(kit: Kit, c: { orgRef: string; locationRef: string; on: string; at: string; byRef: string; procedureRef: string; idempotencyKey: string }): Movement[] {
    if (kit.orgRef !== c.orgRef) bad("INVENTORY_CROSS_ORG", "kit belongs to another organisation");
    if (this.keys.has(`${c.orgRef}\u0000${c.idempotencyKey}:k0:0`)) return this.ledger.filter((m) => m.orgRef === c.orgRef && m.idempotencyKey.startsWith(`${c.idempotencyKey}:k`)); // retried kit
    for (const l of kit.lines) this.pickFefo(c.orgRef, l.sku, c.locationRef, l.qty, c.on); // dry run: throws on any shortage
    return kit.lines.flatMap((l, n) => this.consume({ orgRef: c.orgRef, sku: l.sku, locationRef: c.locationRef, qty: l.qty, on: c.on, at: c.at, byRef: c.byRef, procedureRef: c.procedureRef, idempotencyKey: `${c.idempotencyKey}:k${n}` }));
  }
  /** Stock count correction with a mandatory reason; never drives a lot below zero. */
  adjust(a: { orgRef: string; lotId: string; delta: number; reason: string; at: string; byRef: string; idempotencyKey: string }): Movement | null {
    const l = this.lot(a.orgRef, a.lotId) ?? bad("INVENTORY_UNKNOWN_LOT", a.lotId);
    if (!Number.isSafeInteger(a.delta) || a.delta === 0) bad("INVENTORY_BAD_QTY", "delta must be a non-zero integer"); if (!a.reason.trim()) bad("INVENTORY_REASON_REQUIRED", "adjustments need a reason");
    if (this.onHandLot(a.orgRef, a.lotId) + a.delta < 0) bad("INVENTORY_NEGATIVE", "adjustment would make the lot negative");
    return this.post({ orgRef: a.orgRef, lotId: l.lotId, sku: l.sku, locationRef: l.locationRef, kind: "ADJUST", qty: a.delta, at: a.at, byRef: a.byRef, reason: a.reason, idempotencyKey: a.idempotencyKey });
  }
  /** Writes off every expired lot with stock (movement EXPIRE), so expired stock leaves the shelf count and is never offered again. */
  expireLots(orgRef: string, on: string, at: string, byRef: string): Movement[] {
    const out: Movement[] = [];
    for (const l of this.lots.values()) {
      if (l.orgRef !== orgRef || !l.expiresOn || compareDates(on, l.expiresOn) <= 0) continue;
      const q = this.onHandLot(orgRef, l.lotId); if (q <= 0) continue;
      const m = this.post({ orgRef, lotId: l.lotId, sku: l.sku, locationRef: l.locationRef, kind: "EXPIRE", qty: -q, at, byRef, reason: `expired ${l.expiresOn}`, idempotencyKey: `expire:${l.lotId}:${on}` }); if (m) out.push(m);
    }
    return out;
  }
  /** Lots with stock that expire within `days` (the near-expiry list), soonest first. */
  nearExpiry(orgRef: string, on: string, days: number): Array<{ lotId: string; sku: string; lotNo?: string; expiresOn: string; qty: number }> {
    const until = addDays(on, days); const out: Array<{ lotId: string; sku: string; lotNo?: string; expiresOn: string; qty: number }> = [];
    for (const l of this.lots.values()) { if (l.orgRef !== orgRef || !l.expiresOn) continue; if (compareDates(l.expiresOn, on) < 0 || compareDates(l.expiresOn, until) > 0) continue; const q = this.onHandLot(orgRef, l.lotId); if (q > 0) out.push({ lotId: l.lotId, sku: l.sku, ...(l.lotNo ? { lotNo: l.lotNo } : {}), expiresOn: l.expiresOn, qty: q }); }
    return out.sort((a, b) => compareDates(a.expiresOn, b.expiresOn));
  }
  /** Min/max reorder: items at or below min are topped up to max, counting only usable stock (expired and quarantined lots do not count). Lines feed procurement (E27). */
  reorderSuggestions(orgRef: string, on: string): Array<Line & { supplierRef?: string; onHand: number }> {
    const out: Array<Line & { supplierRef?: string; onHand: number }> = [];
    for (const it of this.items.values()) {
      if (it.orgRef !== orgRef) continue;
      let usable = 0; for (const l of this.lots.values()) if (l.orgRef === orgRef && l.sku === it.sku && this.usable(l, on)) usable += Math.max(0, this.onHandLot(orgRef, l.lotId));
      if (usable <= it.min) out.push({ sku: it.sku, qty: it.max - usable, unitMinor: it.unitCostMinor ?? 0, ...(it.supplierRef ? { supplierRef: it.supplierRef } : {}), onHand: usable });
    }
    return out.filter((x) => x.qty > 0).sort((a, b) => (a.sku < b.sku ? -1 : 1));
  }
  /** Usage per procedure over a period: what each procedure actually consumed (from CONSUME movements tagged with procedureRef). */
  usageByProcedure(orgRef: string, from: string, to: string): Record<string, Record<string, number>> {
    const out: Record<string, Record<string, number>> = {};
    for (const m of this.ledger) { if (m.orgRef !== orgRef || m.kind !== "CONSUME" || !m.procedureRef) continue; const d = m.at.slice(0, 10); if (d < from || d > to) continue; const p = (out[m.procedureRef] ??= {}); p[m.sku] = (p[m.sku] ?? 0) - m.qty; }
    return out;
  }
}
