// Wave 1 (wc-engines) of the vertical world-class programme: shared engines for gap rows S06 S07 S08 S10 S12 S15 S17 S18 S19 S22 S25 S26.
// Fixtures only: no payer, video, speech, maps or storage provider is real; nothing here claims a provider result.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
import { addDays, addMonths, daysBetween, isIsoDate } from "../engines/day-math.ts";
import * as ins from "../engines/insurance-core.ts";
import { dueList, planReminders, outcomeStats, type FollowupRule, type FollowupSubject } from "../engines/followup-reminders.ts";
import { ComplaintDesk, csatBps, isLowScore, nps, planInvitation, validateResponse, type Survey } from "../engines/feedback.ts";
import { Inventory } from "../engines/inventory-core.ts";
import { decideRight, effectiveStatus, expiryAlerts, verify, type Credential, CREDENTIAL_KINDS, CREDENTIAL_STATUSES } from "../engines/credential-expiry.ts";
import * as tele from "../engines/telehealth-session.ts";
import { acceptDraft, speechFamily, type DictationDraft } from "../engines/provider-speech.ts";
import { estimatedMatrix, haversineMeters, planRoutes, type TravelMatrixPort } from "../engines/route-planner.ts";
import { buildExport, csvCell, vatLine, type LedgerDoc } from "../engines/ledger-export.ts";
import * as dp from "../engines/data-protection.ts";
import { acceptUpload, keyBelongsTo, objectKey, objectStoreFamily, readFor, sniffType } from "../engines/object-store.ts";
import { malwareFamily, EICAR } from "../engines/provider-malware.ts";
import { presignV4, signV4 } from "../engines/provider-sigv4.ts";
import { capacityBytes, encodeQr, formatBits, rsDivisor, rsRemainder, versionBits } from "../engines/qr-code.ts";
import { baseDirection, shapeArabic, toVisual, visualOrder } from "../engines/arabic-text.ts";
import { documentHash, layoutDocument, parseTrueType, readCmap, renderPdf, subsetFont, DocumentError, type DocumentSpec } from "../engines/pdf-document.ts";
import type { BuildCtx } from "../engines/provider-family.ts";

const ctx = (values: Record<string, string> = {}, transport: BuildCtx["transport"] = async () => ({ status: 200, headers: {}, body: "" })): BuildCtx =>
  ({ mode: "simulated", environment: "test", values, transport, stream: async () => Buffer.alloc(0), http2: (async () => ({ status: 200, headers: {}, body: "" })) as any, now: () => Date.parse("2026-12-04T10:00:00Z"), extra: {} });

