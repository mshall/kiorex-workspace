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
/** A new price: closes the open row at `at` and opens version+1. Returns the rows to write (the product persists both in one transaction). */
export function nextPrice(entries: readonly PriceEntry[], i: { orgId: string; priceListId: string; itemRef: string; amountMinor: number; currency: string; actorId: string; at: Date }): { close: PriceEntry | null; open: PriceEntry } {
  assertMinor(i.amountMinor); if (i.amountMinor < 0) throw new RangeError("a price is >= 0");
  const open = entries.filter((e) => e.orgId === i.orgId && e.priceListId === i.priceListId && e.itemRef === i.itemRef);
  const cur = open.filter((e) => e.effectiveTo === null).sort((a, b) => b.version - a.version)[0] ?? null;
  if (cur && cur.currency !== i.currency) throw new RangeError(`price list item is in ${cur.currency}, not ${i.currency}`);
  const version = Math.max(0, ...open.map((e) => e.version)) + 1;
  return { close: cur ? { ...cur, effectiveTo: i.at } : null, open: { orgId: i.orgId, priceListId: i.priceListId, itemRef: i.itemRef, amountMinor: i.amountMinor, currency: i.currency, version, effectiveFrom: i.at, effectiveTo: null, createdBy: i.actorId } };
}

export type BillingInterval = "MONTHLY" | "ANNUAL";
export interface PlanPrice { edition: string; marketCode: string; interval: BillingInterval; amountMinor: number; currency: string; validFrom: Date; validTo: Date | null }
/** The plan price valid at an instant (latest validFrom wins). Null = not decided (NEEDS_HUMAN): nothing is charged, nothing is shown as a price. */
export function planPriceFor(prices: readonly PlanPrice[], edition: string, marketCode: string, interval: BillingInterval, at: Date): PlanPrice | null {
  return prices.filter((p) => p.edition === edition && p.marketCode === marketCode && p.interval === interval && p.validFrom <= at && (p.validTo === null || p.validTo > at))
    .sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime())[0] ?? null;
}
