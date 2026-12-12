// V5.1 back-office engines (Parts 13, 16, 20, 30, 35): fixtures only. Evidence label FIXTURE_TESTED.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../engines/procurement-auto.ts";
import * as W from "../engines/workforce-plan.ts";
import * as V from "../engines/automation-value.ts";
import * as Q from "../engines/quality-monitor.ts";
import * as I from "../engines/internal-ops.ts";

const pos = { sku: "A", onHand: 10, onOrder: 0, avgDailyDemand: 5, leadDays: 4, safetyStock: 10, minLevel: 20, maxLevel: 100 };
test("reorder: shortage orders up to max, short-dated stock is not cover, bad input blocks", () => {
  assert.deepEqual([P.reorder(pos).status, P.reorder(pos).qty], ["REORDER", 90]);
  assert.equal(P.reorder({ ...pos, onHand: 200 }).status, "OK");
  assert.equal(P.reorder({ ...pos, onHand: 200, shortDatedQty: 190 }).status, "REORDER");
  assert.equal(P.reorder({ ...pos, onHand: -1 }).status, "BLOCKED");
});
test("supplier choice: never an unapproved, expired, foreign-currency or too-small-quantity supplier", () => {
  const q = (o: Partial<P.SupplierQuote>): P.SupplierQuote => ({ supplierId: "s", approved: true, unitMinor: 100, minOrderQty: 1, leadDays: 3, currency: "EGP", ...o });
  const c = P.chooseSupplier(10, [q({ supplierId: "cheap-unapproved", approved: false, unitMinor: 1 }), q({ supplierId: "old", expiresOn: "2026-01-01" }), q({ supplierId: "usd", currency: "USD" }), q({ supplierId: "big", minOrderQty: 50 }), q({ supplierId: "ok", unitMinor: 120 }), q({ supplierId: "ok2", unitMinor: 110 })], { currency: "EGP", on: "2026-12-12" });
  assert.equal(c.supplierId, "ok2"); assert.equal(c.rejected.length, 4);
});
const pol: P.PurchasePolicy = { autoPurchaseEnabled: true, supplierIntegrationQualified: true, autoLimitMinor: 100_000, eligibleSkus: ["A"], duplicateGuardActive: true, recordingAndReconciliationReady: true, requireApprovalAboveMinor: 100_000 };
const bud: P.Budget = { limitMinor: 1_000_000, committedMinor: 0, currency: "EGP" };
test("auto purchase needs every condition; any doubt falls back to a draft; budget and duplicates block", () => {
  const o = { sku: "A", totalMinor: 50_000, currency: "EGP", budget: bud, policy: pol, duplicateOfOpenOrder: false, approvalsRequiredByTier: 0 };
  assert.equal(P.decideOrder(o).authority, "AUTO_SUBMIT");
  assert.equal(P.decideOrder({ ...o, policy: { ...pol, supplierIntegrationQualified: false } }).authority, "DRAFT");
  assert.equal(P.decideOrder({ ...o, policy: { ...pol, autoPurchaseEnabled: false } }).authority, "DRAFT");
  assert.equal(P.decideOrder({ ...o, totalMinor: 500_000, approvalsRequiredByTier: 2 }).authority, "NEEDS_APPROVAL");
  assert.equal(P.decideOrder({ ...o, duplicateOfOpenOrder: true }).authority, "BLOCKED");
  assert.equal(P.decideOrder({ ...o, budget: { ...bud, committedMinor: 990_000 } }).authority, "BLOCKED");
  assert.equal(P.decideOrder({ ...o, budget: { ...bud, currency: "USD" } }).authority, "BLOCKED");
});
const po = [{ id: "x", qty: 10, unitMinor: 100 }];
test("three-way match: clean, partial, price, duplicate invoice, credit note; never payable", () => {
  const rc = [{ id: "r1", lines: [{ id: "x", qty: 10 }] }];
  const inv = (o: Partial<P.SupplierInvoice> = {}): P.SupplierInvoice => ({ id: "i1", supplierRef: "S", number: "1", totalMinor: 1000, lines: [{ id: "x", qty: 10, unitMinor: 100 }], ...o });
  const m = P.threeWayMatch(po, rc, [inv()], { toleranceMinor: 0 });
  assert.equal(m.status, "MATCHED"); assert.equal(m.payable, false);
  assert.equal(P.threeWayMatch(po, [{ id: "r", lines: [{ id: "x", qty: 6 }] }], [inv({ totalMinor: 600, lines: [{ id: "x", qty: 6, unitMinor: 100 }] })], { toleranceMinor: 0 }).status, "PARTIAL");
  assert.ok(P.threeWayMatch(po, rc, [inv({ totalMinor: 1100, lines: [{ id: "x", qty: 10, unitMinor: 110 }] })], { toleranceMinor: 0 }).issues.some((i) => i.kind === "PRICE_ABOVE_PO"));
  assert.ok(P.threeWayMatch(po, rc, [inv()], { toleranceMinor: 0, seenInvoiceKeys: new Set(["S|1"]) }).issues.some((i) => i.kind === "DUPLICATE_INVOICE"));
  assert.ok(P.threeWayMatch(po, [], [inv()], { toleranceMinor: 0 }).issues.some((i) => i.kind === "NO_RECEIPT"));
  assert.ok(P.threeWayMatch(po, rc, [inv({ totalMinor: 900 })], { toleranceMinor: 0 }).issues.some((i) => i.kind === "TOTAL_MISMATCH"));
  const withCredit = P.threeWayMatch(po, rc, [inv(), inv({ id: "c", number: "2", creditNote: true, totalMinor: 200, lines: [{ id: "x", qty: 2, unitMinor: 100 }] })], { toleranceMinor: 0 });
  assert.equal(withCredit.invoicedValueMinor, 800);
});
test("price increase over threshold is flagged", () => { assert.equal(P.priceIncrease(100, 125, 2000), true); assert.equal(P.priceIncrease(100, 110, 2000), false); });

