// Kiorly app-icon artwork (founder, 11 Dec 2026): Indigo-to-accent tile, white waveform bars, coral pulse. Geometry from the shared logo scene.
const path = require("path");
const need = require("./resolve.cjs");
const r = need("esbuild").buildSync({ entryPoints: [path.join(__dirname, "../components/shared/logo-scene.ts")], bundle: true, format: "cjs", platform: "node", write: false, logLevel: "silent" });
const m = { exports: {} };
new Function("module", "exports", r.outputFiles[0].text)(m, m.exports);
const { buildScene, microScene, PALETTE } = m.exports;
/** Favicon art under 32px: the founder's 4-channel micro mark, right bars in `accent`. */
function microSvg(accent, name) {
  const body = microScene("clinic").nodes.map((n) => n.k === "rect"
    ? `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.r}" fill="${n.role === "indigo" ? PALETTE.color.indigo : accent}"/>`
    : `<path d="${n.d}" fill="none" stroke="${PALETTE.color.coral}" stroke-width="${n.sw}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="${name}">${body}</svg>\n`;
}

/** The mark in one colour (white by default) with the coral pulse, as SVG elements in lockup coordinates. */
function markBody({ bars = "#FFFFFF", pulse = "#E8735E", right, thick = 1 } = {}) {
  return buildScene("mark", "business").nodes.map((n) => n.k === "rect"
    ? `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.r}" fill="${n.role === "indigo" ? bars : right || bars}"/>`
    : `<path d="${n.d}" fill="none" stroke="${pulse}" stroke-width="${+(n.sw * thick).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
}
const gradient = (accent, base = "#362FA2") => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${base}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>`;
/** 1024 square mark placed with `scale` (1 = ink 592 wide). */
const placed = (scale, body) => `<g transform="translate(512 512) scale(${scale}) translate(-549.5 -440)">${body}</g>`;
function iconTile(accent, name, { rx = 228, scale = 1.3, base } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="${name} app icon">${gradient(accent, base)}<rect width="1024" height="1024" rx="${rx}" fill="url(#g)"/>${placed(scale, markBody())}</svg>`;
}
module.exports = { microSvg, iconTile, markBody, gradient, placed };
