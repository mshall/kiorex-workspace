// Legacy-name inventory and regression gate for the Kiorly naming migration (Depth Master section 13).
// Reads git-tracked files at HEAD of each sibling checkout with `git grep` (no working-tree noise, no node_modules), classifies every
// occurrence of the retired name, and compares per-repository, per-class counts with the ceilings in ceilings.json (ceilings only shrink).
// It never rewrites anything. Usage:
//   node platform/naming/legacy-name-scan.mjs inventory <dir with checkouts> <out.json>     write the full inventory
//   node platform/naming/legacy-name-scan.mjs check <dir with checkouts>                   exit 1 on a regression or an expired exception
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const WORKSPACE = resolve(HERE, "..", "..");
export const REPOS = [".", "kiorex-platform", "clinics-management", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental", "kiorex-account", "kiorly", "kiorex-patient-identity", "kiorex-erx-core", "kiorex-health-twin", "kiorex-contracts", "kiorex-pay-contract"];
export const CLASSES = ["package", "env", "header", "domain", "db", "flag-or-contract-id", "bundle-id", "infra-name", "repo-ref", "code-identifier", "brand-text", "lockfile", "historical", "doc", "other"];
const TOKEN_RE = "[@A-Za-z0-9_./-]*[Kk][Ii][Oo][Rr][Ee][Xx][A-Za-z0-9_./-]*";

// repo-ref = sibling folder/repository names (renamed only with the GitHub repo renames, a founder-approved infra step); doc = prose
export const REPORT_ONLY = new Set(["historical", "lockfile", "doc", "repo-ref", "other"]);
// path classes are decided first: they say whether the line is a record of the past or a living dependency
const pathClass = (p) => {
  if (/(^|\/)package-lock\.json$|(^|\/)(yarn\.lock|pnpm-lock\.yaml)$/.test(p)) return "lockfile";
  if (/(^|\/)(CHANGELOG[^/]*|_legacy|_wt|_private|adr)(\/|$)|(^|\/)_docs\/[^/]*20\d\d-\d\d-\d\d|^_docs\/(final-closure|world-class|launch-final|risk-mitigation|rev23)/.test(p)) return "historical";
  return null;
};
// the token decides the rest; order matters
export function classify(path, token) {
  const byPath = pathClass(path);
  if (byPath) return byPath;
  if (/\.(md|mdx|txt)$|^docs?\/|^_docs\//.test(path)) return "doc"; // prose is tracked and reported, never a runtime dependency
  if (/^@kiorex\//i.test(token)) return "package";
  if (/^x-kiorex-/i.test(token)) return "header";
  if (/kiorex\.com/i.test(token)) return "domain";
  if (/^KIOREX_/.test(token) || /(^|[^A-Za-z])KIOREX_[A-Z]/.test(token)) return "env";
  if (/com\.kiorex/i.test(token)) return "bundle-id";
  if (/\.(sql|prisma)$/.test(path) || /kiorex_[a-z]/.test(token) && /(migration|schema)/.test(path)) return "db";
  if (/^\/?kiorex\/(prod|test|stg|staging)\b|^\/kiorex\//.test(token) || /^(infra|\.github)\//.test(path) && /kiorex/i.test(token)) return "infra-name";
  if (/^kiorex[._][a-z]/.test(token) || /[a-z]\.kiorex_[a-z]/.test(token)) return "flag-or-contract-id";
  if (/kiorex-(platform|contracts|account|engines|pay-contract|patient-identity|erx-core|health-twin|v2|workspace|marketplace|api|ops|web|mobile)/i.test(token)) return "repo-ref";
  if (/^[a-z_]*Kiorex[A-Za-z]+|[a-z]Kiorex|^KiorexLogo|^kiorex[A-Z]/.test(token)) return "code-identifier";
  if (/^[Kk]iorex\.?$|^Kiorex[^A-Za-z]/.test(token)) return "brand-text";
  return "other";
}

const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"] });

// NAMING_REF=origin scans the default branch tip of each product repository (the Clinic's is `kiorex`, as in architecture.yml); default is HEAD
const refFor = (repo) => (process.env.NAMING_REF === "origin" && repo !== "." ? (repo === "clinics-management" ? "origin/kiorex" : "origin/main") : "HEAD");
export function scanRepo(dir, repo = ".") {
  const ref = refFor(repo);
  let out = "";
  try { out = git(dir, "grep", "-I", "-i", "-o", "-n", "-E", TOKEN_RE, ref, "--", ".", ":!*.tgz", ":!*.min.js", ":!*.map"); } catch (e) { if (e.status !== 1) throw e; }
  const classes = {}; const tokens = {}; const files = {};
  for (const line of out.split("\n")) {
    if (!line) continue;
    const m = /^[^:]+:(.+?):(\d+):(.*)$/.exec(line); if (!m) continue;
    const [, path, , token] = m; const cls = classify(path, token);
    classes[cls] = (classes[cls] ?? 0) + 1;
    const k = `${cls}\t${token}`; tokens[k] = (tokens[k] ?? 0) + 1;
    (files[cls] ??= new Set()).add(path);
  }
  const topTokens = {};
  for (const [k, n] of Object.entries(tokens).sort((a, b) => b[1] - a[1])) { const [c, t] = k.split("\t"); (topTokens[c] ??= []).length < 12 && topTokens[c].push({ token: t, hits: n }); }
  return { ref, sha: git(dir, "rev-parse", ref).trim(), classes, files: Object.fromEntries(Object.entries(files).map(([c, s]) => [c, s.size])), topTokens };
}

export function scanAll(root) {
  const res = {};
  for (const r of REPOS) { const dir = r === "." ? WORKSPACE : join(root, r); res[r === "." ? "workspace" : r] = existsSync(join(dir, ".git")) || existsSync(join(dir, "..", ".git")) && r === "." ? scanRepo(dir, r) : { state: "NOT_CHECKED_OUT" }; }
  return res;
}

// ceilings.json: { repo: { class: maxHits } }; exceptions.json: audited, expiring entries that raise a ceiling for a stated reason
export function evaluate(result, today = new Date().toISOString().slice(0, 10)) {
  const ceilings = JSON.parse(readFileSync(join(HERE, "ceilings.json"), "utf8"));
  const exceptions = JSON.parse(readFileSync(join(HERE, "exceptions.json"), "utf8")).exceptions;
  const problems = [];
  for (const e of exceptions) {
    for (const f of ["repo", "class", "extraHits", "reason", "owner", "approvedBy", "expires"]) if (e[f] === undefined || e[f] === "") problems.push(`exception ${e.id ?? "?"}: missing ${f}`);
    if (e.expires && e.expires < today) problems.push(`exception ${e.id}: expired ${e.expires}; remove it or renew with a recorded approval`);
    if (e.expires && e.expires > new Date(Date.parse(today) + 190 * 864e5).toISOString().slice(0, 10)) problems.push(`exception ${e.id}: expiry beyond 190 days`);
  }
  for (const [repo, r] of Object.entries(result)) {
    if (r.state) continue;
    for (const [cls, n] of Object.entries(r.classes)) {
      if (REPORT_ONLY.has(cls)) continue; // records of the past, prose and repository folder names: reported, never gated
      const allowed = (ceilings[repo]?.[cls] ?? 0) + exceptions.filter((e) => e.repo === repo && e.class === cls && e.expires >= today).reduce((s, e) => s + e.extraHits, 0);
      if (n > allowed) problems.push(`${repo}: class ${cls} has ${n} legacy-name hits, ceiling ${allowed}. Use the Kiorly name, or add an audited expiring exception`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, root = resolve(WORKSPACE, ".."), out] = process.argv.slice(2);
  const result = scanAll(resolve(root));
  if (mode === "inventory") { writeFileSync(resolve(out), `${JSON.stringify({ evidence: "BUILT: static `git grep` at HEAD of each checkout; counts are token hits, not files. Runtime and deployed-state usage is UNVERIFIED.", generated: new Date().toISOString().slice(0, 10), repos: result }, null, 2)}\n`); console.log(`wrote ${out}`); }
  else if (mode === "ceilings") { const c = {}; for (const [r, v] of Object.entries(result)) if (!v.state) c[r] = Object.fromEntries(Object.entries(v.classes).filter(([k]) => !REPORT_ONLY.has(k))); writeFileSync(join(HERE, "ceilings.json"), `${JSON.stringify(c, null, 2)}\n`); }
  else { const p = evaluate(result); if (p.length) { console.error(p.join("\n")); process.exit(1); } console.log("legacy-name check: no regression"); }
}
