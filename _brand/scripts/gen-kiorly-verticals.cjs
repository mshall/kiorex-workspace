// Kiorly Radiology and Kiorly Dental brand assets (founder, 4 Dec 2026: "not following the similar UI/UX look and feel ... revise it and so as for radiology").
// Same family rule as Clinic / Lab / Pharmacy: the OFFICIAL Kiorly mark (two chevrons + coral pulse, geometry read from components/shared/logo-scene.ts,
// never redrawn) with the right chevron in the product accent, the KIORLY wordmark (outlined Jost, final Y in the accent) and line 2 "<PRODUCT> BY KIOREX".
// Only the product words RADIOLOGY / DENTAL (and Arabic راديولوجي / للأسنان) are new: outlined here with the SAME font, tracking and scale the generator
// uses for CLINIC / LAB / PHARMACY. Nothing existing is modified, so kiorly-guard's recorded files stay byte-identical; the new files are added to it.
// Accents follow the Kiorly site ACCENT map (kiorly-site src/art.ts): dental #0E7490 (dark #22D3EE), radiology #475569 (dark #94A3B8).
// Run: node scripts/gen-kiorly-verticals.cjs   (needs opentype.js and harfbuzzjs: npm i in _brand, or KX_BRAND_TOOLS=<dir with node_modules>)
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const need = require("./resolve.cjs");
const tools = process.env.KX_BRAND_TOOLS;
const req = (name) => { if (tools) { try { return require(require.resolve(name, { paths: [tools] })); } catch {} } return need(name); };
const esbuild = req("esbuild"), sharp = req("sharp"), opentype = req("opentype.js");
const root = path.join(__dirname, "..");
const out = (...p) => path.join(root, "dist", ...p);

const PRODUCTS = {
  radiology: { en: "RADIOLOGY", ar: "راديولوجي", name: "Kiorly Radiology by Kiorex", nameAr: "كيورلي راديولوجي من كيوريكس", short: "Kiorly Radiology", light: "#475569", dark: "#94A3B8" },
  dental: { en: "DENTAL", ar: "للأسنان", name: "Kiorly Dental by Kiorex", nameAr: "كيورلي للأسنان من كيوريكس", short: "Kiorly Dental", light: "#0E7490", dark: "#22D3EE" },
};

function loadTs(file) {
  const r = esbuild.buildSync({ entryPoints: [path.join(root, file)], bundle: true, format: "cjs", platform: "node", write: false, logLevel: "silent" });
  const m = { exports: {} }; new Function("module", "exports", r.outputFiles[0].text)(m, m.exports); return m.exports;
}
const { buildScene, PALETTE } = loadTs("components/shared/logo-scene.ts");
const { WORDS } = loadTs("components/shared/wordmarks.generated.ts");
const { WORDS_AR } = loadTs("components/shared/wordmarks-ar.generated.ts");

// ---- Latin product word: identical method to gen-wordmarks.cjs (Jost Medium, cap 135, founder tracking x 1.6) ----
const f = opentype.loadSync(need.JOST);
const em = f.unitsPerEm, cap = f.tables.os2.sCapHeight || 700, CAP = 135, size = (CAP / cap) * em, sc = size / em;
const founder = { K: 98, I: 275, O: 380, R: 598, E: 770, X: 926 }, order = ["K", "I", "O", "R", "E", "X"];
const inkLeft = (ch) => f.charToGlyph(ch).getBoundingBox().x1 * sc, adv = (ch) => f.charToGlyph(ch).advanceWidth * sc;
const tr = []; for (let i = 0; i < 5; i++) { const a = order[i], b = order[i + 1]; tr.push((founder[b] - inkLeft(b)) - (founder[a] - inkLeft(a)) - adv(a)); }
const TRACK = tr.reduce((a, b) => a + b, 0) / tr.length;
function word(text, track) {
  const chars = [...text]; let x = -inkLeft(chars[0]); const letters = [];
  chars.forEach((ch) => { if (ch !== " ") letters.push({ d: f.charToGlyph(ch).getPath(x, 0, size).toPathData(2), role: "secondary" }); x += adv(ch) + track; });
  const last = chars[chars.length - 1];
  return { letters, width: +(x - track - adv(last) + f.charToGlyph(last).getBoundingBox().x2 * sc).toFixed(2) };
}
// sanity: the existing CLINIC word must come out identical, which proves the same method
{ const c = word("CLINIC", TRACK * 1.6); if (Math.abs(c.width - WORDS.CLINIC.width) > 0.01 || c.letters[0].d !== WORDS.CLINIC.letters[0].d) throw new Error("Latin outline method differs from gen-wordmarks.cjs"); }

