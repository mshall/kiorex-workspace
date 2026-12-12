// V5.1 customer-experience automation (Parts 19, 111-114). Journey messages go ONLY through the MessagingHub (ADR-101) as template key + variables; this file decides
// WHETHER and WHEN, never the wording. Rules: consent and opt-out per channel are absolute; quiet hours defer (urgent safety never waits); one message per journey step
// (idempotent); clinical detail never travels on a channel that has not been approved for it; complaints and low scores are never suppressed or hidden from the
// person who must act; feedback shown to marketing carries no clinical incident detail. Pure, I/O-free (ADR-100).
import { createHash } from "node:crypto";
import type { CommsChannel, CommsRequest } from "./comms-client.ts";

export type JourneyStep = "WELCOME" | "APPOINTMENT_CONFIRMATION" | "APPOINTMENT_REMINDER" | "PREPARATION" | "BOOKING_CHANGE" | "ORDER_UPDATE" | "SERVICE_AVAILABILITY" | "RESULT_READY" | "FOLLOW_UP" | "COMPLAINT_ACK" | "FEEDBACK_INVITE";
const PURPOSE: Record<JourneyStep, string> = {
  WELCOME: "ACCOUNT_SECURITY", APPOINTMENT_CONFIRMATION: "APPOINTMENT_CONFIRMATION", APPOINTMENT_REMINDER: "APPOINTMENT_REMINDER", PREPARATION: "APPOINTMENT_REMINDER", BOOKING_CHANGE: "APPOINTMENT_CHANGE",
  ORDER_UPDATE: "ORDER_UPDATE", SERVICE_AVAILABILITY: "ORDER_UPDATE", RESULT_READY: "RESULT_READY", FOLLOW_UP: "RECALL_REMINDER", COMPLAINT_ACK: "CONVERSATIONAL_REPLY", FEEDBACK_INVITE: "REVIEW_INVITATION",
};
/** Steps that may mention clinical content only through the secure in-app channel; a message elsewhere says only that something is ready. */
const CLINICAL_STEPS: ReadonlySet<JourneyStep> = new Set(["RESULT_READY", "PREPARATION", "FOLLOW_UP"]);
export interface ContactPrefs { orgRef: string; subjectRef: string; locale: "ar" | "en"; preferred: CommsChannel[]; consent: Partial<Record<CommsChannel, boolean>>; optedOut: CommsChannel[]; quietHours?: { startHour: number; endHour: number; utcOffsetMinutes: number }; messagingConsentRef?: string }
export interface Template { key: string; approved: boolean; locales: Array<"ar" | "en">; containsClinicalDetail: boolean }
export type SkipReason = "NO_CONSENT_ANY_CHANNEL" | "OPTED_OUT_ALL" | "TEMPLATE_NOT_APPROVED" | "LOCALE_MISSING" | "CLINICAL_DETAIL_NOT_ALLOWED_ON_CHANNEL" | "DUPLICATE";

export const localHour = (nowIso: string, offsetMin: number) => new Date(Date.parse(nowIso) + offsetMin * 60_000).getUTCHours();
export const inQuietHours = (nowIso: string, q?: ContactPrefs["quietHours"]) => {
  if (!q) return false; const h = localHour(nowIso, q.utcOffsetMinutes);
  return q.startHour <= q.endHour ? h >= q.startHour && h < q.endHour : h >= q.startHour || h < q.endHour;
};
/** Next time the quiet window ends (UTC ISO). */
export const quietEnd = (nowIso: string, q: NonNullable<ContactPrefs["quietHours"]>) => {
  let t = Date.parse(nowIso); const step = 15 * 60_000;
  for (let i = 0; i < 96 && inQuietHours(new Date(t).toISOString(), q); i++) t += step;
  return new Date(t).toISOString();
};
export type JourneyPlan = { send: true; request: CommsRequest; deferredUntil?: string; channel: CommsChannel } | { send: false; reason: SkipReason };

