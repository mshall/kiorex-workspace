// Three candidate launcher treatments to tell the Business app from the Patient app WITHOUT touching the icon geometry.
// The founder icon SVG is embedded untouched (light or dark variant); only the background / container / badge differ. Founder picks one.
//   node scripts/launcher-treatments.cjs -> launcher-comparison/{sheet.png,A-*.png,B-*.png,C-*.png,README.md}
const fs = require("fs"), path = require("path");
const sharp = require("../../scripts/resolve.cjs")("sharp");
const root = path.join(__dirname, "..");
const R = JSON.parse(fs.readFileSync(path.join(root, "registry.json"), "utf8"));
const svgOf = (f) => fs.readFileSync(path.join(root, "dist/svg", f), "utf8");
const inner = (svg) => svg.replace(/^[\s\S]*?role="img"[^>]*>/, "").replace(/<\/svg>\s*$/, ""); // icon shapes, untouched, in the 80x80 space
const INK = R.brand.indigo.light, DARKBG = R.surfaces.dark.bg;
const S = 1024, g = 0.6, box = (g * S * 80) / 68; // identical glyph size and position in every tile
const glyph = (svg) => `<g transform="translate(${(S - box) / 2} ${(S - box) / 2}) scale(${box / 80})">${inner(svg)}</g>`;
const light = svgOf("kiorly-icon.svg"), dark = svgOf("kiorly-icon-dark.svg");
const tile = (bg, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" fill="${bg}"/>${body}</svg>`;
const T = {
  // Patient app = the reference: light surface, light icon, full bleed.
  patient: tile("#FFFFFF", glyph(light)),
  // A. Background only: Business sits on the dark brand surface with the (founder-derived) dark icon variant.
  A: tile(DARKBG, glyph(dark)),
  // B. Container: Business icon in an inset rounded tile with an Indigo ring on the light surface (a "plate").
  B: tile("#FFFFFF", `<rect x="150" y="150" width="${S - 300}" height="${S - 300}" rx="150" fill="#F8FAFC" stroke="${INK}" stroke-width="22"/>${glyph(light)}`),
  // C. Corner badge: Indigo band along the bottom edge outside the glyph, white pill carrying the small word "BUSINESS" outline-free (text rendered as the three-bar mark, no font dependency).
  C: tile("#FFFFFF", `${glyph(light)}<rect x="0" y="${S - 118}" width="${S}" height="118" fill="${INK}"/><g fill="#FFFFFF"><rect x="${S / 2 - 92}" y="${S - 78}" width="40" height="38" rx="19"/><rect x="${S / 2 - 20}" y="${S - 78}" width="40" height="38" rx="19"/><rect x="${S / 2 + 52}" y="${S - 78}" width="40" height="38" rx="19"/></g>`),
};
const NAMES = { patient: "Patient app (reference)", A: "A. Dark background", B: "B. Ringed plate", C: "C. Indigo base band" };
const mask = (r) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" rx="${r}" fill="#fff"/></svg>`);
(async () => {
  const dir = path.join(root, "launcher-comparison"); fs.mkdirSync(dir, { recursive: true });
  const cell = 220, pad = 36, labelH = 70, cols = Object.keys(T);
  const W = pad + cols.length * (cell + pad), H = pad + 2 * (cell + pad) + 2 * labelH + 120;
  const layers = [];
  for (const [i, k] of cols.entries()) {
    const png = await sharp(Buffer.from(T[k])).png().toBuffer();
    fs.writeFileSync(path.join(dir, `${k}.png`), png);
    const x = pad + i * (cell + pad);
    const masked = (r) => sharp(png).composite([{ input: mask(r), blend: "dest-in" }]).png().toBuffer();
    const sq = async (r) => sharp(await masked(r)).resize(cell).png().toBuffer();
    layers.push({ input: await sq(S * 0.2237), left: x, top: pad + labelH }); // iOS superellipse approx
    layers.push({ input: await sq(S / 2), left: x, top: pad + labelH + cell + pad }); // Android round
    const small = await sharp(await masked(S * 0.2237)).resize(60).png().toBuffer(); // home-screen size
    layers.push({ input: small, left: x + 80, top: pad + labelH + 2 * (cell + pad) });
    const label = `<svg xmlns="http://www.w3.org/2000/svg" width="${cell + pad}" height="${labelH}"><text x="0" y="40" font-family="Helvetica,Arial,sans-serif" font-size="20" font-weight="700" fill="#111827">${NAMES[k]}</text></svg>`;
    layers.push({ input: Buffer.from(label), left: x, top: pad });
  }
  await sharp({ create: { width: W, height: H, channels: 4, background: "#E2E8F0" } }).composite(layers).png().toFile(path.join(dir, "sheet.png"));
  fs.writeFileSync(path.join(dir, "README.md"), `# Business vs Patient launcher treatments (decision for the founder)\n\nIcon geometry is identical in every tile (the founder SVG, same size and position). Only the background, container or base band differs. Core/Patient accent and Business accent are both Ocean in the registry, so the launcher is the only place they need separating.\n\n- **A. Dark background** (${DARKBG}, uses the existing dark icon variant). Strongest at a glance; reads as "pro/ops". Cost: dark tile among light icons.\n- **B. Ringed plate**: inset rounded plate with an Indigo ring. Keeps light feel; ring can look busy at 60 px.\n- **C. Indigo base band**: solid Indigo strip under the glyph with three white dots (no text, no font dependency). Clearest at small sizes; adds a shape that is not in the logo.\n\nNothing is applied to any app until the founder picks one. After the choice, add it to the registry as \`launcher.business\` and gen-raster will emit the Business iOS 1024 / Android adaptive layers from it.\n`);
  console.log("launcher comparison written to", dir);
})();
