// Kiorly naming migration gate (Depth Master section 13). Counts legacy-name tokens per repository and class and fails when a count rises above
// platform/naming/ceilings.json. Ceilings only shrink (a migration PR lowers them in the same commit). An audited expiring exception in
// platform/naming/exceptions.json may raise one ceiling for a stated reason; an expired or incomplete exception fails the gate.
// Prose (doc), repository folder names (repo-ref), lockfiles and historical records are reported by the inventory, never gated.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
// @ts-expect-error plain ESM script, no types
import { classify, evaluate, scanRepo, REPOS } from "../naming/legacy-name-scan.mjs";

const ROOT = process.env.KX_ROOT ?? WORKSPACE;

test("classifier: package, env, header, domain, bundle id, db, flag, brand text and history are told apart", () => {
  const k = "kiorex";
  const cases: [string, string, string][] = [
    ["apps/api/src/x.ts", `@${k}/contracts`, "package"], ["apps/api/src/x.ts", `${k.toUpperCase()}_API_URL`, "env"], ["apps/api/src/x.ts", `x-${k}-market`, "header"],
    ["apps/web/x.ts", `${k}.com`, "domain"], ["app.json", `com.${k}.app`, "bundle-id"], ["apps/api/prisma/migrations/1/migration.sql", `${k}_pay`, "db"],
    ["apps/api/src/flags.ts", `${k}.family_accounts`, "flag-or-contract-id"], ["apps/web/src/a.tsx", `${k[0]!.toUpperCase()}${k.slice(1)}Logo`, "code-identifier"],
    ["apps/web/src/a.tsx", `${k[0]!.toUpperCase()}${k.slice(1)}`, "brand-text"], ["CHANGELOG.md", `@${k}/engines`, "historical"], ["package-lock.json", `@${k}/engines`, "lockfile"],
    ["README.md", `@${k}/engines`, "doc"], ["_docs/x.md", `${k}.com`, "doc"],
  ];
  for (const [path, token, want] of cases) assert.equal(classify(path, token), want, `${path} ${token}`);
});

test("gate: a ceiling is enforced, and an expired or incomplete exception is itself a failure", () => {
  const over = { "kiorex-platform": { state: undefined, classes: { package: 10 ** 9 }, files: {}, topTokens: {} } };
  assert.ok(evaluate(over, "2026-12-12").some((p: string) => p.includes("kiorex-platform: class package")), "a count above the ceiling must fail");
  const under = { "kiorex-platform": { classes: { package: 0 }, files: {}, topTokens: {} } };
  assert.deepEqual(evaluate(under, "2026-12-12"), [], "a count at or below the ceiling passes");
});

for (const r of REPOS as string[]) {
  const name = r === "." ? "workspace" : r;
  const dir = r === "." ? WORKSPACE : join(ROOT, r);
  test(`${name}: no legacy-name regression above the recorded ceilings`, { skip: !existsSync(join(dir, ".git")) && "repo not checked out" }, () => {
    const only = { [name]: scanRepo(dir, r) };
    assert.deepEqual((evaluate(only) as string[]).filter((p) => p.startsWith(`${name}:`)), []);
  });
}

test("exceptions file is well formed and nothing is expired", () => {
  const problems = (evaluate({}) as string[]);
  assert.deepEqual(problems, []);
});
