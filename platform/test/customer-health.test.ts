// V5 Customer Success (Part 13): transparent score, missing components disclosed, logins earn nothing, never restricts service.
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../engines/customer-health.ts";

const all: C.HealthInputs = { workflowCompletionBps: 9_000, activeUsersBps: 8_000, featureAdoptionBps: 7_000, unresolvedIssues: 0, supportTicketsPer100Users: 2, feedbackBps: 9_000, subscription: "ACTIVE", verifiedValueMultipleBps: 30_000 };

test("a fully measured healthy customer scores HEALTHY and every component is explained", () => {
  const h = C.customerHealth(all);
  assert.equal(h.status, "OK");
  assert.equal(h.band, "HEALTHY");
  assert.equal(h.components.length, 7);
  assert.ok(h.components.every((c) => c.note.length > 0));
  assert.equal(h.coverageBps, 10_000);
  assert.equal(h.restrictsService, false);
});

test("an unmeasured component is left out and disclosed, never scored as zero", () => {
  const partial = C.customerHealth({ ...all, verifiedValueMultipleBps: null, feedbackBps: null });
  assert.deepEqual(partial.missing.sort(), ["feedback", "value"]);
  assert.equal(partial.status, "OK");
  const full = C.customerHealth(all);
  assert.ok(Math.abs((partial.scoreBps as number) - (full.scoreBps as number)) < 1_500, "missing parts do not drag the score to zero");
});

test("too little measured weight gives INSUFFICIENT_DATA, not a guess", () => {
  const h = C.customerHealth({ workflowCompletionBps: null, activeUsersBps: null, featureAdoptionBps: null, unresolvedIssues: null, supportTicketsPer100Users: null, feedbackBps: null, subscription: "ACTIVE", verifiedValueMultipleBps: null, loginsPerUser: 90 });
  assert.equal(h.status, "INSUFFICIENT_DATA");
  assert.equal(h.scoreBps, null);
});

test("logins alone earn no usage credit", () => {
  const a = C.customerHealth({ ...all, workflowCompletionBps: null, activeUsersBps: null, loginsPerUser: 0 });
  const b = C.customerHealth({ ...all, workflowCompletionBps: null, activeUsersBps: null, loginsPerUser: 500 });
  assert.equal(a.scoreBps, b.scoreBps);
});

test("a struggling customer is AT_RISK and still never restricted", () => {
  const h = C.customerHealth({ ...all, workflowCompletionBps: 500, activeUsersBps: 1_000, featureAdoptionBps: 800, unresolvedIssues: 5, supportTicketsPer100Users: 20, feedbackBps: 1_000, subscription: "PAST_DUE", verifiedValueMultipleBps: 0 });
  assert.equal(h.band, "AT_RISK");
  assert.equal(h.restrictsService, false);
});
