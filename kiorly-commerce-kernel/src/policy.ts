// SUB-01 subscription policy: the pure rules Clinic, Lab and Pharmacy carried as identical copies of `subscription-policy.ts` (same names kept so the
// product swap is mechanical). No prices, tax authorities or legal wording. Deployment overrides come in as JSON (SUBSCRIPTION_POLICY_JSON in the
// product); the kernel never reads the environment.
import type { BillingInterval } from "./price-book.ts";
import { isFree } from "./plans.ts";

export type LapseAction = "DOWNGRADE_TO_LITE";
export interface SubscriptionPolicy {
  autoRenewDefault: boolean; orgMayDisableAutoRenew: boolean;
  renewalReminderDaysBefore: number[];
  /** Charge retry offsets, days after the first failure. */ retryDays: number[];
  /** Days after the first failed charge at which the organisation moves to Lite. */ downgradeAfterDays: number;
  liteReadOnlyGraceDays: number; taxRatePercent: number;
  reminderQuietHours: { start: number; end: number };
}
export const DEFAULT_SUBSCRIPTION_POLICY: Readonly<SubscriptionPolicy> = Object.freeze({
  autoRenewDefault: true, orgMayDisableAutoRenew: true, renewalReminderDaysBefore: [7, 3, 1], retryDays: [1, 3, 7], downgradeAfterDays: 15,
  liteReadOnlyGraceDays: 30, taxRatePercent: 0, reminderQuietHours: { start: 21, end: 8 },
});

const int = (v: unknown, d: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : d);
const days = (v: unknown, d: number[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => typeof x === "number" && x >= 0 && x <= 90).map(Math.floor))].sort((a, b) => b - a) : d);
/** Lenient parse: invalid fields fall back to the defaults, never throw at request time. */
export function parseSubscriptionPolicy(raw: unknown): SubscriptionPolicy {
  const d = DEFAULT_SUBSCRIPTION_POLICY;
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const q = (r.reminderQuietHours ?? {}) as Record<string, unknown>;
  return {
    autoRenewDefault: typeof r.autoRenewDefault === "boolean" ? r.autoRenewDefault : d.autoRenewDefault,
    orgMayDisableAutoRenew: typeof r.orgMayDisableAutoRenew === "boolean" ? r.orgMayDisableAutoRenew : d.orgMayDisableAutoRenew,
    renewalReminderDaysBefore: days(r.renewalReminderDaysBefore, [...d.renewalReminderDaysBefore]),
    retryDays: Array.isArray(r.retryDays) ? days(r.retryDays, [...d.retryDays]).sort((a, b) => a - b) : [...d.retryDays],
    downgradeAfterDays: int(r.downgradeAfterDays, d.downgradeAfterDays, 1, 365),
    liteReadOnlyGraceDays: int(r.liteReadOnlyGraceDays, d.liteReadOnlyGraceDays, 0, 365),
    taxRatePercent: typeof r.taxRatePercent === "number" && r.taxRatePercent >= 0 && r.taxRatePercent <= 100 ? r.taxRatePercent : d.taxRatePercent,
    reminderQuietHours: { start: int(q.start, d.reminderQuietHours.start, 0, 23), end: int(q.end, d.reminderQuietHours.end, 0, 23) },
  };
}
/** Parse a JSON string the product read from its configuration; invalid JSON gives the defaults. */
export function policyFromJson(json: string | undefined | null): SubscriptionPolicy { try { return parseSubscriptionPolicy(json ? JSON.parse(json) : null); } catch { return parseSubscriptionPolicy(null); } }

export const effectiveAutoRenew = (s: { autoRenew: boolean; autoRenewForced: "ON" | "OFF" | null | string }): boolean => (s.autoRenewForced === "ON" ? true : s.autoRenewForced === "OFF" ? false : s.autoRenew);

export type PeriodEndDecision = "RENEW" | "DOWNGRADE_AUTO_RENEW_OFF" | "NONE";
export function decidePeriodEnd(i: { edition: string; autoRenew: boolean; currentPeriodEnd: Date; now: Date }): PeriodEndDecision {
  if (i.currentPeriodEnd > i.now || isFree(i.edition)) return "NONE";
  return i.autoRenew ? "RENEW" : "DOWNGRADE_AUTO_RENEW_OFF";
}

export const DAY_MS = 86_400_000;
/**
 * The next period end. Monthly clamps to the last day of the month (31 Jan -> 28/29 Feb, never 2-3 Mar as Date.setUTCMonth gives), annual keeps 29 Feb
 * only in leap years. Time of day is kept.
 */
export function addPeriod(d: Date, interval: BillingInterval | string): Date {
  const months = interval === "ANNUAL" ? 12 : 1;
  const y = d.getUTCFullYear(); const m = d.getUTCMonth() + months; const ty = y + Math.floor(m / 12); const tm = m % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ty, tm, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
}
/** Tightest due reminder offset only; a tighter one already sent supersedes looser ones. */
export function reminderOffsetsDue(i: { currentPeriodEnd: Date; now: Date; offsets: readonly number[]; alreadySent: readonly number[] }): number[] {
  if (i.currentPeriodEnd <= i.now) return [];
  const left = Math.ceil((i.currentPeriodEnd.getTime() - i.now.getTime()) / DAY_MS);
  const tight = i.alreadySent.length ? Math.min(...i.alreadySent) : Infinity;
  const due = i.offsets.filter((o) => left <= o && !i.alreadySent.includes(o) && o < tight);
  return due.length ? [Math.min(...due)] : [];
}
/** First instant outside the quiet hours (local hours at UTC offset `tz`, default Egypt +2). */
export function nextOutsideQuietHours(now: Date, quiet: { start: number; end: number }, tz = 2): Date {
  const inQ = (d: Date) => { const h = (((d.getUTCHours() + tz) % 24) + 24) % 24; return quiet.start === quiet.end ? false : quiet.start < quiet.end ? h >= quiet.start && h < quiet.end : h >= quiet.start || h < quiet.end; };
  let d = new Date(now); for (let k = 0; k < 25 && inQ(d); k++) d = new Date(d.getTime() + 3_600_000); return d;
}

export type PlanShape = { edition: string; maxUsers: number | null; maxBranches: number | null; capabilities: readonly string[] };
export type DowngradeImpact = {
  fromEdition: string; toEdition: string; lostFeatures: string[];
  reducedLimits: { key: "users" | "branches"; from: number | null; to: number | null; current: number; overBy: number }[];
  dataRetained: true; readOnlyGraceDays: number; restoredOnUpgrade: true;
};
export function computeDowngradeImpact(from: PlanShape, to: PlanShape, usage: { users: number; branches: number }, readOnlyGraceDays: number): DowngradeImpact {
  const lost = from.capabilities.filter((c) => !to.capabilities.includes(c)).sort();
  const limits: DowngradeImpact["reducedLimits"] = [];
  for (const [key, f, t] of [["users", from.maxUsers, to.maxUsers], ["branches", from.maxBranches, to.maxBranches]] as const) {
    if (t != null && (f == null || t < f)) limits.push({ key, from: f, to: t, current: usage[key], overBy: Math.max(0, usage[key] - t) });
  }
  return { fromEdition: from.edition, toEdition: to.edition, lostFeatures: lost, reducedLimits: limits, dataRetained: true, readOnlyGraceDays, restoredOnUpgrade: true };
}
export const liteGraceActive = (s: { downgradedToLiteAt: Date | null; liteReadOnlyGraceUntil: Date | null }, now: Date): boolean => s.downgradedToLiteAt != null && s.liteReadOnlyGraceUntil != null && s.liteReadOnlyGraceUntil > now;
