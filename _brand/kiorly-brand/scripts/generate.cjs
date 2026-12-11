// KIORLY brand generator. Deterministic: same source + registry => byte-identical output.
//   node scripts/generate.cjs          -> dist/svg/*.svg, dist/manifest.json, src/generated.ts, registry.resolved.json
//   node scripts/generate.cjs --check  -> fails if anything would change (CI)
// The three founder SVGs in source/ are IMMUTABLE. Only the product-accent groups are recoloured, structurally:
//   full logo: <g fill="OCEAN"> (4 accent bars) and <g ... stroke="OCEAN"> (the "ly" wordmark)
//   icon:      <g fill="OCEAN"> (4 accent bars)
// Nothing else is touched. Counts are asserted so a drifted source fails loudly.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const check = process.argv.includes("--check");
const R = JSON.parse(fs.readFileSync(path.join(root, "registry.json"), "utf8"));
const read = (f) => fs.readFileSync(path.join(root, "source", f), "utf8");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const SRC = { logo: read("kiorly-logo.svg"), logoDark: read("kiorly-logo-dark.svg"), icon: read("kiorly-icon.svg") };
const OCEAN = { light: R.brand.ocean.light, dark: R.brand.ocean.dark };
const INDIGO = { light: R.brand.indigo.light, dark: R.brand.indigo.dark };

// ---- colour helpers (WCAG 2.2) ----
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
// Text-safe variant: darken (light) or lighten (dark) toward black/white until >= 4.5:1 on the theme background.
function textSafe(accent, bg, dir) { let c = accent, t = 0; while (contrast(c, bg) < 4.5 && t < 1) { t += 0.02; c = mix(accent, dir === "darken" ? "#000000" : "#FFFFFF", t); } return c; }

// ---- source integrity and structural recolour ----
const count = (s, needle) => s.split(needle).length - 1;
function assertSource() {
  const fail = (m) => { throw new Error("source SVG drift: " + m); };
  if (count(SRC.logo, `<g fill="${OCEAN.light}">`) !== 1) fail("light logo accent-bar group");
  if (count(SRC.logo, `stroke="${OCEAN.light}"`) !== 1) fail("light logo ly group");
  if (count(SRC.logoDark, `<g fill="${OCEAN.dark}">`) !== 1) fail("dark logo accent-bar group");
  if (count(SRC.logoDark, `stroke="${OCEAN.dark}"`) !== 1) fail("dark logo ly group");
  if (count(SRC.icon, `<g fill="${OCEAN.light}">`) !== 1) fail("icon accent-bar group");
  for (const [n, s] of Object.entries(SRC)) { if (count(s, "#E8735E") < (n === "icon" ? 1 : 3)) fail(n + " coral"); if (!/viewBox="0 0 (274 92|80 80)"/.test(s)) fail(n + " viewBox"); }
}
assertSource();
const recolor = (svg, from, to) => svg.split(`<g fill="${from}">`).join(`<g fill="${to}">`).split(`stroke="${from}"`).join(`stroke="${to}"`);
const relabel = (svg, label) => svg.replace(/aria-label="[^"]*"/, `aria-label="${label}"`);
// Dark icon is derived from the light icon: indigo bars -> dark indigo, accent bars -> dark accent (the founder supplied no dark icon).
const iconDarkBase = () => SRC.icon.split(`<g fill="${INDIGO.light}">`).join(`<g fill="${INDIGO.dark}">`);

