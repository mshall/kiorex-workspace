// Contrast of the paper surface layer: every text colour on every surface, both themes.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const css = fs.readFileSync(path.join(__dirname, "paper.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const block = (sel) => Object.fromEntries([...css.slice(css.indexOf(sel + " {")).split("}")[0].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const hsl = (v) => { const [h, s, l] = v.split(/\s+/).map(parseFloat); const f = (n) => { const k = (n + h / 30) % 12; return l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
const lum = (rgb) => rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(hsl(a)), lum(hsl(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const light = block(":root"), dark = { ...light, ...block(':root[data-theme="dark"], html.dark, .dark') };
light.primary = "244 55% 41%"; light["primary-foreground"] = "0 0% 100%";
for (const [name, t] of [["light", light], ["dark", dark]]) {
  test(`${name}: text is readable on every surface`, () => {
    for (const fg of ["foreground", "muted-foreground", "primary", "destructive", "danger-text", "success", "warning", "info"])
      for (const bg of ["background", "card", "popover", "muted"]) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
    assert.ok(ratio(t["accent-foreground"], t.accent) >= 4.5);
    assert.ok(ratio(t["primary-foreground"], t.primary) >= 4.5);
    for (const s of ["success", "warning", "info"]) assert.ok(ratio(t[s], t[`${s}-soft`]) >= 4.5, `${s} on its soft fill: ${ratio(t[s], t[`${s}-soft`]).toFixed(2)}`);
  });
  test(`${name}: control borders are visible`, () => { for (const bg of ["background", "card", "popover"]) assert.ok(ratio(t.input, t[bg]) >= 3, `input on ${bg}: ${ratio(t.input, t[bg]).toFixed(2)}`); });
}

// Links and counts in the primary colour also sit on tints (a critical table row, a count pill).
const lumRatio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (over, under, a) => over.map((c, i) => c * a + under[i] * (1 - a));
for (const [name, t] of [["light", light], ["dark", dark]]) {
  test(`${name}: primary text is readable on tinted rows and pills`, () => {
    for (const bg of ["card", "popover", "background"]) for (const [fg, tint, a] of [["primary", "danger-text", 0.14], ["primary", "primary", 0.1], ["danger-text", "danger-text", 0.14]]) {
      const r = lumRatio(hsl(t[fg]), mix(hsl(t[tint]), hsl(t[bg]), a));
      assert.ok(r >= 4.5, `${fg} on ${tint}/${a} over ${bg}: ${r.toFixed(2)}`);
    }
  });
}

const vanilla = fs.readFileSync(path.join(__dirname, "paper-vanilla.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const vars = (sel) => Object.fromEntries([...vanilla.slice(vanilla.indexOf(sel)).split("}")[0].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const hex = (a, b) => { const l = (h) => lum([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)); const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [name, sel] of [["light", ':root, :root[data-theme="light"]'], ["dark", ':root[data-theme="dark"]']]) {
  test(`vanilla ${name}: text is readable on every surface`, () => {
    const t = vars(sel);
    for (const fg of ["text", "muted", "subtle"]) for (const bg of ["bg", "surface", "surface-2", "surface-3"]) assert.ok(hex(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${hex(t[fg], t[bg]).toFixed(2)}`);
  });
}

test("the follow-the-system block matches the dark block", () => {
  const css = fs.readFileSync(path.join(__dirname, "paper.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const body = (sel) => css.slice(css.indexOf("{", css.indexOf(sel)) + 1, css.indexOf("}", css.indexOf(sel))).replace(/\s+/g, "");
  assert.equal(body(':root[data-theme="auto"]'), body(':root[data-theme="dark"], html.dark, .dark'));
});

for (const scheme of ["light", "dark"]) {
  test(`native ${scheme}: text and status colours are readable on every surface`, () => {
    const src = fs.readFileSync(path.join(__dirname, "paper-native.ts"), "utf8");
    const block = src.slice(src.indexOf(`  ${scheme}: {`)).split("}")[0];
    const t = Object.fromEntries([...block.matchAll(/(\w+): "(#[0-9a-f]{6})"/g)].map((m) => [m[1], m[2]]));
    const fgs = ["text", "muted", "subtleText", "danger", "success", "warning", "info", ...(t.ink ? ["ink"] : [])];
    for (const fg of fgs) for (const bg of ["ground", "surface", "raised", "subtle"]) assert.ok(hex(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${hex(t[fg], t[bg]).toFixed(2)}`);
    assert.ok(hex(t.borderStrong, t.surface) >= 3, `borderStrong ${hex(t.borderStrong, t.surface).toFixed(2)}`);
  });
}