export function planJourneyMessage(i: { step: JourneyStep; contactRef: string; recipient: CommsRequest["recipient"]; prefs: ContactPrefs; template: Template; variables: Record<string, string | number>; businessKey: string; nowIso: string; alreadySent: ReadonlySet<string>; urgentSafety?: boolean; secureInAppAvailable: boolean }): JourneyPlan {
  const key = `cx:${createHash("sha256").update(JSON.stringify([i.prefs.orgRef, i.prefs.subjectRef, i.step, i.businessKey])).digest("hex").slice(0, 36)}`;
  if (i.alreadySent.has(key)) return { send: false, reason: "DUPLICATE" };
  if (!i.template.approved) return { send: false, reason: "TEMPLATE_NOT_APPROVED" };
  if (!i.template.locales.includes(i.prefs.locale)) return { send: false, reason: "LOCALE_MISSING" };
  const allowed = (i.prefs.preferred.length ? i.prefs.preferred : (["PUSH", "WHATSAPP", "SMS", "EMAIL"] as CommsChannel[])).filter((c) => i.prefs.consent[c] === true && !i.prefs.optedOut.includes(c));
  if (allowed.length === 0) return { send: false, reason: Object.values(i.prefs.consent).some(Boolean) ? "OPTED_OUT_ALL" : "NO_CONSENT_ANY_CHANNEL" };
  const clinical = i.template.containsClinicalDetail || CLINICAL_STEPS.has(i.step);
  // clinical wording only on the secure in-app channel; otherwise the template must be the neutral "something is ready" form
  const usable = clinical && i.template.containsClinicalDetail ? allowed.filter((c) => c === "PUSH" && i.secureInAppAvailable) : allowed;
  if (usable.length === 0) return { send: false, reason: "CLINICAL_DETAIL_NOT_ALLOWED_ON_CHANNEL" };
  const channel = usable[0]!;
  const deferred = !i.urgentSafety && inQuietHours(i.nowIso, i.prefs.quietHours) ? quietEnd(i.nowIso, i.prefs.quietHours!) : undefined;
  const request: CommsRequest = {
    idempotencyKey: key, orgId: i.prefs.orgRef, purpose: PURPOSE[i.step], templateKey: i.template.key, locale: i.prefs.locale, recipient: { ...i.recipient, preferredChannels: [channel] }, variables: i.variables,
    consent: { basis: "MESSAGING_CONSENT", ...(i.prefs.messagingConsentRef ? { consentRef: i.prefs.messagingConsentRef } : {}) }, channels: [channel], ...(deferred ? { notBefore: deferred } : {}), dedupe: { key, windowSeconds: 86400 }, dryRun: true,
  };
  return { send: true, request, channel, ...(deferred ? { deferredUntil: deferred } : {}) };
}