const cred = (kind: string, exp: string): any => ({ id: kind, orgRef: "o", staffRef: "n1", kind, status: "VERIFIED", expiresOn: exp });
const nurse = (o: Partial<W.StaffMember> = {}): W.StaffMember => ({ id: "n1", orgRef: "o", qualifications: ["RN"], credentials: [cred("PROFESSIONAL_LICENCE", "2027-12-31")], maxWeeklyMinutes: 2400, availability: [{ day: "2026-12-14", fromMin: 480, toMin: 960 }], ...o });
const task: W.Task = { id: "t", orgRef: "o", day: "2026-12-14", startMin: 540, endMin: 600, requiredQualification: "RN", requiredCredentialKinds: ["PROFESSIONAL_LICENCE"] };
test("workforce: clinical eligibility is a hard constraint; an expired licence excludes even the cheapest person", () => {
  assert.equal(W.candidates(task, [nurse()]).status, "ASSIGNABLE");
  const r = W.candidates(task, [nurse({ credentials: [cred("PROFESSIONAL_LICENCE", "2026-01-01")] }), nurse({ id: "n2", qualifications: ["HCA"] }), nurse({ id: "n3", leaveDays: ["2026-12-14"] }), nurse({ id: "n4", orgRef: "other" })]);
  assert.equal(r.status, "NO_SAFE_CANDIDATE"); assert.equal(r.excluded.length, 4); assert.equal(r.autoAssign, false);
});
test("replacement escalates when nobody safe exists; continuity ranks eligible people only", () => {
  assert.equal(W.replacement(task, "n1", [nurse()]).escalate, true);
  const r = W.candidates({ ...task, continuityStaffId: "n2" }, [nurse(), nurse({ id: "n2" })]); assert.equal(r.candidates[0]!.staffId, "n2");
  assert.equal(W.candidates(task, [nurse({ assignedMinutesThisWeek: 2390 })]).status, "NO_SAFE_CANDIDATE");
});
test("coverage gaps are reported, not invented; payroll is draft-only and flags unapproved overtime", () => {
  assert.equal(W.coverageGaps([{ day: "2026-12-14", fromMin: 480, toMin: 960, qualification: "RN", minCoverage: 2 }], [nurse()], "o")[0]!.missing, 1);
  const d = W.payrollDraft([{ staffId: "n1", approvedMinutes: 480, workedMinutes: 540 }, { staffId: "n2", approvedMinutes: 480, workedMinutes: 0 }], { hourlyMinor: 6000, overtimeAfterMinutes: 420, overtimeBps: 15000 });
  assert.equal(d.executesPayment, false); assert.equal(d.filesPayrollTax, false); assert.equal(d.lines[0]!.flags.length, 1); assert.equal(d.lines[1]!.flags.length, 1);
  assert.equal(d.lines[0]!.overtimeMinutes, 60);
});

