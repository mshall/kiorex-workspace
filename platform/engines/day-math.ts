// Calendar-day arithmetic on ISO dates (YYYY-MM-DD), UTC only, so the same input gives the same answer on every server. Shared by the vertical engines
// (follow-up reminders, credentials, retention, insurance validity, inventory expiry). No time zones here: products convert to the organisation's local date first.
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86_400_000;

export function isIsoDate(s: unknown): s is string {
  if (typeof s !== "string") return false;
  const m = ISO.exec(s); if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}
export function assertIsoDate(s: unknown, what = "date"): asserts s is string {
  if (!isIsoDate(s)) throw new Error(`${what} must be a calendar date YYYY-MM-DD`);
}
const ms = (s: string) => { assertIsoDate(s); const m = ISO.exec(s)!; return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])); };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export const addDays = (s: string, n: number): string => { if (!Number.isInteger(n)) throw new Error("days must be an integer"); return iso(ms(s) + n * DAY); };
/** Whole days from `a` to `b` (positive when b is later). */
export const daysBetween = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DAY);
/** Add calendar months, clamping to the month's last day (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(s: string, n: number): string {
  if (!Number.isInteger(n)) throw new Error("months must be an integer");
  const m = ISO.exec(s)!; assertIsoDate(s);
  const y = Number(m[1]); const mo = Number(m[2]) - 1 + n; const d = Number(m[3]);
  const ty = y + Math.floor(mo / 12); const tm = ((mo % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return iso(Date.UTC(ty, tm, Math.min(d, last)));
}
export const compareDates = (a: string, b: string): -1 | 0 | 1 => { const x = ms(a); const y = ms(b); return x < y ? -1 : x > y ? 1 : 0; };
export const maxDate = (a: string, b: string): string => (compareDates(a, b) >= 0 ? a : b);
/** The UTC calendar date of an instant (ISO date-time or epoch ms). */
export const dateOf = (t: string | number): string => { const v = typeof t === "number" ? t : Date.parse(t); if (!Number.isFinite(v)) throw new Error("not an instant"); return iso(v); };
