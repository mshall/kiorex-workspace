#!/usr/bin/env node
// Phase A evidence scan (read-only): per engine x product code location by path signature, test-file counts, imports of the
// shared packages (@kiorex/engines namespaces, erx-core, patient-identity, pay-contract, contracts) and pinned versions.
// Static only: a path match shows code exists there, never that it works, is enabled or is deployed.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { REPOS, WORKSPACE, SNAPSHOT_MANIFEST, skipDir, SRC_EXT, isTestFile } from "./lib/repos.mjs";
import { ENGINES } from "./curated/engine-defs.mjs";

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDir(name)) continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (SRC_EXT.test(name) && !name.endsWith(".d.ts") && st.size < 600_000) yield p;
  }
}
/** product of a (repo, rel) pair; N is the Nurse slice of Clinic */
function productsOf(repo, rel) {
  if (repo === "kiorly-clinic") return /(nurse|home-visits?|field-visit|care-plan|lab-sample)/i.test(rel) ? ["C", "N"] : ["C"];
  if (repo === "kiorex-platform") return ["KX"];
  if (repo === "kiorly-pharmacy") return ["P"];
  if (repo === "kiorly-lab") return ["L"];
  if (repo === "kiorex-account") return ["PP"];
  if (repo === "kiorly-dental") return ["D"];
  if (repo === "kiorly-radiology") return /(vertical-framework|provider-host|edge-gateway|adapters|interop-fhir)/.test(rel) ? ["R", "D"] : ["R"];
  return [];
}
const layerOf = (rel) => (/(^|\/)apps\/(web|mobile|ops|widget|passport-ui|kiorly-home|kiorly-site|dental-web)\//.test(rel) || /^(src\/(components|modules|hooks|theme|i18n))/.test(rel) ? "ui" : "api");
const SHARED_PKGS = [["@kiorex/engines", "engines"], ["@kiorex/erx-core", "erx-core"], ["@kiorex/patient-identity", "patient-identity"], ["@kiorex/pay-contract", "pay-contract"], ["@kiorex/contracts", "contracts"], ["@kiorly/commerce-kernel", "commerce-kernel"], ["@kiorly/field-visit", "field-visit"], ["@kiorex/engines/testkit", "engines-testkit"]];

const records = [];
const importUse = {}; // repo -> pkg -> {files, symbols:{}}
for (const r of REPOS) {
  if (["kiorex-erx-core", "kiorex-patient-identity", "kiorex-pay-contract", "workspace-engines"].includes(r.id)) continue;
  importUse[r.id] = {};
  for (const abs of walk(r.path)) {
    const rel = relative(r.path, abs);
    const test = isTestFile(rel);
    records.push({ repo: r.id, rel, test });
    if (test) continue;
    const t = readFileSync(abs, "utf8");
    for (const [pkg, key] of SHARED_PKGS) {
      const re = new RegExp("import\\s+(?:type\\s+)?(?:\\{([^}]*)\\}|\\*\\s+as\\s+(\\w+)|(\\w+))?\\s*(?:,\\s*\\{([^}]*)\\})?\\s*from\\s*['\"]" + pkg.replace(/[/.]/g, "\\$&") + "['\"]", "g");
      for (const m of t.matchAll(re)) {
        const u = (importUse[r.id][key] ??= { files: new Set(), symbols: {} });
        u.files.add(rel);
        for (const s of ((m[1] ?? "") + "," + (m[4] ?? "")).split(",").map((x) => x.trim().replace(/^type\s+/, "").replace(/\s+as\s+.*/, "")).filter(Boolean)) u.symbols[s] = (u.symbols[s] ?? 0) + 1;
      }
    }
  }
}
const out = { generatedFrom: "static path-signature scan (read-only); confidence PATH_SIGNATURE", engines: {}, imports: {}, pinned: {} };
for (const e of ENGINES) {
  const per = {};
  for (const rec of records) {
    if (!e.sig.test(rec.rel)) continue;
    for (const p of productsOf(rec.repo, rec.rel)) {
      const c = (per[p] ??= { srcApi: 0, srcUi: 0, tests: 0, dirs: {}, testSample: [] });
      if (rec.test) { c.tests++; if (c.testSample.length < 3) c.testSample.push(`${rec.repo}:${rec.rel}`); }
      else { layerOf(rec.rel) === "ui" ? c.srcUi++ : c.srcApi++; const d = rec.rel.split("/").slice(0, 5).join("/"); const key = `${rec.repo}:${d.replace(/\/[^/]*\.[a-z]+$/, "")}`; c.dirs[key] = (c.dirs[key] ?? 0) + 1; }
    }
  }
  for (const p of Object.keys(per)) per[p].topDirs = Object.entries(per[p].dirs).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d, n]) => ({ dir: d, files: n })), delete per[p].dirs;
  out.engines[e.id] = per;
}
for (const [repo, pk] of Object.entries(importUse)) out.imports[repo] = Object.fromEntries(Object.entries(pk).map(([k, v]) => [k, { files: v.files.size, symbols: v.symbols }]));
// pinned package versions per repo (package.json dependencies that point at vendored tarballs or ranges)
for (const r of REPOS) {
  const pins = {};
  const stack = [r.path];
  for (const base of [r.path, join(r.path, "apps/api"), join(r.path, "apps/web"), join(r.path, "apps/dental-api"), join(r.path, "apps")]) {
    try { const j = JSON.parse(readFileSync(join(base, "package.json"), "utf8")); for (const k of ["dependencies", "devDependencies"]) for (const [n, v] of Object.entries(j[k] ?? {})) if (/^@(kiorex|kiorly)\//.test(n)) pins[n] = v; } catch {}
  }
  out.pinned[r.id] = pins;
}
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/adoption-scan.json"), JSON.stringify(out, null, 1) + "\n");
console.log("adoption scan done; engines", Object.keys(out.engines).length, "snapshot", !!SNAPSHOT_MANIFEST);