const out: V.Outcomes = { workflow: "recon", initiated: 100, completedNoTouch: 70, completedAssisted: 10, pendingApproval: 5, exceptions: 8, failed: 5, abandoned: 2, reviewMinutes: 100, correctionMinutes: 50, configAndSupportMinutes: 30, residualManualMinutes: 200, automationCostMinor: 5000, currency: "EGP" };
const base: V.Baseline = { workflow: "recon", measuredOn: "2026-10-01", days: 30, volume: 100, manualMinutesPerItem: 10, errorBps: 300, source: "timed sample" };
test("straight-through keeps failures in the denominator and never inflates", () => {
  const s = V.straightThrough(out, 400); assert.deepEqual(s.stpBps, { status: "OK", value: 7000, basis: "no-touch completions / all initiated eligible items" }); assert.equal((s.coverageBps as any).value, 2500);
  assert.equal(V.straightThrough({ ...out, failed: 0 }, 400).stpBps.status, "NOT_MEASURABLE");
});
test("capacity: no baseline no claim; net subtracts review; never cash or headcount", () => {
  assert.equal(V.capacityReleased(null, out, { monthlyWorkingMinutes: 10_000, residualIncludesReview: false }).status, "NO_BASELINE");
  const c = V.capacityReleased(base, out, { monthlyWorkingMinutes: 10_000, residualIncludesReview: false });
  assert.deepEqual([c.grossMinutesAvoided, c.netMinutesReleased, c.equivalentFte], [600, 420, 0.04]); assert.equal(c.isCashSaving, false); assert.equal(c.isHeadcountReduction, false);
  assert.equal(V.capacityReleased({ ...base, workflow: "x" }, out, { monthlyWorkingMinutes: 1, residualIncludesReview: false }).status, "NOT_COMPARABLE");
});
test("value report dedupes overlapping benefits and keeps capacity and estimates out of verified cash", () => {
  const r = V.valueReport([{ id: "a", dedupeKey: "k1", kind: "VERIFIED_CASH", amountMinor: 1000, minutes: 0, verified: true }, { id: "b", dedupeKey: "k1", kind: "ESTIMATE", amountMinor: 5000, minutes: 0, verified: false }, { id: "c", dedupeKey: "k2", kind: "CAPACITY_MINUTES", amountMinor: 0, minutes: 300, verified: true }, { id: "d", dedupeKey: "k3", kind: "ESTIMATE", amountMinor: 700, minutes: 0, verified: false }]);
  assert.deepEqual([r.verifiedCashMinor, r.capacityMinutes, r.estimatedMinor, r.dropped], [1000, 300, 700, ["b"]]);
  assert.equal(V.successRateBps(98, 100), 9800); assert.equal(V.successRateBps(0, 0), null);
});

