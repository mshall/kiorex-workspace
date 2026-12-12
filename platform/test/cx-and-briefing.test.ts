import test from "node:test";
import assert from "node:assert/strict";
import { categorize, cxFindings, inQuietHours, marketingView, openComplaint, overdue, planJourneyMessage, publishedRating, type ContactPrefs, type Template } from "../engines/cx-automation.ts";
import { briefingToComms, buildExecutiveBriefing, dueNow, localDate, type OpsFacts } from "../engines/executive-briefing.ts";

const prefs = (o: Partial<ContactPrefs> = {}): ContactPrefs => ({ orgRef: "o1", subjectRef: "p1", locale: "ar", preferred: ["WHATSAPP", "SMS"], consent: { WHATSAPP: true, SMS: true }, optedOut: [], ...o });
const tmpl = (o: Partial<Template> = {}): Template => ({ key: "appt.reminder", approved: true, locales: ["ar", "en"], containsClinicalDetail: false, ...o });
const plan = (o: Record<string, unknown> = {}) => planJourneyMessage({ step: "APPOINTMENT_REMINDER", contactRef: "c1", recipient: { ref: "c1", kind: "PATIENT", phone: "+201000000000" }, prefs: prefs(), template: tmpl(), variables: { when: "10:00" }, businessKey: "a1", nowIso: "2026-12-12T09:00:00Z", alreadySent: new Set<string>(), secureInAppAvailable: false, ...o } as Parameters<typeof planJourneyMessage>[0]);

