// S08 patient feedback (E40 engagement): post-visit survey, NPS and satisfaction scores, and a complaint ticket with follow-up when a score is low.
// One invitation per visit (idempotent), sent through the MessagingHub (purpose REVIEW_INVITATION) only with consent. Free-text comments stay in the product's
// database; nothing here puts patient words or contact details into an event. Flag `<vertical>.feedback`; general clinics OFF (founder list).
import { createHash } from "node:crypto";

export type QuestionKind = "NPS" | "RATING_5" | "YES_NO" | "TEXT";
export interface SurveyQuestion { id: string; kind: QuestionKind; required: boolean; label: { ar: string; en: string } }
export interface Survey { surveyId: string; version: number; orgRef: string; questions: SurveyQuestion[]; lowScore: { nps?: number; rating?: number } }
export type Answer = number | boolean | string;
export interface SurveyResponse { responseId: string; surveyId: string; surveyVersion: number; orgRef: string; visitRef: string; subjectRef: string; answers: Record<string, Answer>; submittedAt: string }

/** Validates answers against the survey: NPS 0..10, rating 1..5, yes/no, text up to 2000 characters; unknown question ids refused. */
export function validateResponse(s: Survey, r: SurveyResponse): string[] {
  const errs: string[] = [];
  if (r.surveyId !== s.surveyId || r.surveyVersion !== s.version) errs.push("response is for another survey version");
  const ids = new Set(s.questions.map((q) => q.id));
  for (const k of Object.keys(r.answers)) if (!ids.has(k)) errs.push(`${k}: not on the survey`);
  for (const q of s.questions) {
    const a = r.answers[q.id];
    if (a === undefined || a === "") { if (q.required) errs.push(`${q.id}: required`); continue; }
    if (q.kind === "NPS" && !(Number.isInteger(a) && (a as number) >= 0 && (a as number) <= 10)) errs.push(`${q.id}: 0..10`);
    if (q.kind === "RATING_5" && !(Number.isInteger(a) && (a as number) >= 1 && (a as number) <= 5)) errs.push(`${q.id}: 1..5`);
    if (q.kind === "YES_NO" && typeof a !== "boolean") errs.push(`${q.id}: yes or no`);
    if (q.kind === "TEXT" && (typeof a !== "string" || a.length > 2000)) errs.push(`${q.id}: text up to 2000 characters`);
  }
  return errs;
}

export interface NpsResult { n: number; promoters: number; passives: number; detractors: number; nps: number | null }
/** Net Promoter Score: % promoters (9-10) minus % detractors (0-6), rounded half away from zero to an integer; null with no answers. */
export function nps(scores: number[]): NpsResult {
  let p = 0, d = 0, pa = 0;
  for (const s of scores) { if (!Number.isInteger(s) || s < 0 || s > 10) throw new Error("NPS scores are 0..10"); if (s >= 9) p++; else if (s <= 6) d++; else pa++; }
  const n = scores.length; if (!n) return { n, promoters: 0, passives: 0, detractors: 0, nps: null };
  const num = 100 * (p - d); const v = Math.sign(num) * Math.floor((Math.abs(num) * 2 + n) / (2 * n));
  return { n, promoters: p, passives: pa, detractors: d, nps: v };
}
/** Satisfaction: share of ratings of 4 or 5, in basis points; null with no ratings. */
export function csatBps(ratings: number[]): number | null { if (!ratings.length) return null; return Math.floor((ratings.filter((r) => r >= 4).length * 10_000) / ratings.length); }

/** Whether a response should open a complaint: any NPS at or below the survey's threshold, or any rating at or below it. */
export function isLowScore(s: Survey, r: SurveyResponse): boolean {
  return s.questions.some((q) => { const a = r.answers[q.id]; if (typeof a !== "number") return false;
    return (q.kind === "NPS" && s.lowScore.nps !== undefined && a <= s.lowScore.nps) || (q.kind === "RATING_5" && s.lowScore.rating !== undefined && a <= s.lowScore.rating); });
}

export interface InvitationInput { orgRef: string; visitRef: string; subjectRef: string; visitEndedAt: string; delayHours: number; consent: boolean; optedOut: boolean; locale?: "ar" | "en"; templateKey: string; channels: string[] }
/** One invitation per visit: the idempotency key is derived from the visit, so a retried job never invites twice. Returns null without consent. */
export function planInvitation(i: InvitationInput): { idempotencyKey: string; orgId: string; purpose: "REVIEW_INVITATION"; templateKey: string; locale?: "ar" | "en"; recipient: { ref: string; kind: "PATIENT" }; channels: string[]; consent: { basis: "CONSENT" }; notBefore: string; deepLink: { kind: "SURVEY"; ref: string } } | null {
  if (!i.consent || i.optedOut) return null;
  const at = Date.parse(i.visitEndedAt); if (!Number.isFinite(at)) throw new Error("visitEndedAt must be an instant");
  const key = `fb:${createHash("sha256").update(`${i.orgRef}\u0000${i.visitRef}`).digest("hex").slice(0, 32)}`;
  return { idempotencyKey: key, orgId: i.orgRef, purpose: "REVIEW_INVITATION", templateKey: i.templateKey, ...(i.locale ? { locale: i.locale } : {}), recipient: { ref: i.subjectRef, kind: "PATIENT" }, channels: i.channels, consent: { basis: "CONSENT" }, notBefore: new Date(at + i.delayHours * 3_600_000).toISOString(), deepLink: { kind: "SURVEY", ref: i.visitRef } };
}