const rule: Q.QualityRule = { id: "cal", version: 2, product: "lab", title: "Calibration", severity: "HIGH", requiresEvidence: "calibration record", maxAgeDays: 90, ownerRole: "quality" };
test("quality: missing or stale evidence is a finding, a pass is not proof, critical is never merged away", () => {
  assert.equal(Q.check(rule, [], "2026-12-12").result, "MISSING_EVIDENCE");
  assert.equal(Q.check(rule, [{ ruleId: "cal", ref: "r", on: "2026-06-01", passed: true }], "2026-12-12").result, "STALE_EVIDENCE");
  const ok = Q.check(rule, [{ ruleId: "cal", ref: "r", on: "2026-12-01", passed: true }], "2026-12-12"); assert.equal(ok.result, "PASS"); assert.equal(ok.proofOfCompliance, false);
  const crit = { ...rule, id: "crit", severity: "CRITICAL" as const };
  const f = Q.runChecks([rule, crit, crit], [], "2026-12-12"); assert.equal(Q.capaCandidates(f).filter((x) => x.ruleId === "crit").length, 2); assert.equal(Q.capaCandidates(f)[0]!.severity, "CRITICAL");
  assert.equal(Q.summary(f).critical, 2);
});

const plan: I.Plan = { id: "p", includedUsage: { ai: 100 }, features: ["records.read", "autopilot", "voice"], priceVersion: "v1" };
const sub = (status: I.SubStatus, auth: string[] = []): I.Subscription => ({ orgRef: "o", plan, status, chargeableFeaturesAuthorised: auth });
test("internal ops: billing never blocks records; unauthorised chargeable features are not silently activated", () => {
  assert.equal(I.entitled(sub("PAST_DUE"), "records.read").allowed, true); assert.equal(I.entitled(sub("CANCELLED"), "export.own-data").allowed, true);
  assert.equal(I.entitled(sub("PAST_DUE"), "autopilot").allowed, false);
  assert.equal(I.entitled(sub("ACTIVE"), "voice").allowed, false); assert.equal(I.entitled(sub("ACTIVE", ["voice"]), "voice").allowed, true);
  assert.equal(I.entitled(sub("ACTIVE"), "unknown").allowed, false);
});
test("internal ops: overage, no hard-coded price, revenue never includes GMV, support access is approved and time-limited, onboarding never auto-approves", () => {
  const o = I.overage(sub("ACTIVE"), [{ metric: "ai", used: 130 }]); assert.equal(o[0]!.over, 30);
  assert.deepEqual(I.estimateCharge(o, {}, "v1"), { status: "NO_PRICE", metrics: ["ai"] }); assert.equal((I.estimateCharge(o, { ai: 5 }, "v1") as any).totalMinor, 150);
  assert.deepEqual(I.classify([{ source: "SUBSCRIPTION", amountMinor: 10 }, { source: "MARKETPLACE_GMV", amountMinor: 9999 }, { source: "PROVIDER_TRANSACTION_VALUE", amountMinor: 1 }]), { kiorlyRevenueMinor: 10, excludedMinor: 10000 });
  const a = { supportAgentId: "s", orgRef: "o", purpose: "ticket 1", approvedBy: "m", expiresAt: "2026-12-13T00:00:00Z", now: "2026-12-12T00:00:00Z" };
  assert.equal(I.supportMayView(a).allowed, true); assert.equal(I.supportMayView({ ...a, approvedBy: "s" }).allowed, false); assert.equal(I.supportMayView({ ...a, expiresAt: "2026-12-11T00:00:00Z" }).allowed, false); assert.equal(I.supportMayView({ ...a, purpose: " " }).allowed, false);
  const on = { orgRef: "o", licenceVerified: false, duplicateOrgSuspected: false, documentsComplete: true, firstTransactionAt: null, createdAt: "x" };
  assert.match(I.onboardingNextStep(on), /verify licence/); assert.match(I.onboardingNextStep({ ...on, duplicateOrgSuspected: true }), /duplicate/);
});