// ───────────── contracts 1.56.0 parity (pin) ─────────────
const CONTRACTS = join(WORKSPACE, "kiorex-contracts"); const PIN = "33ae82e";
const pinned = (rel: string): any | null => { try { return JSON.parse(execFileSync("git", ["-C", CONTRACTS, "show", `${PIN}:${rel}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); } catch { return null; } };
const havePin = existsSync(CONTRACTS) && pinned("package.json")?.version === "1.56.0";
test("contracts 1.56.0 pin: insurance, credential and claim-event enums match the engines exactly", { skip: havePin ? false : "kiorex-contracts commit 33ae82e (1.56.0) not available" }, () => {
  assert.deepEqual(pinned("types/insurance-claim.schema.json").properties.status.enum, [...ins.CLAIM_STATUSES]);
  assert.deepEqual(pinned("types/insurance-preauthorisation.schema.json").properties.status.enum, [...ins.PREAUTH_STATUSES]);
  assert.deepEqual(pinned("types/insurance-eligibility.schema.json").properties.status.enum, [...ins.ELIGIBILITY_STATUSES]);
  assert.deepEqual(pinned("types/credential.schema.json").properties.kind.enum, [...CREDENTIAL_KINDS]);
  assert.deepEqual(pinned("types/credential.schema.json").properties.status.enum, [...CREDENTIAL_STATUSES]);
  const ev = pinned("events/InsuranceClaimStateChanged.schema.json").properties.data;
  assert.deepEqual(ev.properties.status.enum, [...ins.CLAIM_STATUSES]);
  const c = new ins.ClaimBook().create({ claimId: "c1", idempotencyKey: "k1", product: "DENTAL", orgRef: "o1", patientRef: "p1", payer: { payerRef: "py", mode: "MOCK", memberRef: "M-1" }, items: [{ serviceRef: "s", quantity: 1, amountMinor: 100 }], currency: "EGP", updatedAt: "2026-12-04T10:00:00Z" });
  const data = ins.claimStateChangedData("CLAIM", c);
  for (const k of Object.keys(data)) assert.ok(k in ev.properties, `${k} is not in the event schema`);
  for (const k of ev.required ?? []) assert.ok(k in data, `${k} required by the event`);
  assert.ok(!("memberRef" in data) && !JSON.stringify(data).includes("M-1"), "member number never leaves the product");
});

test("day-math: calendar dates, month clamping, leap years", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28"); assert.equal(addMonths("2028-01-31", 1), "2028-02-29"); assert.equal(addMonths("2026-06-15", -6), "2025-12-15");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01"); assert.equal(daysBetween("2026-12-04", "2027-03-04"), 90);
  assert.equal(isIsoDate("2026-02-30"), false); assert.throws(() => addDays("04/12/2026", 1));
});

// ───────────── S06 insurance core ─────────────
test("S06 registry: REAL payers refused, plan prices win over payer prices, overlapping prices refused, tenants never cross", () => {
  const r = new ins.PayerRegistry();
  assert.throws(() => r.addPayer({ orgRef: "o1", payerRef: "real", name: "R", mode: "REAL", currency: "EGP", plans: [], active: true }), /REAL payers/);
  r.addPayer({ orgRef: "o1", payerRef: "py1", name: "Payer", mode: "MANUAL", currency: "EGP", active: true, plans: [{ planRef: "gold", name: "Gold", coverageBps: 8000, copayMinor: 5000, preauthRequired: ["MRI"], excludedServices: ["WHITENING"] }] });
  r.setPriceList({ orgRef: "o1", payerRef: "py1", currency: "EGP", entries: [{ serviceRef: "MRI", priceMinor: 300000, validFrom: "2026-01-01" }] });
  r.setPriceList({ orgRef: "o1", payerRef: "py1", planRef: "gold", currency: "EGP", entries: [{ serviceRef: "MRI", priceMinor: 280000, validFrom: "2026-01-01", validTo: "2026-12-31" }, { serviceRef: "MRI", priceMinor: 290000, validFrom: "2027-01-01" }] });
  assert.deepEqual(r.contractedPrice({ orgRef: "o1", payerRef: "py1", planRef: "gold", serviceRef: "MRI", on: "2026-06-01" }), { priceMinor: 280000, currency: "EGP", source: "PLAN" });
  assert.equal(r.contractedPrice({ orgRef: "o1", payerRef: "py1", planRef: "gold", serviceRef: "MRI", on: "2027-02-01" })!.priceMinor, 290000);
  assert.equal(r.contractedPrice({ orgRef: "o1", payerRef: "py1", serviceRef: "MRI", on: "2026-06-01" })!.source, "PAYER");
  assert.equal(r.contractedPrice({ orgRef: "o1", payerRef: "py1", serviceRef: "CT", on: "2026-06-01" }), null, "no contracted price is never zero");
  assert.equal(r.payer("o2", "py1"), undefined);
  assert.throws(() => r.setPriceList({ orgRef: "o1", payerRef: "py1", currency: "EGP", entries: [{ serviceRef: "X", priceMinor: 1, validFrom: "2026-01-01" }, { serviceRef: "X", priceMinor: 2, validFrom: "2026-06-01" }] }), /same day/);
  assert.throws(() => r.setPriceList({ orgRef: "o1", payerRef: "py1", currency: "USD", entries: [] }), /currency|USD/);
});
test("S06 patient share: copay, coverage, annual limit and exclusions always sum exactly to the amount", () => {
  assert.deepEqual(ins.splitShare({ amountMinor: 100_001, coverageBps: 8000, copayMinor: 5000 }), { payerMinor: 76000, patientMinor: 24001 });
  assert.deepEqual(ins.splitShare({ amountMinor: 100_000, coverageBps: 10000, remainingLimitMinor: 30000 }), { payerMinor: 30000, patientMinor: 70000, limitedBy: "ANNUAL_LIMIT" });
  assert.deepEqual(ins.splitShare({ amountMinor: 1000, coverageBps: 9000, copayMinor: 5000 }), { payerMinor: 0, patientMinor: 1000 });
  assert.equal(ins.splitShare({ amountMinor: 500, coverageBps: 9000, excluded: true }).payerMinor, 0);
  for (let a = 0; a < 2000; a += 37) { const s = ins.splitShare({ amountMinor: a, coverageBps: 3333, copayMinor: 11 }); assert.equal(s.payerMinor + s.patientMinor, a); }
});
test("S06 eligibility: MOCK is deterministic, MANUAL needs the payer's answer, validity dates respected", () => {
  const base = { checkId: "e1", product: "RADIOLOGY" as const, orgRef: "o1", patientRef: "p1", checkedAt: "2026-12-04T10:00:00Z", validUntil: "2026-12-31" };
  assert.equal(ins.recordEligibility({ ...base, payer: { payerRef: "py", mode: "MOCK", memberRef: "A10" } }).status, "NOT_ELIGIBLE");
  assert.equal(ins.recordEligibility({ ...base, payer: { payerRef: "py", mode: "MOCK", memberRef: "A19" } }).status, "UNKNOWN");
  const ok = ins.recordEligibility({ ...base, payer: { payerRef: "py", mode: "MOCK", memberRef: "A11" }, plan: { planRef: "g", name: "g", coverageBps: 8000 } });
  assert.equal(ok.coveragePercent, 80); assert.ok(ins.eligibilityUsable(ok, "2026-12-20")); assert.ok(!ins.eligibilityUsable(ok, "2027-01-02"));
  assert.throws(() => ins.recordEligibility({ ...base, payer: { payerRef: "py", mode: "MANUAL" } }), /record the payer's answer/);
  assert.equal(ins.recordEligibility({ ...base, payer: { payerRef: "py", mode: "MANUAL" }, manual: { status: "PARTIAL", coveragePercent: 50 } }).status, "PARTIAL");
});
test("S06 pre-authorisation and claim lifecycle: idempotent create, single submit, partial approval, remittance, short payment, denial report, resubmission", () => {
  const reg = new ins.PayerRegistry();
  reg.addPayer({ orgRef: "o1", payerRef: "py", name: "P", mode: "MANUAL", currency: "EGP", active: true, plans: [{ planRef: "gold", name: "Gold", coverageBps: 8000, preauthRequired: ["MRI"] }] });
  reg.setPriceList({ orgRef: "o1", payerRef: "py", currency: "EGP", entries: [{ serviceRef: "MRI", priceMinor: 300000, validFrom: "2026-01-01" }, { serviceRef: "XR", priceMinor: 50000, validFrom: "2026-01-01" }] });
  let pa = ins.newPreauth({ preauthId: "pa1", product: "RADIOLOGY", orgRef: "o1", patientRef: "p1", payer: { payerRef: "py", mode: "MANUAL", planRef: "gold" }, items: [{ serviceRef: "MRI", quantity: 1, amountMinor: 300000 }], currency: "EGP", updatedAt: "2026-12-01T09:00:00Z" });
  pa = ins.movePreauth(pa, "SUBMITTED", "2026-12-01T09:05:00Z");
  assert.throws(() => ins.movePreauth(pa, "APPROVED", "2026-12-02T09:00:00Z"), /approval reference/);
  pa = ins.movePreauth(pa, "APPROVED", "2026-12-02T09:00:00Z", { payerReference: "PA-778", validUntil: "2026-12-31", approvedMinor: [300000] });
  assert.deepEqual(ins.preauthCovers(pa, "MRI", "2026-12-10"), { covered: true, reason: "covered" });
  assert.equal(ins.preauthCovers(pa, "MRI", "2027-01-10").covered, false);
  assert.throws(() => ins.movePreauth(pa, "SUBMITTED", "x"), /illegal/);

  const book = new ins.ClaimBook();
  const draft = { claimId: "c1", idempotencyKey: "inv-1", product: "RADIOLOGY" as const, orgRef: "o1", patientRef: "p1", payer: { payerRef: "py", mode: "MANUAL" as const, planRef: "gold", memberRef: "M7" }, items: [{ serviceRef: "MRI", quantity: 1, amountMinor: 300000 }, { serviceRef: "XR", quantity: 1, amountMinor: 60000 }], currency: "EGP", updatedAt: "2026-12-03T10:00:00Z" };
  const c = book.create(draft); assert.equal(book.create(draft), c, "same key, same claim"); assert.equal(c.totalMinor, 360000);
  const chk = ins.checkClaim(c, { registry: reg, serviceDate: "2026-12-03", preauth: pa });
  assert.deepEqual(chk.problems.map((p) => p.kind), ["ABOVE_CONTRACTED_PRICE"]);
  assert.equal(ins.checkClaim(c, { registry: reg, serviceDate: "2026-12-03" }).problems[0]!.kind, "PREAUTH_MISSING");
  const s1 = book.submit("o1", "c1", "2026-12-03T11:00:00Z"); const s2 = book.submit("o1", "c1", "2026-12-03T11:01:00Z");
  assert.equal(s1.status, "SUBMITTED"); assert.equal(s2.history.length, 2, "second submit is a no-op");
  const adj = book.adjudicate("o1", "c1", { approvedMinor: [300000, 50000], at: "2026-12-05T10:00:00Z" });
  assert.equal(adj.status, "PARTIALLY_APPROVED"); assert.equal(adj.approvedMinor, 350000);
  assert.throws(() => book.remit("o1", "c1", { paidMinor: 350001, remittanceRef: "R1", at: "x" }), /paid 350001 > approved/);
  const paid = book.remit("o1", "c1", { paidMinor: 340000, remittanceRef: "R1", at: "2026-12-20T10:00:00Z" });
  assert.equal(paid.status, "PARTIALLY_APPROVED", "a short payment is never PAID"); assert.equal(book.get("o2", "c1"), undefined);

  const c2 = book.create({ ...draft, claimId: "c2", idempotencyKey: "inv-2" }); book.submit("o1", "c2", "t");
  assert.throws(() => book.adjudicate("o1", "c2", { approvedMinor: [0, 0], at: "t" }), /reason code/);
  book.adjudicate("o1", "c2", { approvedMinor: [0, 0], rejectionCode: "NOT_COVERED", at: "t" });
  let sum = ins.denialSummary(book.list("o1"), "EGP");
  assert.deepEqual(sum.rejected, { count: 1, amountMinor: 360000, byCode: { NOT_COVERED: { count: 1, amountMinor: 360000 } } });
  assert.deepEqual(sum.partial, { count: 1, deniedMinor: 10000 }); assert.deepEqual(sum.shortPaid, { count: 1, shortMinor: 10000 });
  const c3 = book.resubmit("o1", "c2", { claimId: "c3", idempotencyKey: "inv-2-r", items: [{ serviceRef: "XR", quantity: 1, amountMinor: 50000 }], updatedAt: "t2" });
  assert.equal(c3.resubmissionOf, "c2"); assert.equal(book.get("o1", "c2")!.status, "REJECTED", "the original is never rewritten");
  sum = ins.denialSummary(book.list("o1"), "EGP"); assert.equal(sum.rejected.count, 0, "a resubmitted rejection is no longer open");
  assert.deepEqual(ins.mockAdjudication({ ...c, payer: { ...c.payer, memberRef: "M10" } }).rejectionCode, "MOCK-NE");
});

// ───────────── S07 follow-up reminders ─────────────
const RULES: FollowupRule[] = [
  { id: "hyg6", vertical: "DENTAL", kind: "PERIODIC", label: "Hygiene check", intervalMonths: 6, leadDays: 14, graceDays: 14, lapseDays: 90, maxAttempts: 2, attemptSpacingDays: 7, purpose: "RECALL_REMINDER", templateKey: "dental.hygiene_due", channels: ["WHATSAPP", "SMS"] },
  { id: "refill", vertical: "PHARMACY", kind: "SUPPLY", label: "Refill", leadDays: 5, graceDays: 3, lapseDays: 30, maxAttempts: 3, attemptSpacingDays: 2, purpose: "PRESCRIPTION_UPDATE", templateKey: "pharmacy.refill_due", channels: ["SMS"] },
  { id: "pt-next", vertical: "PHYSIO", kind: "NEXT_SESSION", label: "Next session", afterDays: 7, leadDays: 0, graceDays: 7, lapseDays: 30, maxAttempts: 1, attemptSpacingDays: 7, purpose: "APPOINTMENT_REMINDER", templateKey: "physio.next_session", channels: ["WHATSAPP"] },
];
const SUBJ = (o: Partial<FollowupSubject>): FollowupSubject => ({ subjectRef: "p1", orgRef: "o1", anchors: {}, channels: { WHATSAPP: { consent: true, optedOut: false }, SMS: { consent: true, optedOut: false } }, ...o });
test("S07 due list: hygiene in 6 months, refill before supply runs out, next physio session only when none is booked", () => {
  const subs = [SUBJ({ subjectRef: "a", anchors: { lastVisitOn: "2026-06-10" } }), SUBJ({ subjectRef: "b", anchors: { lastDispensedOn: "2026-11-10", daysSupply: 28 } }),
    SUBJ({ subjectRef: "c", anchors: { lastSessionOn: "2026-11-20", sessionsRemaining: 4 } }), SUBJ({ subjectRef: "d", anchors: { lastSessionOn: "2026-11-20", sessionsRemaining: 4, nextBookingOn: "2026-12-06" } }),
    SUBJ({ subjectRef: "e", anchors: { lastVisitOn: "2026-06-10", nextBookingOn: "2026-12-20" } }), SUBJ({ subjectRef: "x", orgRef: "o2", anchors: { lastVisitOn: "2026-06-10" } })];
  const due = dueList(RULES, subs, "o1", "2026-12-04");
  assert.deepEqual(due.map((d) => [d.subjectRef, d.ruleId, d.dueOn, d.status]), [["c", "pt-next", "2026-11-27", "DUE"], ["b", "refill", "2026-12-08", "UPCOMING"], ["a", "hyg6", "2026-12-10", "UPCOMING"]]);
});
test("S07 reminder plan: consent-aware, idempotent keys, attempt cap and spacing, outcome conversion", () => {
  const subs = [SUBJ({ subjectRef: "a", anchors: { lastVisitOn: "2026-06-10" } }), SUBJ({ subjectRef: "b", anchors: { lastVisitOn: "2026-06-10" }, channels: { WHATSAPP: { consent: true, optedOut: true } } }), SUBJ({ subjectRef: "c", anchors: { lastVisitOn: "2026-06-10" }, channels: {} })];
  const due = dueList(RULES, subs, "o1", "2026-12-04");
  const p1 = planReminders(RULES, subs, due, [], "2026-12-04");
  assert.equal(p1.send.length, 1); assert.equal(p1.send[0]!.idempotencyKey, "fu:hyg6:a:2026-12-10:1"); assert.deepEqual(p1.send[0]!.channels, ["WHATSAPP", "SMS"]);
  assert.deepEqual(p1.skipped.map((s) => [s.subjectRef, s.reason]), [["b", "OPTED_OUT"], ["c", "NO_CONSENT"]]);
  assert.deepEqual(planReminders(RULES, subs, due, [], "2026-12-04"), p1, "same day, same plan");
  const att = [{ ruleId: "hyg6", subjectRef: "a", dueOn: "2026-12-10", sentOn: "2026-12-04" }];
  assert.equal(planReminders(RULES, subs, due, att, "2026-12-06").skipped.find((s) => s.subjectRef === "a")!.reason, "TOO_SOON");
  assert.equal(planReminders(RULES, subs, due, att, "2026-12-11").send[0]!.idempotencyKey, "fu:hyg6:a:2026-12-10:2");
  const att2 = [...att, { ruleId: "hyg6", subjectRef: "a", dueOn: "2026-12-10", sentOn: "2026-12-11" }];
  assert.equal(planReminders(RULES, subs, due, att2, "2026-12-20").skipped.find((s) => s.subjectRef === "a")!.reason, "MAX_ATTEMPTS");
  assert.deepEqual(outcomeStats([...att, { ruleId: "hyg6", subjectRef: "z", dueOn: "2026-12-10", sentOn: "2026-12-04" }], [{ ruleId: "hyg6", subjectRef: "a", dueOn: "2026-12-10", outcome: "BOOKED", at: "2026-12-05" }]).hyg6, { reminded: 2, booked: 1, declined: 0, noResponse: 1, conversionBps: 5000 });
});

// ───────────── S08 feedback ─────────────
test("S08 survey scoring, NPS, satisfaction, one invitation per visit, complaint desk with SLA and no duplicate tickets", () => {
  const s: Survey = { surveyId: "sv", version: 1, orgRef: "o1", lowScore: { nps: 6, rating: 2 }, questions: [{ id: "nps", kind: "NPS", required: true, label: { ar: "", en: "" } }, { id: "staff", kind: "RATING_5", required: false, label: { ar: "", en: "" } }, { id: "comment", kind: "TEXT", required: false, label: { ar: "", en: "" } }] };
  const r = { responseId: "r1", surveyId: "sv", surveyVersion: 1, orgRef: "o1", visitRef: "v1", subjectRef: "p1", answers: { nps: 4, staff: 5 } as Record<string, number | string | boolean>, submittedAt: "2026-12-04T10:00:00Z" };
  assert.deepEqual(validateResponse(s, r), []); assert.deepEqual(validateResponse(s, { ...r, answers: { nps: 11, extra: 1 } }), ["extra: not on the survey", "nps: 0..10"]);
  assert.ok(isLowScore(s, r)); assert.ok(!isLowScore(s, { ...r, answers: { nps: 9 } }));
  assert.deepEqual(nps([10, 9, 8, 7, 6, 0]), { n: 6, promoters: 2, passives: 2, detractors: 2, nps: 0 });
  assert.equal(nps([10, 10, 0]).nps, 33); assert.equal(nps([]).nps, null); assert.equal(csatBps([5, 4, 3, 1]), 5000);
  const inv = { orgRef: "o1", visitRef: "v1", subjectRef: "p1", visitEndedAt: "2026-12-04T10:00:00Z", delayHours: 2, consent: true, optedOut: false, templateKey: "fb.post_visit", channels: ["WHATSAPP"] };
  const i1 = planInvitation(inv)!; assert.equal(i1.notBefore, "2026-12-04T12:00:00.000Z"); assert.equal(planInvitation(inv)!.idempotencyKey, i1.idempotencyKey); assert.equal(i1.purpose, "REVIEW_INVITATION");
  assert.equal(planInvitation({ ...inv, optedOut: true }), null);
  const desk = new ComplaintDesk({ ackHours: 4, resolveHours: 72 });
  const t = desk.open({ ticketId: "t1", orgRef: "o1", visitRef: "v1", subjectRef: "p1", source: "LOW_SCORE", at: "2026-12-04T10:00:00Z", byRef: "system" });
  assert.equal(desk.open({ ticketId: "t2", orgRef: "o1", visitRef: "v1", subjectRef: "p1", source: "LOW_SCORE", at: "2026-12-04T11:00:00Z", byRef: "system" }), t);
  assert.deepEqual(desk.overdue("o1", "2026-12-04T15:00:00Z"), [{ ticketId: "t1", breach: "ACK" }]);
  desk.move("o1", "t1", "ACKNOWLEDGED", "2026-12-04T12:00:00Z", "mgr");
  assert.throws(() => desk.move("o1", "t1", "RESOLVED", "2026-12-05T12:00:00Z", "mgr"), /resolution note/);
  assert.equal(desk.move("o1", "t1", "RESOLVED", "2026-12-05T12:00:00Z", "mgr", "called the patient, apologised, rebooked").state, "RESOLVED");
  assert.equal(desk.move("o1", "t1", "OPEN", "2026-12-06T12:00:00Z", "mgr").reopenCount, 1); assert.equal(desk.get("o2", "t1"), undefined);
});

// ───────────── S10 inventory ─────────────
test("S10 inventory: lots and expiry required, FEFO, expired and quarantined lots never consumed, idempotent movements, kits all-or-nothing, reorder to max", () => {
  const inv = new Inventory();
  inv.defineItem({ sku: "LIDO", orgRef: "o1", name: "Lidocaine 2% cartridge", unit: "cartridge", tracksLots: true, tracksExpiry: true, min: 20, max: 100, unitCostMinor: 1500, supplierRef: "sup1" });
  inv.defineItem({ sku: "GLOVE", orgRef: "o1", name: "Gloves M", unit: "pair", tracksLots: false, tracksExpiry: false, min: 50, max: 200, unitCostMinor: 300 });
  const at = "2026-12-04T09:00:00Z";
  assert.throws(() => inv.receive({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 10, at, byRef: "u", idempotencyKey: "r0", lotId: "L0" }), /lot number/);
  inv.receive({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 10, lotNo: "A1", expiresOn: "2026-12-01", at, byRef: "u", idempotencyKey: "r1", lotId: "L1" });
  inv.receive({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 10, lotNo: "B2", expiresOn: "2027-03-01", at, byRef: "u", idempotencyKey: "r2", lotId: "L2" });
  inv.receive({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 10, lotNo: "C3", expiresOn: "2027-01-15", at, byRef: "u", idempotencyKey: "r3", lotId: "L3" });
  inv.receive({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 10, lotNo: "C3", expiresOn: "2027-01-15", at, byRef: "u", idempotencyKey: "r3", lotId: "L3" }); // retry
  inv.receive({ orgRef: "o1", sku: "GLOVE", locationRef: "room1", qty: 60, at, byRef: "u", idempotencyKey: "r4", lotId: "G1" });
  assert.equal(inv.onHand("o1", "LIDO"), 30);
  assert.deepEqual(inv.pickFefo("o1", "LIDO", "room1", 12, "2026-12-04"), [{ lotId: "L3", qty: 10 }, { lotId: "L2", qty: 2 }], "expired L1 skipped, earliest expiry first");
  assert.throws(() => inv.consume({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 1, on: "2026-12-04", at, byRef: "u", idempotencyKey: "c0", lotId: "L1" }), /expired on 2026-12-01/);
  inv.setLotState("o1", "L2", "QUARANTINED");
  assert.throws(() => inv.consume({ orgRef: "o1", sku: "LIDO", locationRef: "room1", qty: 1, on: "2026-12-04", at, byRef: "u", idempotencyKey: "c0", lotId: "L2" }), /quarantined/);
  assert.throws(() => inv.pickFefo("o1", "LIDO", "room1", 11, "2026-12-04"), /10 usable of 11/);
  inv.setLotState("o1", "L2", "AVAILABLE");
  const kit = { procedureCode: "D2391", orgRef: "o1", lines: [{ sku: "LIDO", qty: 2 }, { sku: "GLOVE", qty: 2 }] };
  const k1 = inv.consumeKit(kit, { orgRef: "o1", locationRef: "room1", on: "2026-12-04", at, byRef: "dr", procedureRef: "proc-1", idempotencyKey: "kit-1" });
  assert.equal(inv.consumeKit(kit, { orgRef: "o1", locationRef: "room1", on: "2026-12-04", at, byRef: "dr", procedureRef: "proc-1", idempotencyKey: "kit-1" }).length, k1.length, "retried kit posts nothing twice");
  assert.equal(inv.onHand("o1", "LIDO"), 28);
  assert.throws(() => inv.consumeKit({ ...kit, lines: [{ sku: "LIDO", qty: 1 }, { sku: "GLOVE", qty: 1000 }] }, { orgRef: "o1", locationRef: "room1", on: "2026-12-04", at, byRef: "dr", procedureRef: "p2", idempotencyKey: "kit-2" }), /GLOVE/);
  assert.equal(inv.onHand("o1", "LIDO"), 28, "a short kit consumes nothing");
  assert.deepEqual(inv.usageByProcedure("o1", "2026-12-01", "2026-12-31"), { "proc-1": { LIDO: 2, GLOVE: 2 } });
  assert.equal(inv.expireLots("o1", "2026-12-04", at, "system").length, 1); assert.equal(inv.onHandLot("o1", "L1"), 0);
  assert.deepEqual(inv.nearExpiry("o1", "2026-12-04", 60).map((x) => x.lotNo), ["C3"]);
  assert.throws(() => inv.adjust({ orgRef: "o1", lotId: "L3", delta: -100, reason: "count", at, byRef: "u", idempotencyKey: "a1" }), /negative/);
  inv.adjust({ orgRef: "o1", lotId: "G1", delta: -10, reason: "count", at, byRef: "u", idempotencyKey: "a2" });
  assert.deepEqual(inv.reorderSuggestions("o1", "2026-12-04").map((x) => [x.sku, x.qty, x.onHand]), [["GLOVE", 152, 48], ["LIDO", 82, 18]]);
  assert.equal(inv.onHand("o2", "LIDO"), 0);
});

// ───────────── S12 credentials ─────────────
test("S12 credentials: expired, unverified and suspended never grant a right; earliest expiry bounds the decision; alerts once per threshold; no self-verification", () => {
  const C = (o: Partial<Credential>): Credential => ({ credentialId: "c", orgRef: "o1", staffRef: "rad1", kind: "PROFESSIONAL_LICENCE", issuer: "Syndicate", number: "1", status: "VERIFIED", expiresOn: "2027-06-30", ...o });
  const rule = { right: "radiology.sign_report", requires: [{ anyOf: ["PROFESSIONAL_LICENCE" as const] }, { anyOf: ["SPECIALTY_CERTIFICATE" as const], scope: "radiology" }] };
  const creds = [C({ credentialId: "lic" }), C({ credentialId: "spec", kind: "SPECIALTY_CERTIFICATE", scope: "radiology", expiresOn: "2027-01-31" })];
  const ok = decideRight(rule, creds, { orgRef: "o1", staffRef: "rad1", on: "2026-12-04" });
  assert.deepEqual([ok.allowed, ok.expiresOn, ok.satisfiedBy], [true, "2027-01-31", ["lic", "spec"]]);
  const lapsed = decideRight(rule, creds, { orgRef: "o1", staffRef: "rad1", on: "2027-02-01" });
  assert.equal(lapsed.allowed, false); assert.match(lapsed.reasons[0]!, /SPECIALTY_CERTIFICATE \(radiology\): EXPIRED/);
  assert.equal(decideRight(rule, [C({ credentialId: "lic", status: "UNVERIFIED" }), creds[1]!], { orgRef: "o1", staffRef: "rad1", on: "2026-12-04" }).allowed, false);
  assert.equal(decideRight(rule, [C({ credentialId: "lic", status: "SUSPENDED" }), creds[1]!], { orgRef: "o1", staffRef: "rad1", on: "2026-12-04" }).allowed, false);
  assert.equal(decideRight(rule, creds, { orgRef: "o2", staffRef: "rad1", on: "2026-12-04" }).allowed, false, "another organisation's credentials never count");
  assert.equal(decideRight(rule, [], { orgRef: "o1", staffRef: "rad1", on: "2026-12-04" }).reasons[0], "PROFESSIONAL_LICENCE: none on file");
  assert.equal(effectiveStatus(C({ expiresOn: "2026-12-03" }), "2026-12-04"), "EXPIRED");
  const al = expiryAlerts([C({ credentialId: "n1", staffRef: "nurse1", expiresOn: "2027-01-03" }), C({ credentialId: "n2", expiresOn: "2026-12-01" }), C({ credentialId: "n3", expiresOn: "2028-01-01" })], "o1", "2026-12-04");
  assert.deepEqual(al.map((a) => [a.credentialId, a.threshold, a.level, a.dedupeKey]), [["n2", -1, "EXPIRED", "cred:n2:2026-12-01:-1"], ["n1", 30, "WARNING", "cred:n1:2027-01-03:30"]]);
  assert.throws(() => verify(C({ status: "UNVERIFIED" }), { verifierRef: "rad1", at: "t", on: "2026-12-04" }), /own credential/);
  assert.equal(verify(C({ status: "UNVERIFIED" }), { verifierRef: "admin", at: "t", on: "2026-12-04" }).status, "VERIFIED");
});

// ───────────── S15 telehealth ─────────────
test("S15 telehealth: window, consent before join, ACTIVE only with both parties, missed and overrun handling, recording needs everyone, link rotation", () => {
  let s = tele.schedule({ sessionId: "ths1", orgRef: "o1", appointmentId: "apt1", product: "PHYSIO", scheduledStart: "2026-12-04T10:00:00Z", durationMinutes: 30, clinicianRef: "pt1", patientRef: "p1" });
  assert.equal(s.opensAt, "2026-12-04T09:50:00.000Z");
  assert.equal(tele.canJoin(s, "p1", "2026-12-04T09:40:00Z").reason, "waiting room not open yet");
  assert.equal(tele.canJoin(s, "p1", "2026-12-04T09:55:00Z").reason, "video consultation consent not recorded");
  assert.equal(tele.canJoin(s, "stranger", "2026-12-04T09:55:00Z").ok, false);
  s = tele.recordConsent(s, "p1", "2026-12-04T09:54:00Z"); s = tele.join(s, "p1", "2026-12-04T09:55:00Z"); assert.equal(s.status, "SCHEDULED");
  s = tele.join(s, "pt1", "2026-12-04T10:01:00Z"); assert.equal(s.status, "ACTIVE"); assert.equal(s.startedAt, "2026-12-04T10:01:00Z");
  assert.equal(tele.recordingAllowed(s), false);
  const ended = tele.tick(s, "2026-12-04T11:05:00Z").session; assert.equal(ended.status, "ENDED"); assert.equal(ended.endReason, "TIME_LIMIT");
  assert.deepEqual(tele.sessionEventData(ended, "ended").status, "ENDED");
  const m = tele.tick(tele.schedule({ sessionId: "ths2", orgRef: "o1", appointmentId: "apt2", product: "NURSE", scheduledStart: "2026-12-04T10:00:00Z", durationMinutes: 20, clinicianRef: "n1", patientRef: "p2" }), "2026-12-04T11:00:00Z");
  assert.deepEqual([m.session.status, m.missed], ["MISSED", { absentParty: "BOTH", patientCharged: false, needsStaffReview: true }]);
  let r = tele.schedule({ sessionId: "ths3", orgRef: "o1", appointmentId: "apt3", product: "DENTAL", scheduledStart: "2026-12-04T10:00:00Z", durationMinutes: 15, clinicianRef: "d1", patientRef: "p3", recordingAllowedByOrg: true });
  r = tele.recordConsent(r, "p3", "t", true); assert.equal(tele.recordingAllowed(r), false); r = tele.recordConsent(r, "d1", "t", true); assert.equal(tele.recordingAllowed(r), true);
  const tok = tele.issueJoinToken(r, "p3"); assert.ok(tele.tokenMatches(r, tok.token, tok.tokenHash, tok.linkVersion));
  assert.ok(!tele.tokenMatches(tele.rotateLink(r), tok.token, tok.tokenHash, tok.linkVersion), "rotated link invalidates old tokens");
});
test("S15/S22 fixture ports: video rooms never record; dictation is a draft only the author accepts", async () => {
  const room = tele.videoFamily.fixture.build(ctx());
  assert.match((await room.createRoom({ idempotencyKey: "k", sessionId: "ths1", opensAt: "a", closesAt: "b", maxParticipants: 3, recording: false })).roomRef, /^fx_room_[0-9a-f]{12}$/);
  await assert.rejects(room.createRoom({ idempotencyKey: "k", sessionId: "ths1", opensAt: "a", closesAt: "b", maxParticipants: 3, recording: true }));
  assert.equal(tele.videoFamily.fixture.meta.verifiedAgainstRealProvider, false);
  const sp = speechFamily.fixture.build(ctx()); const sha = "a".repeat(64);
  const tr = await sp.transcribe({ idempotencyKey: "k", audioRef: "o1/audio/x", sha256: sha, durationSeconds: 12, language: "ar-EG", mimeType: "audio/webm" });
  assert.match(tr.text, /نص تجريبي/); await assert.rejects(sp.transcribe({ idempotencyKey: "k", audioRef: "x", sha256: sha, durationSeconds: 601, language: "en-GB", mimeType: "audio/webm" }));
  const d: DictationDraft = { draftId: "d1", orgRef: "o1", authorRef: "rad1", targetRef: "report-1", transcript: tr, state: "DRAFT" };
  assert.throws(() => acceptDraft(d, "rad2", "x", "t"), /only the author/); assert.equal(acceptDraft(d, "rad1", "Findings: normal.", "t").state, "ACCEPTED");
  assert.deepEqual(Object.keys(speechFamily.vendors), [], "no speech vendor: flags stay OFF");
});

// ───────────── S25 route planner ─────────────
test("S25 route planner: every stop placed or reported, windows and shifts kept, skills respected, deterministic", async () => {
  const cairo = { lat: 30.0444, lng: 31.2357 };
  assert.ok(Math.abs(haversineMeters(cairo, { lat: 30.0626, lng: 31.2497 }) - 2465) < 50);
  const stops = [
    { stopRef: "s1", at: { lat: 30.05, lng: 31.24 }, serviceMinutes: 30, window: { from: 540, to: 600 } },
    { stopRef: "s2", at: { lat: 30.07, lng: 31.26 }, serviceMinutes: 30 },
    { stopRef: "s3", at: { lat: 30.06, lng: 31.25 }, serviceMinutes: 45, requiresSkill: "wound" },
    { stopRef: "s4", at: { lat: 30.04, lng: 31.23 }, serviceMinutes: 20, window: { from: 300, to: 320 } },
    { stopRef: "s5", at: { lat: 30.08, lng: 31.30 }, serviceMinutes: 600 },
  ];
  const workers = [{ workerRef: "n1", start: cairo, shift: { from: 480, to: 960 }, skills: ["wound"] }, { workerRef: "n2", start: cairo, shift: { from: 480, to: 960 } }];
  const plan = await planRoutes(workers, stops, estimatedMatrix());
  const placed = plan.routes.flatMap((r) => r.visits.map((v) => v.stopRef)).sort();
  assert.deepEqual(placed, ["s1", "s2", "s3"]); assert.deepEqual(plan.unassigned.map((u) => [u.stopRef, u.reason]).sort(), [["s4", "WINDOW"], ["s5", "SHIFT"]]);
  assert.equal(plan.routes.find((r) => r.visits.some((v) => v.stopRef === "s3"))!.workerRef, "n1");
  for (const r of plan.routes) for (const v of r.visits) { const s = stops.find((x) => x.stopRef === v.stopRef)!; if (s.window) assert.ok(v.start >= s.window.from && v.start <= s.window.to); }
  assert.equal(plan.basis, "ESTIMATED"); assert.deepEqual(await planRoutes(workers, stops, estimatedMatrix()), plan);
  const line: TravelMatrixPort = { basis: "PROVIDER", minutes: async (p) => p.map((a) => p.map((b) => Math.round(Math.abs(a.lng - b.lng) * 1000))) };
  const r2 = await planRoutes([{ workerRef: "d", start: { lat: 0, lng: 0 }, end: { lat: 0, lng: 0.05 }, shift: { from: 0, to: 1440 } }], [3, 1, 4, 2].map((x) => ({ stopRef: `p${x}`, at: { lat: 0, lng: x / 100 }, serviceMinutes: 0 })), line);
  assert.deepEqual(r2.routes[0]!.visits.map((v) => v.stopRef), ["p1", "p2", "p3", "p4"], "on a line, the shortest tour visits in order");
});

// ───────────── S18 accountant export ─────────────
test("S18 accountant export: same columns everywhere, VAT inclusive and exclusive exact, credit notes negative, unknown VAT category reported, CSV safe", () => {
  assert.deepEqual(vatLine(11400, { code: "S", rateBps: 1400, label: "" }, true), { netMinor: 10000, vatMinor: 1400, grossMinor: 11400, category: { code: "S", rateBps: 1400, label: "" } });
  assert.deepEqual([vatLine(10000, { code: "S", rateBps: 1400, label: "" }, false).vatMinor, vatLine(-10000, { code: "S", rateBps: 1400, label: "" }, false).grossMinor], [1400, -11400]);
  const vat = { categories: [{ code: "S14", rateBps: 1400, label: "Standard" }, { code: "EX", rateBps: 0, label: "Exempt" }], pricesIncludeVat: false, rounding: "LINE" as const };
  const doc = (o: Partial<LedgerDoc>): LedgerDoc => ({ product: "DENTAL", orgRef: "o1", branchRef: "b1", docType: "INVOICE", docNo: "INV-1", docDate: "2026-12-03", customerRef: "c1", currency: "EGP", exponent: 2, orgTaxNo: "100-200-300", lines: [{ lineNo: 1, itemCode: "D1110", description: "=cmd|' /C calc'!A0", quantity: 1, amountMinor: 50000, vatCategory: "EX" }, { lineNo: 2, itemCode: "PROD", description: "Toothpaste", quantity: 1, amountMinor: 10000, vatCategory: "S14" }], ...o });
  const res = buildExport([doc({}), doc({ docNo: "CN-1", docType: "CREDIT_NOTE", relatedDocNo: "INV-1", lines: [{ lineNo: 1, itemCode: "PROD", description: "Return", quantity: 1, amountMinor: 10000, vatCategory: "S14" }] }), doc({ docNo: "INV-2", lines: [{ lineNo: 1, itemCode: "X", description: "x", quantity: 1, amountMinor: 1, vatCategory: "ZZ" }] }), doc({ docNo: "INV-9", docDate: "2026-11-30" }), doc({ docNo: "INV-8", branchRef: "b2" })], { orgRef: "o1", branchRef: "b1", month: "2026-12" }, vat);
  assert.equal(res.rows.length, 3); assert.deepEqual(res.problems, ["INV-2 line 1: unknown VAT category ZZ"]);
  assert.deepEqual(res.totals, { "EGP:EX": { netMinor: 50000, vatMinor: 0, grossMinor: 50000 }, "EGP:S14": { netMinor: 0, vatMinor: 0, grossMinor: 0 } });
  const cn = res.rows.find((r) => r.doc_type === "CREDIT_NOTE")!; assert.deepEqual([cn.net_amount, cn.vat_amount, cn.gross_amount, cn.vat_rate, cn.related_doc_no], ["-100.00", "-14.00", "-114.00", "14.00", "INV-1"]);
  assert.ok(res.csv.startsWith("﻿\"product\",\"org_ref\""), "BOM + header"); assert.ok(res.csv.includes(`"'=cmd|' /C calc'!A0"`), "formula neutralised");
  assert.equal(csvCell("-12.50"), '"-12.50"'); assert.equal(csvCell("@SUM(A1)"), `"'@SUM(A1)"`);
  assert.deepEqual(buildExport([doc({ docType: "REFUND" })], { orgRef: "o1", branchRef: "b1", month: "2026-12" }, vat).problems, ["INV-1: a refund names the original document"]);
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, "..", "engines", "ledger-export.ts"), "utf8"), /\b(ZATCA|fatoora|e-?invoic(e|ing)\s+submi\w*|invoicing\.eta\.gov|ETA\s+portal)\b/i, "ADR-011");
});

// ───────────── S19 data protection ─────────────
test("S19 retention: no counsel-approved period retains, legal hold always wins, disposal after the period", () => {
  const rules: dp.RetentionRule[] = [{ market: "EG", recordType: "dental_chart", months: 120, from: "LAST_ACTIVITY", basis: "pack:eg", approvedBy: "counsel-1" }, { market: "EG", recordType: "xray", months: null, from: "CREATED", basis: "pending" }, { market: "EG", recordType: "invoice", months: 60, from: "CREATED", basis: "pack:eg" }];
  const R = (o: Partial<dp.RecordMeta>): dp.RecordMeta => ({ recordId: "r", orgRef: "o1", market: "EG", recordType: "dental_chart", subjectRef: "p1", createdOn: "2010-01-01", lastActivityOn: "2014-06-01", ...o });
  assert.deepEqual(dp.retentionDecision(R({}), rules, [], "2026-12-04"), { action: "DISPOSE", eligibleSince: "2024-06-02" });
  assert.deepEqual(dp.retentionDecision(R({ lastActivityOn: "2020-01-01" }), rules, [], "2026-12-04"), { action: "RETAIN", reason: "PERIOD_RUNNING", until: "2030-01-01" });
  assert.equal(dp.retentionDecision(R({ recordType: "xray" }), rules, [], "2026-12-04").action, "RETAIN");
  assert.equal((dp.retentionDecision(R({ recordType: "invoice" }), rules, [], "2026-12-04") as { reason: string }).reason, "NO_APPROVED_PERIOD", "a period without approval never deletes");
  const hold: dp.LegalHold = { holdId: "h1", orgRef: "o1", subjectRef: "p1", reason: "litigation", placedBy: "legal", placedAt: "2026-01-01T00:00:00Z" };
  assert.deepEqual(dp.retentionDecision(R({}), rules, [hold], "2026-12-04"), { action: "RETAIN", reason: "LEGAL_HOLD", holdId: "h1" });
  assert.equal(dp.retentionDecision(R({}), rules, [{ ...hold, releasedAt: "2026-06-01T00:00:00Z" }], "2026-12-04").action, "DISPOSE");
  assert.deepEqual(dp.disposalRun([R({ recordId: "a" }), R({ recordId: "b", recordType: "xray" }), R({ recordId: "c", orgRef: "o2" })], rules, [], "o1", "2026-12-04"), { dispose: ["a"], retained: { NO_APPROVED_PERIOD: 1 } });
});
test("S19 data-subject requests: deadline from the market pack, identity first, reasons for refusal and withholding, one extension, erasure plan, export manifest", () => {
  const pol = { market: "EG", responseDays: 30, extensionDays: 30 };
  let d = dp.receiveRequest({ requestId: "dsr1", orgRef: "o1", subjectRef: "p1", kind: "ACCESS", receivedAt: "2026-12-04T10:00:00Z", byRef: "frontdesk" }, pol);
  assert.equal(d.dueOn, "2027-01-03"); assert.throws(() => dp.receiveRequest({ requestId: "x", orgRef: "o1", subjectRef: "p1", kind: "ACCESS", receivedAt: "2026-12-04T10:00:00Z", byRef: "f" }, { market: "EG", responseDays: 0, extensionDays: 0 }), /market pack/);
  assert.throws(() => dp.moveRequest(d, "IN_PROGRESS", "t", "u"), /illegal/); assert.throws(() => dp.moveRequest(d, "IDENTITY_VERIFIED", "t", "u"), /identity/);
  assert.throws(() => dp.exportManifest(d, [], "t"), /verify identity/);
  d = dp.moveRequest(d, "IDENTITY_VERIFIED", "t", "u", { identityMethod: "national ID seen at front desk" }); d = dp.moveRequest(d, "IN_PROGRESS", "t", "u");
  d = dp.extend(d, pol, "t", "dpo", "large imaging archive"); assert.equal(d.dueOn, "2027-02-02"); assert.throws(() => dp.extend(d, pol, "t", "dpo", "again"), /already/);
  assert.ok(!dp.isOverdue(d, "2027-02-02")); assert.ok(dp.isOverdue(d, "2027-02-03"));
  const man = dp.exportManifest(d, [{ recordType: "chart", recordId: "c1", mimeType: "application/pdf", bytes: Buffer.from("%PDF-1.7 x") }], "2026-12-05T10:00:00Z");
  assert.equal(man.parts[0]!.sha256.length, 64); assert.equal(man.manifestSha256, dp.exportManifest(d, [{ recordType: "chart", recordId: "c1", mimeType: "application/pdf", bytes: Buffer.from("%PDF-1.7 x") }], "2026-12-05T10:00:00Z").manifestSha256);
  assert.throws(() => dp.moveRequest(d, "PARTIALLY_FULFILLED", "t", "u", { outcome: { fulfilled: [], withheld: [] } }), /withheld/);
  const er = dp.receiveRequest({ requestId: "dsr2", orgRef: "o1", subjectRef: "p1", kind: "ERASURE", receivedAt: "2026-12-04T10:00:00Z", byRef: "f" }, pol);
  const rules: dp.RetentionRule[] = [{ market: "EG", recordType: "marketing_pref", months: 0, from: "CREATED", basis: "pack", approvedBy: "c" }, { market: "EG", recordType: "invoice", months: 60, from: "CREATED", basis: "pack", approvedBy: "c" }];
  const plan = dp.erasurePlan([{ recordId: "m1", orgRef: "o1", market: "EG", recordType: "marketing_pref", subjectRef: "p1", createdOn: "2026-01-01" }, { recordId: "i1", orgRef: "o1", market: "EG", recordType: "invoice", subjectRef: "p1", createdOn: "2026-01-01" }, { recordId: "x", orgRef: "o1", market: "EG", recordType: "invoice", subjectRef: "p2", createdOn: "2026-01-01" }], rules, [], er, "2026-12-04");
  assert.deepEqual(plan, { erase: ["m1"], keep: [{ recordId: "i1", recordType: "invoice", reason: "retention obligation until 2031-01-01" }] });
});

// ───────────── S26 object store ─────────────
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
test("S26 object store: content sniffed, size limits, fail-closed scan, keys without patient data, tenant-checked reads with hash verification", async () => {
  const store = objectStoreFamily.fixture.build(ctx()); const scanner = malwareFamily.fixture.build(ctx());
  assert.equal(sniffType(JPEG), "image/jpeg"); assert.equal(sniffType(Buffer.from("%PDF-1.7")), "application/pdf"); assert.equal(sniffType(Buffer.from("MZ\x90\x00")), null);
  const key = objectKey("org_1", "CLINICAL_PHOTO", "2026-12-04T10:00:00Z", "abc"); assert.equal(key, "org_1/clinical_photo/2026/12/abc");
  assert.throws(() => objectKey("Ahmed Ali", "CLINICAL_PHOTO", "2026-12-04T10:00:00Z"), /opaque/);
  const ok = await acceptUpload({ orgRef: "org_1", category: "CLINICAL_PHOTO", declaredType: "image/jpeg", bytes: JPEG, at: "2026-12-04T10:00:00Z", idempotencyKey: "u1" }, { store, scanner });
  assert.equal(ok.state, "AVAILABLE"); assert.ok(keyBelongsTo(ok.key, "org_1")); assert.ok(!ok.key.includes("jpg"));
  assert.deepEqual(await readFor(store, "org_1", ok), JPEG);
  await assert.rejects(readFor(store, "org_2", ok), /UNAUTHORIZED|Provider/);
  assert.equal((await acceptUpload({ orgRef: "org_1", category: "CLINICAL_PHOTO", declaredType: "image/jpeg", bytes: Buffer.from("MZ not an image"), at: "2026-12-04T10:00:00Z", idempotencyKey: "u2" }, { store, scanner })).state, "REJECTED");
  assert.equal((await acceptUpload({ orgRef: "org_1", category: "DOCUMENT", declaredType: "application/pdf", bytes: Buffer.from("%PDF-1.4 " + EICAR), at: "2026-12-04T10:00:00Z", idempotencyKey: "u3" }, { store, scanner })).state, "QUARANTINED");
  const failing = { scan: async () => { throw new Error("down"); }, health: async () => ({ ok: false }) };
  const q = await acceptUpload({ orgRef: "org_1", category: "CLINICAL_PHOTO", declaredType: "image/jpeg", bytes: JPEG, at: "2026-12-04T10:00:00Z", idempotencyKey: "u4" }, { store, scanner: failing as any });
  assert.deepEqual([q.state, q.scannedVerdict], ["QUARANTINED", "ERROR"]); assert.equal(await store.head({ key: q.key }), null, "quarantined bytes are never written");
  assert.equal((await acceptUpload({ orgRef: "org_1", category: "CLINICAL_PHOTO", declaredType: "image/jpeg", bytes: JPEG, at: "2026-12-04T10:00:00Z", idempotencyKey: "u5" }, { store, scanner }, { ...({} as any), CLINICAL_PHOTO: { maxBytes: 100, types: ["image/jpeg"] } })).reason, "larger than 100 bytes");
  await assert.rejects(store.signedUrl({ key: ok.key, expiresSeconds: 3600 }));
  const tampered = { ...ok, sha256: "0".repeat(64) }; await assert.rejects(readFor(store, "org_1", tampered), /BAD_RESPONSE|Provider/);
});
test("S26 S3-compatible adapter: SigV4 matches AWS's published S3 examples; requests carry the payload hash; no @aws-sdk", async () => {
  const now = new Date("2013-05-24T00:00:00Z"); const ak = "AKIAIOSFODNN7EXAMPLE"; const sk = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"; const e = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  assert.match(presignV4({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", region: "us-east-1", service: "s3", accessKeyId: ak, secretAccessKey: sk, expiresSeconds: 86400, now }), /X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
  assert.match(signV4({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", body: "", region: "us-east-1", service: "s3", accessKeyId: ak, secretAccessKey: sk, headers: { range: "bytes=0-9", "x-amz-content-sha256": e }, payloadHash: e, now }).authorization, /Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/);
  const seen: any[] = []; const s3 = objectStoreFamily.vendors.s3_compatible!.build(ctx({ region: "eu-central-1", bucket: "kx-test-files", accessKeyId: "AKIDEXAMPLE", secretAccessKey: "test-secret" }, async (r) => { seen.push(r); return { status: 200, headers: { etag: '"abc"' }, body: "" }; }));
  const sha = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
  await s3.put({ idempotencyKey: "k", key: "org_1/clinical_photo/2026/12/abc", bytes: Buffer.from("test"), contentType: "image/jpeg", sha256: sha });
  assert.equal(seen[0].method, "PUT"); assert.equal(seen[0].url, "https://s3.eu-central-1.amazonaws.com/kx-test-files/org_1/clinical_photo/2026/12/abc");
  assert.equal(seen[0].headers["x-amz-content-sha256"], sha); assert.match(seen[0].headers.authorization, /SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date/);
  assert.match(await s3.signedUrl({ key: "org_1/x", expiresSeconds: 600 }), /X-Amz-Expires=600&X-Amz-SignedHeaders=host&X-Amz-Signature=[0-9a-f]{64}$/);
  assert.equal(objectStoreFamily.vendors.s3_compatible!.meta.verifiedAgainstRealProvider, false);
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, "..", "engines", "object-store.ts"), "utf8"), /(from|require\()\s*["']@aws-sdk/);
});

// ───────────── S17 documents: QR, Arabic, PDF ─────────────
test("S17 QR encoder: Reed-Solomon, format and version bits match the published reference values; sizes per version", () => {
  assert.deepEqual(rsRemainder([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], rsDivisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(formatBits(0).toString(2).padStart(15, "0"), "101010000010010"); assert.equal(formatBits(1).toString(2).padStart(15, "0"), "101000100100101");
  assert.equal(versionBits(7).toString(2).padStart(18, "0"), "000111110010010100");
  assert.deepEqual([1, 4, 10].map(capacityBytes), [14, 62, 213]);
  const q = encodeQr("https://verify.kiorex.com/d/KX7Q2M4P"); assert.deepEqual([q.version, q.size], [3, 29]);
  const finder = (x: number, y: number) => [0, 1, 2, 3, 4, 5, 6].every((i) => q.modules[y]![x + i] && q.modules[y + 6]![x + i] && q.modules[y + i]![x] && q.modules[y + i]![x + 6]);
  assert.ok(finder(0, 0) && finder(22, 0) && finder(0, 22)); assert.ok(q.modules[21]![8], "dark module");
  assert.equal(encodeQr("x".repeat(150)).version, 8); assert.throws(() => encodeQr("x".repeat(214)), /exceeds QR version 10/);
});
test("S17 Arabic shaping and bidi: contextual forms, lam-alef, numbers and Latin keep their order inside right-to-left text", () => {
  assert.equal(shapeArabic("مرحبا"), "ﻣﺮﺣﺒﺎ");
  assert.equal(shapeArabic("لا"), "ﻻ"); assert.equal(shapeArabic("سلام"), "ﺳﻼﻡ");
  assert.equal(shapeArabic("Invoice 12"), "Invoice 12");
  assert.equal(baseDirection("فاتورة INV-1"), "rtl"); assert.equal(baseDirection("INV-1 فاتورة"), "ltr");
  assert.equal(toVisual("مرحبا 123 بك", "rtl"), "ﻚﺑ 123 ﺎﺒﺣﺮﻣ");
  assert.equal(visualOrder("abc (def)", "ltr"), "abc (def)");
  assert.equal(visualOrder("ب (ج) د", "rtl"), "د (ج) ب", "brackets mirror at odd levels so they still read as ( )");
  assert.equal(visualOrder("رقم INV-2026-0042", "rtl"), "INV-2026-0042 مقر");
  assert.equal(visualOrder("المبلغ 1,500.00 ج.م", "rtl"), "م.ج 1,500.00 غلبملا");
});
// Synthetic TrueType font: head, hhea, maxp, hmtx, cmap (format 4), loca, glyf with one composite glyph.
function testFont(unitsPerEm = 1000): Buffer {
  const cps = [0x20, 0x41, 0x42, 0x31, 0xfeb3, 0xfefc, 0xfee1, 0x30, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x3a, 0x2f]; // space A B 1, three Arabic presentation forms, then the other hex digits, ":" and "/" for the seal
  const n = cps.length + 2; // .notdef + mapped + one composite (gid n-1, uses gid 2)
  const glyf: Buffer[] = []; const loca = [0];
  for (let g = 0; g < n; g++) { let b: Buffer; if (g === 0 || g === 1) b = Buffer.alloc(0); else if (g === n - 1) { b = Buffer.alloc(10 + 8); b.writeInt16BE(-1, 0); b.writeUInt16BE(0x0001, 10); b.writeUInt16BE(2, 12); } else { b = Buffer.alloc(12); b.writeInt16BE(1, 0); } glyf.push(b); loca.push(loca.at(-1)! + b.length); }
  const head = Buffer.alloc(54); head.writeUInt32BE(0x00010000, 0); head.writeUInt32BE(0x5f0f3cf5, 12); head.writeUInt16BE(unitsPerEm, 18); head.writeInt16BE(-50, 36); head.writeInt16BE(-200, 38); head.writeInt16BE(1000, 40); head.writeInt16BE(800, 42); head.writeInt16BE(1, 50);
  const hhea = Buffer.alloc(36); hhea.writeUInt32BE(0x00010000, 0); hhea.writeInt16BE(800, 4); hhea.writeInt16BE(-200, 6); hhea.writeUInt16BE(n, 34);
  const maxp = Buffer.alloc(6); maxp.writeUInt32BE(0x00005000, 0); maxp.writeUInt16BE(n, 4);
  const hmtx = Buffer.alloc(4 * n); for (let g = 0; g < n; g++) hmtx.writeUInt16BE(g === 1 ? 250 : 500 + g, 4 * g);
  const segs = [...cps.map((c, i) => ({ s: c, e: c, d: (i + 1 - c) & 0xffff })), { s: 0xffff, e: 0xffff, d: 1 }]; const sc = segs.length;
  const f4 = Buffer.alloc(16 + 8 * sc); f4.writeUInt16BE(4, 0); f4.writeUInt16BE(f4.length, 2); f4.writeUInt16BE(sc * 2, 6);
  segs.forEach((g, i) => { f4.writeUInt16BE(g.e, 14 + 2 * i); f4.writeUInt16BE(g.s, 16 + 2 * sc + 2 * i); f4.writeUInt16BE(g.d, 16 + 4 * sc + 2 * i); });
  const cmap = Buffer.concat([Buffer.from([0, 0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 12]), f4]);
  const locaB = Buffer.alloc(4 * loca.length); loca.forEach((v, i) => locaB.writeUInt32BE(v, 4 * i));
  const tables: Array<[string, Buffer]> = [["cmap", cmap], ["glyf", Buffer.concat(glyf)], ["head", head], ["hhea", hhea], ["hmtx", hmtx], ["loca", locaB], ["maxp", maxp]];
  const dir = Buffer.alloc(12 + 16 * tables.length); dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(tables.length, 4); let off = dir.length; const bodies: Buffer[] = [];
  tables.forEach(([t, b], i) => { dir.write(t, 12 + 16 * i, "latin1"); dir.writeUInt32BE(off, 12 + 16 * i + 8); dir.writeUInt32BE(b.length, 12 + 16 * i + 12); const p = b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b; bodies.push(p); off += p.length; });
  return Buffer.concat([dir, ...bodies]);
}
test("S17 TrueType: cmap read, subset keeps composite components and renumbers densely", () => {
  const f = parseTrueType(testFont(), "Test Font");
  assert.equal(f.name, "TestFont"); assert.equal(f.cmap.get(0x41), 2); assert.equal(f.cmap.get(0xfefc), 6); assert.equal(f.numGlyphs, 26);
  const sub = subsetFont(f, [25, 6]); assert.deepEqual([...sub.map.entries()], [[0, 0], [2, 1], [6, 2], [25, 3]], "composite 25 pulls component 2");
  const re = parseTrueType(sub.bytes); assert.equal(re.numGlyphs, 4);
  const lo = re.tables.get("loca")!.offset; const gl = re.tables.get("glyf")!.offset; const compAt = gl + re.bytes.readUInt32BE(lo + 4 * 3);
  assert.equal(re.bytes.readUInt16BE(compAt + 12), 1, "component index rewritten to the new id");
  assert.deepEqual(sub.advances, [500, 502, 506, 525]);
  assert.equal(readCmap(testFont(), parseTrueType(testFont()).tables.get("cmap")!.offset).get(0x31), 4);
  assert.throws(() => parseTrueType(Buffer.from("OTTO0000000000000000")), /CFF/);
});
test("S17 PDF: valid structure, embedded subset with ToUnicode, deterministic bytes, missing glyphs refused, seal QR and hash", () => {
  const f = parseTrueType(testFont(), "TestFont");
  const spec: DocumentSpec = { direction: "rtl", title: "سلام", createdAt: "2026-12-04T10:00:00Z", blocks: [{ kind: "title", text: "سلام AB" }, { kind: "paragraph", text: "AB 1 سلام" }, { kind: "table", columns: ["A", "B"], rows: [["1", "سلام"]] }, { kind: "fields", rows: [["A", "B1"]] }] };
  const pdf = renderPdf(spec, f); const t = pdf.toString("latin1");
  assert.ok(t.startsWith("%PDF-1.7")); assert.ok(t.trimEnd().endsWith("%%EOF"));
  assert.match(t, /\/Subtype \/Type0 \/BaseFont \/[A-Z]{6}\+TestFont \/Encoding \/Identity-H/); assert.match(t, /\/CIDToGIDMap \/Identity/); assert.match(t, /\/FontFile2 \d+ 0 R/);
  assert.match(t, /beginbfchar[\s\S]*<FEFC>[\s\S]*endbfchar/, "ToUnicode maps glyphs back to text"); assert.match(t, /\/ViewerPreferences << \/Direction \/R2L >>/);
  const xref = Number(/startxref\n(\d+)/.exec(t)![1]); assert.equal(t.slice(xref, xref + 4), "xref");
  for (const m of t.matchAll(/^(\d{10}) 00000 n $/gm)) assert.match(t.slice(Number(m[1]), Number(m[1]) + 12), /^\d+ 0 obj/);
  assert.deepEqual(renderPdf(spec, f), pdf, "deterministic");
  assert.throws(() => renderPdf({ ...spec, blocks: [{ kind: "paragraph", text: "Z" }] }, f), (e: unknown) => e instanceof DocumentError && e.code === "FONT_MISSING_GLYPHS" && /U\+005A/.test(e.message));
  assert.notEqual(documentHash(spec), documentHash({ ...spec, blocks: [{ kind: "paragraph", text: "AB" }] })); assert.equal(documentHash(spec), documentHash({ ...spec, createdAt: "2027-01-01T00:00:00Z" }));
  const sealed = renderPdf(spec, f, { seal: { verificationCode: "AB1", verifyUrl: "AB", labels: { code: "A", verify: "B", seal: "A" } } }).toString("latin1");
  assert.ok((sealed.match(/ re\n/g) ?? []).length > 20, "QR modules drawn");
  const long: DocumentSpec = { ...spec, blocks: Array.from({ length: 80 }, () => ({ kind: "paragraph" as const, text: "AB 1 AB 1 AB 1" })) };
  assert.ok((renderPdf(long, f).toString("latin1").match(/\/Type \/Page /g) ?? []).length >= 2, "paginates");
});
test("S17 seal footer: on A4 and A5, in both directions, no text overlaps the QR code or leaves the page (Pharmacy wave 2 report: hash line over the QR on A5)", () => {
  const f = parseTrueType(testFont(850), "TestFont"); // about 0.6 em per glyph, like the digits of a real text font (Pharmacy's case)
  for (const pageSize of ["A4", "A5"] as const) for (const direction of ["rtl", "ltr"] as const) {
    const spec: DocumentSpec = { direction, pageSize, title: "AB", createdAt: "2026-12-04T10:00:00Z", blocks: [{ kind: "paragraph", text: "AB 1 سلام" }] };
    const l = layoutDocument(spec, f, { seal: { verificationCode: "AB1AB1", verifyUrl: "AB://ABABABABAB/1/ABAB1ABAB1ABAB1ABAB1", labels: { code: "A", verify: "B", seal: "A" } } });
    const q = l.qrBox!; const last = l.pages.at(-1)!;
    for (const t of last.texts) {
      const top = t.y + t.size; const bottom = t.y - t.size * 0.25;
      const overlaps = t.x < q.x + q.w && t.x + t.width > q.x && bottom < q.y + q.h && top > q.y;
      assert.ok(!overlaps, `${pageSize} ${direction}: text at x=${t.x.toFixed(1)}..${(t.x + t.width).toFixed(1)} y=${t.y.toFixed(1)} overlaps the QR ${q.x.toFixed(1)}..${(q.x + q.w).toFixed(1)}`);
      assert.ok(t.x >= 47.9 && t.x + t.width <= l.width - 47.9, `${pageSize} ${direction}: text leaves the margins`);
    }
  }
});
const SYSTEM_ARABIC_FONT = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf";
test("S17 with a real Arabic TrueType font (local only: uses the font when this machine has it)", { skip: existsSync(SYSTEM_ARABIC_FONT) ? false : "no system Arabic TrueType font on this machine" }, () => {
  const f = parseTrueType(readFileSync(SYSTEM_ARABIC_FONT), "ArialUnicodeMS");
  const pdf = renderPdf({ direction: "rtl", title: "فاتورة", createdAt: "2026-12-04T10:00:00Z", blocks: [{ kind: "title", text: "فاتورة رقم INV-2026-0042" }, { kind: "paragraph", text: "شكراً لزيارتكم، المبلغ 2,100.00 ج.م" }] }, f, { seal: { verificationCode: "KX7Q-2M4P", verifyUrl: "https://verify.kiorex.com/d/KX7Q2M4P" } });
  assert.ok(pdf.length < 200_000, `subset keeps the file small (${pdf.length} bytes from a ${f.bytes.length}-byte font)`);
});

// ───────────── S09 core: shared XLSX writer ─────────────
import { crc32 as zlibCrc32 } from "node:zlib";
import { columnName, crc32, dateSerial, minorToDecimal, sheetName, xlsxSimple, xlsxWorkbook, zipStore, XlsxError } from "../engines/xlsx-writer.ts";
/** Minimal ZIP reader for the tests: walks the central directory and checks every entry's CRC with node:zlib. */
function unzip(b: Buffer): Map<string, string> {
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); const n = b.readUInt16LE(eocd + 10); let p = b.readUInt32LE(eocd + 16); const out = new Map<string, string>();
  for (let i = 0; i < n; i++) {
    assert.equal(b.readUInt32LE(p), 0x02014b50); const crc = b.readUInt32LE(p + 16); const size = b.readUInt32LE(p + 20); const nl = b.readUInt16LE(p + 28); const off = b.readUInt32LE(p + 42); const name = b.toString("utf8", p + 46, p + 46 + nl);
    assert.equal(b.readUInt32LE(off), 0x04034b50); assert.equal(b.readUInt16LE(off + 8), 0, "stored"); const data = b.subarray(off + 30 + b.readUInt16LE(off + 26), off + 30 + b.readUInt16LE(off + 26) + size);
    assert.equal(zlibCrc32(data) >>> 0, crc, `${name} CRC`); out.set(name, data.toString("utf8")); p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return out;
}
test("S09 XLSX helpers: CRC-32 equals node:zlib, column letters, exact money, spreadsheet date serials, valid unique sheet names", () => {
  for (const s of ["", "a", "123456789", "مرحبا", "x".repeat(10_000)]) assert.equal(crc32(Buffer.from(s)), zlibCrc32(Buffer.from(s)) >>> 0);
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926, "CRC-32 check value");
  assert.deepEqual([0, 25, 26, 701, 702, 16383].map(columnName), ["A", "Z", "AA", "ZZ", "AAA", "XFD"]); assert.throws(() => columnName(16384));
  assert.deepEqual([minorToDecimal(150050, 2), minorToDecimal(-5, 2), minorToDecimal(1250, 3), minorToDecimal(100, 0), minorToDecimal(9007199254740991, 2)], ["1500.50", "-0.05", "1.250", "100", "90071992547409.91"]);
  assert.throws(() => minorToDecimal(1.5, 2), XlsxError);
  assert.deepEqual([dateSerial("1900-03-01"), dateSerial("2024-01-01"), dateSerial("2026-12-04")], [61, 45292, 46360]); assert.throws(() => dateSerial("2026-02-30"), /no such date/);
  const taken = new Set<string>(); assert.deepEqual([sheetName("Sales: Q4/2026", taken), sheetName("sales: q4/2026", taken), sheetName("", taken), sheetName("x".repeat(40), taken)], ["Sales  Q4 2026", "sales  q4 2026 (2)", "Sheet", "x".repeat(31)]);
});
test("S09 XLSX workbook: valid package, typed cells, formulas stay text, bold frozen header, RTL sheet, deterministic, limits enforced", () => {
  const book = xlsxWorkbook([
    { name: "مبيعات", rightToLeft: true, columns: [{ header: "التاريخ", kind: "date" }, { header: "الصنف" }, { header: "الكمية", kind: "integer" }, { header: "المبلغ", kind: "money", exponent: 2 }, { header: "الضريبة", kind: "percent" }, { header: "مرتجع", kind: "boolean" }],
      rows: [["2026-12-04", "=cmd|' /C calc'!A0", 3, 150050, 0.14, false], ["2026-12-05", "Panadol <500mg> & co", null, -500, 0, true], [undefined, "", 7]] },
    { name: "Stock", columns: [{ header: "SKU" }, { header: "On hand", kind: "integer" }, { header: "Cost (KWD)", kind: "money", exponent: 3 }], rows: [["LIDO", 18, 1250]], autoFilter: false, freezeHeader: false },
  ], { title: "Pharmacy report", createdAt: "2026-12-04T10:00:00Z" });
  const z = unzip(book);
  assert.deepEqual([...z.keys()], ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
  const s1 = z.get("xl/worksheets/sheet1.xml")!; const s2 = z.get("xl/worksheets/sheet2.xml")!;
  assert.match(s1, /<c r="A2" s="7"><v>46360<\/v><\/c>/, "real date"); assert.match(s1, /<c r="D2" s="3"><v>1500\.50<\/v><\/c>/, "exact money"); assert.match(s1, /<c r="D3" s="3"><v>-5\.00<\/v><\/c>/);
  assert.match(s1, /<c r="B2" t="inlineStr"><is><t xml:space="preserve">=cmd\|' \/C calc'!A0<\/t><\/is><\/c>/, "formula-looking text is an inline string"); assert.doesNotMatch(s1, /<f>/, "no formulas at all");
  assert.match(s1, /Panadol &lt;500mg&gt; &amp; co/); assert.match(s1, /<c r="E2" s="8"><v>0\.14<\/v><\/c>/); assert.match(s1, /<c r="F3" t="b"><v>1<\/v><\/c>/);
  assert.match(s1, /<row r="4"><c r="C4" s="2"><v>7<\/v><\/c><\/row>/, "empty cells are omitted");
  assert.match(s1, /rightToLeft="1"/); assert.match(s1, /state="frozen"/); assert.match(s1, /<autoFilter ref="A1:F4"\/>/); assert.match(s1, /<c r="A1" t="inlineStr" s="1">/, "bold header");
  assert.doesNotMatch(s2, /frozen|autoFilter|rightToLeft/); assert.match(s2, /<v>1\.250<\/v>/);
  assert.match(z.get("xl/workbook.xml")!, /<sheet name="مبيعات" sheetId="1" r:id="rId1"\/><sheet name="Stock" sheetId="2" r:id="rId2"\/>/);
  assert.match(z.get("xl/_rels/workbook.xml.rels")!, /Target="styles.xml"/); assert.match(z.get("docProps/core.xml")!, /<dc:title>Pharmacy report<\/dc:title>/);
  for (const [name, xml] of z) assert.ok(xml.startsWith("<?xml") && !/[\u0000-\u0008]/.test(xml), `${name} is clean XML`);
  assert.deepEqual(xlsxWorkbook([{ name: "a", columns: [{ header: "h" }], rows: [["x"]] }]), xlsxWorkbook([{ name: "a", columns: [{ header: "h" }], rows: [["x"]] }]), "deterministic");
  assert.throws(() => xlsxWorkbook([]), /at least one sheet/); assert.throws(() => xlsxWorkbook([{ name: "a", columns: [{ header: "h" }], rows: [["x", "y"]] }]), /2 cells for 1 columns/);
  assert.throws(() => xlsxWorkbook([{ name: "a", columns: [{ header: "d", kind: "date" }], rows: [["04/12/2026"]] }]), /YYYY-MM-DD/);
  assert.throws(() => xlsxWorkbook([{ name: "a", columns: [{ header: "m", kind: "money" }], rows: [[12.5]] }]), /integer minor units/);
  assert.match(unzip(xlsxSimple("Report", ["A", "B"], [["x", 1]])).get("xl/worksheets/sheet1.xml")!, /<c r="B2" s="9"><v>1<\/v><\/c>/, "simple form keeps Pharmacy's signature");
  assert.equal(unzip(zipStore([["a.txt", Buffer.from("hello")]])).get("a.txt"), "hello");
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, "..", "engines", "xlsx-writer.ts"), "utf8"), /from\s+["']node:zlib/, "engines import only node:crypto");
});

// ───────────── shared CSV writer (built on ledgerExport.csvCell) ─────────────
import { csvDocument, csvField, moneyCell, toCsv } from "../engines/csv-writer.ts";
import { neutraliseFormula } from "../engines/ledger-export.ts";
test("CSV writer: formula guard, minimal or full quoting, Pharmacy's toCsv output byte for byte, delimiters, BOM, exact money", () => {
  assert.equal(toCsv([["a", "b"], ["=SUM(A1)", 'he said "hi", ok'], ["-12.5", "ok"]]), "﻿a,b\r\n'=SUM(A1),\"he said \"\"hi\"\", ok\"\r\n-12.5,ok\r\n", "same bytes as Pharmacy's catalogue toCsv");
  for (const [v, want] of [["=1+1", "'=1+1"], ["+1", "+1"], ["-12.50", "-12.50"], ["-1+cmd", "'-1+cmd"], ["@SUM(A1)", "'@SUM(A1)"], ["\tx", "'\tx"], ["plain", "plain"], ["٣٥ جنيه", "٣٥ جنيه"]] as const) assert.equal(neutraliseFormula(v), want, v);
  assert.equal(csvField("-1+cmd", { quote: "all" }), `"'-1+cmd"`); assert.equal(csvField("a;b", { delimiter: ";" }), '"a;b"'); assert.equal(csvField("a;b"), "a;b");
  assert.equal(csvField(" padded "), '" padded "'); assert.equal(csvField("line\nbreak"), '"line\nbreak"'); assert.equal(csvField(null), ""); assert.equal(csvField(true, { booleans: ["yes", "no"] }), "yes");
  assert.throws(() => csvField(Number.NaN), /finite/);
  assert.equal(csvDocument(["SKU", "Cost"], [["A1", moneyCell(150050)], ["B2", moneyCell(-5)]], { delimiter: ";", bom: false, eol: "\n" }), "SKU;Cost\nA1;1500.50\nB2;-0.05\n");
  assert.equal(moneyCell(1250, 3), "1.250"); assert.equal(toCsv([], { bom: false }), "");
});
