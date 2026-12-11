// Logo geometry + product accent qualification. node --test kiorly-brand.node.test.cjs
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), cp = require("child_process");
const root = __dirname;
const R = JSON.parse(fs.readFileSync(path.join(root, "registry.json"), "utf8"));
const RES = JSON.parse(fs.readFileSync(path.join(root, "registry.resolved.json"), "utf8"));
const rd = (f) => fs.readFileSync(path.join(root, f), "utf8");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
// The founder's three SVGs are immutable: any edit must be a deliberate, founder-approved change of these hashes.
const FOUNDER = { "source/kiorly-icon.svg": "b1f4466e1a6163aed14da7e69e5f2b3fb750315aafa32d351a13c962ac0a6539", "source/kiorly-logo-dark.svg": "7b3ccecfc3a9957006b02d010146d077d9378c6f640a22a95c49c672ca4eadcf", "source/kiorly-logo.svg": "acbb4ac37e46bfd6fc4f9c6b77802f7492e2f90210d43abfcca02b9e47fbce55" };
const OCEAN = { light: "#0369A1", dark: "#38BDF8" }, INDIGO = { light: "#3730A3", dark: "#6366F1" };
const files = fs.readdirSync(path.join(root, "dist/svg"));
const hexes = (s) => [...s.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase());
const rep = (s, a, b) => s.split(a).join(b);

test("founder SVGs are byte-identical to the approved files", () => { for (const [f, h] of Object.entries(FOUNDER)) assert.equal(sha(rd(f)), h, f); });
test("generation is deterministic and up to date", () => { cp.execFileSync("node", [path.join(root, "scripts/generate.cjs"), "--check"], { stdio: "pipe" }); });
test("every product x theme x {logo, icon} exists (40 files)", () => { assert.equal(files.length, 40); for (const id of Object.keys(R.products)) { const p = id === "core" ? "kiorly" : "kiorly-" + id; for (const s of ["logo", "logo-dark", "icon", "icon-dark"]) assert.ok(files.includes(`${p}-${s}.svg`), `${p}-${s}`); } });
test("core variants equal the founder files exactly", () => { assert.equal(rd("dist/svg/kiorly-logo.svg"), rd("source/kiorly-logo.svg")); assert.equal(rd("dist/svg/kiorly-logo-dark.svg"), rd("source/kiorly-logo-dark.svg")); assert.equal(rd("dist/svg/kiorly-icon.svg"), rd("source/kiorly-icon.svg")); });
for (const id of Object.keys(R.products)) {
  const p = R.products[id], pre = id === "core" ? "kiorly" : "kiorly-" + id;
  test(`${id}: only the accent groups changed, geometry and other colours identical`, () => {
    const cases = [["logo", "source/kiorly-logo.svg", OCEAN.light, p.light, null], ["logo-dark", "source/kiorly-logo-dark.svg", OCEAN.dark, p.dark, null], ["icon", "source/kiorly-icon.svg", OCEAN.light, p.light, null],
      ["icon-dark", "source/kiorly-icon.svg", OCEAN.light, p.dark, [INDIGO.light, INDIGO.dark]]];
    for (const [suffix, src, from, to, idx] of cases) {
      const out = rd(`dist/svg/${pre}-${suffix}.svg`); let base = rd(src);
      if (idx) base = rep(base, `fill="${idx[0]}"`, `fill="${idx[1]}"`);
      // Undo the allowed recolour and the aria-label; the rest must be byte-identical to the founder source.
      const undone = rep(rep(out, `<g fill="${to}">`, `<g fill="${from}">`), `stroke="${to}"`, `stroke="${from}"`).replace(/aria-label="[^"]*"/, 'aria-label="X"');
      assert.equal(undone, base.replace(/aria-label="[^"]*"/, 'aria-label="X"'), `${pre}-${suffix}`);
    }
  });
  test(`${id}: accent bars and "ly" use the identical colour; coral, indigo and kior stay fixed`, () => {
    for (const [suffix, th] of [["logo", "light"], ["logo-dark", "dark"]]) {
      const s = rd(`dist/svg/${pre}-${suffix}.svg`); const accent = p[th];
      assert.ok(s.includes(`<g fill="${accent}">`), "accent bars"); assert.ok(s.includes(`stroke="${accent}"`), "ly group");
      assert.equal((s.match(new RegExp(accent, "gi")) || []).length, 2 + (accent === INDIGO[th] ? 0 : 0), "accent used exactly twice");
      assert.equal((s.match(/#E8735E/g) || []).length, 3, "coral pulse, divider, dot unchanged (+ attributes)");
      assert.ok(s.includes(`<g fill="${INDIGO[th]}">`) || s.includes(`<g fill="#6366F1">`), "primary bars");
      assert.ok(s.includes(`stroke="${th === "light" ? "#3730A3" : "#F8FAFC"}"`), "kior wordmark colour");
    }
  });
  test(`${id}: no scripts, external references or foreign elements`, () => {
    for (const f of files.filter((x) => x.startsWith(pre + "-") && (pre !== "kiorly" || true))) {
      if (!f.startsWith(pre + "-")) continue; const s = rd("dist/svg/" + f);
      assert.ok(!/<script|href=|xlink|<image|<foreignObject|onload|javascript:/i.test(s), f);
      assert.deepEqual([...new Set([...s.matchAll(/<(\w+)/g)].map((m) => m[1]))].sort(), ["circle", "g", "line", "path", "polyline", "rect", "svg"].filter((t) => s.includes("<" + t)).sort(), f);
    }
  });
  test(`${id}: text-safe accent variants meet WCAG AA on the theme background`, () => {
    const L = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    assert.ok(cr(RES.products[id].accentText.light, R.surfaces.light.bg) >= 4.5, "light"); assert.ok(cr(RES.products[id].accentText.dark, R.surfaces.dark.bg) >= 4.5, "dark");
  });
}
test("viewBox and aspect ratio are preserved for every variant", () => { for (const f of files) { const s = rd("dist/svg/" + f); assert.match(s, /viewBox="0 0 (274 92|80 80)"/, f); } });
test("master colours match the founder palette", () => { assert.deepEqual([R.brand.indigo.light, R.brand.indigo.dark, R.brand.ocean.light, R.brand.ocean.dark, R.brand.coral], ["#3730A3", "#6366F1", "#0369A1", "#38BDF8", "#E8735E"]); assert.equal(R.brand.wordmark.dark, "#F8FAFC"); });
test("every generated file is covered by the checksum manifest", () => { const m = JSON.parse(rd("dist/manifest.json")); for (const f of files) assert.equal(m.files["dist/svg/" + f], sha(rd("dist/svg/" + f)), f); });