// ───────────────── complaints and feedback ─────────────────
export type ComplaintCategory = "WAIT_TIME" | "BILLING" | "STAFF_CONDUCT" | "CLINICAL_CONCERN" | "COMMUNICATION" | "FACILITY" | "OTHER";
const ROUTE: Record<ComplaintCategory, { team: string; slaHours: number; clinicalDetailRestricted: boolean }> = {
  WAIT_TIME: { team: "operations", slaHours: 48, clinicalDetailRestricted: false }, BILLING: { team: "finance", slaHours: 48, clinicalDetailRestricted: false }, STAFF_CONDUCT: { team: "management", slaHours: 24, clinicalDetailRestricted: false },
  CLINICAL_CONCERN: { team: "clinical-quality", slaHours: 24, clinicalDetailRestricted: true }, COMMUNICATION: { team: "reception", slaHours: 48, clinicalDetailRestricted: false }, FACILITY: { team: "operations", slaHours: 72, clinicalDetailRestricted: false }, OTHER: { team: "management", slaHours: 72, clinicalDetailRestricted: false },
};
const WORDS: Array<[ComplaintCategory, string[]]> = [
  ["CLINICAL_CONCERN", ["wrong medication", "misdiagnos", "injur", "harm", "side effect", "infection", "غلط في الدواء", "خطأ طبي", "اصابه", "مضاعفات"]],
  ["BILLING", ["charged", "bill", "invoice", "refund", "overcharg", "فاتوره", "فلوس", "استرجاع", "اتحاسبت"]],
  ["STAFF_CONDUCT", ["rude", "shout", "disrespect", "وقح", "اتعامل معايا وحش", "قله ادب", "زعق"]],
  ["WAIT_TIME", ["wait", "late", "delay", "hours waiting", "استنيت", "تاخير", "اتاخرتوا", "ساعتين"]],
  ["COMMUNICATION", ["nobody called", "no reply", "didn't answer", "ما حدش رد", "محدش رد", "ما ردوش"]],
  ["FACILITY", ["dirty", "broken", "parking", "crowded", "وسخ", "زحمه", "مكسور"]],
];
const n = (t: string) => t.toLowerCase().replace(/[ً-ْ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
export function categorize(text: string): ComplaintCategory { const t = n(text); for (const [c, ws] of WORDS) if (ws.some((w) => t.includes(n(w)))) return c; return "OTHER"; }
export interface Complaint { complaintId: string; orgRef: string; subjectRef: string; category: ComplaintCategory; team: string; dueAt: string; state: "OPEN" | "ASSIGNED" | "RESPONDED" | "RESOLVED"; acknowledgedAt?: string; visibleTo: string[]; hidden: false }
export function openComplaint(i: { complaintId: string; orgRef: string; subjectRef: string; text: string; nowIso: string }): Complaint {
  const category = categorize(i.text), r = ROUTE[category];
  return { complaintId: i.complaintId, orgRef: i.orgRef, subjectRef: i.subjectRef, category, team: r.team, dueAt: new Date(Date.parse(i.nowIso) + r.slaHours * 3600_000).toISOString(), state: "OPEN", visibleTo: [r.team, "management"], hidden: false };
}
/** What marketing may see: counts and the neutral category. Never the words, the subject or a clinical incident. */
export const marketingView = (cs: Complaint[]) => Object.entries(cs.reduce<Record<string, number>>((a, c) => ((a[c.category === "CLINICAL_CONCERN" ? "OTHER" : c.category] = (a[c.category === "CLINICAL_CONCERN" ? "OTHER" : c.category] ?? 0) + 1), a), {})).map(([category, count]) => ({ category, count }));
export const overdue = (cs: Complaint[], nowIso: string) => cs.filter((c) => c.state !== "RESOLVED" && c.dueAt < nowIso);

// ───────────────── feedback honesty ─────────────────
/** Every received rating is counted: there is no filter that can drop a low score from the published figures. */
export function publishedRating(ratings: number[]) { const n = ratings.length; return { count: n, averageX100: n ? Math.round(ratings.reduce((a, b) => a + b, 0) / n * 100) : null, lowCount: ratings.filter((r) => r <= 2).length, excluded: 0 as const }; }

// ───────────────── customer-experience intelligence ─────────────────
export interface CxSignals { orgRef: string; period: string; complaints: Array<{ category: ComplaintCategory }>; responseMinutes: number[]; appointments: number; noShows: number; unresolvedRequests: number; manualFollowUps: number; incompleteJourneys: number }
export interface CxFinding { id: string; severity: "INFO" | "WATCH" | "ACT"; detail: string; recommendation: string }
export function cxFindings(s: CxSignals): CxFinding[] {
  const out: CxFinding[] = [];
  const byCat = s.complaints.reduce<Record<string, number>>((a, c) => ((a[c.category] = (a[c.category] ?? 0) + 1), a), {});
  for (const [cat, k] of Object.entries(byCat)) if (k >= 3) out.push({ id: `repeat-${cat}`, severity: cat === "CLINICAL_CONCERN" ? "ACT" : "WATCH", detail: `${k} complaints about ${cat} in ${s.period}`, recommendation: "review the cause with the owning team; do not close by response alone" });
  const sorted = [...s.responseMinutes].sort((a, b) => a - b);
  const p90 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(0.9 * sorted.length))]! : 0;
  if (sorted.length >= 5 && p90 > 120) out.push({ id: "slow-response", severity: "WATCH", detail: `90th-percentile response time is ${p90} minutes`, recommendation: "adjust staffing or enable the receptionist for first response" });
  if (s.appointments >= 20 && s.noShows * 100 / s.appointments >= 15) out.push({ id: "no-show", severity: "WATCH", detail: `${Math.round(s.noShows * 100 / s.appointments)}% no-shows`, recommendation: "enable confirmation reminders and waiting-list recovery" });
  if (s.unresolvedRequests > 0) out.push({ id: "unresolved", severity: s.unresolvedRequests >= 10 ? "ACT" : "WATCH", detail: `${s.unresolvedRequests} unresolved requests`, recommendation: "assign owners and escalate by SLA" });
  if (s.manualFollowUps >= 30) out.push({ id: "manual-followups", severity: "INFO", detail: `${s.manualFollowUps} manual follow-ups`, recommendation: "candidate for an approved reminder automation" });
  if (s.incompleteJourneys >= 10) out.push({ id: "incomplete-journeys", severity: "INFO", detail: `${s.incompleteJourneys} journeys left incomplete`, recommendation: "review the drop-off step" });
  return out;
}
