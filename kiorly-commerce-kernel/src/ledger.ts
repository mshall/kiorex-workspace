// Ledger, credit wallet and Kiorex order settlement seams from the two local kernels (Lab: LedgerPort; Pharmacy: CreditWalletPort, SettlementPort),
// in integer minor units. Pure rules plus ports; the product stores the rows. Records only: no tax-authority content (ADR-011).
import { applyBps, assertMinor } from "./money.ts";

// ───────────────────────────── double-entry ledger ─────────────────────────────
export interface LedgerPostInput { orgId: string; refType: string; refId: string; debit: string; credit: string; amountMinor: number; currency: string; memo?: string }
export interface LedgerPort { post(entry: LedgerPostInput): Promise<void>; balances(orgId: string): Promise<Record<string, Record<string, number>>> }
/** Validates one entry: positive integer amount, two different accounts, a currency, a reference. */
export function validateEntry(e: LedgerPostInput): void {
  assertMinor(e.amountMinor); if (e.amountMinor <= 0) throw new RangeError("a ledger entry moves a positive amount");
  if (!e.debit || !e.credit || e.debit === e.credit) throw new RangeError("debit and credit are two different accounts");
  if (!/^[A-Z]{3}$/.test(e.currency)) throw new RangeError("currency must be ISO 4217");
  if (!e.refType || !e.refId) throw new RangeError("every entry names what it records (refType, refId)");
}
/** Balance per account per currency (debit +, credit -). Per currency the balances always sum to zero (double entry). */
export function ledgerBalances(entries: readonly LedgerPostInput[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const e of entries) { validateEntry(e); const c = (out[e.currency] ??= {}); c[e.debit] = (c[e.debit] ?? 0) + e.amountMinor; c[e.credit] = (c[e.credit] ?? 0) - e.amountMinor; }
  return out;
}
export const ledgerIsBalanced = (b: Record<string, Record<string, number>>): boolean => Object.values(b).every((acc) => Object.values(acc).reduce((s, v) => s + v, 0) === 0);

// ───────────────────────────── credit wallet ─────────────────────────────
export interface WalletEntry { orgId: string; amountMinor: number; currency: string; kind: string; idempotencyKey: string; refType?: string; refId?: string; at: Date }
export interface CreditWalletPort { credit(e: Omit<WalletEntry, "at">): Promise<{ created: boolean }>; balance(orgId: string, currency: string): Promise<number> }
/** Reference wallet: idempotent on (orgId, idempotencyKey); a debit (negative amount) may not take the balance below zero. */
export class MemoryCreditWallet implements CreditWalletPort {
  readonly entries: WalletEntry[] = [];
  private readonly now: () => Date;
  constructor(now: () => Date = () => new Date()) { this.now = now; }
  async credit(e: Omit<WalletEntry, "at">) {
    assertMinor(e.amountMinor); if (e.amountMinor === 0) throw new RangeError("amount must not be zero");
    const prev = this.entries.find((x) => x.orgId === e.orgId && x.idempotencyKey === e.idempotencyKey);
    if (prev) { if (prev.amountMinor !== e.amountMinor || prev.currency !== e.currency) throw new RangeError("idempotency key reused for a different amount"); return { created: false }; }
    if (e.amountMinor < 0 && (await this.balance(e.orgId, e.currency)) + e.amountMinor < 0) throw new RangeError("insufficient wallet balance");
    this.entries.push({ ...e, at: this.now() }); return { created: true };
  }
  async balance(orgId: string, currency: string) { return this.entries.filter((x) => x.orgId === orgId && x.currency === currency).reduce((s, x) => s + x.amountMinor, 0); }
}

// ───────────────────────────── Kiorex order settlement ─────────────────────────────
export interface SettlementEntry { orgId: string; orderRef: string; orderValueMinor: number; currency: string; feeRateBps: number; feeMinor: number }
export interface SettlementPort { recordFulfilledOrder(i: { orgId: string; orderRef: string; orderValueMinor: number; currency: string }): Promise<{ created: boolean; feeMinor: number; feeRateBps: number }>; totals(orgId: string, currency: string): Promise<{ orders: number; feesMinor: number; valueMinor: number }> }
/** Marketplace fee on a fulfilled order: value x rate, half up. The rate is configuration (Pharmacy's 4% is NEEDS_HUMAN); a missing rate is never zero. */
export function orderFee(orderValueMinor: number, feeRateBps: number): number {
  assertMinor(orderValueMinor); if (orderValueMinor < 0) throw new RangeError("order value must be >= 0");
  if (!Number.isInteger(feeRateBps) || feeRateBps < 0 || feeRateBps > 10_000) throw new RangeError("fee rate 0..10000 bps");
  return applyBps(orderValueMinor, feeRateBps);
}
/** Reference settlement: one entry per (orgId, orderRef); a repeat returns the first entry's fee unchanged (the rate in force then). */
export class MemorySettlement implements SettlementPort {
  readonly entries: SettlementEntry[] = [];
  private readonly rateBps: () => number;
  constructor(rateBps: () => number) { this.rateBps = rateBps; }
  async recordFulfilledOrder(i: { orgId: string; orderRef: string; orderValueMinor: number; currency: string }) {
    const ex = this.entries.find((e) => e.orgId === i.orgId && e.orderRef === i.orderRef);
    if (ex) return { created: false, feeMinor: ex.feeMinor, feeRateBps: ex.feeRateBps };
    const rate = this.rateBps(); const fee = orderFee(i.orderValueMinor, rate);
    this.entries.push({ ...i, feeRateBps: rate, feeMinor: fee }); return { created: true, feeMinor: fee, feeRateBps: rate };
  }
  async totals(orgId: string, currency: string) { const xs = this.entries.filter((e) => e.orgId === orgId && e.currency === currency); return { orders: xs.length, feesMinor: xs.reduce((s, e) => s + e.feeMinor, 0), valueMinor: xs.reduce((s, e) => s + e.orderValueMinor, 0) }; }
}
