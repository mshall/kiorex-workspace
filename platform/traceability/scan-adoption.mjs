#!/usr/bin/env node
// Phase A evidence scan (read-only): per engine x product code location by path signature, test-file counts, imports of the
// shared packages (@kiorex/engines namespaces, erx-core, patient-identity, pay-contract, contracts) and pinned versions.
// Static only: a path match shows code exists there, never that it works, is enabled or is deployed.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { REPOS, WORKSPACE, SNAPSHOT_MANIFEST, skipDir, SRC_EXT, isTestFile } from "./lib/repos.mjs";
import { ENGINES } from "./curated/engine-defs.mjs";
import { ENGINE_MODULES, KVF_MODULES, PACKAGE_ENGINES, CONTENT_SIGNATURES, WORKSPACE_MANIFESTS, ROLE_SIGNATURES } from "./curated/adoption-sources.mjs";
const roleDuplicates = {}; // product -> [{role, file, why}]
const content = {}; // engine -> product -> Set(files)
import { existsSync } from "node:fs";

// ---- import-proven adoption (IMPORT_PROVEN basis)
const PRODUCT_OF_REPO = { "kiorly-clinic": "C", "kiorex-platform": "KX", "kiorly-pharmacy": "P", "kiorly-lab": "L", "kiorly-radiology": "R", "kiorly-dental": "D", "kiorex-account": "PP" };
const kebab = (s) => s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
const radRepo = REPOS.find((r) => r.id === "kiorly-radiology");
const kvfSrc = radRepo ? join(radRepo.path, "packages/vertical-framework/src") : null;
const KVF_EXPORT = new Map(); // symbol -> module
if (kvfSrc && existsSync(kvfSrc)) for (const f of readdirSync(kvfSrc).filter((x) => x.endsWith(".ts") && !x.endsWith(".test.ts"))) {
  const mod = f.replace(/\.ts$/, ""); const t = readFileSync(join(kvfSrc, f), "utf8");
  for (const m of t.matchAll(/export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) if (!KVF_EXPORT.has(m[1])) KVF_EXPORT.set(m[1], mod);
}
const kvfVersion = kvfSrc && existsSync(join(kvfSrc, "../package.json")) ? JSON.parse(readFileSync(join(kvfSrc, "../package.json"), "utf8")).version : null;
// shared-engine exports (platform/engines) whose names are distinctive enough to detect a local re-implementation in a product
const engRepo = REPOS.find((r) => r.id === "workspace-engines");
const ENGINE_EXPORTS = new Map(); // name -> module
if (engRepo) for (const f of readdirSync(engRepo.path).filter((x) => x.endsWith(".ts"))) { const t = readFileSync(join(engRepo.path, f), "utf8"); for (const m of t.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]{9,})/g)) ENGINE_EXPORTS.set(m[1], f.replace(/\.ts$/, "")); }
const dupRe = ENGINE_EXPORTS.size ? new RegExp("(?:^|\\n)\\s*(?:export\\s+)?(?:async\\s+)?(?:function\\s+(" + [...ENGINE_EXPORTS.keys()].join("|") + ")\\s*[(<]|(?:const|let)\\s+(" + [...ENGINE_EXPORTS.keys()].join("|") + ")\\s*=\\s*(?:async\\s*)?(?:\\(|function))", "g") : null;
const duplicates = {}; // product -> [{name, module, file, similarity}]
// A same-name function counts as a re-implementation only when its signature and body resemble the engine's: identifier-token Jaccard
// similarity of (parameters + body) >= DUP_SIMILARITY. A shared NAME with a different job (e.g. a promotion `resolvePolicy` vs the
// onboarding `resolvePolicy`) is a name collision, not a copy.
const DUP_SIMILARITY = 0.15; // calibrated 4 Dec 2026: name collisions scored 0.01-0.06, real copies 0.24-0.76
const fnText = (src, name) => { const m = new RegExp("(?:function\\s+" + name + "\\s*[(<]|(?:const|let)\\s+" + name + "\\s*=)").exec(src); if (!m) return ""; let i = src.indexOf("{", m.index), d = 0, j = i; if (i < 0) return src.slice(m.index, m.index + 400); for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}" && --d === 0) break; } return src.slice(m.index, j + 1); };
const STOPTOK = new Set(["const", "let", "return", "function", "export", "if", "else", "for", "of", "in", "new", "true", "false", "null", "undefined", "string", "number", "boolean", "async", "await", "this", "type", "void"]);
const toks = (x) => new Set((x.match(/[A-Za-z_$][\w$]{2,}/g) ?? []).filter((w) => !STOPTOK.has(w)));
const jaccard = (a, b) => { const A = toks(a), B = toks(b); let n = 0; for (const w of A) if (B.has(w)) n++; return A.size + B.size ? n / (A.size + B.size - n) : 0; };
const ENGINE_SRC = new Map(); if (engRepo) for (const f of readdirSync(engRepo.path).filter((x) => x.endsWith(".ts"))) ENGINE_SRC.set(f.replace(/\.ts$/, ""), readFileSync(join(engRepo.path, f), "utf8"));
const nameCollisions = {}; // product -> [{name, module, file, similarity}] (reported, not ratcheted)
const proven = {}; // engine -> product -> { files:Set, via:Set }
const prove = (eng, prod, rel, via) => { const c = ((proven[eng] ??= {})[prod] ??= { files: new Set(), via: new Set() }); c.files.add(rel); c.via.add(via); };
const importRe = /import\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']+)["']|(?:import|require)\(\s*["']([^"']+)["']\s*\)/g;
const namesOf = (clause) => { const out = []; const b = clause.match(/\{([^}]*)\}/); if (b) for (const x of b[1].split(",")) { const n = x.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim(); if (n) out.push(n); } return out; };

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
    const prod = PRODUCT_OF_REPO[r.id];
    if (prod && !/packages\/vertical-framework\//.test(rel)) for (const [role, sig] of Object.entries(ROLE_SIGNATURES)) {
      const hit = sig.all ? sig.all.every((re) => re.test(t)) : sig.any.some((re) => re.test(t));
      const usesEngine = sig.modules.some((m) => new RegExp("\\b" + m.replace(/-([a-z])/g, (_, c) => c.toUpperCase()) + "\\b").test(t) && /@kiorex\/engines/.test(t));
      if (hit && !usesEngine) (roleDuplicates[prod] ??= []).push({ role, file: rel, why: sig.why, modules: sig.modules });
    }
    if (prod && dupRe && !/packages\/vertical-framework\//.test(rel)) for (const m of t.matchAll(dupRe)) { const name = m[1] ?? m[2]; const mod = ENGINE_EXPORTS.get(name); const sim = jaccard(fnText(t, name), fnText(ENGINE_SRC.get(mod) ?? "", name)); if (sim >= DUP_SIMILARITY) (duplicates[prod] ??= []).push({ name, module: mod, file: rel, similarity: Math.round(sim * 100) / 100 }); else (nameCollisions[prod] ??= []).push({ name, module: mod, file: rel, similarity: Math.round(sim * 100) / 100 }); }
    if (prod) for (const [eng, re] of Object.entries(CONTENT_SIGNATURES)) if (re.test(t)) (((content[eng] ??= {})[prod]) ??= new Set()).add(rel);
    if (prod) for (const m of t.matchAll(importRe)) {
      if (m[1]) continue; // type-only imports prove no runtime use
      const spec = m[3] ?? m[4]; const clause = m[2] ?? ""; const names = namesOf(clause);
      const ns = clause.match(/\*\s+as\s+(\w+)/)?.[1];
      if (spec === "@kiorex/engines") {
        const used = [...names];
        if (ns) for (const u of t.matchAll(new RegExp("\\b" + ns + "\\.(\\w+)", "g"))) used.push(u[1]);
        for (const n of used) { const mod = kebab(n); for (const e of ENGINE_MODULES[mod] ?? []) prove(e, prod, rel, `@kiorex/engines:${mod}`); }
      } else if (spec === "@kiorly/vertical-framework" || /vertical-framework\/src(\/|$)/.test(spec)) {
        const direct = spec.match(/vertical-framework\/src\/([\w-]+)(?:\.ts)?$/)?.[1];
        const mods = direct && direct !== "index" ? [direct] : names.map((n) => KVF_EXPORT.get(n)).filter(Boolean);
        for (const mod of mods) for (const e of KVF_MODULES[mod] ?? []) prove(e, prod, rel, `KVF:${mod}`);
      } else {
        const pkg = Object.keys(PACKAGE_ENGINES).find((k) => spec === k || spec.startsWith(k + "/"));
        if (pkg) for (const n of names.length ? names : [spec.slice(pkg.length + 1) || ""]) for (const e of PACKAGE_ENGINES[pkg](n + " " + spec)) prove(e, prod, rel, `${pkg}${spec.length > pkg.length ? spec.slice(pkg.length) : ""}`);
      }
    }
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
const out = { generatedFrom: "static scan (read-only): IMPORT_PROVEN = runtime import of a shared engine module, KVF module or shared package in product source; PATH_SIGNATURE = path heuristic fallback", engines: {}, imports: {}, pinned: {}, kvfVersion, localDuplicates: duplicates, nameCollisions, localRoleDuplicates: roleDuplicates, engineExportsChecked: ENGINE_EXPORTS.size, content: Object.fromEntries(Object.entries(content).map(([e, ps]) => [e, Object.fromEntries(Object.entries(ps).map(([p, f]) => [p, { files: f.size, sample: [...f].slice(0, 4) }]))])), workspaceManifests: Object.fromEntries(Object.entries(WORKSPACE_MANIFESTS).filter(([, f]) => existsSync(join(SNAPSHOT_MANIFEST ? join(process.env.TRACE_SNAPSHOT, "workspace-root") : WORKSPACE, "platform/registry/manifests", f))).map(([p, f]) => [p, `platform/registry/manifests/${f}`])), proven: Object.fromEntries(Object.entries(proven).map(([e, ps]) => [e, Object.fromEntries(Object.entries(ps).map(([p, c]) => [p, { files: c.files.size, sample: [...c.files].slice(0, 4), via: [...c.via].sort() }]))])) };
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
  const sub = (d) => { try { return readdirSync(join(r.path, d)).map((x) => join(r.path, d, x)); } catch { return []; } };
  for (const base of [r.path, ...sub("apps"), ...sub("packages")]) {
    try { const j = JSON.parse(readFileSync(join(base, "package.json"), "utf8")); for (const k of ["dependencies", "devDependencies"]) for (const [n, v] of Object.entries(j[k] ?? {})) if (/^@(kiorex|kiorly)\//.test(n)) pins[n] = v; } catch {}
  }
  out.pinned[r.id] = pins;
}
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/adoption-scan.json"), JSON.stringify(out, null, 1) + "\n");
console.log("adoption scan done; engines", Object.keys(out.engines).length, "snapshot", !!SNAPSHOT_MANIFEST);
