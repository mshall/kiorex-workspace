// V4.2 Wave 1 item 8 — per-claim remittance (Lab, Radiology): a partial settlement is never PAID.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as ins from "../engines/insurance-core.ts";

const open = () => {
  const book = new ins.ClaimBook();
  book.create({ claimId: "c", idempotencyKey: "k-partial", product: "LAB", orgRef: "o1", patientRef: "p1", payer: { payerRef: "py", mode: "MANUAL" }, items: [{ serviceRef: "cbc", quantity: 1, amountMinor: 100_000 }], currency: "EGP", updatedAt: "2026-12-01T10:00:00Z" });
  book.submit("o1", "c", "t1");
  book.adjudicate("o1", "c", { approvedMinor: [80_000], at: "t2" });
  return book;
};

test("a partial remittance keeps the claim open; later ones accumulate; only the full amount is PAID", () => {
  const book = open();
  const a = book.remit("o1", "c", { paidMinor: 30_000, remittanceRef: "R1", at: "t3" });
  assert.equal(a.status, "PARTIALLY_APPROVED");
  assert.equal(a.paidMinor, 30_000);
  assert.deepEqual(ins.denialSummary([a], "EGP").shortPaid, { count: 1, shortMinor: 50_000 });
  assert.equal(ins.denialSummary([a], "EGP").outstandingMinor, 50_000);
  const b = book.remit("o1", "c", { paidMinor: 50_000, remittanceRef: "R2", at: "t4" });
  assert.equal(b.status, "PAID");
  assert.equal(b.paidMinor, 80_000);
});

test("the same remittance reference never counts twice, and a different amount under it is a conflict", () => {
  const book = open();
  book.remit("o1", "c", { paidMinor: 30_000, remittanceRef: "R1", at: "t3" });
  assert.equal(book.remit("o1", "c", { paidMinor: 30_000, remittanceRef: "R1", at: "t4" }).paidMinor, 30_000);
  assert.throws(() => book.remit("o1", "c", { paidMinor: 40_000, remittanceRef: "R1", at: "t4" }), /INSURANCE_REMITTANCE_CONFLICT|already recorded/);
  assert.throws(() => book.remit("o1", "c", { paidMinor: 50_001, remittanceRef: "R2", at: "t4" }), /> approved/);
});

test("a missing reference or a zero amount is refused", () => {
  const book = open();
  assert.throws(() => book.remit("o1", "c", { paidMinor: 10, remittanceRef: " ", at: "t" }), /reference/);
  assert.throws(() => book.remit("o1", "c", { paidMinor: 0, remittanceRef: "R1", at: "t" }), /positive/);
});
