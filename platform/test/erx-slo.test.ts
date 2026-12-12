// WP9 / OBS-01: SLO config test (matrix row OBS-01). Evidence: FIXTURE_TESTED (definitions only; no metric is emitted yet).
import test from "node:test";
import assert from "node:assert/strict";
import { ERX_METRICS, ERX_SLOS, FORBIDDEN_LABELS, validateCatalogue } from "../engines/erx-slo.ts";
import { evaluate } from "../engines/slo.ts";

const SPEC_46 = ["Prescription creation success rate", "Prescription issuance success rate", "Digital signing success rate", "Signature verification success rate", "Signing provider latency", "Prescription verification latency", "Pharmacy acceptance rate", "Dispensing completion rate", "Partial dispensing rate", "Duplicate dispensing attempts", "Clinical alert frequency", "Signing certificate expiration events", "Webhook processing failures", "Event processing lag", "Reconciliation failures", "Authorization failures", "Regulatory policy blocks"];

test("every spec 46 tracked item has exactly one metric", () => {
  assert.deepEqual(ERX_METRICS.map((m) => m.tracks), SPEC_46);
});
test("the catalogue is internally valid", () => assert.deepEqual(validateCatalogue(), []));
test("no metric carries an identity, content or per-clinician label", () => {
  for (const m of ERX_METRICS) for (const l of m.labels) assert.ok(!FORBIDDEN_LABELS.includes(l), `${m.name}:${l}`);
});
test("the validator bites: forbidden label, unknown metric, latency SLO without threshold, bad target", () => {
  const bad = { ...ERX_METRICS[0], labels: ["clinician_id"] };
  assert.match(validateCatalogue([bad], []).join(), /forbidden label clinician_id/);
  assert.match(validateCatalogue(ERX_METRICS, [{ ...ERX_SLOS[0], metric: "nope" }]).join(), /unknown metric/);
  assert.match(validateCatalogue(ERX_METRICS, [{ ...ERX_SLOS[2], thresholdMs: undefined }]).join(), /needs thresholdMs/);
  assert.match(validateCatalogue(ERX_METRICS, [{ ...ERX_SLOS[0], target: 1 }]).join(), /target/);
});
test("SLOs are proposals and plug into the shared burn-rate evaluator", () => {
  for (const s of ERX_SLOS) assert.equal(s.status, "PROPOSED");
  const a = evaluate(ERX_SLOS[0], { h1: { good: 50, total: 100 }, m5: { good: 5, total: 10 }, h6: { good: 90, total: 100 }, m30: { good: 9, total: 10 } });
  assert.equal(a.severity, "PAGE");
});
