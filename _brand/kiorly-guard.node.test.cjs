// Kiorly-unchanged proof (Kiorex logo system v2): replacing the Kiorex logo must not alter a single byte of any Kiorly brand asset.
// Verifies sha256 of every Kiorly-owned file against kiorly-checksums.json (recorded BEFORE the change) after regenerating them with the rewired generators.
// Run: node --test _brand/kiorly-guard.node.test.cjs   (regenerates dist/ first when it is absent: dist/ is git-ignored)
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), cp = require("child_process");
const root = __dirname;
test("Kiorly brand assets are byte-identical to the recorded checksums", () => {
  if (!fs.existsSync(path.join(root, "dist/svg")) || process.env.KIORLY_GUARD_REGEN === "1") cp.execFileSync("node", ["scripts/gen-assets.cjs"], { cwd: root, stdio: "pipe" });
  const { compute, MANIFEST } = require("./scripts/kiorly-guard.cjs");
  const want = JSON.parse(fs.readFileSync(MANIFEST, "utf8")), got = compute();
  assert.ok(Object.keys(want).length > 150, "manifest looks truncated");
  const bad = [...new Set([...Object.keys(want), ...Object.keys(got)])].filter((k) => want[k] !== got[k]);
  assert.deepStrictEqual(bad, [], "Kiorly assets changed: " + bad.join(", "));
});
test("the Kiorly generators take their artwork from the shared scene, never from a hand copy", () => {
  const assets = fs.readFileSync(path.join(root, "scripts/gen-assets.cjs"), "utf8"), icon = fs.readFileSync(path.join(root, "scripts/kiorly-icon.cjs"), "utf8");
  assert.match(assets, /kiorly-icon\.cjs/);
  assert.match(icon, /components\/shared\/logo-scene\.ts/);
  assert.doesNotMatch(assets, /<polyline/, "no chevron geometry left in the generator");
});
test("the new Kiorex generator never writes into the Kiorly output folders", () => {
  const v2 = fs.readFileSync(path.join(root, "scripts/gen-kiorex-v2.cjs"), "utf8");
  assert.doesNotMatch(v2, /products\/|["']products["']|kiorly-/);
});
