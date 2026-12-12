// V5.1 Part 30 Kiorly internal operations: subscription entitlement, usage/overage, internal revenue classification and support-access guard. Pure.
// Kiorly revenue is its own subscription/fee/usage income, never provider transaction value or marketplace GMV. Unpaid subscriptions never remove access to clinical records.

export type Plan = { id: string; includedUsage: Record<string, number>; features: readonly string[]; priceVersion: string };
export type SubStatus = "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED";
export interface Subscription { orgRef: string; plan: Plan; status: SubStatus; chargeableFeaturesAuthorised: readonly string[] }
export interface Entitlement { allowed: boolean; reason: string; chargeable: boolean }
export const CLINICAL_ACCESS_FEATURES: readonly string[] = ["records.read", "records.write", "emergency.access", "export.own-data"];

/** Past-due or cancelled subscriptions limit new paid features but never clinical record access or the provider's own data export. */
export function entitled(s: Subscription, feature: string): Entitlement {
  if (CLINICAL_ACCESS_FEATURES.includes(feature)) return { allowed: true, reason: "clinical record access is never withheld for billing", chargeable: false };
  if (!s.plan.features.includes(feature)) return { allowed: false, reason: "feature not in plan", chargeable: false };
  if (s.status === "CANCELLED") return { allowed: false, reason: "subscription cancelled", chargeable: false };
  if (s.status === "PAST_DUE") return { allowed: false, reason: "payment overdue; new paid usage paused, records unaffected", chargeable: true };
  const chargeable = !s.plan.features.includes(`${feature}:included`);
  if (chargeable && !s.chargeableFeaturesAuthorised.includes(feature)) return { allowed: false, reason: "chargeable feature not authorised by the customer", chargeable };
  return { allowed: true, reason: "entitled", chargeable };
}
export interface UsageLine { metric: string; used: number }
export interface Overage { metric: string; included: number; used: number; over: number }
export const overage = (s: Subscription, usage: readonly UsageLine[]): Overage[] => usage.map((u) => ({ metric: u.metric, included: s.plan.includedUsage[u.metric] ?? 0, used: u.used, over: Math.max(0, u.used - (s.plan.includedUsage[u.metric] ?? 0)) })).filter((o) => o.over > 0);
/** Estimated charge only, with the price version used. The unit price comes from the pricing configuration, never hard-coded here. */
export function estimateCharge(over: readonly Overage[], unitMinor: Readonly<Record<string, number>>, priceVersion: string): { totalMinor: number; priceVersion: string; basis: "ESTIMATE" } | { status: "NO_PRICE"; metrics: string[] } {
  const missing = over.filter((o) => unitMinor[o.metric] === undefined).map((o) => o.metric); if (missing.length) return { status: "NO_PRICE", metrics: missing };
  return { totalMinor: over.reduce((s, o) => s + o.over * (unitMinor[o.metric] as number), 0), priceVersion, basis: "ESTIMATE" };
}

export type RevenueSource = "SUBSCRIPTION" | "MARKETPLACE_FEE" | "TRANSACTION_FEE" | "AI_USAGE" | "AUTOMATION" | "INTEGRATION" | "PROVIDER_TRANSACTION_VALUE" | "MARKETPLACE_GMV";
export const KIORLY_REVENUE: readonly RevenueSource[] = ["SUBSCRIPTION", "MARKETPLACE_FEE", "TRANSACTION_FEE", "AI_USAGE", "AUTOMATION", "INTEGRATION"];
export function classify(rows: ReadonlyArray<{ source: RevenueSource; amountMinor: number }>): { kiorlyRevenueMinor: number; excludedMinor: number } {
  let k = 0, x = 0; for (const r of rows) { if (KIORLY_REVENUE.includes(r.source)) k += r.amountMinor; else x += r.amountMinor; } return { kiorlyRevenueMinor: k, excludedMinor: x };
}
export interface SupportAccess { supportAgentId: string; orgRef: string; purpose: string; approvedBy: string | null; expiresAt: string | null; now: string }
/** Support never reads provider clinical records by default: needs a stated purpose, a different approver and an unexpired window. */
export function supportMayView(a: SupportAccess): { allowed: boolean; reason: string } {
  if (!a.purpose.trim()) return { allowed: false, reason: "no purpose" };
  if (!a.approvedBy || a.approvedBy === a.supportAgentId) return { allowed: false, reason: "needs approval from someone else" };
  if (!a.expiresAt || a.expiresAt <= a.now) return { allowed: false, reason: "access window missing or expired" };
  return { allowed: true, reason: "time-limited, approved, audited access" };
}
export interface Onboarding { orgRef: string; licenceVerified: boolean; duplicateOrgSuspected: boolean; documentsComplete: boolean; firstTransactionAt: string | null; createdAt: string }
export const onboardingNextStep = (o: Onboarding): string =>
  o.duplicateOrgSuspected ? "HUMAN: resolve possible duplicate organisation" : !o.licenceVerified ? "HUMAN: verify licence (never auto-approved)" : !o.documentsComplete ? "REQUEST: missing documents" : !o.firstTransactionAt ? "GUIDE: first useful transaction" : "DONE";