const pids = Object.keys(R.products);
const out = {}; // filename -> content
const manifest = { generatedFrom: Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k, sha(v)])), files: {} };
const resolved = { brand: R.brand, surfaces: R.surfaces, aliases: R.aliases, products: {} };
for (const id of pids) {
  const p = R.products[id];
  const label = p.name;
  const prefix = id === "core" ? "kiorly" : "kiorly-" + id;
  const lightAccent = p.light, darkAccent = p.dark;
  const variants = [
    [`${prefix}-logo.svg`, relabel(recolor(SRC.logo, OCEAN.light, lightAccent), label)],
    [`${prefix}-logo-dark.svg`, relabel(recolor(SRC.logoDark, OCEAN.dark, darkAccent), label)],
    [`${prefix}-icon.svg`, relabel(recolor(SRC.icon, OCEAN.light, lightAccent), label + " Icon")],
    [`${prefix}-icon-dark.svg`, relabel(recolor(iconDarkBase(), OCEAN.light, darkAccent), label + " Icon")],
  ];
  for (const [f, c] of variants) { out["dist/svg/" + f] = c; manifest.files["dist/svg/" + f] = sha(c); }
  resolved.products[id] = {
    ...p,
    accent: { light: lightAccent, dark: darkAccent },
    accentText: { light: textSafe(lightAccent, R.surfaces.light.bg, "darken"), dark: textSafe(darkAccent, R.surfaces.dark.bg, "lighten") },
    accentSoft: { light: mix(lightAccent, "#FFFFFF", 0.9), dark: mix(darkAccent, R.surfaces.dark.bg, 0.82) },
  };
}
// Identity guarantee: core/business/radiology share Ocean, so their output must equal the founder files byte for byte (except the label).
if (out["dist/svg/kiorly-logo.svg"] !== SRC.logo) throw new Error("core light logo is not identical to the founder source");
if (out["dist/svg/kiorly-logo-dark.svg"] !== SRC.logoDark) throw new Error("core dark logo is not identical to the founder source");
if (out["dist/svg/kiorly-icon.svg"] !== SRC.icon) throw new Error("core icon is not identical to the founder source");

// ---- shapes for components: parsed from the SOURCE, never retyped ----
const elems = (svg) => [...svg.matchAll(/<(rect|path|polyline|line|circle)\b([^>]*?)\/>/g)].map((m) => { const a = {}; for (const x of m[2].matchAll(/([\w-]+)="([^"]*)"/g)) a[x[1]] = x[2]; return { tag: m[1], ...a }; });
const groups = (svg) => [...svg.matchAll(/<g\b([^>]*)>([\s\S]*?)<\/g>/g)].map((m) => ({ attrs: m[1], els: elems(m[2]) }));
function shapes(svg, withWordmark) {
  const g = groups(svg); const pulse = elems(svg).find((e) => e.tag === "polyline");
  const res = { viewBox: svg.match(/viewBox="([^"]+)"/)[1], primaryBars: g[0].els, accentBars: g[1].els, pulse };
  if (withWordmark) {
    res.divider = elems(svg).find((e) => e.tag === "line"); res.kior = g[2].els; res.ly = g[3].els;
    res.dot = elems(svg).find((e) => e.tag === "circle" && e.r === "3.5"); res.wordmarkStroke = { "stroke-width": "5.5", "stroke-linecap": "round", "stroke-linejoin": "round" };
  }
  return res;
}
const S = { logo: shapes(SRC.logo, true), icon: shapes(SRC.icon, false) };
if (S.logo.primaryBars.length !== 4 || S.logo.accentBars.length !== 4 || S.logo.ly.length !== 2 || S.logo.kior.length !== 4 || S.icon.accentBars.length !== 4) throw new Error("unexpected shape counts");
const strip = (e) => { const { tag, ...a } = e; return { tag, ...Object.fromEntries(Object.entries(a).filter(([k]) => !/^(fill|stroke)$/.test(k))) }; };
const clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v && typeof v === "object" && v.tag ? strip(v) : v)));
out["../kiorly-logo/generated.ts"] = `// GENERATED by scripts/generate.cjs from source/*.svg and registry.json — do not edit.
// Geometry is parsed from the founder SVGs. Colours are NOT stored on shapes: they are resolved per product and theme in model.ts.
export const SHAPES = ${JSON.stringify(clean(S), null, 2)} as const;
export const REGISTRY = ${JSON.stringify(resolved, null, 2)} as const;
export type KiorlyProductId = ${pids.map((p) => JSON.stringify(p)).join(" | ")};
export const PRODUCT_IDS = ${JSON.stringify(pids)} as const;
`;
out["registry.resolved.json"] = JSON.stringify(resolved, null, 2) + "\n";
manifest.files["registry.resolved.json"] = sha(out["registry.resolved.json"]);
out["dist/manifest.json"] = JSON.stringify(manifest, null, 2) + "\n";

let dirty = 0;
for (const [f, c] of Object.entries(out)) {
  const p = path.join(root, f);
  if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, "utf8") !== c) { console.error("out of date:", f); dirty++; } continue; }
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c);
}
if (check && dirty) process.exit(1);
console.log(check ? "kiorly brand up to date" : `generated ${Object.keys(out).length} files, ${pids.length} products`);
