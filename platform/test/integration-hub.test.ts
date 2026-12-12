// V5 Integration Hub (Part 15): honest lifecycle, health from real communication, duplicate/out-of-order/invalid handling, authorised replay.
import test from "node:test";
import assert from "node:assert/strict";
import * as H from "../engines/integration-hub.ts";

const fresh = (): H.AdapterRecord => ({ id: "lab-hl7-x", category: "laboratory", vendor: "ExampleCo", protocol: "HL7v2", version: "1", state: "DISCOVERED", evidence: {} });

test("each step needs its own evidence kind and cannot be skipped", () => {
  const a = fresh();
  assert.equal((H.advance(a, "FIXTURE_TESTED", { kind: "CI_RUN", ref: "x" }) as { ok: false; code: string }).code, "SKIPPED_STEP");
  assert.equal((H.advance(a, "DOCUMENTED", undefined) as { ok: false; code: string }).code, "MISSING_EVIDENCE");
  assert.equal((H.advance(a, "DOCUMENTED", { kind: "CI_RUN", ref: "x" }) as { ok: false; code: string }).code, "WRONG_EVIDENCE_KIND");
  assert.equal((H.advance(a, "DISCOVERED", { kind: "x", ref: "y" }) as { ok: false; code: string }).code, "ALREADY_THERE");
  const r = H.advance(a, "DOCUMENTED", { kind: "VENDOR_DOCUMENT", ref: "doc-url" });
  assert.ok(r.ok);
});

test("nothing is called live before founder authorisation; sandbox is not live; labels follow the state", () => {
  let a = fresh();
  const path: [H.Lifecycle, string][] = [["DOCUMENTED", "VENDOR_DOCUMENT"], ["IMPLEMENTED", "SOURCE_REFERENCE"], ["FIXTURE_TESTED", "CI_RUN"], ["SANDBOX_QUALIFIED", "SANDBOX_TRANSCRIPT"], ["PARTNER_VERIFIED", "PARTNER_CONFIRMATION"]];
  for (const [to, kind] of path) { const r = H.advance(a, to, { kind, ref: "r" }); assert.ok(r.ok); a = (r as { ok: true; adapter: H.AdapterRecord }).adapter; }
  assert.equal(H.publicLabel(a), "PILOT");
  assert.equal(H.claimAllowed(a, "LIVE"), false);
  assert.equal(H.claimAllowed(a, "SANDBOX"), true);
  const live = H.advance(a, "AUTHORIZED_LIVE", { kind: "FOUNDER_AUTHORISATION", ref: "dec-1" });
  assert.ok(live.ok);
  assert.equal(H.publicLabel((live as { ok: true; adapter: H.AdapterRecord }).adapter), "LIVE");
  assert.equal(H.publicLabel(fresh()), "PLANNED");
  assert.equal(H.regress(a, "sandbox failed").state, "SANDBOX_QUALIFIED");
});

test("health comes from real communication: a saved configuration is UNKNOWN, silence is DOWN, expiry is DOWN", () => {
  const base: H.HealthInput = { now: 1_000_000, lastSuccessAt: 990_000, expectedIntervalMs: 10_000, backlog: 0, recentFailures: 0, credentialExpiresAt: null, backlogLimit: 100 };
  assert.equal(H.connectionHealth(base).health, "HEALTHY");
  assert.equal(H.connectionHealth({ ...base, lastSuccessAt: null }).health, "UNKNOWN");
  assert.equal(H.connectionHealth({ ...base, lastSuccessAt: 900_000 }).health, "DOWN");
  assert.equal(H.connectionHealth({ ...base, lastSuccessAt: 970_000 }).health, "DEGRADED");
  assert.equal(H.connectionHealth({ ...base, backlog: 500 }).health, "DEGRADED");
  assert.equal(H.connectionHealth({ ...base, credentialExpiresAt: 999_999 }).health, "DOWN");
  assert.equal(H.connectionHealth({ ...base, credentialExpiresAt: 1_000_000 + 86_400_000 }).health, "DEGRADED");
});

test("message gate: duplicates suppressed, out-of-order buffered, invalid quarantined, replay needs an authorised operator", () => {
  const g = new H.MessageGate((p) => typeof p === "object" && p !== null && "patient" in p);
  assert.equal(g.receive({ id: "m1", sequence: 1, payload: { patient: "p" } }), "APPLY");
  assert.equal(g.receive({ id: "m1", sequence: 1, payload: { patient: "p" } }), "DUPLICATE");
  assert.equal(g.receive({ id: "m3", sequence: 3, payload: { patient: "p" } }), "BUFFER_OUT_OF_ORDER");
  assert.equal(g.receive({ id: "m2", sequence: 2, payload: { patient: "p" } }), "APPLY");
  assert.equal(g.receive({ id: "bad", sequence: 3, payload: { nothing: 1 } }), "QUARANTINE_INVALID");
  assert.equal(g.quarantine().length, 1);
  assert.equal((g.replay("bad", { authorised: false }) as { ok: false; code: string }).code, "NOT_AUTHORISED");
  assert.equal((g.replay("bad", { authorised: true }) as { ok: false; code: string }).code, "STILL_INVALID");
  assert.equal((g.replay("nope", { authorised: true }) as { ok: false; code: string }).code, "NOT_QUARANTINED");
});
