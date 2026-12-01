import { test } from "node:test";
import assert from "node:assert/strict";
import { MockPayment, MockNotifier, MockModel, type PaymentPort } from "../poc/mock-adapters.ts";

// Domain code written only against the port: swapping the provider needs no change here.
const checkout = (p: PaymentPort, orgId: string, key: string, amount: number) => p.charge({ orgId, idempotencyKey: key, amountMinor: amount, currency: "EGP" });

test("payment: idempotent replay never double-charges, and org scope is part of the key", () => {
  const p = new MockPayment();
  const a = checkout(p, "o1", "k1", 5000), b = checkout(p, "o1", "k1", 5000), c = checkout(p, "o2", "k1", 5000);
  assert.equal(a.replayed, false); assert.equal(b.replayed, true); assert.equal(b.id, a.id);
  assert.notEqual(c.id, a.id); assert.equal(p.charges, 2);
});
test("payment: declines, failures and invalid amounts are handled", () => {
  const p = new MockPayment();
  assert.equal(checkout(p, "o", "d", 10002).status, "DECLINED");
  assert.equal(checkout(p, "o", "f", 10003).status, "FAILED");
  assert.throws(() => checkout(p, "o", "z", 0)); assert.throws(() => checkout(p, "o", "x", 1.5));
  assert.equal(p.charges, 0);
});
test("notifications: opt-out is suppressed before send", () => {
  const n = new MockNotifier(new Set(["+200000"]));
  assert.equal(n.send({ to: "+200000", channel: "SMS", body: "x" }).status, "SUPPRESSED");
  assert.equal(n.send({ to: "+201111", channel: "SMS", body: "x" }).status, "SENT");
  assert.equal(n.outbox.length, 1);
});
test("model: PHI is refused unless the model is explicitly approved", () => {
  assert.throws(() => new MockModel().complete({ prompt: "p", containsPhi: true }), /PHI_NOT_ALLOWED/);
  assert.equal(new MockModel(true).complete({ prompt: "p", containsPhi: true }).model, "mock-model-1");
  assert.equal(new MockModel().complete({ prompt: "p", containsPhi: false }).text, "mock:1");
});
