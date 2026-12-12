// Section 04 modes and T16 demo reset: isolated, labelled, no external delivery, no production writes, no real reviews or money.
import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../engines/demo-mode.ts";

test("investor demo and internal test refuse every side effect; live permits them; prelaunch allows sign-up writes but no money or reviews", () => {
  for (const m of ["INVESTOR_DEMO", "INTERNAL_TEST"] as const) for (const e of ["EXTERNAL_DELIVERY", "PRODUCTION_WRITE", "REVIEW_PUBLISH", "FINANCIAL_MOVEMENT", "SEARCH_INDEXING"] as const) assert.equal(D.guardEffect(m, e).allowed, false, `${m} ${e}`);
  assert.equal(D.guardEffect("INVESTOR_DEMO", "EXTERNAL_DELIVERY").capture, true);
  assert.equal(D.guardEffect("LIVE", "FINANCIAL_MOVEMENT").allowed, true);
  assert.equal(D.guardEffect("PUBLIC_PRELAUNCH", "FINANCIAL_MOVEMENT").allowed, false);
  assert.equal(D.guardEffect("PUBLIC_PRELAUNCH", "REVIEW_PUBLISH").allowed, false);
  assert.equal(D.guardEffect("public-prelaunch", "PRODUCTION_WRITE").allowed, true);
});

test("an unknown or missing mode fails closed and keeps the label", () => {
  for (const m of [undefined, "", "prod?", "DEMO2"]) { assert.equal(D.guardEffect(m, "EXTERNAL_DELIVERY").allowed, false); assert.equal(D.guardEffect(m, "FINANCIAL_MOVEMENT").allowed, false); assert.ok(D.modeLabel(m, "en")); }
});

test("the label is persistent, never dismissible, bilingual, and absent only where the mode does not need one", () => {
  const ar = D.modeLabel("INVESTOR_DEMO", "ar")!, en = D.modeLabel("INVESTOR_DEMO", "en")!;
  assert.equal(ar.dismissible, false); assert.match(ar.text, /تجريبية/); assert.match(en.text, /synthetic/i);
  assert.equal(D.modeLabel("LIVE", "en"), null);
  assert.ok(D.modeLabel("INTERNAL_TEST", "en"));
});

test("T16 demo reset: edits and captured sends vanish, fixtures return exactly, nothing is delivered, other tenants and non-synthetic rows are refused", () => {
  const fixtures = { patients: [{ id: "p1", synthetic: true as const, name: "Synthetic Patient" }], bookings: [{ id: "b1", synthetic: true as const, status: "BOOKED" }] };
  const w = new D.DemoWorkspace("demo-clinic-1", fixtures);
  w.upsert("demo-clinic-1", "bookings", { id: "b1", synthetic: true, status: "CANCELLED" });
  w.upsert("demo-clinic-1", "bookings", { id: "b2", synthetic: true, status: "BOOKED" });
  const sent = w.send("sms", "+200000000000", "reminder", 1);
  assert.equal(sent.delivered, false); assert.equal(w.captured().length, 1);
  assert.equal(w.list("bookings").length, 2);
  assert.throws(() => w.upsert("clinic-real", "bookings", { id: "x", synthetic: true }), /wrong tenant/);
  assert.throws(() => w.upsert("demo-clinic-1", "bookings", { id: "x" } as any), /synthetic/);
  w.reset();
  assert.deepEqual(w.list("bookings"), fixtures.bookings); assert.equal(w.captured().length, 0); assert.equal(w.resets, 1);
  w.upsert("demo-clinic-1", "bookings", { id: "b9", synthetic: true });
  w.reset(); assert.deepEqual(w.list("patients"), fixtures.patients);
  assert.deepEqual(fixtures.bookings[0], { id: "b1", synthetic: true, status: "BOOKED" }, "fixtures are never mutated");
});

test("a demo workspace cannot be built for a real tenant, in the wrong mode, or from non-synthetic data", () => {
  assert.throws(() => new D.DemoWorkspace("clinic-1", {}), /demo-/);
  assert.throws(() => new D.DemoWorkspace("demo-1", {}, "LIVE"), /INVESTOR_DEMO/);
  assert.throws(() => new D.DemoWorkspace("demo-1", { p: [{ id: "p1" } as any] }), /synthetic/);
});
