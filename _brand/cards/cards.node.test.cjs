// node --test cards.node.test.cjs : the generated CSS is current, contrast is AA in both themes for every brand, RTL and reduced motion hold.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { themes, brands } = require("./tokens.cjs");
const { build } = require("./build.cjs");
const css = fs.readFileSync(path.join(__dirname, "cards.css"), "utf8");

const rgb = (s) => s.startsWith("#") ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)).concat(1) : s.match(/[\d.]+/g).map(Number);
const over = (top, under) => { const [r, g, b, a] = rgb(top), u = rgb(under); return [r, g, b].map((c, i) => c * a + u[i] * (1 - a)).concat(1); };
const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const hex = (c) => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("cards.css is generated from the current sources", () => assert.equal(css, build()));

for (const theme of ["light", "dark"]) {
  for (const [name, b] of Object.entries(brands)) {
    test(`AA contrast: ${theme} ${name}`, () => {
      const t = themes[theme], a = b[theme];
      // worst case under the dark accent glow
      const glow = parseFloat(t.glow) / 100;
      const tile = glow ? hex(over(`rgba(${rgb(a.accent).slice(0, 3).join(",")},${glow})`, t.tile)) : t.tile;
      const wash = hex(over(t.wash, tile));
      for (const bg of [t.tile, tile]) {
        for (const fg of ["ink", "muted", "danger", "warning", "success"]) assert.ok(ratio(t[fg], bg) >= 4.5, `${fg} on ${bg}: ${ratio(t[fg], bg).toFixed(2)}`);
        assert.ok(ratio(a["accent-text"], bg) >= 4.5, `accent text ${ratio(a["accent-text"], bg).toFixed(2)}`);
        assert.ok(ratio(a.accent, bg) >= 3, `accent graphic ${ratio(a.accent, bg).toFixed(2)}`);
      }
      for (const fg of ["ink", "danger", "warning", "success"]) assert.ok(ratio(t[fg], wash) >= 4.5, `${fg} on wash ${ratio(t[fg], wash).toFixed(2)}`);
      assert.ok(ratio(t["on-primary"], t.primary) >= 4.5, "primary button label");
      for (const bg of [t.tile, t.page]) assert.ok(ratio(t.primary, bg) >= 3, "primary control and focus ring");
      assert.ok(ratio(a["on-chip"], a.chip) >= 4.5, "chip label");
      assert.ok(ratio(t.muted, t.page) >= 4.5, "muted on page");
      assert.ok(ratio(hex(over(t.edge, tile)), tile) >= 3, "control edge");
    });
  }
}

test("RTL: logical properties only (no physical left/right in layout rules)", () => {
  const base = fs.readFileSync(path.join(__dirname, "base.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(base, /(^|[;{\s])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:|text-align:\s*(left|right)/);
  assert.match(base, /\[dir="rtl"\] \.kc-card/);
});

test("reduced motion: keyframes only run under no-preference, and are switched off under reduce and for static content", () => {
  const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"), css.indexOf(".kc-static, .kc-static *"));
  const outside = css.replace(motion, "").replace(/@keyframes[^\n]*/g, "");
  assert.doesNotMatch(outside, /animation:(?!\s*none)/);
  assert.match(css, /prefers-reduced-motion: reduce\)[^\n]*animation: none !important/);
});

test("theme: dark follows .dark, data-theme and auto; never the OS unless auto", () => {
  assert.match(css, /:root\[data-theme="dark"\], \.dark, \[data-theme="dark"\]/);
  const media = css.slice(css.indexOf("@media (prefers-color-scheme: dark)"), css.indexOf("/* ── layout"));
  assert.match(media, /:root\[data-theme="auto"\]/);
  assert.doesNotMatch(media, /\n  :root \{/);
});

test("count-up: final value at once under reduced motion; animates to the exact final value otherwise", async () => {
  const { countUp } = await import("./cards.js");
  const el = { textContent: "" };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.requestAnimationFrame = () => assert.fail("no frames under reduced motion");
  countUp(el, 1234);
  assert.equal(el.textContent, "1,234");
  globalThis.matchMedia = () => ({ matches: false });
  const frames = [];
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  countUp(el, 12.5, { duration: 100 });
  assert.equal(el.textContent, "0");
  frames.shift()(0); frames.shift()(50);
  assert.ok(Number(el.textContent) > 0 && Number(el.textContent) < 12.5);
  frames.shift()(100);
  assert.equal(el.textContent, "12.5");
  delete globalThis.matchMedia; delete globalThis.requestAnimationFrame;
});

test("the light primary is the existing brand primary, unchanged", () => {
  const brandTokens = require("../tokens.json");
  assert.equal(themes.light.primary.toUpperCase(), "#3730A3");
  assert.match(JSON.stringify(brandTokens), /"primary":\s*"#3730A3"/);
});
