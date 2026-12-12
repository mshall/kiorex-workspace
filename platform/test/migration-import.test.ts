// V5 migration (Part 18): dry run, validation, duplicates held for a person, approved-fingerprint apply, opening balances never balanced away.
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../engines/migration-import.ts";

const rules: M.FieldRule[] = [
  { target: "sku", source: "Code", required: true, type: "string", unique: true },
  { target: "qty", source: "Qty", required: true, type: "integer" },
  { target: "cost", source: "Cost", type: "money" },
  { target: "expiry", source: "Expiry", type: "date" },
];
const rows = [
  { Code: "A1", Qty: "10", Cost: "12.5", Expiry: "2027-01-31" },
  { Code: "B2", Qty: "x", Cost: "3", Expiry: "2027-02-30x" },
  { Code: "C3", Qty: "4", Cost: "1.999", Expiry: "" },
  { Code: "", Qty: "1", Cost: "", Expiry: "" },
  { Code: "D4", Qty: "1", Cost: "1", Expiry: "2027-03-01" },
  { Code: "d4", Qty: "2", Cost: "2", Expiry: "2027-03-01" },
];

test("dry run validates every field, converts money to integer minor units and keeps provenance", () => {
  const r = M.dryRun("b1", rows, rules);
  assert.equal(r.total, 6);
  assert.deepEqual(r.errors.map((e) => `${e.row}:${e.field}`).sort(), ["2:expiry", "2:qty", "3:cost", "4:sku"].sort());
  const a1 = r.accepted.find((x) => x.sku === "A1")!;
  assert.equal(a1.cost, 1250);
  assert.deepEqual(a1._provenance, { batchId: "b1", sourceRow: 1 });
});

test("duplicates by a unique key are held back, never merged", () => {
  const r = M.dryRun("b1", rows, rules);
  assert.deepEqual(r.duplicates, [{ key: "d4", rows: [5, 6] }]);
  assert.ok(!r.accepted.some((x) => String(x.sku).toLowerCase() === "d4"));
});

test("apply needs the approved fingerprint; a changed report, unresolved errors and no approval are refused", () => {
  const r = M.dryRun("b1", rows, rules);
  assert.equal((M.applyApproved(r, null, { errors: true, duplicates: true }) as { ok: false; code: string }).code, "NOT_APPROVED");
  assert.equal((M.applyApproved(r, "other", { errors: true, duplicates: true }) as { ok: false; code: string }).code, "REPORT_CHANGED");
  assert.equal((M.applyApproved(r, r.fingerprint, { errors: false, duplicates: false }) as { ok: false; code: string }).code, "HAS_UNRESOLVED_ERRORS");
  const ok = M.applyApproved(r, r.fingerprint, { errors: true, duplicates: true });
  assert.ok(ok.ok);
  assert.equal((ok as { ok: true; applied: number }).applied, r.accepted.length);
  assert.ok((ok as { ok: true; reversible: string[] }).reversible.every((x) => x.startsWith("b1:")));
  const clean = M.dryRun("b2", [{ Code: "Z", Qty: "1", Cost: "", Expiry: "" }], rules);
  assert.ok(M.applyApproved(clean, clean.fingerprint, { errors: false, duplicates: false }).ok);
});

test("history before go-live is an opening balance, never revenue; a discrepancy is shown and no balancing entry is made", () => {
  assert.equal(M.classifyHistorical("2026-10-01", "2026-12-01"), "OPENING_BALANCE");
  assert.equal(M.classifyHistorical("2026-12-02", "2026-12-01"), "NEEDS_REVIEW");
  const r = M.reconcileOpening([{ account: "receivables", sourceMinor: 100_00, importedMinor: 100_00 }, { account: "inventory", sourceMinor: 500_00, importedMinor: 480_00 }]);
  assert.equal(r.reconciled, false);
  assert.deepEqual(r.discrepancies, [{ account: "inventory", differenceMinor: -20_00 }]);
  assert.equal(r.balancingEntryCreated, false);
});
