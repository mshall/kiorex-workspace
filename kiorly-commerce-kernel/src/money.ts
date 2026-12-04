// Money on the commerce kernel's value path: integer minor units of an ISO 4217 currency, exact decimal strings at the edges, no floating point.
// Tax is a configurable presentation line (percent from the subscription policy); nothing here reports to any tax authority (ADR-011).

const EXPONENT: Readonly<Record<string, number>> = Object.freeze({ EGP: 2, SAR: 2, AED: 2, USD: 2, EUR: 2, GBP: 2, QAR: 2, OMR: 3, KWD: 3, BHD: 3, JOD: 3, JPY: 0 });

export class MoneyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "MoneyError"; this.code = code; }
}
/** Digits after the decimal point; an unknown currency is refused (never guessed as 2). */
export function exponentOf(currency: string): number {
  const e = EXPONENT[currency]; if (e === undefined) throw new MoneyError("UNSUPPORTED_CURRENCY", `currency ${currency} is not configured in the commerce kernel`); return e;
}
export function assertMinor(n: unknown, what = "amountMinor"): asserts n is number {
  if (typeof n !== "number" || !Number.isSafeInteger(n)) throw new MoneyError("NOT_MINOR_UNITS", `${what} must be a safe integer of minor units`);
}
/** "150.50" EGP -> 15050. More fractional digits than the currency has (non-zero) is refused, never rounded. */
export function toMinor(amount: string | number, currency: string): number {
  const e = exponentOf(currency); const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(amount).trim());
  if (!m) throw new MoneyError("BAD_AMOUNT", `not a decimal amount: ${JSON.stringify(amount)}`);
  const frac = m[3] ?? ""; if (frac.length > e && /[1-9]/.test(frac.slice(e))) throw new MoneyError("PRECISION", `${currency} has ${e} decimals; ${amount} would lose precision`);
  const v = Number(BigInt(m[2]!) * 10n ** BigInt(e) + BigInt((frac + "0".repeat(e)).slice(0, e) || "0"));
  if (!Number.isSafeInteger(v)) throw new MoneyError("OVERFLOW", "amount out of range");
  return m[1] ? -v : v;
}
/** 15050 EGP -> "150.50"; 1250 KWD -> "1.250". */
export function toDecimal(minor: number, currency: string): string {
  assertMinor(minor); const e = exponentOf(currency); const neg = minor < 0; const a = String(Math.abs(minor)).padStart(e + 1, "0");
  const s = e ? `${a.slice(0, -e)}.${a.slice(-e)}` : a; return neg ? `-${s}` : s;
}
/** Percent (up to two decimals, e.g. 14 or 14.25) as basis points. */
export function percentToBps(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new MoneyError("BAD_RATE", "percent must be 0..100");
  const bps = Math.round(percent * 100); if (Math.abs(bps - percent * 100) > 1e-6) throw new MoneyError("BAD_RATE", "at most two decimals in a percent rate"); return bps;
}
/** amount x bps / 10000, rounded half up (away from zero), integer arithmetic only. */
export function applyBps(amountMinor: number, bps: number): number {
  assertMinor(amountMinor); if (!Number.isInteger(bps) || bps < 0) throw new MoneyError("BAD_RATE", "bps must be a non-negative integer");
  const neg = amountMinor < 0; const p = BigInt(Math.abs(amountMinor)) * BigInt(bps); const q = (p * 2n + 10_000n) / 20_000n;
  const v = Number(q); return neg ? -v : v;
}
/** A subscription invoice's lines: subtotal + tax = total, always exact. */
export function invoiceLines(subtotalMinor: number, taxRatePercent: number): { subtotalMinor: number; taxMinor: number; totalMinor: number } {
  assertMinor(subtotalMinor, "subtotalMinor"); if (subtotalMinor < 0) throw new MoneyError("NEGATIVE", "subtotal must be >= 0");
  const taxMinor = applyBps(subtotalMinor, percentToBps(taxRatePercent)); return { subtotalMinor, taxMinor, totalMinor: subtotalMinor + taxMinor };
}
