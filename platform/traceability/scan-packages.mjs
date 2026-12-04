#!/usr/bin/env node
// Phase A evidence scan (read-only): package-level and module-level dependency graphs, with strongly connected components (cycles).
//  1. package graph: every package.json (apps and packages) in the audited repos; an edge when a package depends on another workspace-internal name
//     (@kiorex/*, @kiorly/*, or a name defined by one of the scanned package.json files)
//  2. repo graph: which product repo consumes which shared package (from the pins)
//  3. module graph inside @kiorex/engines source (relative imports between platform/engines/*.ts) and inside each radiology/dental domain package
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { REPOS, WORKSPACE, skipDir } from "./lib/repos.mjs";

function* walkPkg(dir, depth = 0) {
  if (depth > 5) return;
  for (const name of readdirSync(dir)) {
    if (skipDir(name) || name === "vendor") continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walkPkg(p, depth + 1);
    else if (name === "package.json") yield p;
  }
}
import { tarjan } from "./lib/graph.mjs";
const pkgs = []; // {name, repo, path, deps:[names]}
for (const r of REPOS) {
  if (r.id === "workspace-engines") continue;
  for (const f of walkPkg(r.path)) {
    let j; try { j = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
    if (!j.name) continue;
    const deps = { ...(j.dependencies ?? {}), ...(j.peerDependencies ?? {}) };
    const dev = { ...(j.devDependencies ?? {}) };
    pkgs.push({ name: j.name, version: j.version ?? null, repo: r.id, path: relative(r.path, f), deps, dev });
  }
}
const names = new Set(pkgs.map((p) => p.name));
const internal = (n) => names.has(n) || /^@(kiorex|kiorly)\//.test(n);
const nodes = [...new Set(pkgs.map((p) => p.name))];
const runtimeEdges = []; const devEdges = [];
for (const p of pkgs) {
  for (const d of Object.keys(p.deps)) if (internal(d) && d !== p.name) runtimeEdges.push([p.name, d, p.repo]);
  for (const d of Object.keys(p.dev)) if (internal(d) && d !== p.name) devEdges.push([p.name, d, p.repo]);
}
const allNodes = [...new Set([...nodes, ...runtimeEdges.map((e) => e[1]), ...devEdges.map((e) => e[1])])];
const pkgCyclesRuntime = tarjan(allNodes, runtimeEdges.map((e) => [e[0], e[1]]));
const pkgCyclesWithDev = tarjan(allNodes, [...runtimeEdges, ...devEdges].map((e) => [e[0], e[1]]));

// repo-level consumption (product repo -> shared package) from the pins
const repoEdges = new Set();
for (const p of pkgs) for (const d of [...Object.keys(p.deps), ...Object.keys(p.dev)]) if (/^@(kiorex)\//.test(d)) repoEdges.add(`${p.repo}->${d}`);

// module graph inside platform/engines
const engDir = REPOS.find((r) => r.id === "workspace-engines")?.path;
const modEdges = []; let modNodes = [];
if (engDir) {
  modNodes = readdirSync(engDir).filter((f) => f.endsWith(".ts")).map((f) => f.replace(/\.ts$/, ""));
  for (const m of modNodes) {
    const t = readFileSync(join(engDir, m + ".ts"), "utf8");
    for (const x of t.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']\.\/([\w-]+)(?:\.ts)?["']/g)) if (x[1] !== m) modEdges.push([m, x[1]]);
  }
}
const modCycles = tarjan(modNodes, modEdges);

// radiology/dental/framework domain packages: relative cross-package imports (../../other-package/src)
const radRoot = REPOS.find((r) => r.id === "kiorly-radiology")?.path;
const crossImports = [];
if (radRoot) {
  const pk = readdirSync(join(radRoot, "packages"));
  const edges = [];
  for (const p of pk) {
    const src = join(radRoot, "packages", p);
    const stack = [src];
    while (stack.length) {
      const d = stack.pop();
      for (const n of readdirSync(d)) {
        if (skipDir(n)) continue; const f = join(d, n); const st = statSync(f);
        if (st.isDirectory()) stack.push(f);
        else if (/\.ts$/.test(n) && !/\.d\.ts$/.test(n)) {
          const t = readFileSync(f, "utf8");
          for (const m of t.matchAll(/from\s+["'](?:\.\.\/)+(?:packages\/)?([\w-]+)\/(?:src|reference)[^"']*["']/g)) if (m[1] !== p && pk.includes(m[1])) edges.push([p, m[1]]);
          for (const m of t.matchAll(/from\s+["']@kiorly\/([\w-]+)["']/g)) { const tgt = pk.find((x) => x === m[1] || x === m[1].replace(/^radiology-/, "")); if (tgt && tgt !== p) edges.push([p, tgt]); }
        }
      }
    }
  }
  const uniq = [...new Set(edges.map((e) => e.join(">")))].map((s) => s.split(">"));
  crossImports.push(...uniq);
  var radCycles = tarjan(pk, uniq);
}
const out = {
  generatedFrom: "static package.json and import scan (read-only)",
  packages: pkgs.map((p) => ({ name: p.name, version: p.version, repo: p.repo, path: p.path })),
  runtimeEdges: runtimeEdges.map(([from, to, repo]) => ({ from, to, repo })),
  devEdges: devEdges.map(([from, to, repo]) => ({ from, to, repo })),
  repoToSharedPackage: [...repoEdges].sort(),
  packageCyclesRuntime: pkgCyclesRuntime,
  packageCyclesIncludingDev: pkgCyclesWithDev,
  engineModuleGraph: { modules: modNodes.length, edges: modEdges.length, cycles: modCycles },
  radiologyFamilyPackageGraph: { edges: crossImports, cycles: radCycles ?? [] },
};
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/package-graph.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`packages ${pkgs.length}; runtime edges ${runtimeEdges.length}; cycles runtime ${pkgCyclesRuntime.length}, incl dev ${pkgCyclesWithDev.length}; engine modules ${modNodes.length} edges ${modEdges.length} cycles ${modCycles.length}; radiology-family cycles ${(radCycles ?? []).length}`);
