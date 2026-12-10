// One requirement registry: unique ids, only the agreed statuses, and nothing counts as closed without a commit, CI and runtime evidence.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const reg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "_docs", "final-closure-2026-12-09", "CONSOLIDATED_REQUIREMENT_REGISTRY.json"), "utf8"));
const STATUSES = ["VERIFIED_COMPLETE", "IMPLEMENTED_UNVERIFIED", "PARTIAL", "SHALLOW_IMPLEMENTATION", "DISCONNECTED", "UNSAFE", "MISSING", "EXTERNALLY_BLOCKED", "NOT_APPLICABLE", "DEFERRED_WITH_APPROVAL"];

test("requirement registry: unique ids, agreed statuses, closure needs evidence", () => {
  const ids = reg.requirements.map((r: { id: string }) => r.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate requirement id");
  for (const r of reg.requirements) {
    if (r.currentStatus !== null) assert.ok(STATUSES.includes(r.currentStatus), `${r.id}: ${r.currentStatus}`);
    else assert.equal(r.statusBasis, "NOT_ASSESSED", r.id);
    if (r.currentStatus === "VERIFIED_COMPLETE") for (const f of ["exactSha", "ciEvidence", "runtimeEvidence"]) assert.ok(r[f], `${r.id}: VERIFIED_COMPLETE needs ${f}`);
  }
});
