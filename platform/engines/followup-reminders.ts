// S07 follow-up reminders (extends E40 engagement with due-list rules): periodic check-ups (6-month hygiene), supply refills, the next session of a plan,
// and a clinician-recommended follow-up date. One engine for Dental, Pharmacy, Radiology and Physio; products bind it through the KVF adapter.
// Flags are `<vertical>.followup_reminders` (contracts 1.56.0); the word "recall" is kept for the drug-recall quarantine safety control (ADR-025).
// This engine plans, it never sends: each planned item becomes one MessagingHub request through commsClient (ADR-101). Consent-aware: no consent or an
// opt-out means no message. Subjects carry organisation-local patient keys only.
import { addDays, addMonths, assertIsoDate, compareDates, daysBetween } from "./day-math.ts";

export type FollowupKind = "PERIODIC" | "SUPPLY" | "NEXT_SESSION" | "RECOMMENDED";
export type FollowupChannel = "WHATSAPP" | "SMS" | "EMAIL" | "PUSH";
export interface FollowupRule {
  id: string; vertical: "DENTAL" | "PHARMACY" | "RADIOLOGY" | "PHYSIO" | "NURSE"; kind: FollowupKind; label: string;
  /** PERIODIC: months after the last qualifying visit. */ intervalMonths?: number;
  /** NEXT_SESSION: days after the last session when no next session is booked. */ afterDays?: number;
  /** Start reminding this many days before the due date (SUPPLY: before the supply runs out). */ leadDays: number;
  /** Becomes OVERDUE this many days after the due date; the item closes as LAPSED after `lapseDays`. */ graceDays: number; lapseDays: number;
  maxAttempts: number; attemptSpacingDays: number;
  /** MessagingHub purpose code and template (the hub validates both). */ purpose: string; templateKey: string;
  channels: FollowupChannel[];
}
export interface FollowupSubject {
  subjectRef: string; orgRef: string; locale?: "ar" | "en";
  anchors: { lastVisitOn?: string; lastDispensedOn?: string; daysSupply?: number; lastSessionOn?: string; sessionsRemaining?: number; nextBookingOn?: string; recommendedOn?: string };
  channels: Partial<Record<FollowupChannel, { consent: boolean; optedOut: boolean }>>;
  snoozedUntil?: string; closedRules?: string[];
}
export type DueStatus = "UPCOMING" | "DUE" | "OVERDUE" | "LAPSED";
export interface DueItem { ruleId: string; subjectRef: string; orgRef: string; dueOn: string; status: DueStatus }

/** The due date a rule gives a subject, or null when the rule does not apply (no anchor, plan finished, next session already booked). */
export function dueDate(rule: FollowupRule, s: FollowupSubject): string | null {
  const a = s.anchors;
  switch (rule.kind) {
    case "PERIODIC": return a.lastVisitOn && rule.intervalMonths ? addMonths(a.lastVisitOn, rule.intervalMonths) : null;
    case "SUPPLY": return a.lastDispensedOn && a.daysSupply && a.daysSupply > 0 ? addDays(a.lastDispensedOn, a.daysSupply) : null;
    case "NEXT_SESSION":
      if (!a.lastSessionOn || !a.sessionsRemaining || a.sessionsRemaining <= 0 || rule.afterDays === undefined) return null;
      if (a.nextBookingOn && compareDates(a.nextBookingOn, a.lastSessionOn) > 0) return null;
      return addDays(a.lastSessionOn, rule.afterDays);
    case "RECOMMENDED": return a.recommendedOn ?? null;
  }
}
const statusOf = (rule: FollowupRule, due: string, today: string): DueStatus | null => {
  const d = daysBetween(today, due); // positive: due in the future
  if (d > rule.leadDays) return null;
  if (d > 0) return "UPCOMING";
  if (-d <= rule.graceDays) return "DUE";
  if (-d <= rule.lapseDays) return "OVERDUE";
  return "LAPSED";
};
/** The due list for one organisation on one day, ordered by due date. A future booking after the due window cancels PERIODIC/RECOMMENDED items. */
export function dueList(rules: FollowupRule[], subjects: FollowupSubject[], orgRef: string, today: string): DueItem[] {
  assertIsoDate(today, "today"); const out: DueItem[] = [];
  for (const s of subjects) {
    if (s.orgRef !== orgRef) continue;
    for (const r of rules) {
      if (s.closedRules?.includes(r.id)) continue;
      const due = dueDate(r, s); if (!due) continue;
      if ((r.kind === "PERIODIC" || r.kind === "RECOMMENDED") && s.anchors.nextBookingOn && compareDates(s.anchors.nextBookingOn, today) >= 0) continue; // already booked
      const st = statusOf(r, due, today); if (st) out.push({ ruleId: r.id, subjectRef: s.subjectRef, orgRef, dueOn: due, status: st });
    }
  }
  return out.sort((a, b) => compareDates(a.dueOn, b.dueOn) || (a.subjectRef < b.subjectRef ? -1 : 1));
}

