// WP7 NG-01: national gateway port + mock, and the mandatory-acknowledgment gate (scenario 30). No real endpoint is used or assumed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GATEWAY_OPERATIONS, MockNationalGateway, ackGate, ackGateFromPolicy, activeOperations } from "../engines/national-gateway-port.ts";
import { egyptPolicyFixture } from "../engines/country-policy-fixtures.ts";

test("every operation is UNAVAILABLE by default", async () => {
  const g = new MockNationalGateway();
  assert.equal(GATEWAY_OPERATIONS.length, 11);
  for (const op of GATEWAY_OPERATIONS) { const r = await g.call(op, { prescriptionId: "rx1", idempotencyKey: "k" }); assert.equal(r.status, "UNAVAILABLE"); assert.equal(r.code, "NO_AGREEMENT"); }
});
test("an operation works only with a verified agreement for that operation; others stay unavailable", async () => {
  const ag = { submit: { agreementRef: "TEST-AGREEMENT", verified: true }, cancel: { agreementRef: "", verified: true }, revoke: { agreementRef: "X", verified: false } };
  assert.deepEqual(activeOperations(ag), ["submit"]);
  let n = 0; const g = new MockNationalGateway(ag, { submit: () => ({ status: "OK", nationalRef: `MOCK-${++n}` }) });
  const a = await g.call("submit", { prescriptionId: "rx1", idempotencyKey: "k1" }), b = await g.call("submit", { prescriptionId: "rx1", idempotencyKey: "k1" });
  assert.equal(a.nationalRef, "MOCK-1"); assert.equal(b.nationalRef, "MOCK-1", "idempotent");
  assert.equal((await g.call("cancel", { prescriptionId: "rx1", idempotencyKey: "k" })).status, "UNAVAILABLE");
  assert.equal((await g.call("revoke", { prescriptionId: "rx1", idempotencyKey: "k" })).status, "UNAVAILABLE");
});
test("a down gateway is UNAVAILABLE even with an agreement", async () => {
  const g = new MockNationalGateway({ submit: { agreementRef: "A", verified: true } }, { submit: () => ({ status: "OK" }) }, true);
  assert.equal((await g.call("submit", { prescriptionId: "r", idempotencyKey: "k" })).code, "GATEWAY_DOWN");
});
test("scenario 30: with ack required a prescription cannot become ISSUED without ack, gateway down or not", () => {
  const base = { ackRequired: true, submissionRequired: true, offlineFallbackAllowed: true };
  assert.equal(ackGate({ ...base, ack: "NONE", gatewayAvailable: false }).transition, "HOLD_PENDING_NATIONAL_ACK");
  assert.equal(ackGate({ ...base, ack: "PENDING", gatewayAvailable: true }).transition, "HOLD_PENDING_NATIONAL_ACK");
  assert.equal(ackGate({ ...base, ack: "REJECTED", gatewayAvailable: true }).transition, "BLOCKED");
  assert.equal(ackGate({ ...base, ack: "ACCEPTED", gatewayAvailable: true }).transition, "ISSUED");
});
test("ack not required: submission is queued under offline fallback, otherwise held", () => {
  const o = ackGate({ ackRequired: false, submissionRequired: true, offlineFallbackAllowed: true, ack: "NONE", gatewayAvailable: false });
  assert.deepEqual([o.transition, "queueSubmission" in o && o.queueSubmission], ["ISSUED", true]);
  assert.equal(ackGate({ ackRequired: false, submissionRequired: true, offlineFallbackAllowed: false, ack: "NONE", gatewayAvailable: false }).transition, "HOLD_PENDING_NATIONAL_ACK");
  assert.equal(ackGate({ ackRequired: false, submissionRequired: false, offlineFallbackAllowed: false, ack: "NONE", gatewayAvailable: false }).transition, "ISSUED");
});
test("policy-driven gate: the Egypt fixture requires nothing national (UNVERIFIED), a flipped policy holds", () => {
  const p = egyptPolicyFixture().regulatory;
  assert.equal(ackGateFromPolicy(p, "NONE", false).transition, "ISSUED");
  assert.equal(ackGateFromPolicy({ ...p, nationalAck: { required: true } }, "NONE", false).transition, "HOLD_PENDING_NATIONAL_ACK");
});