(async () => {
  // ---- Arabic product word: identical method to gen-wordmarks-ar.cjs (HarfBuzz, IBM Plex Sans Arabic 600, em 240) ----
  const resolveEsm = (name) => { for (const r of [tools, path.join(__dirname, ".."), path.join(__dirname, "../..")].filter(Boolean)) { const p = path.join(r, "node_modules", name, "dist/index.mjs"); if (fs.existsSync(p)) return p; } throw new Error("Cannot resolve " + name); };
  const hb = await import(pathToFileURL(resolveEsm("harfbuzzjs")).href);
  const FONT = path.join(__dirname, "../../kiorex-platform/apps/mobile/node_modules/@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold/IBMPlexSansArabic_600SemiBold.ttf");
  const blob = new hb.Blob(fs.readFileSync(FONT)), face = new hb.Face(blob), font = new hb.Font(face), upem = face.upem, EM = 240;
  const num = (n) => +n.toFixed(2);
  const xform = (d, s, dx) => { const t = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || []; let o = "", i = 0, cmd = ""; while (i < t.length) { if (/[A-Za-z]/.test(t[i])) { cmd = t[i++]; o += cmd; if (cmd === "Z") continue; } const n = cmd === "Q" ? 4 : cmd === "C" ? 6 : 2; const pts = []; for (let k = 0; k < n; k += 2) pts.push(`${num(parseFloat(t[i + k]) * s + dx)} ${num(-parseFloat(t[i + k + 1]) * s)}`); o += pts.join(" "); i += n; } return o; };
  function arWord(text) {
    const buf = new hb.Buffer(); buf.addText(text); buf.guessSegmentProperties(); hb.shape(font, buf, []);
    const infos = buf.getGlyphInfos(), pos = buf.getGlyphPositions(), s = EM / upem; let x = 0; const raw = [];
    infos.forEach((g, i) => { raw.push({ d: font.glyphToPath(g.codepoint), x: x + pos[i].xOffset * s }); x += pos[i].xAdvance * s; });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity; const live = raw.filter((r) => r.d);
    live.forEach((r) => (xform(r.d, s, r.x).match(/-?\d+\.?\d*/g) || []).forEach((v, k) => { const q = parseFloat(v); if (k % 2 === 0) { minX = Math.min(minX, q); maxX = Math.max(maxX, q); } else { minY = Math.min(minY, q); maxY = Math.max(maxY, q); } }));
    return { letters: live.map((r) => ({ d: xform(r.d, s, r.x - minX), role: "secondary" })), width: num(maxX - minX), top: num(minY), bottom: num(maxY) };
  }
  { const c = arWord("للعيادات"); if (Math.abs(c.width - WORDS_AR.CLINIC.width) > 0.05) throw new Error("Arabic shaping method differs from gen-wordmarks-ar.cjs"); }

  const pal = (tone, p) => ({ ...PALETTE[tone], acc: tone === "color" ? p.light : tone === "inverse" ? p.dark : "currentColor" });
  // the official mark: Clinic's mark scene with its accent role moved to this product's accent (geometry untouched)
  const markNodes = () => buildScene("mark", "clinic").nodes.map((n) => (n.role === "clinic" ? { ...n, role: "acc" } : n));
  function enWords(pw, x, baseline) {
    const nodes = WORDS.KIORLY.letters.map((l) => ({ k: "glyph", d: l.d, role: l.role === "secondary" ? "acc" : "indigo", transform: `translate(${x} ${baseline})` }));
    const s = 0.25, y = baseline + 80, gap = 330; // SUB_SCALE, line-2 offset and SUB_GAP of logo-scene.ts
    pw.letters.forEach((l) => nodes.push({ k: "glyph", d: l.d, role: "acc", transform: `translate(${x} ${y}) scale(${s})` }));
    const bx = x + (pw.width + gap) * s;
    WORDS.BY_KIOREX.letters.forEach((l) => nodes.push({ k: "glyph", d: l.d, role: "sub", transform: `translate(${bx} ${y}) scale(${s})` }));
    return { nodes, width: Math.max(WORDS.KIORLY.width, (pw.width + gap + WORDS.BY_KIOREX.width) * s) };
  }
  function arWords(pw, right, baseline) {
    const k = WORDS_AR.KIORLY, by = WORDS_AR.BY_KIOREX, s = 0.25, y2 = baseline + 160, gap = 36; // AR_SUB_SCALE, AR_LINE2_DROP, AR_SUB_GAP
    const place = (w, x, y, scale, role) => w.letters.map((l) => ({ k: "glyph", d: l.d, role: role(l.role), transform: scale ? `translate(${x} ${y}) scale(${scale})` : `translate(${x} ${y})` }));
    const nodes = [...place(k, right - k.width, baseline, null, (r) => (r === "secondary" ? "acc" : "indigo")), ...place(pw, right - pw.width * s, y2, s, () => "acc"), ...place(by, right - pw.width * s - gap - by.width * s, y2, s, () => "sub")];
    return { nodes, width: Math.max(k.width, (pw.width + by.width) * s + gap), line2Baseline: y2 };
  }
  function scene(variant, lang, w) {
    if (variant === "mark") return { viewBox: [206, 206, 688, 468], nodes: markNodes() };
    if (lang === "ar") {
      if (variant === "wordmark") { const W = Math.ceil(arWords(w.ar, 0, 0).width); const r = arWords(w.ar, W, 182); return { viewBox: [-2, -2, W + 4, Math.ceil(r.line2Baseline + 30) + 4], nodes: r.nodes }; }
      const ruleX = 216.5 - 180, right = ruleX - 185, W = Math.ceil(arWords(w.ar, 0, 0).width), x0 = right - W - 40;
      return { viewBox: [x0, 190, 882.5 + 26.5 - x0, 500], nodes: [...markNodes(), { k: "line", x1: ruleX, y1: 210, x2: ruleX, y2: 670, role: "coral", sw: 4 }, ...arWords(w.ar, right, 448).nodes] };
    }
    if (variant === "wordmark") { const r = enWords(w.en, 0, 135); return { viewBox: [-2, -2, Math.ceil(r.width) + 4, 135 + 80 + 4], nodes: r.nodes }; }
    const x = 1247, r = enWords(w.en, x, 467.5);
    return { viewBox: [190, 190, Math.ceil(x + r.width - 190 + 100), 500], nodes: [...markNodes(), { k: "line", x1: 1062, y1: 210, x2: 1062, y2: 670, role: "coral", sw: 4 }, ...r.nodes] };
  }
  const svgOf = (sc, p, tone, label, lang) => {
    const c = pal(tone, p);
    const body = sc.nodes.map((n) => n.k === "poly" ? `<polyline points="${n.points}" fill="none" stroke="${c[n.role]}" stroke-width="${n.sw}"/>`
      : n.k === "pulse" ? `<path d="${n.d}" fill="none" stroke="${c[n.role]}" stroke-width="${n.sw}" stroke-linejoin="round" stroke-linecap="round"/>`
      : n.k === "line" ? `<line x1="${n.x1}" y1="${n.y1}" x2="${n.x2}" y2="${n.y2}" stroke="${c[n.role]}" stroke-width="${n.sw}"/>`
      : `<path fill="${c[n.role]}" d="${n.d}" transform="${n.transform}"/>`).join("\n  ");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sc.viewBox.join(" ")}" role="img"${lang === "ar" ? ' lang="ar"' : ""} aria-label="${label}">\n  <title>${label}</title>\n  ${body}\n</svg>\n`;
  };
  fs.mkdirSync(out("svg"), { recursive: true });
  const written = [];
  for (const [key, p] of Object.entries(PRODUCTS)) {
    const w = { en: word(p.en, TRACK * 1.6), ar: arWord(p.ar) };
    for (const tone of ["color", "mono", "inverse"]) for (const [variant, lang] of [["lockup", "en"], ["wordmark", "en"], ["mark", "en"], ["lockup", "ar"], ["wordmark", "ar"]]) {
      const name = `${key}-${variant}${lang === "ar" ? "-ar" : ""}${tone === "color" ? "" : "-" + tone}.svg`;
      const label = variant === "mark" ? "Kiorly mark" : lang === "ar" ? p.nameAr : p.name;
      fs.writeFileSync(out("svg", name), svgOf(scene(variant, lang, w), p, tone, label, lang)); written.push(`dist/svg/${name}`);
    }
    // favicon, app icon and PWA set: the same recipe as gen-assets.cjs build() (official app icon tile, accent swapped in)
    const D = out("products", key); fs.mkdirSync(path.join(D, "pwa"), { recursive: true });
    const iconSvg = Buffer.from(fs.readFileSync(path.join(root, "kiorex-app-icon-legacy.svg"), "utf8").replace(/#0369A1/g, p.light).replace('aria-label="Kiorex app icon"', `aria-label="${p.short} app icon"`));
    const png = (svg, sz, file) => sharp(svg, { density: 384 }).resize(sz, sz).png().toFile(file);
    fs.copyFileSync(out("svg", `${key}-mark.svg`), path.join(D, "favicon.svg"));
    for (const sz of [16, 32, 48]) await png(iconSvg, sz, path.join(D, `favicon-${sz}.png`));
    await png(iconSvg, 180, path.join(D, "apple-touch-icon.png"));
    for (const sz of [192, 512]) await png(iconSvg, sz, path.join(D, "pwa", `icon-${sz}.png`));
    const pngs = await Promise.all([16, 32, 48].map((sz) => sharp(iconSvg, { density: 384 }).resize(sz, sz).png().toBuffer()));
    const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4); let off = 6 + 16 * pngs.length; const dirs = [];
    pngs.forEach((b, i) => { const d = Buffer.alloc(16); d[0] = [16, 32, 48][i]; d[1] = [16, 32, 48][i]; d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6); d.writeUInt32LE(b.length, 8); d.writeUInt32LE(off, 12); off += b.length; dirs.push(d); });
    fs.writeFileSync(path.join(D, "favicon.ico"), Buffer.concat([head, ...dirs, ...pngs]));
    fs.writeFileSync(path.join(D, "manifest.webmanifest"), JSON.stringify({ name: p.short, short_name: p.short, theme_color: "#3730A3", background_color: "#F4F6FC", display: "standalone",
      icons: [{ src: "pwa/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "pwa/icon-512.png", sizes: "512x512", type: "image/png" }] }, null, 1) + "\n");
    for (const fl of ["favicon.svg", "favicon-16.png", "favicon-32.png", "favicon-48.png", "favicon.ico", "apple-touch-icon.png", "manifest.webmanifest", "pwa/icon-192.png", "pwa/icon-512.png"]) written.push(`dist/products/${key}/${fl}`);
  }
  // checksums of every file written (vendored copies, e.g. the KVF web/brand folder, are verified against these values)
  const crypto = require("crypto");
  const sums = Object.fromEntries(written.sort().map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]));
  fs.writeFileSync(path.join(root, "kiorly-verticals-checksums.json"), JSON.stringify(sums, null, 1) + "\n");
  console.log("wrote", written.length, "files");
})().catch((e) => { console.error(e); process.exit(1); });