test("journey messages: consent and opt-out per channel are absolute; a duplicate step sends once; unapproved templates never send", () => {
  const p = plan(); assert.ok(p.send && p.channel === "WHATSAPP" && p.request.dryRun === true && p.request.purpose === "APPOINTMENT_REMINDER");
  assert.ok(plan({ prefs: prefs({ optedOut: ["WHATSAPP"] }) }).send && (plan({ prefs: prefs({ optedOut: ["WHATSAPP"] }) }) as { channel: string }).channel === "SMS");
  assert.deepEqual(plan({ prefs: prefs({ optedOut: ["WHATSAPP", "SMS"] }) }), { send: false, reason: "OPTED_OUT_ALL" });
  assert.deepEqual(plan({ prefs: prefs({ consent: {} }) }), { send: false, reason: "NO_CONSENT_ANY_CHANNEL" });
  assert.deepEqual(plan({ template: tmpl({ approved: false }) }), { send: false, reason: "TEMPLATE_NOT_APPROVED" });
  assert.deepEqual(plan({ template: tmpl({ locales: ["en"] }) }), { send: false, reason: "LOCALE_MISSING" });
  assert.ok(p.send); assert.deepEqual(plan({ alreadySent: new Set([p.request.idempotencyKey]) }), { send: false, reason: "DUPLICATE" });
  assert.equal((plan({ businessKey: "a2" }) as { request: { idempotencyKey: string } }).request.idempotencyKey === p.request.idempotencyKey, false);
});
test("quiet hours defer (also across midnight) and urgent safety never waits", () => {
  const q = { startHour: 22, endHour: 7, utcOffsetMinutes: 120 };
  assert.equal(inQuietHours("2026-12-12T21:00:00Z", q), true); // 23:00 local
  assert.equal(inQuietHours("2026-12-12T09:00:00Z", q), false); // 11:00 local
  const d = plan({ prefs: prefs({ quietHours: q }), nowIso: "2026-12-12T21:00:00Z" }); assert.ok(d.send && d.deferredUntil && d.request.notBefore === d.deferredUntil && Date.parse(d.deferredUntil) === Date.parse("2026-12-13T05:00:00Z"));
  const u = plan({ prefs: prefs({ quietHours: q }), nowIso: "2026-12-12T21:00:00Z", urgentSafety: true }); assert.ok(u.send && !u.deferredUntil);
});
test("clinical detail only on the secure in-app channel; otherwise nothing is sent rather than leaking it", () => {
  assert.deepEqual(plan({ step: "RESULT_READY", template: tmpl({ containsClinicalDetail: true }) }), { send: false, reason: "CLINICAL_DETAIL_NOT_ALLOWED_ON_CHANNEL" });
  const ok = plan({ step: "RESULT_READY", template: tmpl({ containsClinicalDetail: true }), prefs: prefs({ preferred: ["PUSH"], consent: { PUSH: true } }), secureInAppAvailable: true });
  assert.ok(ok.send && ok.channel === "PUSH");
  const neutral = plan({ step: "RESULT_READY", template: tmpl({ key: "result.ready.neutral" }) }); assert.ok(neutral.send, "the neutral 'something is ready' wording may use any consented channel");
});
test("complaints: categorised in Arabic and English, routed with an SLA, never hidden; marketing sees counts only", () => {
  assert.equal(categorize("I waited 3 hours, so much delay"), "WAIT_TIME"); assert.equal(categorize("استنيت ساعتين"), "WAIT_TIME"); assert.equal(categorize("they charged me twice for the invoice"), "BILLING");
  assert.equal(categorize("wrong medication given"), "CLINICAL_CONCERN"); assert.equal(categorize("حاجة تانية"), "OTHER");
  const c = openComplaint({ complaintId: "k1", orgRef: "o1", subjectRef: "p1", text: "wrong medication given", nowIso: "2026-12-12T09:00:00Z" });
  assert.equal(c.team, "clinical-quality"); assert.equal(c.dueAt, "2026-12-13T09:00:00.000Z"); assert.equal(c.hidden, false); assert.ok(c.visibleTo.includes("management"));
  assert.deepEqual(marketingView([c, openComplaint({ complaintId: "k2", orgRef: "o1", subjectRef: "p2", text: "long wait", nowIso: "2026-12-12T09:00:00Z" })]).map((x) => x.category).sort(), ["OTHER", "WAIT_TIME"]);
  assert.equal(overdue([c], "2026-12-14T00:00:00Z").length, 1); assert.equal(overdue([{ ...c, state: "RESOLVED" }], "2026-12-14T00:00:00Z").length, 0);
});
test("feedback is never filtered: every rating counts, low scores are counted, nothing is excluded", () => {
  const r = publishedRating([5, 5, 1, 2, 4]); assert.equal(r.count, 5); assert.equal(r.lowCount, 2); assert.equal(r.excluded, 0); assert.equal(r.averageX100, 340);
  assert.equal(publishedRating([]).averageX100, null);
});
test("CX intelligence flags repeated complaints, slow response, no-shows and unresolved requests with a recommended action", () => {
  const f = cxFindings({ orgRef: "o1", period: "2026-11", complaints: Array(3).fill({ category: "WAIT_TIME" }).concat([{ category: "CLINICAL_CONCERN" }, { category: "CLINICAL_CONCERN" }, { category: "CLINICAL_CONCERN" }]), responseMinutes: [10, 20, 30, 200, 300, 400], appointments: 100, noShows: 20, unresolvedRequests: 12, manualFollowUps: 40, incompleteJourneys: 3 });
  const ids = f.map((x) => x.id); for (const id of ["repeat-WAIT_TIME", "repeat-CLINICAL_CONCERN", "slow-response", "no-show", "unresolved", "manual-followups"]) assert.ok(ids.includes(id), id);
  assert.equal(f.find((x) => x.id === "repeat-CLINICAL_CONCERN")!.severity, "ACT"); assert.ok(!ids.includes("incomplete-journeys")); assert.ok(f.every((x) => x.recommendation.length > 0));
});

