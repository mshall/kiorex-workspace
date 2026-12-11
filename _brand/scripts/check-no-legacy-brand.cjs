// Fitness check: no repo may reintroduce the retired Kiorex indigo (retired indigo) or the old Kiorex logo files.
//   node _brand/scripts/check-no-legacy-brand.cjs <repoDir> [--baseline <file.json>] [--ref origin/main] [--json]
// Scans git-tracked files only (so node_modules/dist are never hit). Two rules:
//   R1 content: the retired indigo hex (also rgb 54,47,162) in a tracked text file.
//   R2 files: old logo assets (kiorex-mark*/kiorex-logo*/kiorex-micro*/kiorex-app-icon* images, KiorexLogo.* components, a kiorex-logo/ folder, KIOREX_LOGO_SPEC*).
// Allowlist (history and immutable records, never "fixed"): ADRs, founder approvals, dated reports, .tsv status ledgers, changelogs, lockfiles,
// security scan output, this checker and its tests, and any line carrying the marker `brand-allow: legacy-record`.
// Baseline: a JSON array of repo-relative paths that are known, tracked debts of a repo that has not migrated yet; only paths NOT in it fail.
const fs = require("fs"), path = require("path"), cp = require("child_process");
const ALLOW_PATH = [
  /^_docs\/adr\//, /^_docs\/founder-approvals\//, /^_docs\/design\/premium-experience\//, /\.tsv$/i, /(^|\/)CHANGELOG/i, /(^|\/)package-lock\.json$/, /(^|\/)pnpm-lock\.yaml$/,
  /^platform\/ops\/results\//, /^_brand\/scripts\/check-no-legacy-brand\.cjs$/, /^platform\/test\/brand-no-legacy\.test\.ts$/, /^_brand\/kiorly-brand\/no-legacy\.node\.test\.cjs$/,
  /^_brand\/README\.md$/, /^CLAUDE\.md$/, /^_docs\/brand\//, /(^|\/)_legacy\//,
];
const TEXT = /\.(cjs|mjs|js|jsx|ts|tsx|css|scss|json|svg|html|md|yml|yaml|txt|toml|xml|plist|tsv|csv|sh)$/i;
const OLD = ["36", "2F", "A2"].join(""); // built from parts so this file never contains the literal
const R_HEX = new RegExp(OLD + "|(?<!\\d)54\\s*,\\s*47\\s*,\\s*162(?!\\d)", "i");
const R_FILE = [/(^|\/)kiorex-(mark|logo|micro|app-icon)[^/]*\.(svg|png|ico|webp|jpg)$/i, /(^|\/)KiorexLogo\.[\w.]+$/, /(^|\/)kiorex-logo\//i, /KIOREX_LOGO_SPEC/i];
function scan(dir, ref) {
  const git = (a, ok) => { try { return cp.execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 29 }); } catch (e) { if (ok && e.status === 1) return ""; throw e; } };
  const files = (ref ? git(["ls-tree", "-r", "--name-only", ref]) : git(["ls-files"])).split("\n").filter(Boolean);
  const allowed = (f) => ALLOW_PATH.some((r) => r.test(f));
  const hits = [];
  for (const f of files) if (!allowed(f) && R_FILE.some((r) => r.test(f))) hits.push({ rule: "R2-file", path: f });
  // content: one git grep (fast, works on a ref or the worktree); binary files are skipped (-I)
  const pat = OLD + "|54[[:space:]]*,[[:space:]]*47[[:space:]]*,[[:space:]]*162([^0-9]|$)";
  const out = git(["grep", "-nIiE", pat, ...(ref ? [ref] : []), "--", "."], true).split("\n").filter(Boolean);
  const seen = new Set(hits.map((h) => h.path));
  for (const l of out) {
    const m = (ref ? l.slice(ref.length + 1) : l).match(/^(.*?):(\d+):(.*)$/s); if (!m) continue;
    const [, f, n, text] = m;
    if (allowed(f) || seen.has(f) || !TEXT.test(f) || text.includes("brand-allow: legacy-record")) continue;
    seen.add(f); hits.push({ rule: "R1-colour", path: f, line: +n });
  }
  return hits;
}
module.exports = { scan };
if (require.main === module) {
  const a = process.argv.slice(2), dir = a[0], opt = (n) => { const i = a.indexOf("--" + n); return i < 0 ? null : a[i + 1]; };
  if (!dir) { console.error("usage: check-no-legacy-brand.cjs <repoDir> [--baseline f.json] [--ref ref] [--json]"); process.exit(64); }
  const base = new Set(opt("baseline") ? JSON.parse(fs.readFileSync(opt("baseline"), "utf8")) : []);
  const bad = scan(path.resolve(dir), opt("ref")).filter((h) => !base.has(h.path));
  if (a.includes("--json")) console.log(JSON.stringify(bad.map((h) => h.path), null, 1));
  else if (bad.length) { for (const h of bad) console.error(`${h.rule}: ${h.path}${h.line ? ":" + h.line : ""}`); console.error(`${bad.length} legacy brand reference(s). Use _brand/kiorly-brand/dist/svg and tokens (indigo #3730A3); mark true history with "brand-allow: legacy-record".`); process.exit(1); }
  else console.log("no legacy brand");
}