export interface Attempt { ruleId: string; subjectRef: string; dueOn: string; sentOn: string }
export interface PlannedReminder {
  idempotencyKey: string; orgId: string; purpose: string; templateKey: string; locale?: "ar" | "en";
  recipient: { ref: string; kind: "PATIENT"; preferredChannels: FollowupChannel[] }; channels: FollowupChannel[];
  consent: { basis: "CONSENT" }; dedupe: { key: string; windowSeconds: number }; variables: { dueOn: string; ruleLabel: string };
}
export interface ReminderPlan { send: PlannedReminder[]; skipped: Array<{ ruleId: string; subjectRef: string; reason: "SNOOZED" | "NO_CONSENT" | "OPTED_OUT" | "MAX_ATTEMPTS" | "TOO_SOON" | "LAPSED" | "RATE_CAP" }> }
/**
 * Turns the due list into hub requests (shape of commsClient CommsRequest). The idempotency key is rule + subject + due date + attempt number, so a re-run of the
 * same day never sends twice. Channels the subject has not consented to, or opted out of, are dropped; none left = skipped.
 */
export function planReminders(rules: FollowupRule[], subjects: FollowupSubject[], items: DueItem[], attempts: Attempt[], today: string, maxPerRun = 500): ReminderPlan {
  const plan: ReminderPlan = { send: [], skipped: [] };
  const byRule = new Map(rules.map((r) => [r.id, r])); const bySubject = new Map(subjects.map((s) => [`${s.orgRef}\u0000${s.subjectRef}`, s]));
  for (const it of items) {
    const r = byRule.get(it.ruleId); const s = bySubject.get(`${it.orgRef}\u0000${it.subjectRef}`); if (!r || !s) continue;
    const skip = (reason: ReminderPlan["skipped"][number]["reason"]) => plan.skipped.push({ ruleId: r.id, subjectRef: s.subjectRef, reason });
    if (it.status === "LAPSED") { skip("LAPSED"); continue; }
    if (s.snoozedUntil && compareDates(today, s.snoozedUntil) < 0) { skip("SNOOZED"); continue; }
    const prior = attempts.filter((a) => a.ruleId === r.id && a.subjectRef === s.subjectRef && a.dueOn === it.dueOn).sort((a, b) => compareDates(a.sentOn, b.sentOn));
    if (prior.length >= r.maxAttempts) { skip("MAX_ATTEMPTS"); continue; }
    const last = prior.at(-1); if (last && daysBetween(last.sentOn, today) < r.attemptSpacingDays) { skip("TOO_SOON"); continue; }
    const ok = r.channels.filter((c) => s.channels[c]?.consent && !s.channels[c]?.optedOut);
    if (!ok.length) { skip(r.channels.some((c) => s.channels[c]?.optedOut) ? "OPTED_OUT" : "NO_CONSENT"); continue; }
    if (plan.send.length >= maxPerRun) { skip("RATE_CAP"); continue; }
    const key = `fu:${r.id}:${s.subjectRef}:${it.dueOn}:${prior.length + 1}`;
    plan.send.push({ idempotencyKey: key, orgId: s.orgRef, purpose: r.purpose, templateKey: r.templateKey, ...(s.locale ? { locale: s.locale } : {}), recipient: { ref: s.subjectRef, kind: "PATIENT", preferredChannels: ok }, channels: ok, consent: { basis: "CONSENT" }, dedupe: { key: `fu:${r.id}:${s.subjectRef}:${it.dueOn}`, windowSeconds: r.attemptSpacingDays * 86_400 }, variables: { dueOn: it.dueOn, ruleLabel: r.label } });
  }
  return plan;
}

export type FollowupOutcome = "BOOKED" | "DECLINED" | "NO_RESPONSE" | "UNREACHABLE";
export interface OutcomeRecord { ruleId: string; subjectRef: string; dueOn: string; outcome: FollowupOutcome; at: string }
/** Outcome tracking per rule: reminded subjects, how many booked, and the conversion in basis points (integer; 10000 = all booked). */
export function outcomeStats(attempts: Attempt[], outcomes: OutcomeRecord[]): Record<string, { reminded: number; booked: number; declined: number; noResponse: number; conversionBps: number }> {
  const out: Record<string, { reminded: number; booked: number; declined: number; noResponse: number; conversionBps: number }> = {};
  const reminded = new Map<string, Set<string>>();
  for (const a of attempts) { const set = reminded.get(a.ruleId) ?? new Set(); set.add(`${a.subjectRef}\u0000${a.dueOn}`); reminded.set(a.ruleId, set); }
  for (const [ruleId, set] of reminded) {
    const mine = outcomes.filter((o) => o.ruleId === ruleId && set.has(`${o.subjectRef}\u0000${o.dueOn}`));
    const last = new Map<string, FollowupOutcome>(); for (const o of [...mine].sort((a, b) => (a.at < b.at ? -1 : 1))) last.set(`${o.subjectRef}\u0000${o.dueOn}`, o.outcome);
    const v = [...last.values()]; const booked = v.filter((x) => x === "BOOKED").length;
    out[ruleId] = { reminded: set.size, booked, declined: v.filter((x) => x === "DECLINED").length, noResponse: set.size - booked - v.filter((x) => x === "DECLINED").length, conversionBps: Math.floor((booked * 10_000) / set.size) };
  }
  return out;
}
