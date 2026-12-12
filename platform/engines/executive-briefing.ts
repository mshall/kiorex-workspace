// V5.1 executive briefings (Parts 21, 120-123): morning, end-of-day, weekly and monthly. Extends the V4.2 financial briefing (fi-briefing, ADR-101) with operations content.
// Rules: the organisation's own business timezone defines "today"; unresolved issues, failed automations and critical exceptions are ALWAYS listed (a briefing may not
// hide a problem to look good); each recipient sees only what their role may see; clinical detail is excluded unless the role is authorised; sends are idempotent per
// organisation, day, cadence and recipient and go through MessagingHub as template + variables with dryRun on by default. Pure, I/O-free (ADR-100).
import { createHash } from "node:crypto";
import type { CommsRequest } from "./comms-client.ts";

export type Cadence = "morning" | "end_of_day" | "weekly" | "monthly";
export type Role = "OWNER" | "MANAGER" | "FINANCE" | "CLINICAL_LEAD" | "RECEPTION";
export interface OpsFacts {
  orgRef: string; branchRef?: string; timezone: string;
  appointmentsToday: number; staffOnDuty: number; capacityUsedPct: number | null;
  cashReconciliationStatus: "NOT_STARTED" | "IN_PROGRESS" | "RECONCILED" | "DIFFERENCE"; financialExceptions: number; lowStockItems: number;
  pendingApprovals: number; criticalExceptions: number; integrationFailures: number; automationsCompleted: number; automationFailures: number;
  openCustomerRequests: number; pendingClinicalApprovals: number; tomorrowAppointments: number; tomorrowStaffGaps: number;
  clinicalHighlights?: string[];
}
export interface BriefingLine { text: string; severity: "OK" | "ATTENTION" | "CRITICAL" }
export interface ExecutiveBriefing { cadence: Cadence; locale: "ar" | "en"; dir: "rtl" | "ltr"; localDate: string; role: Role; lines: BriefingLine[]; unresolvedCount: number; variables: Record<string, string | number>; text: string; includesClinicalDetail: boolean }

export const localDate = (nowIso: string, timezone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowIso));
export const localHourIn = (nowIso: string, timezone: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hour12: false }).format(new Date(nowIso)));
/** Is this the moment to send? Compares in the organisation's own timezone, so a 06:00 briefing is 06:00 in Cairo, Riyadh or Dubai, daylight saving included. */
export const dueNow = (nowIso: string, timezone: string, atHour: number) => localHourIn(nowIso, timezone) === atHour;

const L = {
  en: { morning: "Morning briefing", end_of_day: "End-of-day briefing", weekly: "Weekly briefing", monthly: "Monthly briefing", appts: "Appointments today", staff: "Staff on duty", cap: "Capacity used", cash: "Cash reconciliation", fin: "Financial exceptions", stock: "Low-stock items", appr: "Pending approvals", crit: "Critical exceptions", integ: "Integration failures", auto: "Automations completed", autoFail: "Automation failures", reqs: "Open customer requests", clin: "Pending clinical approvals", tmr: "Tomorrow's appointments", gaps: "Tomorrow's staffing gaps", na: "not available", restricted: "restricted to your role" },
  ar: { morning: "ملخص الصباح", end_of_day: "ملخص نهاية اليوم", weekly: "الملخص الأسبوعي", monthly: "الملخص الشهري", appts: "مواعيد اليوم", staff: "العاملون في الخدمة", cap: "السعة المستخدمة", cash: "تسوية النقدية", fin: "استثناءات مالية", stock: "أصناف منخفضة المخزون", appr: "موافقات معلقة", crit: "استثناءات حرجة", integ: "أعطال التكامل", auto: "أتمتة مكتملة", autoFail: "أتمتة فاشلة", reqs: "طلبات عملاء مفتوحة", clin: "موافقات سريرية معلقة", tmr: "مواعيد الغد", gaps: "نقص العاملين غدًا", na: "غير متاح", restricted: "مقيّد حسب دورك" },
} as const;
/** Which facts each role may see. Finance never gets clinical approvals; reception never gets finance; clinical highlights only for the clinical lead and owner. */
const VISIBLE: Record<Role, ReadonlySet<keyof OpsFacts>> = {
  OWNER: new Set(["appointmentsToday", "staffOnDuty", "capacityUsedPct", "cashReconciliationStatus", "financialExceptions", "lowStockItems", "pendingApprovals", "criticalExceptions", "integrationFailures", "automationsCompleted", "automationFailures", "openCustomerRequests", "pendingClinicalApprovals", "tomorrowAppointments", "tomorrowStaffGaps", "clinicalHighlights"]),
  MANAGER: new Set(["appointmentsToday", "staffOnDuty", "capacityUsedPct", "lowStockItems", "pendingApprovals", "criticalExceptions", "integrationFailures", "automationsCompleted", "automationFailures", "openCustomerRequests", "tomorrowAppointments", "tomorrowStaffGaps"]),
  FINANCE: new Set(["cashReconciliationStatus", "financialExceptions", "pendingApprovals", "criticalExceptions", "integrationFailures", "automationsCompleted", "automationFailures"]),
  CLINICAL_LEAD: new Set(["appointmentsToday", "staffOnDuty", "pendingClinicalApprovals", "criticalExceptions", "tomorrowAppointments", "tomorrowStaffGaps", "clinicalHighlights"]),
  RECEPTION: new Set(["appointmentsToday", "openCustomerRequests", "tomorrowAppointments", "tomorrowStaffGaps"]),
};
export const mayRoleSeeClinicalDetail = (r: Role) => r === "OWNER" || r === "CLINICAL_LEAD";

