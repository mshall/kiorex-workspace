// Copies the card kit into an app: node vendor-cards.cjs <react|dashboard|static|native> <dir> [--check]
const fs = require("fs"), path = require("path");
const src = path.join(__dirname, "..", "cards");
const SETS = { react: { "cards.css": "cards.css", "Cards.tsx": "Cards.tsx", "paper.css": "paper.css" }, dashboard: { "cards.css": "cards.css", "paper.css": "paper.css", "Cards.tsx": "Cards.tsx", "dashboard-engine.ts": "dashboard-engine.ts", "Dashboard.tsx": "Dashboard.tsx", "tajawal.css": "tajawal.css", "../fonts/OFL-Tajawal.txt": "fonts/OFL-Tajawal.txt", "../fonts/tajawal-arabic-400.woff2": "fonts/tajawal-arabic-400.woff2", "../fonts/tajawal-arabic-500.woff2": "fonts/tajawal-arabic-500.woff2", "../fonts/tajawal-arabic-700.woff2": "fonts/tajawal-arabic-700.woff2" }, native: { "paper-native.ts": "paper.ts" },
  static: { "cards.css": "kiorly-cards.css", "paper-vanilla.css": "kiorly-paper.css", "cards.js": "kiorly-cards.js" } };
const [kind, dir, flag] = process.argv.slice(2);
if (!SETS[kind] || !dir) { console.error("usage: node vendor-cards.cjs <react|dashboard|static|native> <dir> [--check]"); process.exit(2); }
let stale = 0;
for (const [from, to] of Object.entries(SETS[kind])) {
  const source = fs.readFileSync(path.join(src, from)), target = path.join(path.resolve(dir), to);
  if (flag === "--check") { if (!fs.existsSync(target) || !fs.readFileSync(target).equals(source)) { console.error(`stale or missing: ${target}`); stale++; } continue; }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
  console.log(target);
}
process.exit(stale ? 1 : 0);
