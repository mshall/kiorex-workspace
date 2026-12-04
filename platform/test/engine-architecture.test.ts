// Architecture fitness for the shared engines (ADR-100). Rules live in ../testkit/arch-fitness.ts so every product repo can run the SAME checks against itself
// (see kiorex-engines/README.md); this file runs them for the engines and for every product repo next to this workspace, against a checked-in ratchet baseline.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
import { archFitness as a } from "../testkit/index.ts";

const ENGINES = join(WORKSPACE, "platform", "engines");
const TS_FROM = [WORKSPACE, ...["kiorly-pharmacy", "kiorly-lab", "clinics-management", "kiorly-radiology", "kiorly-dental", "kiorex-platform"].map((r) => join(WORKSPACE, r))];
const BASELINE = JSON.parse(readFileSync(join(import.meta.dirname, "arch-baseline.json"), "utf8")) as Record<string, { engineImports?: string[]; modules?: string[]; duplicates?: string[] }>;
const PRODUCT_CFG: Record<string, { moduleRoots: Array<string | { dir: string; kernel?: string[] }> }> = {
  "kiorly-pharmacy": { moduleRoots: ["apps/api/src/modules"] },
  "kiorly-lab": { moduleRoots: ["apps/api/src/modules"] },
  "clinics-management": { moduleRoots: [{ dir: "apps/api/src", kernel: a.DEFAULT_KERNEL }] },
  "kiorly-radiology": { moduleRoots: [] },
  "kiorly-dental": { moduleRoots: [] },
};

test("E1: engines import nothing but other engines and the allow-listed std lib (no framework, ORM, HTTP, fs, env)", () => {
  assert.deepEqual(a.engineViolations(ENGINES), []);
});
test("E1: the engine rule really bites (a forbidden import, env access and fetch are all reported)", () => {
  const d = mkdtempSync(join(tmpdir(), "eng-")); writeFileSync(join(d, "bad.ts"), 'import fs from "node:fs";\nimport { Injectable } from "@nestjs/common";\nexport const x = process.env.A; export const y = () => fetch("u");\n');
  const v = a.engineViolations(d); assert.equal(v.length, 4, v.join("\n"));
});
test("D1: a verbatim copy and a renamed-variable copy of an engine function are detected; an unrelated function is not", () => {
  const known = a.engineFingerprints(ENGINES, TS_FROM);
  assert.ok(known.length > 30 && known.some((k) => k.engine === "audit-chain" && k.name === "sealAudit"), `fingerprints: ${known.length}`);
  const src = readFileSync(join(ENGINES, "request-stats.ts"), "utf8");
  const d = mkdtempSync(join(tmpdir(), "dup-")); mkdirSync(join(d, "src"));
  writeFileSync(join(d, "src", "copy.ts"), src.slice(src.indexOf("export function pct"), src.indexOf("export const median")));
  writeFileSync(join(d, "src", "renamed.ts"), src.slice(src.indexOf("export function pct"), src.indexOf("export const median")).replace(/\bvalues\b/g, "vals").replace(/\bs\b/g, "sorted").replace(/\bpct\b/g, "percentile").replace(/\bp\b/g, "q"));
  writeFileSync(join(d, "src", "other.ts"), "export function total(xs: number[]): number { let t = 0; for (const x of xs) { t += x; if (t > 1e9) throw new Error('too big'); } return t / (xs.length || 1); }\n");
  const found = a.duplicateViolations([join(d, "src", "copy.ts"), join(d, "src", "renamed.ts"), join(d, "src", "other.ts")], d, known, TS_FROM);
  assert.ok(found.some((x) => x.startsWith("src/copy.ts: pct repeats engine request-stats.pct")), found.join("\n"));
  assert.ok(found.some((x) => x.startsWith("src/renamed.ts: percentile repeats engine request-stats.pct")), found.join("\n"));
  assert.ok(!found.some((x) => x.includes("other.ts")));
});
test("P1/M1 rules bite: deep engine import, relative import into engine sources, and a deep import into another module are reported", () => {
  const d = mkdtempSync(join(tmpdir(), "mod-")); const m = join(d, "apps", "api", "src", "modules");
  mkdirSync(join(m, "pos"), { recursive: true }); mkdirSync(join(m, "stock", "internal"), { recursive: true });
  writeFileSync(join(m, "stock", "stock.service.ts"), "export class StockService {}\n"); writeFileSync(join(m, "stock", "internal", "repo.ts"), "export const r = 1;\n"); writeFileSync(join(m, "stock", "stock-math.ts"), "export const q = 1;\n");
  writeFileSync(join(m, "pos", "pos.service.ts"), 'import { StockService } from "../stock/stock.service";\nimport { r } from "../stock/internal/repo";\nimport { q } from "../stock/stock-math";\nimport { audit } from "@kiorex/engines/dist/audit-chain";\nimport { slo } from "@kiorex/engines";\nimport "../../../../../platform/engines/slo";\n');
  const files = a.productSources({ root: d });
  assert.deepEqual(a.moduleViolations(m, d).map((x) => x.replace(/^.*?: /, "")), ["pos -> stock/internal/repo (not a public surface of stock)", "pos -> stock/stock-math (not a public surface of stock)"]);
  assert.equal(a.engineImportViolations(files, d).length, 2);
});
test("ratchet: a new violation fails, a fixed one must leave the baseline", () => {
  assert.deepEqual(a.ratchet(["a", "b"], ["a"]), { fresh: ["b"], fixed: [] });
  assert.deepEqual(a.ratchet(["a"], ["a", "c"]), { fresh: [], fixed: ["c"] });
});

for (const [repo, cfg] of Object.entries(PRODUCT_CFG)) {
  test(`${repo}: products import engines only through the index, modules only through public surfaces, no engine function repeated (ratchet vs arch-baseline.json)`, { skip: !existsSync(join(WORKSPACE, repo)) }, () => {
    const known = a.engineFingerprints(ENGINES, TS_FROM); const fpFile = join(mkdtempSync(join(tmpdir(), "fp-")), "fingerprints.json"); writeFileSync(fpFile, JSON.stringify(known));
    const r = a.productFitness({ root: join(WORKSPACE, repo), moduleRoots: cfg.moduleRoots, fingerprints: fpFile, baseline: BASELINE[repo], typescriptFrom: TS_FROM });
    assert.ok(r.files > 50, `${repo}: scanned ${r.files} files`);
    if (process.env.UPDATE_BASELINE) { // regenerate: UPDATE_BASELINE=1 node --test test/engine-architecture.test.ts (review the diff: the list must only shrink)
      const cur = JSON.parse(readFileSync(join(import.meta.dirname, "arch-baseline.json"), "utf8")); cur[repo] = { engineImports: r.engineImports.found, modules: r.modules.found, duplicates: r.duplicates.found };
      writeFileSync(join(import.meta.dirname, "arch-baseline.json"), JSON.stringify(cur, null, 1) + "\n"); return;
    }
    const bad = (k: "engineImports" | "modules" | "duplicates") => `${k}: NEW violations\n${r[k].fresh.join("\n")}`;
    assert.deepEqual(r.engineImports.fresh, [], bad("engineImports")); assert.deepEqual(r.modules.fresh, [], bad("modules")); assert.deepEqual(r.duplicates.fresh, [], bad("duplicates"));
    assert.deepEqual([r.engineImports.fixed, r.modules.fixed, r.duplicates.fixed], [[], [], []], `${repo}: baseline entries that no longer occur: remove them from arch-baseline.json`);
  });
}
