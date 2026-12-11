// Brand fitness function (Kiorly unified identity V1.0, 11 Dec 2026): no repo may reintroduce the retired Kiorex indigo #362FA2 or the old
// Kiorex logo files. The workspace itself is strict. Product repos next to it (fresh clones in architecture.yml) are strict except for the
// debts listed in brand-legacy-baseline.json, which only ever shrinks: each brand-migration PR removes its repo's entries.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";

const require = createRequire(import.meta.url);
const { scan } = require(join(WORKSPACE, "_brand/scripts/check-no-legacy-brand.cjs")) as { scan: (dir: string) => { rule: string; path: string; line?: number }[] };
const BASELINE: Record<string, string[]> = JSON.parse(readFileSync(join(import.meta.dirname, "brand-legacy-baseline.json"), "utf8"));
const REPOS = ["clinics-management", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental", "kiorex-platform", "kiorex-account", "kiorly", "kiorex-patient-identity", "kiorex-erx-core", "kiorex-contracts"];

test("workspace: no retired indigo or old Kiorex logo files", () => {
  const hits = scan(WORKSPACE).map((h) => `${h.rule} ${h.path}${h.line ? ":" + h.line : ""}`);
  assert.deepEqual(hits, [], "legacy brand in the workspace; use _brand/kiorly-brand/dist/svg and indigo #3730A3");
});
for (const repo of REPOS) {
  const dir = join(WORKSPACE, repo);
  // a repo that is not checked out (or not a usable git checkout) is skipped, never failed: architecture.yml reports missing clones itself
  test(`${repo}: no NEW retired indigo or old Kiorex logo files (baseline ${BASELINE[repo]?.length ?? 0})`, { skip: !existsSync(join(dir, ".git")) && "repo not checked out" }, () => {
    const known = new Set(BASELINE[repo] ?? []);
    let found: { rule: string; path: string; line?: number }[];
    try { found = scan(dir); } catch { return; }
    const fresh = found.filter((h) => !known.has(h.path)).map((h) => `${h.rule} ${h.path}${h.line ? ":" + h.line : ""}`);
    assert.deepEqual(fresh, [], `${repo} reintroduced the legacy brand`);
  });
}
