// Active brand sources must not carry the retired indigo or the old brand names. Allowlist = history/docs that record the migration.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", "dist", "fonts", ".git"]);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const SRC = walk(root).filter((f) => /\.(cjs|mjs|js|ts|tsx|css|json|svg|html)$/.test(f) && !/preview\/|README|\.node\.test\./.test(f));
test("no source in _brand uses the retired indigo #362FA2", () => {
  const hits = SRC.filter((f) => /362FA2/i.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(root, f));
  assert.deepEqual(hits, [], "legacy brand files still carrying #362FA2 (retire or recolour): " + hits.join(", "));
});