const facts = (o: Partial<OpsFacts> = {}): OpsFacts => ({ orgRef: "o1", timezone: "Africa/Cairo", appointmentsToday: 40, staffOnDuty: 8, capacityUsedPct: 72, cashReconciliationStatus: "DIFFERENCE", financialExceptions: 3, lowStockItems: 5, pendingApprovals: 2, criticalExceptions: 1, integrationFailures: 0, automationsCompleted: 120, automationFailures: 4, openCustomerRequests: 6, pendingClinicalApprovals: 2, tomorrowAppointments: 38, tomorrowStaffGaps: 1, clinicalHighlights: ["Critical lab result awaiting acknowledgment (ref r-9)"], ...o });
test("end-of-day briefing lists every unresolved problem and never hides failures; Arabic is RTL with the same content", () => {
  const b = buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "OWNER", facts: facts(), nowIso: "2026-12-12T20:00:00Z" });
  assert.match(b.text, /Cash reconciliation: DIFFERENCE/); assert.match(b.text, /Automation failures: 4/); assert.match(b.text, /!! Critical exceptions: 1/);
  assert.ok(b.unresolvedCount >= 6); assert.equal(b.variables.unresolved_count, b.unresolvedCount);
  const ar = buildExecutiveBriefing({ cadence: "end_of_day", locale: "ar", role: "OWNER", facts: facts(), nowIso: "2026-12-12T20:00:00Z" });
  assert.equal(ar.dir, "rtl"); assert.match(ar.text, /ملخص نهاية اليوم/); assert.equal(ar.lines.length, b.lines.length);
  const zero = buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "MANAGER", facts: facts({ criticalExceptions: 0, financialExceptions: 0, lowStockItems: 0, pendingApprovals: 0, automationFailures: 0, openCustomerRequests: 0, tomorrowStaffGaps: 0 }), nowIso: "2026-12-12T20:00:00Z" });
  assert.match(zero.text, /Critical exceptions: 0/, "zero is printed, not omitted"); assert.equal(zero.unresolvedCount, 0);
  assert.match(buildExecutiveBriefing({ cadence: "morning", locale: "en", role: "OWNER", facts: facts({ capacityUsedPct: null }), nowIso: "2026-12-12T05:00:00Z" }).text, /Capacity used: not available/);
});
test("role visibility: finance sees no clinical items, reception sees no money, clinical detail only for owner and clinical lead", () => {
  const fin = buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "FINANCE", facts: facts(), nowIso: "2026-12-12T20:00:00Z" });
  assert.doesNotMatch(fin.text, /clinical|Critical lab/i); assert.equal(fin.includesClinicalDetail, false);
  const rec = buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "RECEPTION", facts: facts(), nowIso: "2026-12-12T20:00:00Z" });
  assert.doesNotMatch(rec.text, /Cash|Financial|stock/i);
  assert.equal(buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "MANAGER", facts: facts(), nowIso: "2026-12-12T20:00:00Z" }).includesClinicalDetail, false);
  assert.equal(buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "CLINICAL_LEAD", facts: facts(), nowIso: "2026-12-12T20:00:00Z" }).includesClinicalDetail, true);
});
test("business timezone defines the local day and the send hour; messages carry counts only, are idempotent per local day, and default to dry-run", () => {
  assert.equal(localDate("2026-12-12T22:30:00Z", "Africa/Cairo"), "2026-12-13"); assert.equal(localDate("2026-12-12T22:30:00Z", "Asia/Dubai"), "2026-12-13"); assert.equal(localDate("2026-12-12T19:30:00Z", "Asia/Riyadh"), "2026-12-12");
  assert.equal(dueNow("2026-12-12T04:10:00Z", "Africa/Cairo", 6), true); assert.equal(dueNow("2026-12-12T04:10:00Z", "Asia/Dubai", 6), false);
  const b = buildExecutiveBriefing({ cadence: "end_of_day", locale: "en", role: "OWNER", facts: facts(), nowIso: "2026-12-12T20:00:00Z" });
  const r = { ref: "u1", kind: "STAFF" }, consent = { basis: "STAFF_DUTY" };
  const m1 = briefingToComms(b, "o1", undefined, r, consent), m2 = briefingToComms(b, "o1", undefined, r, consent);
  assert.equal(m1.idempotencyKey, m2.idempotencyKey); assert.equal(m1.dryRun, true); assert.deepEqual(Object.keys(m1.variables!).sort(), ["local_date", "unresolved_count"]);
  assert.ok(!JSON.stringify(m1).includes("Critical lab"));
});
