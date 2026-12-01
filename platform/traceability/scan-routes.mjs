#!/usr/bin/env node
// Phase A evidence scan (read-only): HTTP route inventory per product from source (NestJS decorators and the
// radiology/dental `add("METHOD", "/path", ...)` router). Output: evidence/routes.json
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { REPOS, WORKSPACE, skipDir, SRC_EXT, isTestFile } from "./lib/repos.mjs";

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDir(name)) continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (SRC_EXT.test(name) && !name.endsWith(".d.ts") && st.size < 600_000) yield p;
  }
}
const lineOf = (t, i) => { let n = 1; for (let k = 0; k < i; k++) if (t.charCodeAt(k) === 10) n++; return n; };
const routes = [];
for (const r of REPOS) {
  for (const abs of walk(r.path)) {
    const rel = relative(r.path, abs);
    if (isTestFile(rel)) continue;
    const t = readFileSync(abs, "utf8");
    // NestJS
    const ctl = t.match(/@Controller\(\s*(?:\{[^}]*path\s*:\s*)?(?:(['"`])([^'"`]*)\1)?/);
    if (ctl) {
      const base = ctl[2] ?? "";
      for (const m of t.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:(['"`])([^'"`]*)\2)?\s*\)/g)) {
        routes.push({ repo: r.id, product: r.product, method: m[1].toUpperCase(), path: ("/" + base + "/" + (m[3] ?? "")).replace(/\/+/g, "/").replace(/\/$/, "") || "/", file: rel, line: lineOf(t, m.index) });
      }
    }
    // radiology / dental custom router: add("POST", "/v1/x", ...)
    for (const m of t.matchAll(/\badd\(\s*"(GET|POST|PUT|PATCH|DELETE)"\s*,\s*"([^"]+)"/g)) routes.push({ repo: r.id, product: r.product, method: m[1], path: m[2], file: rel, line: lineOf(t, m.index) });
    // express-style (Passport dev-idp) app.get("/x") / router.post("/x")
    if (/dev-idp|otp-sender/.test(rel)) for (const m of t.matchAll(/\b(?:app|router|r)\.(get|post|put|patch|delete)\(\s*(['"`])(\/[^'"`]*)\2/g)) routes.push({ repo: r.id, product: r.product, method: m[1].toUpperCase(), path: m[3], file: rel, line: lineOf(t, m.index) });
  }
}
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/routes.json"), JSON.stringify({ generatedFrom: "static source scan (read-only)", count: routes.length, routes }, null, 0) + "\n");
const by = {}; for (const r of routes) by[r.repo] = (by[r.repo] ?? 0) + 1;
console.log("routes", routes.length, by);
