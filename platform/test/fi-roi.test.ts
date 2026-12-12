// V5 Provider Success and ROI (Part 13): verified-only ROI, no double counting, working capital is not profit, staff time needs an approved methodology.
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../engines/fi-roi.ts";

const b = (id: string, kind: R.BenefitKind, amountMinor: number, state: R.EvidenceState, dedupeKey = id, extra: Partial<R.Benefit> = {}): R.Benefit =>
  ({ id, kind, currency: "EGP", amountMinor, state, dedupeKey, evidenceRefs: state === "VERIFIED" ? ["baseline:v1", "measure:2026-11"] : [], ...extra });
const opts: R.RoiOptions = { currency: "EGP", costScopeComplete: true };

test("only VERIFIED benefits count toward ROI; the rest is shown apart as pipeline", () => {
  const r = R.roiReport([b("a", "RECOVERED_REVENUE", 100_000, "VERIFIED"), b("b", "DIRECT_COST_SAVING", 50_000, "OBSERVED"), b("c", "RECOVERED_REVENUE", 70_000, "POTENTIAL")], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 40_000 }], opts);
  assert.equal(r.verifiedGrossBenefitMinor, 100_000);
  assert.equal(r.netVerifiedBenefitMinor, 60_000);
  assert.equal(r.roiBps, 15_000); // 60,000 / 40,000
  assert.equal(r.benefitCostRatioBps, 25_000); // gross multiple is a different number from ROI
  assert.equal(r.pipelineByState.OBSERVED, 50_000);
  assert.equal(r.pipelineByState.POTENTIAL, 70_000);
});

test("one improvement counts once: the same dedupeKey from two actions keeps the highest evidence state", () => {
  const r = R.roiReport([b("a1", "LOSS_REDUCTION", 90_000, "EXECUTED", "expiry:b3:nov"), b("a2", "LOSS_REDUCTION", 90_000, "VERIFIED", "expiry:b3:nov")], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 10_000 }], opts);
  assert.equal(r.verifiedGrossBenefitMinor, 90_000, "not 180,000");
  assert.deepEqual(r.duplicatesDropped, [{ dedupeKey: "expiry:b3:nov", droppedId: "a1", keptId: "a2" }]);
});

test("working capital released is never profit, whatever its state", () => {
  const r = R.roiReport([b("w", "WORKING_CAPITAL_RELEASED", 500_000, "VERIFIED"), b("a", "RECOVERED_REVENUE", 10_000, "VERIFIED")], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 5_000 }], opts);
  assert.equal(r.verifiedGrossBenefitMinor, 10_000);
  assert.equal(r.workingCapitalReleasedMinor, 500_000);
});

test("staff time is hours only without an approved methodology; with one it converts at the stated rate", () => {
  const t = b("t", "STAFF_TIME_SAVED", 0, "VERIFIED", "t", { staffMinutes: 600 });
  const without = R.roiReport([t], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 1_000 }], opts);
  assert.equal(without.verifiedStaffTimeMinor, 0);
  assert.equal(without.staffHoursSaved, 10);
  const draft = R.roiReport([t], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 1_000 }], { ...opts, staffTimeMethodology: { id: "m1", approved: false, rateMinorPerHour: 5_000 } });
  assert.equal(draft.verifiedStaffTimeMinor, 0, "an unapproved methodology converts nothing");
  const approved = R.roiReport([t], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 1_000 }], { ...opts, staffTimeMethodology: { id: "m1", approved: true, rateMinorPerHour: 5_000 } });
  assert.equal(approved.verifiedStaffTimeMinor, 50_000);
});

test("ROI is not reported when the cost scope is incomplete or no cost exists; the multiple still is when cost > 0", () => {
  const ben = [b("a", "RECOVERED_REVENUE", 10_000, "VERIFIED")];
  const partial = R.roiReport(ben, [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 1_000 }], { currency: "EGP", costScopeComplete: false });
  assert.equal(partial.roiBps, null);
  assert.match(partial.roiNote!, /not complete/);
  const none = R.roiReport(ben, [], opts);
  assert.equal(none.roiBps, null);
  assert.equal(none.benefitCostRatioBps, null);
});

test("other currencies are excluded and disclosed, never converted; VERIFIED without evidence is rejected", () => {
  const r = R.roiReport([{ ...b("u", "RECOVERED_REVENUE", 99_999, "VERIFIED"), currency: "USD" }, { ...b("n", "RECOVERED_REVENUE", 1_000, "VERIFIED"), evidenceRefs: [] }, b("ok", "RECOVERED_REVENUE", 2_000, "VERIFIED")],
    [{ kind: "SUBSCRIPTION", currency: "USD", amountMinor: 500 }], opts);
  assert.equal(r.verifiedGrossBenefitMinor, 2_000);
  assert.equal(r.excluded.length, 3);
});

test("inputs are validated; baselines compare only like for like", () => {
  assert.throws(() => R.roiReport([b("x", "RECOVERED_REVENUE", -1, "VERIFIED")], [], opts), RangeError);
  assert.throws(() => R.roiReport([], [{ kind: "SUBSCRIPTION", currency: "EGP", amountMinor: 1.5 }], opts), RangeError);
  const base: R.Baseline = { metric: "expiry_loss", currency: "EGP", days: 30, volume: 1000, valueMinor: 90_000, version: 1 };
  assert.equal(R.normalisedChange(base, { ...base, volume: 0 }).status, "NOT_COMPARABLE");
  assert.equal(R.normalisedChange(base, { ...base, currency: "USD" }).status, "NOT_COMPARABLE");
  assert.equal(R.normalisedChange(base, { ...base, volume: 2000, valueMinor: 90_000 }).perUnitDeltaMinor, -45);
});
