// WP7 REG-01: the Egypt regulatory matrix passes its schema check, every row is UNVERIFIED and no row claims approval.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkMatrix } from "../../_docs/erx/digital-trust/compliance/check-matrix.ts";
const m = JSON.parse(readFileSync(new URL("../../_docs/erx/digital-trust/compliance/egypt-regulatory-matrix.json", import.meta.url), "utf8"));
test("matrix passes the schema check and claims no approval", () => {
  assert.deepEqual(checkMatrix(m), []);
  for (const r of m.rows) { assert.equal(r.reviewStatus, "UNVERIFIED"); assert.equal(r.legalValidationStatus, "PENDING"); assert.equal(r.regulatoryApprovalStatus, "NOT_OBTAINED"); assert.equal(r.officialSource, null); }
});
test("the checker rejects an advanced row without source and evidence, and approval without legal validation", () => {
  const bad = structuredClone(m); bad.rows[0].reviewStatus = "REVIEWED"; bad.rows[1].regulatoryApprovalStatus = "OBTAINED"; delete bad.rows[2].owner;
  const errs = checkMatrix(bad); assert.ok(errs.some((e) => e.includes("EG-REG-001")) && errs.some((e) => e.includes("approval without legal validation")) && errs.some((e) => e.includes("missing owner")));
});
