// V4.2 daily and weekly business briefings, Arabic and English. The in-app text is rendered here; outbound messages go ONLY through MessagingHub
// (ADR-101) as template key + variables (products never send rendered text), with dryRun on unless the product deliberately turns it off.
import { createHash } from "node:crypto";
import { METRICS, type FiScope, type MetricValue } from "./fi-metrics.ts";
import type { Finding } from "./fi-detectors.ts";
import { valueSummary, type ActionItem } from "./fi-action-center.ts";
import type { CommsRequest } from "./comms-client.ts";

export type Locale = "ar" | "en";
export interface Briefing { cadence: "daily" | "weekly"; locale: Locale; dir: "rtl" | "ltr"; scope: FiScope; headline: string; lines: string[]; text: string; variables: Record<string, string | number> }

const THREE_DECIMALS = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);
/** Latin digits, with the currency's minor-unit places. */
export const money = (minor: number, currency: string) => {
  const places = THREE_DECIMALS.has(currency) ? 3 : 2, unit = 10 ** places, abs = Math.abs(minor);
  return `${minor < 0 ? "-" : ""}${Math.floor(abs / unit)}.${String(abs % unit).padStart(places, "0")} ${currency}`;
};

const T = {
  en: { daily: "Daily business briefing", weekly: "Weekly business briefing", na: "not available", est: "estimate", attention: "Items needing attention", waiting: "Actions waiting for verification", verified: "Verified value delivered", period: "Period" },
  ar: { daily: "الملخص اليومي للأعمال", weekly: "الملخص الأسبوعي للأعمال", na: "غير متاح", est: "تقديري", attention: "بنود تحتاج انتباهك", waiting: "إجراءات في انتظار التحقق", verified: "القيمة المحققة بعد التحقق", period: "الفترة" },
} as const;
const HEADLINE_METRICS = ["FI.REV.NET", "FI.CASH.COLLECTED", "FI.MARGIN.GROSS", "FI.AR.OUTSTANDING", "FI.PROFIT.NET"] as const;

export function buildBriefing(i: { cadence: "daily" | "weekly"; locale: Locale; scope: FiScope; metrics: readonly MetricValue[]; findings: readonly Finding[]; actions: readonly ActionItem[] }): Briefing {
  const t = T[i.locale];
  const lines = [`${t.period}: ${i.scope.from} - ${i.scope.to}`];
  const variables: Record<string, string | number> = { from: i.scope.from, to: i.scope.to, currency: i.scope.currency };
  for (const id of HEADLINE_METRICS) {
    const m = i.metrics.find((x) => x.id === id);
    const value = !m || m.valueMinor === null ? t.na : money(m.valueMinor, m.currency) + (m.nature === "ESTIMATED" ? ` (${t.est})` : "");
    lines.push(`${METRICS[id].name[i.locale]}: ${value}`);
    variables[id.toLowerCase().replace(/\./g, "_")] = value;
  }
  const v = valueSummary(i.actions, i.scope.currency);
  lines.push(`${t.attention}: ${i.findings.length}`, `${t.waiting}: ${v.awaitingVerificationCount}`, `${t.verified}: ${money(v.verifiedRealisedMinor, i.scope.currency)}`);
  variables.attention_count = i.findings.length;
  variables.awaiting_verification = v.awaitingVerificationCount;
  variables.verified_value = money(v.verifiedRealisedMinor, i.scope.currency);
  return { cadence: i.cadence, locale: i.locale, dir: i.locale === "ar" ? "rtl" : "ltr", scope: i.scope, headline: t[i.cadence], lines, text: [t[i.cadence], ...lines].join("\n"), variables };
}

/** One message per organisation, branch, period, cadence and recipient (idempotent end to end). The recipient must already be authorised to see this scope. */
export function toCommsRequest(b: Briefing, recipient: CommsRequest["recipient"], consent: CommsRequest["consent"], options: { dryRun?: boolean } = {}): CommsRequest {
  const key = createHash("sha256").update(JSON.stringify([b.scope.orgRef, b.scope.branchRef ?? "", b.scope.currency, b.scope.from, b.scope.to, b.cadence, recipient.ref])).digest("hex").slice(0, 40);
  return {
    idempotencyKey: `fi-brief:${key}`, orgId: b.scope.orgRef, ...(b.scope.branchRef ? { branchId: b.scope.branchRef } : {}), purpose: "STAFF_ALERT",
    templateKey: `fi.briefing.${b.cadence}`, locale: b.locale, recipient, variables: b.variables, consent, dryRun: options.dryRun ?? true,
  };
}
