// Shared package compatibility matrix: what every consumer pins, whether the vendored tarball matches its lockfile, and whether the package is
// imported by non-test source. Reads the git-tracked files of sibling checkouts at their HEAD; writes JSON, changes nothing else.
// Usage: node platform/compat/package-matrix.mjs <dir with the product checkouts> <output.json>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";

const root = resolve(process.argv[2] ?? join(import.meta.dirname, "..", ".."));
const out = resolve(process.argv[3] ?? "SHARED_PACKAGE_COMPATIBILITY_MATRIX.json");
const workspace = resolve(import.meta.dirname, "..", "..");
const CONSUMERS = ["kiorex-platform", "clinics-management", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental", "kiorly", "kiorex-account"];
// package name -> the file that states its current version (a sibling repository, or a folder of the workspace)
const SOURCES = {
  "@kiorex/contracts": ["kiorex-contracts", "package.json"],
  "@kiorex/engines": [null, "kiorex-engines/package.json"],
  "@kiorex/patient-identity": ["kiorex-patient-identity", "package.json"],
  "@kiorex/erx-core": ["kiorex-erx-core", "package.json"],
  "@kiorex/pay-contract": ["kiorex-pay-contract", "package.json"],
  "@kiorly/vertical-framework": ["kiorly-radiology", "packages/vertical-framework/package.json"],
  "@kiorly/commerce-kernel": [null, "kiorly-commerce-kernel/package.json"],
  "@kiorly/field-visit": [null, "kiorly-field-visit/package.json"],
};
const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"] });
const tryGit = (dir, ...args) => { try { return git(dir, ...args); } catch { return ""; } };

const packages = {};
for (const [name, [repo, file]] of Object.entries(SOURCES)) {
  const dir = repo ? join(root, repo) : workspace;
  const at = existsSync(dir) ? tryGit(dir, "show", `HEAD:${file}`) : "";
  packages[name] = { sourceRepo: repo ?? "kiorex-workspace", sourceVersion: at ? JSON.parse(at).version : null, sourceSha: at ? git(dir, "rev-parse", "HEAD").trim() : null, consumers: [] };
}

const consumers = {};
for (const repo of CONSUMERS) {
  const dir = join(root, repo);
  if (!existsSync(join(dir, ".git"))) { consumers[repo] = { state: "NOT_CHECKED_OUT" }; continue; }
  const files = git(dir, "ls-files").split("\n");
  consumers[repo] = { state: "READ", sha: git(dir, "rev-parse", "HEAD").trim() };
  const locks = files.filter((f) => f.endsWith("package-lock.json"));
  const lockEntries = locks.flatMap((f) => Object.entries(JSON.parse(readFileSync(join(dir, f), "utf8")).packages ?? {}).map(([k, v]) => ({ k, v })));
  const source = files.filter((f) => /\.(ts|tsx|mts|js|mjs|jsx)$/.test(f) && !/(^|\/)(test|tests|__tests__|e2e|dist|vendor|node_modules)\/|\.(test|spec|e2e)\./.test(f));
  const text = source.map((f) => [f, existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : ""]);
  for (const manifest of files.filter((f) => /(^|\/)package\.json$/.test(f) && !f.includes("node_modules"))) {
    const pkg = JSON.parse(readFileSync(join(dir, manifest), "utf8"));
    for (const [kind, deps] of [["dependency", pkg.dependencies], ["devDependency", pkg.devDependencies]]) {
      for (const [name, spec] of Object.entries(deps ?? {})) {
        if (!packages[name] || !spec.startsWith("file:") || !spec.endsWith(".tgz")) continue;
        const tarball = normalize(join(dirname(manifest), spec.slice(5)));
        const bytes = existsSync(join(dir, tarball)) ? readFileSync(join(dir, tarball)) : null;
        const integrity = bytes ? `sha512-${createHash("sha512").update(bytes).digest("base64")}` : null;
        const base = tarball.split("/").pop();
        const locked = lockEntries.filter((e) => e.k.endsWith(`node_modules/${name}`) && String(e.v.resolved ?? "").endsWith(base));
        const version = /-(\d+\.\d+\.\d+)\.tgz$/.exec(base)?.[1] ?? null;
        const scope = dirname(manifest) === "." ? "" : `${dirname(manifest)}/`;
        const importRe = new RegExp(`(from\\s+|require\\(|import\\()\\s*["']${name}(/[^"']*)?["']`);
        const importers = text.filter(([f, s]) => f.startsWith(scope) && importRe.test(s)).map(([f]) => f);
        packages[name].consumers.push({
          repo, manifest, kind, spec, pinned: version,
          current: version !== null && version === packages[name].sourceVersion,
          tarball: bytes ? tarball : null,
          sha256: bytes ? createHash("sha256").update(bytes).digest("hex") : null,
          lockfile: !locked.length ? "NO_LOCK_ENTRY" : locked.every((e) => e.v.integrity === integrity) ? "INTEGRITY_MATCH" : "INTEGRITY_MISMATCH",
          runtimeImportFiles: importers.length, example: importers[0] ?? null,
        });
      }
    }
  }
}

const rows = Object.entries(packages).flatMap(([name, p]) => p.consumers.map((c) => ({ name, ...c })));
const id = (r) => `${r.repo}:${r.manifest} ${r.name}@${r.pinned}`;
const summary = {
  behindSource: rows.filter((r) => !r.current && packages[r.name].sourceVersion).map((r) => `${id(r)} (source ${packages[r.name].sourceVersion})`),
  noRuntimeImport: rows.filter((r) => r.runtimeImportFiles === 0).map(id),
  lockfileProblems: rows.filter((r) => r.lockfile !== "INTEGRITY_MATCH").map((r) => `${id(r)}: ${r.lockfile}`),
  sourceVersionUnknown: Object.entries(packages).filter(([, p]) => p.consumers.length && !p.sourceVersion).map(([n]) => n),
  sameVersionDifferentBytes: [...new Set(rows.filter((r) => rows.some((o) => o.name === r.name && o.pinned === r.pinned && o.sha256 !== r.sha256)).map((r) => `${r.name}@${r.pinned}`))],
};
writeFileSync(out, `${JSON.stringify({ evidence: "BUILT: static read of git-tracked files. Consumer integration tests and runtime adoption are not covered by this file.", consumers, summary, packages }, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
