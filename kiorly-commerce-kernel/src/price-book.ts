// Price book (E24): versioned price-list entries and plan prices with validity windows. Pure functions over rows the product stores, so the same rules
// hold in every product: the newest version valid at the instant wins, an explicit list beats the default list, and "no price" is null (never zero).
import { assertMinor } from "./money.ts";

export interface PriceEntry { orgId: string; priceListId: string; itemRef: string; amountMinor: number; currency: string; version: number; effectiveFrom: Date; effectiveTo: Date | null; createdBy: string }
export interface PriceList { id: string; orgId: string; isDefault: boolean; active: boolean }
export interface PriceQuery { orgId: string; itemRef: string; priceListId?: string | null; at?: Date }

const validAt = (e: PriceEntry, at: Date) => e.effectiveFrom <= at && (e.effectiveTo === null || e.effectiveTo > at);
/** The price of an item: the requested list first, then the organisation's active default list. Null when neither has a valid row. */
export function resolvePrice(lists: readonly PriceList[], entries: readonly PriceEntry[], q: PriceQuery): { amountMinor: number; currency: string; priceListId: string; version: number } | null {
  const at = q.at ?? new Date(); const order: string[] = [];
  if (q.priceListId && lists.some((l) => l.id === q.priceListId && l.orgId === q.orgId && l.active)) order.push(q.priceListId);
  const def = lists.find((l) => l.orgId === q.orgId && l.isDefault && l.active); if (def && !order.includes(def.id)) order.push(def.id);
  for (const id of order) {
    const row = entries.filter((e) => e.orgId === q.orgId && e.priceListId === id && e.itemRef === q.itemRef && validAt(e, at)).sort((a, b) => b.version - a.version)[0];
    if (row) return { amountMinor: row.amountMinor, currency: row.currency, priceListId: id, version: row.version };
  }
  return null;
}
export class PriceBookError extends Error {
  readonly code: "PRICE_NOT_AFTER_LATEST" | "PRICE_CURRENCY_MISMATCH" | "PRICE_NEGATIVE";
  readonly details: Record<string, unknown>;
  constructor(code: PriceBookError["code"], message: string, details: Record<string, unknown> = {}) { super(message); this.name = "PriceBookError"; this.code = code; this.details = details; }
}
export type NextPriceResult = { close: PriceEntry | null; open: PriceEntry; unchanged: false } | { close: null; open: null; unchanged: true };
/**
 * A new price version: closes the open row at `at` and opens version + 1 (the product writes both in one transaction).
 * Append-only: `at` must be strictly after the newest existing version's effectiveFrom, otherwise PriceBookError PRICE_NOT_AFTER_LATEST
 * { newestEffectiveFrom, newestVersion } (HTTP 409 in the product), so a row can never end before it starts. With `skipUnchanged`, the same amount and
 * currency as the open row returns { unchanged: true } and nothing is written (bulk updates).
 */
export function nextPrice(entries: readonly PriceEntry[], i: { orgId: string; priceListId: string; itemRef: string; amountMinor: number; currency: string; actorId: string; at: Date }, opts?: { skipUnchanged?: false }): { close: PriceEntry | null; open: PriceEntry; unchanged: false };
export function nextPrice(entries: readonly PriceEntry[], i: { orgId: string; priceListId: string; itemRef: string; amountMinor: number; currency: string; actorId: string; at: Date }, opts: { skipUnchanged: true }): NextPriceResult;
export function nextPrice(entries: readonly PriceEntry[], i: { orgId: string; priceListId: string; itemRef: string; amountMinor: number; currency: string; actorId: string; at: Date }, opts: { skipUnchanged?: boolean } = {}): NextPriceResult {
  assertMinor(i.amountMinor); if (i.amountMinor < 0) throw new PriceBookError("PRICE_NEGATIVE", "a price is >= 0");
  const rows = entries.filter((e) => e.orgId === i.orgId && e.priceListId === i.priceListId && e.itemRef === i.itemRef);
  const cur = rows.filter((e) => e.effectiveTo === null).sort((a, b) => b.version - a.version)[0] ?? null;
  if (cur && cur.currency !== i.currency) throw new PriceBookError("PRICE_CURRENCY_MISMATCH", `price list item is in ${cur.currency}, not ${i.currency}`, { currency: cur.currency });
  if (opts.skipUnchanged && cur && cur.amountMinor === i.amountMinor) return { close: null, open: null, unchanged: true };
  const newest = [...rows].sort((a, b) => b.version - a.version)[0];
  if (newest && i.at.getTime() <= newest.effectiveFrom.getTime()) throw new PriceBookError("PRICE_NOT_AFTER_LATEST", `a new price must start after ${newest.effectiveFrom.toISOString()} (version ${newest.version})`, { newestEffectiveFrom: newest.effectiveFrom.toISOString(), newestVersion: newest.version });
  const version = (newest?.version ?? 0) + 1;
  return { close: cur ? { ...cur, effectiveTo: i.at } : null, open: { orgId: i.orgId, priceListId: i.priceListId, itemRef: i.itemRef, amountMinor: i.amountMinor, currency: i.currency, version, effectiveFrom: i.at, effectiveTo: null, createdBy: i.actorId }, unchanged: false };
}

