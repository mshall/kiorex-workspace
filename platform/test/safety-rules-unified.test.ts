// WP3 CS-02..CS-04, PH-08: unified alert model. SYNTHETIC data only. FIXTURE_TESTED.
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../engines/safety-rules.ts";

const src: S.KnowledgeSource = { sourceId: "synthetic-ddi", kbVersion: "0.0.1", reviewStatus: "UNREVIEWED", synthetic: true };
const mk = (over: Partial<S.SafetyAlert> = {}): S.SafetyAlert => ({ alertId: "a1", type: "INTERACTION", severity: "HIGH", mode: "SOFT_ALERT", origin: "CLINICAL", source: src, trigger: { a: "drugA", b: "drugB" }, message: "x", ...over });
const doc: S.OverrideActor = { id: "dr1", role: "PRESCRIBER", licensedPrescriber: true };

test("severity scale is the five spec levels, ordered", () => {
  assert.deepEqual([...S.ALERT_SEVERITIES], ["INFORMATIONAL", "LOW", "MODERATE", "HIGH", "CRITICAL"]);
  assert.ok(S.severityRank("CRITICAL") > S.severityRank("HIGH"));
});

test("missing reference data yields UNKNOWN with a warning, never a clear result (scenario 2 base)", () => {
  const s = S.summariseChecks([{ type: "INTERACTION", dataStatus: "UNAVAILABLE", alerts: [] }, { type: "ALLERGY", dataStatus: "AVAILABLE", alerts: [] }], src);
  assert.equal(s.outcome, "UNKNOWN");
  assert.ok(s.alerts.some((a) => a.type === "DATA_UNAVAILABLE"));
  assert.doesNotMatch(s.display, /no interactions|\bsafe\b/i);
  const stale = S.summariseChecks([{ type: "RECALL", dataStatus: "STALE", alerts: [] }], src);
  assert.equal(stale.outcome, "UNKNOWN");
  assert.equal(S.summariseChecks([], src).outcome, "UNKNOWN");
});

test("all checks with data and no alerts reads as 'none found', not as safe", () => {
  const s = S.summariseChecks([{ type: "INTERACTION", dataStatus: "AVAILABLE", alerts: [] }], src);
  assert.equal(s.outcome, "NO_ALERTS_FOUND");
  assert.match(s.display, /not a guarantee/);
});

test("a hard stop blocks and cannot be overridden by a prescriber; regulatory stops not by anyone", () => {
  const hs = mk({ mode: "HARD_STOP" });
  assert.equal(S.summariseChecks([{ type: "INTERACTION", dataStatus: "AVAILABLE", alerts: [hs] }], src).outcome, "BLOCKED");
  assert.equal(S.canOverride(hs, doc).ok, false);
  assert.throws(() => S.recordResponse(hs, doc, "OVERRIDE", "clinically justified long text", 1), /hard stop/);
  const reg = mk({ origin: "REGULATORY", mode: "SOFT_ALERT" });
  assert.throws(() => S.recordResponse(reg, { ...doc, role: "ADMIN" }, "OVERRIDE", "admin says so, long enough", 1), /regulatory/);
  assert.equal(S.openAlertsBlockingIssue([hs], []).length, 1);
});

test("soft alert override is captured with every spec field and needs a real justification (scenario 3)", () => {
  const a = mk();
  assert.throws(() => S.recordResponse(a, doc, "OVERRIDE", "ok", 1), /justification/);
  assert.throws(() => S.recordResponse(a, { id: "n1", role: "NURSE", licensedPrescriber: false }, "OVERRIDE", "long enough justification", 1), /prescriber/);
  const r = S.recordResponse(a, doc, "OVERRIDE", "  benefit outweighs risk, monitored  ", 1700);
  assert.deepEqual([r.alertType, r.severity, r.knowledgeSourceId, r.kbVersion, r.clinicianId, r.clinicianResponse, r.timestamp, r.resolutionStatus],
    ["INTERACTION", "HIGH", "synthetic-ddi", "0.0.1", "dr1", "OVERRIDE", 1700, "OVERRIDDEN"]);
  assert.deepEqual(r.trigger, { a: "drugA", b: "drugB" });
  assert.equal(r.justification, "benefit outweighs risk, monitored");
  assert.equal(S.openAlertsBlockingIssue([a], []).length, 1);
  assert.equal(S.openAlertsBlockingIssue([a], [r]).length, 0);
});

test("production policy rejects UNREVIEWED, SYNTHETIC, unrecorded and self-reviewed rule sets", () => {
  const base: S.RuleSetMeta = { id: "rs", kbVersion: "1", authorId: "u1", reviewStatus: "UNREVIEWED", synthetic: true };
  S.assertRuleSetAllowed(base, "TEST");
  assert.throws(() => S.assertRuleSetAllowed(base, "PRODUCTION"), /UNREVIEWED/);
  const rev = { reviewerId: "c1", reviewerRole: "CLINICAL_PHARMACOLOGIST", reviewedAt: 1, evidenceRef: "gateC-1" };
  assert.throws(() => S.assertRuleSetAllowed({ ...base, reviewStatus: "REVIEWED", review: rev }, "PRODUCTION"), /SYNTHETIC/);
  assert.throws(() => S.assertRuleSetAllowed({ ...base, reviewStatus: "REVIEWED", synthetic: false }, "PRODUCTION"), /review record/);
  assert.throws(() => S.assertRuleSetAllowed({ ...base, reviewStatus: "REVIEWED", synthetic: false, review: { ...rev, reviewerId: "u1" } }, "PRODUCTION"), /author/);
  S.assertRuleSetAllowed({ ...base, reviewStatus: "REVIEWED", synthetic: false, review: rev }, "PRODUCTION");
});

test("medication class: unknown or unparseable is denied; controlled classes are non-overridable regulatory stops (scenario 24)", () => {
  for (const c of [undefined, "", "weird", "UNKNOWN", null]) { const d = S.classPolicy(c); assert.equal(d.allowed, false); assert.equal(d.origin, "REGULATORY"); }
  for (const c of ["RESTRICTED", "CONTROLLED", "NARCOTIC", "PSYCHOTROPIC", "SPECIAL_FORM", "ADDITIONAL_APPROVAL"]) {
    const d = S.classPolicy(c); assert.equal(d.allowed, false); assert.equal(d.mode, "HARD_STOP"); assert.equal(d.severity, "CRITICAL");
  }
  assert.equal(S.classPolicy("ORDINARY").allowed, true);
  assert.equal(S.classPolicy("PRESCRIPTION_ONLY").allowed, true);
  assert.equal(S.classPolicy("NARCOTIC", "wf-approved-1").allowed, true);
  assert.equal(S.classPolicy("UNKNOWN", "wf-approved-1").allowed, false);
});

test("existing RuleBook behaviour is unchanged", () => {
  const b = new S.RuleBook();
  const r = b.draft({ id: "r", kind: "ALLERGY", a: "x", severity: "WARN", author: "a" });
  assert.throws(() => b.approve("r", r.version, "a", true, 1), /maker-checker/);
});
