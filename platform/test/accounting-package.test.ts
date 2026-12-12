import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAccountingPackage, EXPORT_NOT_A_SUBMISSION } from "../engines/accounting-package.ts";
import { closeCash, confirmCandidate, matchBank, prepareClose } from "../engines/financial-close.ts";
import type { LedgerDoc, VatConfig } from "../engines/ledger-export.ts";

const vat: VatConfig = { categories: [{ code: "STD", rateBps: 1400, label: "Standard" }, { code: "EX", rateBps: 0, label: "Exempt" }], pricesIncludeVat: false, rounding: "LINE" };
const doc = (n: string, amt: number, over: Partial<LedgerDoc> = {}): LedgerDoc => ({ product: "CLINIC", orgRef: "o1", branchRef: "b1", docType: "INVOICE", docNo: n, docDate: "2026-11-05", customerRef: "c1", currency: "EGP", exponent: 2, lines: [{ lineNo: 1, itemCode: "X", description: "Visit", quantity: 1, amountMinor: amt, vatCategory: "STD" }], ...over });
const q = { orgRef: "o1", branchRef: "b1", month: "2026-11", currency: "EGP", generatedAt: "2026-12-01T08:00:00Z", generatedBy: "u-acct", role: "ACCOUNTANT" };

test("accounting package: CSV, Excel, JSON and PDF spec from the same rows, with metadata, completeness and an audit entry; it is labelled not a submission", () => {
  const p = buildAccountingPackage([doc("INV-1", 10_000), doc("INV-2", 20_000), doc("INV-X", 5, { orgRef: "other" })], q, vat, { expectedDocNos: ["INV-1", "INV-2", "INV-3"] });
  assert.equal(p.meta.kind, EXPORT_NOT_A_SUBMISSION);
  assert.equal(p.result.rows.length, 2);
  assert.deepEqual(p.completeness.missingDocNos, ["INV-3"]);
  assert.equal(p.completeness.complete, false, "a numbering gap is shown, never hidden");
  const j = JSON.parse(p.json); assert.equal(j.meta.packageVersion, "1.0.0"); assert.equal(j.rows.length, 2);
  assert.equal(p.audit.rowCount, 2); assert.match(p.audit.contentHash, /^[0-9a-f]{64}$/);
  assert.equal(p.xlsx.subarray(0, 2).toString("latin1"), "PK");
  assert.ok(p.csv.includes("INV-1") && !p.csv.includes("INV-X"), "other organisations never appear");
  assert.ok(p.pdfSpec.blocks.some((b) => b.kind === "paragraph" && /not a government-registered/.test(b.text)));
  assert.doesNotMatch(p.json, /submitted|approved by|eta_uuid/i);
});
test("accounting package: reception and nursing roles cannot export; mixed currency is refused", () => {
  assert.throws(() => buildAccountingPackage([], { ...q, role: "RECEPTIONIST" }, vat), /EXPORT_ROLE_NOT_ALLOWED/);
  assert.throws(() => buildAccountingPackage([doc("A", 100, { currency: "USD" })], q, vat), /MIXED_CURRENCY/);
});
test("cash close: expected from movements; a count is never invented; a difference needs a different reviewer", () => {
  const s = { openingMinor: 10_000, cashSalesMinor: 50_000, cashRefundsMinor: 2_000, cashExpensesMinor: 3_000, movementsInMinor: 0, movementsOutMinor: 5_000, countedMinor: null as number | null };
  assert.deepEqual([closeCash(s).expectedMinor, closeCash(s).state], [50_000, "AWAITING_COUNT"]);
  assert.equal(closeCash({ ...s, countedMinor: 50_000, countedBy: "u1" }).state, "BALANCED");
  assert.equal(closeCash({ ...s, countedMinor: 49_000, countedBy: "u1" }).state, "DIFFERENCE_NEEDS_REVIEW");
  assert.ok(closeCash({ ...s, countedMinor: 49_000, countedBy: "u1", reviewedBy: "u1" }).problems.some((p) => /reviewer must differ/.test(p)));
  assert.equal(closeCash({ ...s, countedMinor: 49_000, countedBy: "u1", reviewedBy: "u2" }).state, "REVIEWED");
});
test("bank matching: only an exact match is final; near and grouped matches are candidates needing a second person", () => {
  const rec = (id: string, amt: number, ref: string, date = "2026-11-02") => ({ id, date, amountMinor: amt, reference: ref, currency: "EGP", settled: false });
  const m = matchBank([
    { id: "L1", date: "2026-11-03", amountMinor: 1000, reference: "R1", currency: "EGP" },
    { id: "L2", date: "2026-11-03", amountMinor: 700, reference: "ZZ", currency: "EGP" },
    { id: "L3", date: "2026-11-03", amountMinor: 900, reference: "G", currency: "EGP" },
    { id: "L4", date: "2026-11-03", amountMinor: 123, reference: "none", currency: "EGP" },
  ], [rec("a", 1000, "R1"), rec("b", 700, "other"), rec("c", 400, "x"), rec("d", 500, "y"), rec("e", 999, "none2", "2026-05-01")]);
  assert.deepEqual(m.map((x) => x.kind), ["EXACT", "CANDIDATE", "GROUPED_CANDIDATE", "UNMATCHED"]);
  assert.equal(m[0]!.needsConfirmation, false); assert.equal(m[1]!.needsConfirmation, true);
  assert.equal(confirmCandidate(m[1]!, "u1", "u1").ok, false); assert.equal(confirmCandidate(m[1]!, "u1", "u2").ok, true);
});
test("bank matching never matches across currencies or to already-settled receipts", () => {
  const m = matchBank([{ id: "L", date: "2026-11-03", amountMinor: 1000, reference: "R", currency: "USD" }], [{ id: "a", date: "2026-11-03", amountMinor: 1000, reference: "R", currency: "EGP", settled: false }, { id: "b", date: "2026-11-03", amountMinor: 1000, reference: "R", currency: "USD", settled: true }]);
  assert.equal(m[0]!.kind, "UNMATCHED");
});
test("period close: unresolved material items block finalisation; approver must differ from preparer; receivables are informational", () => {
  const base = { period: "2026-11", currency: "EGP", materialityMinor: 10_000, openedBy: "u1", counts: {}, valueMinor: {} };
  assert.equal(prepareClose({ ...base, approver: "u2" }).canFinalise, true);
  const r = prepareClose({ ...base, approver: "u2", counts: { UNRECONCILED_PAYMENTS: 2, OPEN_RECEIVABLES: 9 }, valueMinor: { UNRECONCILED_PAYMENTS: 500 } });
  assert.equal(r.canFinalise, false); assert.match(r.reason, /UNRECONCILED_PAYMENTS/); assert.equal(r.informational[0]!.check, "OPEN_RECEIVABLES");
  assert.equal(prepareClose({ ...base, approver: "u1" }).canFinalise, false);
  assert.equal(prepareClose({ ...base, approver: "u2", counts: { MISSING_COST_RECORDS: 1 }, valueMinor: { MISSING_COST_RECORDS: 5 } }).ready, true, "a tiny non-material item does not block");
});
