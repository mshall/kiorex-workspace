// WP9 / ANA-01: prohibited-analytics rule (matrix row ANA-01). Evidence: FIXTURE_TESTED.
import test from "node:test";
import assert from "node:assert/strict";
import { ERX_KPIS, K_ANONYMITY_FLOOR, guardAnalyticsQuery, suppressSmallCells } from "../engines/erx-analytics-guard.ts";

const ok = { kpi: "prescriptions_signed", groupBy: ["country", "month"], purpose: "product_operations", cellSizes: [10, 40] };

test("spec 52 has 18 KPIs and the floor is 10", () => { assert.equal(ERX_KPIS.length, 18); assert.equal(K_ANONYMITY_FLOOR, 10); });
test("an aggregate query above the floor is allowed", () => assert.deepEqual(guardAnalyticsQuery(ok), { allow: true }));
test("per-clinician revenue or volume ranking is refused", () => {
  for (const q of [
    { ...ok, kpi: "signing_cost_per_document", groupBy: ["prescriber_id"] },
    { ...ok, kpi: "prescriptions_created", groupBy: ["clinician_id"], orderBy: "desc by count" },
    { ...ok, groupBy: ["doctor"], limit: 10 },
    { ...ok, groupBy: ["country"], orderBy: "top doctors" },
  ]) {
    const r = guardAnalyticsQuery(q);
    assert.equal(r.allow, false);
    assert.ok(!r.allow && r.reasons.includes("CLINICIAN_RANKING"), JSON.stringify(q));
  }
});
test("any person-level cut is refused even without ranking", () => {
  const r = guardAnalyticsQuery({ ...ok, groupBy: ["patient_id"] });
  assert.ok(!r.allow && r.reasons.includes("PERSON_LEVEL_DIMENSION") && r.reasons.includes("PATIENT_IDENTIFIER"));
});
test("cells below the k floor, or with no cell sizes, are refused; suppression drops them", () => {
  assert.ok(!guardAnalyticsQuery({ ...ok, cellSizes: [9, 50] }).allow);
  const r = guardAnalyticsQuery({ ...ok, cellSizes: undefined });
  assert.ok(!r.allow && r.reasons.includes("CELL_SIZE_MISSING"));
  assert.deepEqual(suppressSmallCells([{ n: 9 }, { n: 10 }, { n: 3 }]), { shown: [{ n: 10 }], suppressed: 2 });
});
test("advertising, profiling and unknown purposes, and unknown KPIs, fail closed", () => {
  for (const purpose of ["advertising", "profiling", undefined, "clinician_performance"]) assert.ok(!guardAnalyticsQuery({ ...ok, purpose }).allow, String(purpose));
  const r = guardAnalyticsQuery({ ...ok, kpi: "revenue_per_clinician" });
  assert.ok(!r.allow && r.reasons.includes("UNKNOWN_KPI"));
});
