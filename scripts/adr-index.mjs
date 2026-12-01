// Regenerates the ADR table in _docs/handbook/12_Decisions_Index.md from _docs/adr/*.md and the mobile ADR-033.
// Usage: node scripts/adr-index.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dirs = ["_docs/adr", "_docs/mobile"];
const rows = [];
for (const d of dirs) {
  for (const f of readdirSync(d)) {
    const m = f.match(/^(ADR-\d+)/);
    if (!m) continue;
    const t = readFileSync(`${d}/${f}`, "utf8").split("\n");
    const title = (t.find((l) => l.startsWith("# ")) || "").replace(/^#\s*ADR-\d+\s*[:\u00b7-]*\s*/, "").replace(/\|/g, "/").trim();
    let st = (t.find((l) => /^\**\s*Status/i.test(l)) || "").replace(/\*/g, "").replace(/^Status:?\s*/i, "");
    const sm = st.match(/(Accepted|Proposed|Superseded|Rejected|Deprecated|Retired)/i);
    st = sm ? sm[1][0].toUpperCase() + sm[1].slice(1).toLowerCase() : "see file";
    rows.push([m[1], title, st, `${d.replace("_docs/", "")}/${f}`]);
  }
}
rows.sort((a, b) => a[0].localeCompare(b[0]));
const table = ["| ADR | Title | Status | File |", "|---|---|---|---|", ...rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} | [file](../${r[3]}) |`)].join("\n");
const p = "_docs/handbook/12_Decisions_Index.md";
let s = readFileSync(p, "utf8");
s = s.replace(/<!-- ADR-TABLE:START -->[\s\S]*<!-- ADR-TABLE:END -->/, `<!-- ADR-TABLE:START -->\n${table}\n<!-- ADR-TABLE:END -->`);
writeFileSync(p, s);
console.log(`${rows.length} ADRs indexed`);
