// Summarises scan.sh output. Prints rule ids, paths and counts only, never matched values.
import fs from "node:fs";
import path from "node:path";
const [W] = process.argv.slice(2);
const out = { repos: {} };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const J = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
for (const line of fs.readFileSync(path.join(W, "out/shas.txt"), "utf8").trim().split("\n")) {
  const [name, sha, exit] = line.split(" ");
  const src = path.join(W, "src", name);
  const leaks = J(path.join(W, "out", `${name}.gitleaks.json`));
  const tracked = (f) => fs.existsSync(path.join(src, f));
  const audits = {};
  for (const f of fs.readdirSync(path.join(W, "out")).filter((f) => f.startsWith(name + ".") && /\.audit(prod)?\.json$/.test(f))) {
    const j = J(path.join(W, "out", f));
    audits[f.slice(name.length + 1, -5)] = j?.metadata ? { ...j.metadata.vulnerabilities, packages: Object.values(j.vulnerabilities ?? {}).filter((v) => ["high", "critical"].includes(v.severity)).map((v) => v.name) } : { error: j?.message ?? "audit did not run" };
  }
  let noIntegrity = 0, foreign = new Set();
  for (const l of walk(src).filter((f) => f.endsWith("package-lock.json"))) {
    for (const [k, p] of Object.entries(J(l)?.packages ?? {})) {
      if (!k || !p.resolved || p.link) continue;
      if (/^https?:/.test(p.resolved)) { if (!p.integrity) noIntegrity++; const h = new URL(p.resolved).host; if (h !== "registry.npmjs.org") foreign.add(h); }
      else if (/^git/.test(p.resolved)) foreign.add("git dependency");
    }
  }
  const wf = path.join(src, ".github/workflows");
  const uses = fs.existsSync(wf) ? walk(wf).flatMap((f) => [...fs.readFileSync(f, "utf8").matchAll(/uses:\s*([^\s#]+)@([^\s#]+)/g)].map((m) => ({ action: m[1], ref: m[2] }))) : [];
  out.repos[name] = {
    sha, gitleaks: { exit: Number(exit.split("=")[1]), findings: leaks?.length ?? null, inCurrentTree: leaks ? leaks.filter((x) => tracked(x.File)).length : null,
      byRule: leaks ? Object.entries(leaks.reduce((a, x) => ((a[x.RuleID] = (a[x.RuleID] ?? 0) + 1), a), {})) : null,
      currentTreeFiles: leaks ? [...new Set(leaks.filter((x) => tracked(x.File)).map((x) => `${x.File} [${x.RuleID}]`))] : null },
    audit: audits,
    supplyChain: { lockEntriesWithoutIntegrity: noIntegrity, nonRegistrySources: [...foreign], actionUses: uses.length, actionsNotPinnedToSha: uses.filter((u) => !u.action.startsWith("./") && !/^[0-9a-f]{40}$/.test(u.ref)).length },
  };
}
console.log(JSON.stringify(out, null, 1));
