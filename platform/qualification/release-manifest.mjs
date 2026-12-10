// Fills the OBSERVED parts of IMMUTABLE_RELEASE_CANDIDATE_MANIFEST.json from origin/main of every repository (V4.3 §107).
// Observation only: releaseId and approvedBy are never set here, and the Clinic's `kiorex` head is recorded beside `main`.
// usage: node release-manifest.mjs <root holding the product repos, fetched> [--ci]   (--ci asks GitHub for the runs of each head)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const REPOS = ["kiorex-platform", "kiorex-contracts", "kiorex-account", "kiorex-patient-identity", "kiorex-pay-contract", "kiorex-erx-core", "kiorly-lab", "kiorly-pharmacy", "kiorly-radiology", "kiorly-dental", "kiorly", "clinics-management"];
const root = path.resolve(process.argv[2] ?? ""), withCi = process.argv.includes("--ci");
const file = path.join(path.dirname(new URL(import.meta.url).pathname), "../../_docs/final-closure-2026-12-09/IMMUTABLE_RELEASE_CANDIDATE_MANIFEST.json");
const git = (repo, ...a) => execFileSync("git", ["-C", path.join(root, repo), ...a], { maxBuffer: 1 << 28 });
const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");

const m = JSON.parse(fs.readFileSync(file, "utf8"));
const repos = {}, migrations = {}, pins = {}, ci = {};
for (const repo of REPOS) {
  const head = git(repo, "rev-parse", "origin/main").toString().trim();
  repos[repo] = { sha: head, branch: "main" };
  if (repo === "clinics-management") repos[repo].kiorexSha = git(repo, "rev-parse", "origin/kiorex").toString().trim();
  const tree = git(repo, "ls-tree", "-r", "--name-only", head).toString().split("\n");
  const sql = tree.filter((f) => /(^|\/)migrations\/[^/]+(\/migration)?\.sql$/.test(f)).sort();
  if (sql.length) migrations[repo] = { count: sql.length, last: sql.at(-1), contentSha256: sha256(Buffer.concat(sql.map((f) => git(repo, "show", `${head}:${f}`)))) };
  for (const pj of tree.filter((f) => /(^|\/)package\.json$/.test(f) && !f.includes("node_modules"))) {
    let p; try { p = JSON.parse(git(repo, "show", `${head}:${pj}`)); } catch { continue; }
    for (const [name, spec] of Object.entries({ ...p.dependencies, ...p.devDependencies })) {
      if (!/^@(kiorex|kiorly)\//.test(name) || !spec.startsWith("file:") || !spec.endsWith(".tgz")) continue;
      const tgz = path.posix.join(path.posix.dirname(pj), spec.slice(5));
      const version = spec.match(/-(\d+\.\d+\.\d+)\.tgz$/)?.[1] ?? null;
      let hash = null; try { hash = sha256(git(repo, "show", `${head}:${tgz}`)); } catch { /* not committed */ }
      (pins[name] ??= {})[`${repo}:${pj}`] = { version, sha256: hash };
    }
  }
  if (withCi) {
    const runs = JSON.parse(execFileSync("gh", ["run", "list", "-R", `mshall/${repo}`, "-c", head, "-L", "30", "--json", "workflowName,conclusion,status,databaseId"]).toString());
    ci[repo] = runs.map((r) => ({ workflow: r.workflowName, result: r.conclusion || r.status, run: r.databaseId }));
  }
}
const sameVersionDifferentBytes = Object.entries(pins).flatMap(([name, by]) => {
  const versions = {};
  for (const { version, sha256: h } of Object.values(by)) (versions[version] ??= new Set()).add(h);
  return Object.entries(versions).filter(([, h]) => h.size > 1).map(([version, h]) => ({ name, version, distinctTarballs: h.size }));
});
m.status = "DRAFT OBSERVATION, not a release candidate: no release is chosen, built, tested as a set or approved. null means not recorded.";
m.preparedOn = new Date().toISOString().slice(0, 10);
m.repositoriesObserved = repos;
for (const [name, v] of Object.entries(m.sharedPackagesObserved ?? {})) v.pins = pins[name] ?? {};
for (const name of Object.keys(pins)) (m.sharedPackagesObserved ??= {})[name] ??= { sourceVersion: null, pins: pins[name] };
// integrity warnings are printed, not written: this file is public and an open warning is for the release owner
delete m.packageIntegrityWarnings;
m.databaseMigrations = migrations;
if (withCi) m.evidence.ci = { note: "workflow runs found for each observed head; a repository with no entry had none", runs: ci };
fs.writeFileSync(file, JSON.stringify(m, null, 1) + "\n");
console.log(JSON.stringify({ repos: Object.keys(repos).length, migrations: Object.values(migrations).reduce((a, x) => a + x.count, 0), sameVersionDifferentBytes, ci: Object.fromEntries(Object.entries(ci).map(([k, v]) => [k, [...new Set(v.map((r) => `${r.workflow}:${r.result}`))].join(", ")])) }, null, 1));