export function buildExecutiveBriefing(i: { cadence: Cadence; locale: "ar" | "en"; role: Role; facts: OpsFacts; nowIso: string }): ExecutiveBriefing {
  const t = L[i.locale], f = i.facts, vis = VISIBLE[i.role], lines: BriefingLine[] = [], variables: Record<string, string | number> = {};
  const add = (key: keyof OpsFacts, label: string, sev: (v: never) => BriefingLine["severity"] = () => "OK") => {
    if (!vis.has(key)) return; const v = f[key];
    const shown = v === null || v === undefined ? t.na : String(v);
    lines.push({ text: `${label}: ${shown}`, severity: v === null || v === undefined ? "ATTENTION" : sev(v as never) }); variables[key] = shown;
  };
  const gt0 = (sev: BriefingLine["severity"]) => (v: number) => (v > 0 ? sev : "OK");
  const eod = i.cadence === "end_of_day";
  add("appointmentsToday", t.appts); add("staffOnDuty", t.staff); add("capacityUsedPct", t.cap, (v: number) => (v >= 95 ? "ATTENTION" : "OK"));
  add("cashReconciliationStatus", t.cash, (v: string) => (eod && (v === "NOT_STARTED" || v === "DIFFERENCE") ? "ATTENTION" : "OK"));
  add("financialExceptions", t.fin, gt0("ATTENTION")); add("lowStockItems", t.stock, gt0("ATTENTION")); add("pendingApprovals", t.appr, gt0("ATTENTION"));
  add("criticalExceptions", t.crit, gt0("CRITICAL")); add("integrationFailures", t.integ, gt0("ATTENTION")); add("automationsCompleted", t.auto); add("automationFailures", t.autoFail, gt0("ATTENTION"));
  add("openCustomerRequests", t.reqs, gt0("ATTENTION")); add("pendingClinicalApprovals", t.clin, gt0("ATTENTION"));
  if (eod || i.cadence === "morning") { add("tomorrowAppointments", t.tmr); add("tomorrowStaffGaps", t.gaps, gt0("ATTENTION")); }
  let includesClinicalDetail = false;
  if (vis.has("clinicalHighlights") && mayRoleSeeClinicalDetail(i.role) && f.clinicalHighlights?.length) { includesClinicalDetail = true; for (const h of f.clinicalHighlights) lines.push({ text: h, severity: "ATTENTION" }); }
  // Unresolved problems are counted from what THIS role can see, and the count is printed even when it is zero: nothing is omitted to flatter the picture.
  const unresolvedCount = lines.filter((l) => l.severity !== "OK").length;
  const date = localDate(i.nowIso, f.timezone), head = `${t[i.cadence]} - ${date}`;
  variables.unresolved_count = unresolvedCount; variables.local_date = date;
  return { cadence: i.cadence, locale: i.locale, dir: i.locale === "ar" ? "rtl" : "ltr", localDate: date, role: i.role, lines, unresolvedCount, variables, includesClinicalDetail, text: [head, ...lines.map((l) => `${l.severity === "OK" ? "" : l.severity === "CRITICAL" ? "!! " : "! "}${l.text}`)].join("\n") };
}

/** One message per organisation, branch, local day, cadence and recipient. The push or in-app channel carries counts only; the recipient opens the app for detail. */
export function briefingToComms(b: ExecutiveBriefing, orgRef: string, branchRef: string | undefined, recipient: CommsRequest["recipient"], consent: CommsRequest["consent"], opts: { dryRun?: boolean } = {}): CommsRequest {
  const key = createHash("sha256").update(JSON.stringify([orgRef, branchRef ?? "", b.localDate, b.cadence, recipient.ref, b.role])).digest("hex").slice(0, 40);
  const safe: Record<string, string | number> = { local_date: b.localDate, unresolved_count: b.unresolvedCount };
  return { idempotencyKey: `exec-brief:${key}`, orgId: orgRef, ...(branchRef ? { branchId: branchRef } : {}), purpose: "STAFF_ALERT", templateKey: `exec.briefing.${b.cadence}`, locale: b.locale, recipient, variables: safe, consent, dryRun: opts.dryRun ?? true };
}
