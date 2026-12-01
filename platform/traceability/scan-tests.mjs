#!/usr/bin/env node
// Phase A evidence scan (read-only): test inventory by title (it/test/describe titles, static). A title match is a pointer
// to a test that exists; it is NOT a pass result. Output: evidence/test-index.json
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { REPOS, WORKSPACE, SNAP, skipDir, SRC_EXT, isTestFile } from "./lib/repos.mjs";

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDir(name)) continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (SRC_EXT.test(name) && !name.endsWith(".d.ts") && st.size < 800_000) yield p;
  }
}
const lineOf = (t, i) => { let n = 1; for (let k = 0; k < i; k++) if (t.charCodeAt(k) === 10) n++; return n; };
const roots = [...REPOS.map((r) => ({ id: r.id, path: r.path }))];
const wsRoot = SNAP ? join(SNAP, "workspace-root") : WORKSPACE;
roots.push({ id: "workspace-e2e", path: join(wsRoot, "e2e/test") }, { id: "workspace-governance", path: join(wsRoot, "platform/test") });
const tests = [];
const files = {};
for (const r of roots) {
  if (!existsSync(r.path)) continue;
  for (const abs of walk(r.path)) {
    const rel = relative(r.path, abs);
    if (!(isTestFile(rel) || r.id.startsWith("workspace-"))) continue;
    const t = readFileSync(abs, "utf8");
    const key = `${r.id}:${rel}`;
    let n = 0;
    for (const m of t.matchAll(/\b(?:it|test|describe)(?:\.(?:only|skip|todo|each\([^)]*\)))?\s*\(\s*(['"`])((?:\\.|(?!\1).){3,200})\1/g)) {
      const skipped = /\.(skip|todo)\s*\(/.test(m[0]);
      tests.push({ file: key, line: lineOf(t, m.index), title: m[2], skipped });
      n++;
    }
    files[key] = n;
  }
}
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/test-index.json"), JSON.stringify({ generatedFrom: "static it/test/describe title scan; titles are pointers, not results", files: Object.keys(files).length, titles: tests.length, skipped: tests.filter((x) => x.skipped).length, tests }, null, 0) + "\n");
console.log("test files", Object.keys(files).length, "titles", tests.length);
