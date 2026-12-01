// E31 test kit: money-path invariants as pure helpers over decimal STRINGS (BigInt scaled integers; no float, no ORM decimal type). A product feeds rows read from
// its own tables (amounts as strings or anything with toString) and the kit asserts the invariants of every ledger the same way.
import assert from "node:assert/strict";

export type Amount = string | number | { toString(): string };
export interface Dec { units: bigint; scale: number }
export function dec(a: Amount): Dec {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(a).trim()); if (!m) throw new Error(`not a decimal: ${String(a)}`);
  const frac = m[3] ?? ""; const u = BigInt(m[2]! + frac); return { units: m[1] ? -u : u, scale: frac.length };
}
const align = (a: Dec, b: Dec) => { const s = Math.max(a.scale, b.scale); return [a.units * 10n ** BigInt(s - a.scale), b.units * 10n ** BigInt(s - b.scale), s] as const; };
export const eq = (a: Amount, b: Amount) => { const [x, y] = align(dec(a), dec(b)); return x === y; };
export const cmp = (a: Amount, b: Amount) => { const [x, y] = align(dec(a), dec(b)); return x < y ? -1 : x > y ? 1 : 0; };
export function sum(values: Iterable<Amount>): string {
  let acc: Dec = { units: 0n, scale: 0 };
  for (const v of values) { const [x, y, s] = align(acc, dec(v)); acc = { units: x + y, scale: s }; }
  const neg = acc.units < 0n; const abs = (neg ? -acc.units : acc.units).toString().padStart(acc.scale + 1, "0");
  return `${neg ? "-" : ""}${acc.scale ? `${abs.slice(0, -acc.scale)}.${abs.slice(-acc.scale)}` : abs}`;
}
/** Significant decimal places, ignoring trailing zeros ("10.500" has 1). */
export const places = (a: Amount): number => { const f = /\.(\d+)$/.exec(String(a)); return f ? f[1]!.replace(/0+$/, "").length : 0; };

/** I1 exact money: every amount has at most `maxPlaces` decimals. */
export function assertExactMoney(label: string, amounts: Iterable<Amount>, maxPlaces = 2) { for (const a of amounts) assert.ok(places(a) <= maxPlaces, `${label}: ${String(a)} has more than ${maxPlaces} decimals`); }
/** I2 balance == sum of entries; optionally every entry has the sign its type requires (e.g. INVOICE > 0, PAYMENT < 0). */
export function assertBalanceMatchesEntries(label: string, balance: Amount, entries: Array<{ type?: string; amount: Amount }>, signRule?: (type: string) => "positive" | "negative" | "any") {
  assert.ok(eq(balance, sum(entries.map((e) => e.amount))), `${label}: balance ${String(balance)} != sum of entries ${sum(entries.map((e) => e.amount))}`);
  assertExactMoney(label, entries.map((e) => e.amount));
  if (signRule) for (const e of entries) { const r = signRule(e.type ?? ""); if (r === "positive") assert.ok(cmp(e.amount, "0") > 0, `${label}: ${e.type} must be positive`); if (r === "negative") assert.ok(cmp(e.amount, "0") < 0, `${label}: ${e.type} must reduce the payable`); }
}
/** I4 limits: a balance stays within [lower, upper] (e.g. a customer credit account within [0, limit]). */
export function assertWithin(label: string, balance: Amount, lower: Amount, upper: Amount) { assert.ok(cmp(balance, lower) >= 0 && cmp(balance, upper) <= 0, `${label}: ${String(balance)} outside [${String(lower)}, ${String(upper)}]`); }
/** I3 idempotent replay: the entry count and balance are unchanged after replaying a request. */
export async function assertReplayPostsNothing(label: string, read: () => Promise<{ entries: number; balance: Amount }>, replay: () => Promise<void>) {
  const a = await read(); await replay(); const b = await read();
  assert.equal(b.entries, a.entries, `${label}: a replay posts nothing`); assert.ok(eq(b.balance, a.balance), `${label}: a replay does not move the balance`);
}
/** I5 cash drawer: expected cash = float + cash sales - cash refunds + credit collected, recomputed independently from rows. */
export const expectedCash = (p: { float: Amount; cashSales: Iterable<Amount>; cashRefunds: Iterable<Amount>; creditCollected?: Iterable<Amount> }): string =>
  sum([p.float, ...p.cashSales, ...[...p.cashRefunds].map((r) => `-${String(r).replace(/^-/, "")}`), ...(p.creditCollected ?? [])]);
/** Payments of a sale cover its total exactly (cash change excepted: overpayment is allowed only when `changeMethod` paid it). */
export function assertPaymentsCover(label: string, total: Amount, payments: Array<{ method: string; amount: Amount }>, changeMethod = "CASH") {
  const paid = sum(payments.map((p) => p.amount)); const over = cmp(paid, total);
  assert.ok(over >= 0, `${label}: paid ${paid} < total ${String(total)}`);
  if (over > 0) assert.ok(payments.some((p) => p.method === changeMethod), `${label}: overpaid without ${changeMethod} to give change from`);
}
