// Applies rubric v1 to an evidence file: node score.mjs evidence.json
// evidence: { "<capability id>": { "level": "L0".."L5", "evidence": "command / run URL / path" } }
// Missing item or missing evidence string = L0 (rubric scoring rule 3). Verifies the frozen hashes first.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
for (const line of fs.readFileSync(path.join(here, "FROZEN.sha256"), "utf8").trim().split("\n")) {
  const [hash, file] = line.split(/\s+/);
  const now = crypto.createHash("sha256").update(fs.readFileSync(path.join(here, file))).digest("hex");
  if (now !== hash) { console.error(`FROZEN FILE CHANGED: ${file}`); process.exit(2); }
}
const rubric = JSON.parse(fs.readFileSync(path.join(here, "rubric.v1.json")));
const caps = JSON.parse(fs.readFileSync(path.join(here, "capabilities.v1.json"))).verticals;
const evidence = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])) : {};
const order = Object.keys(rubric.levels);
const report = {};
for (const [name, items] of Object.entries(caps)) {
  let total = 0, evidenced = 0;
  const dims = {};
  for (const [dim, weight] of Object.entries(rubric.weights)) {
    const list = items.filter((i) => i.dimension === dim);
    const levels = list.map((i) => {
      const e = evidence[i.id];
      const ok = e && order.includes(e.level) && String(e.evidence || "").trim();
      if (ok) evidenced++;
      return { safety: i.safety, n: ok ? order.indexOf(e.level) : 0 };
    });
    let level = 0;
    for (let n = order.length - 1; n > 0; n--) {
      const safe = levels.filter((l) => l.safety), rest = levels.filter((l) => !l.safety);
      if (safe.every((l) => l.n >= n) && (!rest.length || rest.filter((l) => l.n >= n).length / rest.length >= 0.8)) { level = n; break; }
    }
    dims[dim] = order[level];
    total += weight * rubric.levelPoints[order[level]];
  }
  report[name] = { verifiedMaturity: Math.round(total * 10) / 10, evidenceCoveragePct: Math.round((evidenced / items.length) * 1000) / 10, dimensions: dims };
}
console.log(JSON.stringify({ rubric: rubric.version, report }, null, 1));
