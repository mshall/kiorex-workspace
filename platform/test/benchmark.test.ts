// V5 Benchmark Intelligence (Part 14): OFF by default, consent, small-cohort suppression, differencing guard, no mixed definitions.
import test from "node:test";
import assert from "node:assert/strict";
import * as B from "../engines/benchmark.ts";

const open: B.BenchmarkGate = { enabled: true, legalBasisApproved: true, competitionReviewDone: true, methodologyValidated: true, securityQualified: true, founderAuthorised: true };
const cohort: B.CohortSpec = { market: "EG", product: "pharmacy", sizeBand: "S", metricId: "expiry_loss_bps", definitionVersion: 1, period: "2026-11" };
const mk = (n: number, over: Partial<B.Observation> = {}): B.Observation[] => Array.from({ length: n }, (_, i) => ({ orgRef: `org-${i}`, value: 100 + i, metricId: cohort.metricId, definitionVersion: 1, period: cohort.period, consented: true, dataCompletenessBps: 10_000, ...over }));

test("closed by default; lists what is missing", () => {
  const r = B.benchmark(B.BENCHMARK_OFF, mk(30), cohort, "org-1", new B.DifferencingGuard());
  assert.equal(r.status, "SUPPRESSED");
  assert.equal((r as B.Suppressed).reason, "GATE_CLOSED");
  assert.match((r as B.Suppressed).detail!, /founderAuthorised/);
});

test("a cohort below the minimum is suppressed; at the minimum it answers without naming anyone", () => {
  assert.equal((B.benchmark(open, mk(9), cohort, "org-1", new B.DifferencingGuard()) as B.Suppressed).reason, "COHORT_TOO_SMALL");
  const r = B.benchmark(open, mk(10), cohort, "org-1", new B.DifferencingGuard());
  assert.equal(r.status, "OK");
  const text = JSON.stringify(r);
  assert.ok(!/org-0|org-9/.test(text), "no other organisation appears");
  assert.equal((r as B.Result).participants, "10-19");
});

test("only consented, sufficiently complete data counts; unconsented data cannot make a cohort big enough", () => {
  const data = [...mk(8), ...mk(5, { consented: false }).map((o, i) => ({ ...o, orgRef: `x-${i}` })), ...mk(5, { dataCompletenessBps: 1_000 }).map((o, i) => ({ ...o, orgRef: `y-${i}` }))];
  assert.equal((B.benchmark(open, data, cohort, "org-1", new B.DifferencingGuard()) as B.Suppressed).reason, "COHORT_TOO_SMALL");
});

test("mixed metric definition versions are refused, never averaged", () => {
  const data = [...mk(12), { ...mk(1)[0], orgRef: "late", definitionVersion: 2 }];
  assert.equal((B.benchmark(open, data, cohort, "org-1", new B.DifferencingGuard()) as B.Suppressed).reason, "MIXED_DEFINITIONS");
});

test("differencing: a second answer that differs by one organisation is refused", () => {
  const guard = new B.DifferencingGuard();
  const first = B.benchmark(open, mk(12), cohort, "org-1", guard);
  assert.equal(first.status, "OK");
  const without = mk(12).filter((o) => o.orgRef !== "org-11");
  assert.equal((B.benchmark(open, without, cohort, "org-1", guard) as B.Suppressed).reason, "DIFFERENCING_RISK");
  assert.equal(B.benchmark(open, mk(12), cohort, "org-2", guard).status, "OK", "the identical set may be answered again");
});

test("the participant must be in the cohort; percentiles are nearest-rank", () => {
  assert.equal((B.benchmark(open, mk(12), cohort, "stranger", new B.DifferencingGuard()) as B.Suppressed).reason, "SELF_NOT_IN_COHORT");
  assert.equal(B.percentile([1, 2, 3, 4], 50), 2);
  assert.equal(B.percentile([1, 2, 3, 4], 100), 4);
  assert.throws(() => B.percentile([], 50), RangeError);
});
