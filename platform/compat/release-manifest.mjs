// Release manifest and consumer compatibility matrix. Reads the git-tracked files of sibling checkouts (via package-matrix.mjs), adds tarball
// provenance, contract breaks of every pinned @kiorex/contracts version against the current source, and the supported-window verdict.
// Usage: node platform/compat/release-manifest.mjs <dir with the product checkouts> <out.json>
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contractBreaks } from "./contract-diff.mjs";
import { extract, provenance } from "./vendor-provenance.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
/** Semantic change policy, machine-readable. Window = how far a consumer may lag the source before the gate asks for an upgrade proposal. */
export const POLICY = {
  version: "1.0 (12 Dec 2026)",
  breaking: "major. Removed or renamed export, path, event, enum value, changed type or meaning, narrower accepted input, property newly required.",
  additive: "minor. New optional field, new path or event, new flag default OFF.",
  fix: "patch. No surface change.",
  window: { "@kiorex/contracts": { majorMustMatch: true, maxMinorsBehind: 6 }, "@kiorex/engines": { majorMustMatch: true, maxMinorsBehind: 4 }, "@kiorex/pay-contract": { majorMustMatch: true, maxMinorsBehind: 2 }, "@kiorex/erx-core": { majorMustMatch: true, maxMinorsBehind: 2 }, "@kiorex/patient-identity": { majorMustMatch: true, maxMinorsBehind: 2 } },
  breakingRule: "A breaking diff between any pinned version still deployed and the version a server speaks needs a major bump, a dual-support period (contracts CHANGELOG: 90 days) and a recorded decision. It is never allow-listed.",
};
const parts = (v) => v.split(".").map(Number);

export function buildManifest(root) {
  const tmp = join(mkdtempSync(join(tmpdir(), "kx-pm-")), "matrix.json");
  execFileSync("node", [join(HERE, "package-matrix.mjs"), root, tmp], { stdio: "ignore", maxBuffer: 1 << 28 });
  const m = JSON.parse(readFileSync(tmp, "utf8"));
  const contractsSource = join(root, "kiorex-contracts");
  const cur = existsSync(join(contractsSource, "package.json")) ? { root: contractsSource, cleanup() {} } : null;
  const byVersion = {}; const rows = [];
  for (const [name, p] of Object.entries(m.packages)) for (const c of p.consumers) {
    const prov = c.tarball ? provenance(join(root, c.repo, c.tarball)) : null;
    const win = POLICY.window[name]; let window = "n/a (no window defined)";
    if (win && p.sourceVersion && c.pinned) { const a = parts(c.pinned), b = parts(p.sourceVersion); window = a[0] !== b[0] && win.majorMustMatch ? "OUT_MAJOR" : (b[1] - a[1] > win.maxMinorsBehind ? "OUT_BEHIND" : "IN_WINDOW"); }
    let breaks = null;
    if (name === "@kiorex/contracts" && c.tarball && cur) {
      const key = c.pinned; if (!(key in byVersion)) { const x = extract(join(root, c.repo, c.tarball)); try { byVersion[key] = contractBreaks(x.root, cur.root); } finally { x.cleanup(); } }
      breaks = byVersion[key];
    }
    rows.push({ package: name, consumer: c.repo, manifest: c.manifest, pinned: c.pinned, source: p.sourceVersion, window, lockfile: c.lockfile, runtimeImportFiles: c.runtimeImportFiles, tarball: c.tarball, ...prov, contractBreaksVsSource: breaks });
  }
  const sameVersionDifferentBytes = [...new Set(rows.filter((r) => r.sha256 && rows.some((o) => o.package === r.package && o.pinned === r.pinned && o.sha256 !== r.sha256)).map((r) => `${r.package}@${r.pinned}`))];
  const notEquivalent = sameVersionDifferentBytes.filter((k) => new Set(rows.filter((r) => `${r.package}@${r.pinned}` === k).map((r) => r.normalisedDigest)).size > 1);
  const summary = {
    consumersChecked: Object.entries(m.consumers).filter(([, v]) => v.state === "READ").map(([k]) => k), notCheckedOut: Object.entries(m.consumers).filter(([, v]) => v.state !== "READ").map(([k]) => k),
    lockfileProblems: rows.filter((r) => r.lockfile !== "INTEGRITY_MATCH").map((r) => `${r.consumer} ${r.package}@${r.pinned}: ${r.lockfile}`),
    packedIdentityMismatch: rows.filter((r) => r.tarball && (r.packedVersion !== r.pinned || r.packedName !== r.package)).map((r) => `${r.consumer} ${r.package}@${r.pinned} packs ${r.packedName}@${r.packedVersion}`),
    outsideWindow: rows.filter((r) => r.window.startsWith("OUT")).map((r) => `${r.consumer} ${r.package}@${r.pinned} (source ${r.source}): ${r.window}`),
    contractBreaks: Object.fromEntries(Object.entries(byVersion).filter(([, b]) => b.length)),
    sameVersionDifferentBytes, sameVersionNotSemanticallyEquivalent: notEquivalent,
    noRuntimeImport: rows.filter((r) => r.runtimeImportFiles === 0).map((r) => `${r.consumer} ${r.package}`),
  };
  return { evidence: "BUILT: static read of git-tracked files and vendored tarballs; contract diffs are OpenAPI and event-schema rules only. Consumer integration tests and deployed builds are not covered.", policy: POLICY, summary, rows, sourceRepos: Object.fromEntries(Object.entries(m.packages).map(([n, p]) => [n, { repo: p.sourceRepo, version: p.sourceVersion, sha: p.sourceSha }])), consumerCommits: m.consumers };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const root = resolve(process.argv[2] ?? join(HERE, "..", "..", "..")); const out = resolve(process.argv[3] ?? "RELEASE_MANIFEST.json"); const r = buildManifest(root); writeFileSync(out, `${JSON.stringify(r, null, 2)}\n`); console.log(JSON.stringify(r.summary, null, 1)); }
