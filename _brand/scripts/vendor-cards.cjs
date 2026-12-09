// Copies the card kit into an app: node vendor-cards.cjs <react|static> <dir> [--check]
const fs = require("fs"), path = require("path");
const src = path.join(__dirname, "..", "cards");
const SETS = { react: { "cards.css": "cards.css", "Cards.tsx": "Cards.tsx" }, static: { "cards.css": "kiorly-cards.css", "cards.js": "kiorly-cards.js" } };
const [kind, dir, flag] = process.argv.slice(2);
if (!SETS[kind] || !dir) { console.error("usage: node vendor-cards.cjs <react|static> <dir> [--check]"); process.exit(2); }
let stale = 0;
for (const [from, to] of Object.entries(SETS[kind])) {
  const source = fs.readFileSync(path.join(src, from), "utf8"), target = path.join(path.resolve(dir), to);
  if (flag === "--check") { if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== source) { console.error(`stale or missing: ${target}`); stale++; } continue; }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
  console.log(target);
}
process.exit(stale ? 1 : 0);
