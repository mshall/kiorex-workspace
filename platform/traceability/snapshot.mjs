#!/usr/bin/env node
// Export read-only snapshots of every audited repo at its remote tip (origin/<branch>) with `git archive`, so the audit
// reads the latest pushed code without touching anyone's working tree. Usage: node snapshot.mjs <outDir>
// Then run the scanners with TRACE_SNAPSHOT=<outDir>. Writes <outDir>/snapshot-manifest.json (repo, ref, sha).
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { REPOS, WORKSPACE } from "./lib/repos.mjs";

const out = process.argv[2];
if (!out) { console.error("usage: snapshot.mjs <outDir>"); process.exit(2); }
const git = (cwd, ...a) => execFileSync("git", ["-C", cwd, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const manifest = [];
const seen = new Set();
const extra = [{ id: "kiorex-contracts", path: join(WORKSPACE, "kiorex-contracts") }, { id: "workspace-root", path: WORKSPACE, only: ["platform/engines", "platform/registry", "platform/testkit", "platform/test", "e2e/test", "_docs/phase0/engine-inventory.json"] }];
for (const r of [...REPOS.filter((x) => x.id !== "workspace-engines"), ...extra]) {
  if (seen.has(r.id)) continue; seen.add(r.id);
  const dest = join(out, r.id);
  rmSync(dest, { recursive: true, force: true }); mkdirSync(dest, { recursive: true });
  let ref = "HEAD", upstream = null;
  try { upstream = git(r.path, "rev-parse", "--abbrev-ref", "@{u}"); ref = upstream; } catch {}
  const sha = git(r.path, "rev-parse", ref);
  const tar = execFileSync("git", ["-C", r.path, "archive", "--format=tar", ref, ...(r.only ?? [])], { maxBuffer: 1 << 30 });
  execFileSync("tar", ["-x", "-C", dest], { input: tar });
  manifest.push({ id: r.id, ref, sha, short: sha.slice(0, 8), localHead: git(r.path, "rev-parse", "--short=8", "HEAD"), subject: git(r.path, "log", "-1", "--format=%s", ref).slice(0, 140) });
}
writeFileSync(join(out, "snapshot-manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(manifest.map((m) => `${m.id} ${m.ref} ${m.short} (local ${m.localHead})`).join("\n"));
