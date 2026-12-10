// Copies the marketing motion kit into an app: node _marketing/scripts/vendor.cjs <dir> [--check]
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const FILES = ["geometry.ts", "runtime.ts", "ui.ts", "index.ts", "marketing.css", "care-icons.ts", ...["molecule", "orb", "light", "beam", "orbit", "iris", "grain"].map((s) => `scenes/${s}.ts`)];
const [dir, flag] = process.argv.slice(2);
if (!dir) { console.error("usage: node vendor.cjs <dir> [--check]"); process.exit(2); }
let stale = 0;
for (const f of FILES) {
  const source = fs.readFileSync(f === "care-icons.ts" ? path.join(root, "..", "_brand", "icons", f) : path.join(root, "src", f)), target = path.join(path.resolve(dir), f);
  if (flag === "--check") { if (!fs.existsSync(target) || !fs.readFileSync(target).equals(source)) { console.error(`stale or missing: ${target}`); stale++; } continue; }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
}
process.exit(stale ? 1 : 0);