// ───────────────────────────── complaints ─────────────────────────────
export type TicketState = "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "CLOSED";
export interface Ticket { ticketId: string; orgRef: string; visitRef: string; subjectRef: string; source: "LOW_SCORE" | "DIRECT"; state: TicketState; ownerRef?: string; openedAt: string; ackDueAt: string; resolveDueAt: string; history: Array<{ state: TicketState; at: string; byRef: string; note?: string }>; reopenCount: number }
export interface TicketSla { ackHours: number; resolveHours: number }
const NEXT: Record<TicketState, TicketState[]> = { OPEN: ["ACKNOWLEDGED", "RESOLVED"], ACKNOWLEDGED: ["RESOLVED"], RESOLVED: ["CLOSED", "OPEN"], CLOSED: [] };
const plusHours = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3_600_000).toISOString();

export class ComplaintDesk {
  private tickets = new Map<string, Ticket>();
  private byVisit = new Map<string, string>();
  private sla: TicketSla;
  constructor(sla: TicketSla) { this.sla = sla; }
  /** Opens (or returns the existing) ticket for a visit: a low score for the same visit never opens a second ticket. */
  open(t: { ticketId: string; orgRef: string; visitRef: string; subjectRef: string; source: Ticket["source"]; at: string; byRef: string }): Ticket {
    const k = `${t.orgRef}\u0000${t.visitRef}`; const prev = this.byVisit.get(k); if (prev) return this.tickets.get(prev)!;
    const tk: Ticket = { ticketId: t.ticketId, orgRef: t.orgRef, visitRef: t.visitRef, subjectRef: t.subjectRef, source: t.source, state: "OPEN", openedAt: t.at, ackDueAt: plusHours(t.at, this.sla.ackHours), resolveDueAt: plusHours(t.at, this.sla.resolveHours), history: [{ state: "OPEN", at: t.at, byRef: t.byRef }], reopenCount: 0 };
    this.tickets.set(tk.ticketId, tk); this.byVisit.set(k, tk.ticketId); return tk;
  }
  get(orgRef: string, ticketId: string): Ticket | undefined { const t = this.tickets.get(ticketId); return t && t.orgRef === orgRef ? t : undefined; }
  /** Moves a ticket; resolving needs a note (what was done). Reopening restarts the resolve clock. */
  move(orgRef: string, ticketId: string, to: TicketState, at: string, byRef: string, note?: string): Ticket {
    const t = this.get(orgRef, ticketId); if (!t) throw new Error("unknown ticket");
    if (!NEXT[t.state].includes(to)) throw new Error(`illegal ticket transition ${t.state} -> ${to}`);
    if (to === "RESOLVED" && !note?.trim()) throw new Error("a resolution note is required");
    const reopened = t.state === "RESOLVED" && to === "OPEN";
    const nt: Ticket = { ...t, state: to, ...(to === "ACKNOWLEDGED" ? { ownerRef: byRef } : {}), ...(reopened ? { reopenCount: t.reopenCount + 1, resolveDueAt: plusHours(at, this.sla.resolveHours) } : {}), history: [...t.history, { state: to, at, byRef, ...(note ? { note } : {}) }] };
    this.tickets.set(ticketId, nt); return nt;
  }
  /** Tickets past their acknowledgement or resolution deadline: the manager's follow-up list. */
  overdue(orgRef: string, now: string): Array<{ ticketId: string; breach: "ACK" | "RESOLVE" }> {
    const n = Date.parse(now); const out: Array<{ ticketId: string; breach: "ACK" | "RESOLVE" }> = [];
    for (const t of this.tickets.values()) {
      if (t.orgRef !== orgRef) continue;
      if (t.state === "OPEN" && n > Date.parse(t.ackDueAt)) out.push({ ticketId: t.ticketId, breach: "ACK" });
      else if ((t.state === "OPEN" || t.state === "ACKNOWLEDGED") && n > Date.parse(t.resolveDueAt)) out.push({ ticketId: t.ticketId, breach: "RESOLVE" });
    }
    return out;
  }
}