export type BillingInterval = "MONTHLY" | "ANNUAL";
export interface PlanPrice { edition: string; marketCode: string; interval: BillingInterval; amountMinor: number; currency: string; validFrom: Date; validTo: Date | null }
/** The plan price valid at an instant (latest validFrom wins). Null = not decided (NEEDS_HUMAN): nothing is charged, nothing is shown as a price. */
export function planPriceFor(prices: readonly PlanPrice[], edition: string, marketCode: string, interval: BillingInterval, at: Date): PlanPrice | null {
  return prices.filter((p) => p.edition === edition && p.marketCode === marketCode && p.interval === interval && p.validFrom <= at && (p.validTo === null || p.validTo > at))
    .sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime())[0] ?? null;
}

export type NextPlanPriceResult = { close: PlanPrice | null; open: PlanPrice; unchanged: false } | { close: null; open: null; unchanged: true };
/**
 * A new plan price for (edition, marketCode, interval), with the same append-only rule as nextPrice: `at` must be strictly after the newest validFrom
 * (PriceBookError PRICE_NOT_AFTER_LATEST { newestEffectiveFrom, newestVersion }, where the version is the row's position in time, 1-based). The open row
 * (validTo null) is closed at `at`. With `skipUnchanged`, the same amount and currency returns { unchanged: true }.
 */
export function nextPlanPrice(prices: readonly PlanPrice[], i: { edition: string; marketCode: string; interval: BillingInterval; amountMinor: number; currency: string; at: Date }, opts: { skipUnchanged?: boolean } = {}): NextPlanPriceResult {
  assertMinor(i.amountMinor); if (i.amountMinor < 0) throw new PriceBookError("PRICE_NEGATIVE", "a price is >= 0");
  const rows = prices.filter((p) => p.edition === i.edition && p.marketCode === i.marketCode && p.interval === i.interval).sort((a, b) => a.validFrom.getTime() - b.validFrom.getTime());
  const cur = rows.filter((p) => p.validTo === null).at(-1) ?? null;
  if (cur && cur.currency !== i.currency) throw new PriceBookError("PRICE_CURRENCY_MISMATCH", `plan price is in ${cur.currency}, not ${i.currency}`, { currency: cur.currency });
  if (opts.skipUnchanged && cur && cur.amountMinor === i.amountMinor) return { close: null, open: null, unchanged: true };
  const newest = rows.at(-1);
  if (newest && i.at.getTime() <= newest.validFrom.getTime()) throw new PriceBookError("PRICE_NOT_AFTER_LATEST", `a new plan price must start after ${newest.validFrom.toISOString()}`, { newestEffectiveFrom: newest.validFrom.toISOString(), newestVersion: rows.length });
  return { close: cur ? { ...cur, validTo: i.at } : null, open: { edition: i.edition, marketCode: i.marketCode, interval: i.interval, amountMinor: i.amountMinor, currency: i.currency, validFrom: i.at, validTo: null }, unchanged: false };
}
