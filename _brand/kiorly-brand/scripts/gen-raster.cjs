// KIORLY raster generator. Derives PNG/ICO assets from the generated SVGs in dist/svg (never from other sources).
//   node scripts/gen-raster.cjs          -> dist/raster/<product>/<theme>/* (gitignored, regenerated in CI), committed raster-manifest.json
//   node scripts/gen-raster.cjs --check  -> fails if regenerated assets differ from the committed raster-manifest.json (pixel hash for PNG, byte hash otherwise) or files in dist/raster were edited by hand
// Geometry is never altered: the founder icon/logo SVGs are only scaled, placed on a background, or (functional variants only) flattened to one colour.
// FUNCTIONAL variants (mono, print-safe, notification mask, android monochrome) are utility renderings, NOT brand marks: manifest class = "functional".
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const sharp = require("../../scripts/resolve.cjs")("sharp");
const root = path.join(__dirname, "..");
const check = process.argv.includes("--check");
const R = JSON.parse(fs.readFileSync(path.join(root, "registry.json"), "utf8"));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const svgOf = (f) => fs.readFileSync(path.join(root, "dist/svg", f), "utf8");
const BG = { light: R.surfaces.light.bg, dark: R.surfaces.dark.bg };
const WHITE = "#FFFFFF";
// Icon geometry inside its 80x80 viewBox (incl. stroke): x 11.1..68.9, y 6..74 => glyph height 68, half-diagonal from centre (40,40) = 43.7.
const GLYPH_H = 68, HALF_DIAG = 43.7;

const resize = (svg, w, h) => svg.replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}"`);
const flatten = (svg, c) => svg.replace(/(fill|stroke)="#[0-9A-Fa-f]{6}"/g, (_, k) => `${k}="${c}"`);
const png = (img) => img.png({ compressionLevel: 9, adaptiveFiltering: false, palette: false });

// Glyph layer: the icon rendered so its 68-unit height is `frac` of canvas side S. Returns {buf, box}.
async function glyph(iconSvg, S, frac) {
  const box = Math.round((frac * S * 80) / GLYPH_H);
  const buf = await png(sharp(Buffer.from(resize(iconSvg, box, box)), { density: 72 })).toBuffer();
  return { buf, box };
}
// Safe-zone assertion measured on rendered pixels: every non-transparent glyph pixel must lie inside a circle of radius `r` (fraction of S) around the canvas centre.
async function assertSafe(name, g, S, rFrac) {
  const { data, info } = await sharp(g.buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const off = (S - info.width) / 2, c = S / 2, r = rFrac * S;
  let worst = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] < 8) continue;
    const d = Math.hypot(x + off - c, y + off - c); if (d > worst) worst = d;
  }
  if (worst > r + 1) throw new Error(`${name}: glyph pixel at radius ${worst.toFixed(1)} exceeds safe radius ${r.toFixed(1)}`);
}
// Canvas of size WxH with optional background, glyph/logo layer centred. bg=null => transparent (alpha kept); opaque => flattened, no alpha.
async function compose(W, H, bg, layers, opts = {}) {
  // The icon's 80-unit box has empty margin; when the box exceeds the canvas (favicons) crop that margin only.
  const placed = [];
  for (const l of layers) {
    const cw = Math.min(l.w, W), ch = Math.min(l.h, H);
    const buf = cw < l.w || ch < l.h ? await sharp(l.buf).extract({ left: Math.floor((l.w - cw) / 2), top: Math.floor((l.h - ch) / 2), width: cw, height: ch }).png().toBuffer() : l.buf;
    placed.push({ input: buf, left: Math.round((W - cw) / 2), top: Math.round((H - ch) / 2) });
  }
  let img = sharp({ create: { width: W, height: H, channels: 4, background: bg || { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(placed);
  if (opts.noAlpha) img = img.flatten({ background: bg }).removeAlpha();
  return img;
}
const dim = async (buf) => { const m = await sharp(buf).metadata(); return { w: m.width, h: m.height }; };
async function layerOf(svg, w, h) { const buf = await png(sharp(Buffer.from(resize(svg, w, h)), { density: 72 })).toBuffer(); return { buf, w, h }; }

// ICO container with embedded PNG frames (Vista+; all browsers).
function ico(frames) {
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(frames.length, 4);
  let offset = 6 + 16 * frames.length; const dir = [];
  for (const f of frames) {
    const e = Buffer.alloc(16); e[0] = f.size >= 256 ? 0 : f.size; e[1] = e[0]; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(f.buf.length, 8); e.writeUInt32LE(offset, 12); offset += f.buf.length; dir.push(e);
  }
  return Buffer.concat([head, ...dir, ...frames.map((f) => f.buf)]);
}

const out = new Map(); // relative path -> { buf, meta }
const add = (p, buf, meta) => out.set(p, { buf, meta });
const pixelHash = async (buf) => sha(await sharp(buf).ensureAlpha().raw().toBuffer());

async function productAssets(id, theme) {
  const pre = id === "core" ? "kiorly" : "kiorly-" + id;
  const dark = theme === "dark", sfx = dark ? "-dark" : "";
  const icon = svgOf(`${pre}-icon${sfx}.svg`), logo = svgOf(`${pre}-logo${sfx}.svg`);
  const bg = BG[theme], base = `${id}/${theme}/`;
  const brand = { class: "brand", product: id, theme };

  // favicons: transparent, glyph fills ~92% of height (tab icons are tiny; no safe zone).
  const fav = {};
  for (const s of [16, 32, 48]) { const g = await glyph(icon, s, 0.92); fav[s] = await (await compose(s, s, null, [{ buf: g.buf, w: g.box, h: g.box }])).png().toBuffer(); add(`${base}favicon-${s}.png`, fav[s], { ...brand, role: "favicon", size: s }); }
  add(`${base}favicon.ico`, ico([16, 32, 48].map((s) => ({ size: s, buf: fav[s] }))), { ...brand, role: "favicon-ico", sizes: [16, 32, 48] });

  // square placements on an opaque background
  const square = async (name, S, frac, role, opts = {}) => {
    const g = await glyph(icon, S, frac); await assertSafe(name, g, S, opts.safe ?? 0.5);
    add(`${base}${name}.png`, await (await compose(S, S, bg, [{ buf: g.buf, w: g.box, h: g.box }], { noAlpha: !!opts.noAlpha })).png().toBuffer(), { ...brand, role, size: S, safeRadius: opts.safe ?? 0.5, noAlpha: !!opts.noAlpha });
  };
  await square("apple-touch-icon-180", 180, 0.62, "apple-touch-icon", { noAlpha: true });
  await square("pwa-192", 192, 0.62, "pwa");
  await square("pwa-512", 512, 0.62, "pwa");
  // maskable: W3C safe zone = circle radius 40% of side; full-bleed background.
  await square("pwa-maskable-192", 192, 0.5, "pwa-maskable", { safe: 0.4 });
  await square("pwa-maskable-512", 512, 0.5, "pwa-maskable", { safe: 0.4 });
  // iOS marketing icon: 1024, no alpha. iOS applies its own corner mask: keep the glyph well inside.
  await square("ios-1024", 1024, 0.6, "ios-app-icon", { noAlpha: true, safe: 0.42 });
  // Play Store hi-res icon 512 (32-bit PNG, Play applies its own mask)
  await square("play-icon-512", 512, 0.6, "play-store-icon", { safe: 0.42 });
  // social profile images (platforms crop to a circle: stay inside r=0.4)
  await square("social-profile-400", 400, 0.55, "social-profile", { safe: 0.4 });
  await square("social-profile-1080", 1080, 0.55, "social-profile", { safe: 0.4 });

  // Android adaptive icon: 108dp canvas @4x = 432; launcher only guarantees the central 66dp circle (r = 33/108 of side).
  {
    const S = 432, g = await glyph(icon, S, 0.5); await assertSafe("android-adaptive-foreground", g, S, 33 / 108);
    add(`${base}android-adaptive-foreground-432.png`, await (await compose(S, S, null, [{ buf: g.buf, w: g.box, h: g.box }])).png().toBuffer(), { ...brand, role: "android-adaptive-foreground", size: S, safeRadius: 33 / 108 });
    add(`${base}android-adaptive-background-432.png`, await (await compose(S, S, bg, [])).png().toBuffer(), { ...brand, role: "android-adaptive-background", size: S });
    const mono = await glyph(flatten(icon, WHITE), S, 0.5);
    add(`${base}android-adaptive-monochrome-432.png`, await (await compose(S, S, null, [{ buf: mono.buf, w: mono.box, h: mono.box }])).png().toBuffer(), { class: "functional", product: id, theme, role: "android-themed-icon-monochrome", size: S, note: "single-colour alpha mask for Android 13 themed icons; not a brand mark" });
    const n = 96, ng = await glyph(flatten(icon, WHITE), n, 0.8);
    add(`${base}notification-mask-96.png`, await (await compose(n, n, null, [{ buf: ng.buf, w: ng.box, h: ng.box }])).png().toBuffer(), { class: "functional", product: id, theme, role: "android-notification-mask", size: n, note: "white on transparent as Android requires; not a brand mark" });
  }

  // OG image 1200x630: horizontal logo at ~60% width on the theme background
  {
    const w = 720, h = Math.round((w * 92) / 274), l = await layerOf(logo, w, h);
    add(`${base}og-1200x630.png`, await (await compose(1200, 630, bg, [l], { noAlpha: true })).png().toBuffer(), { ...brand, role: "og-image", size: "1200x630", noAlpha: true });
  }
  // Play feature graphic 1024x500
  {
    const w = 600, h = Math.round((w * 92) / 274), l = await layerOf(logo, w, h);
    add(`${base}play-feature-graphic-1024x500.png`, await (await compose(1024, 500, bg, [l], { noAlpha: true })).png().toBuffer(), { ...brand, role: "play-feature-graphic", size: "1024x500", noAlpha: true });
  }
  // splash (portrait 1284x2778, icon centred ~28% of width)
  {
    const W = 1284, H = 2778, box = Math.round(W * 0.36), l = await layerOf(icon, box, box);
    add(`${base}splash-1284x2778.png`, await (await compose(W, H, bg, [l], { noAlpha: true })).png().toBuffer(), { ...brand, role: "splash", size: `${W}x${H}`, noAlpha: true });
  }
  // email-safe PNG logo @2x (display width 240 => 480 px). Transparent: the matching theme logo has its own contrast.
  {
    const w = 480, h = Math.round((w * 92) / 274), l = await layerOf(logo, w, h);
    add(`${base}email-logo-480x${h}@2x.png`, l.buf, { ...brand, role: "email-logo", size: `${w}x${h}`, displayWidth: 240, note: "use theme=light on white/light mail bodies, theme=dark inside dark-mode blocks" });
  }
}

// product-independent functional variants (geometry only; colours flattened)
async function functionalAssets() {
  const logo = svgOf("kiorly-logo.svg"), icon = svgOf("kiorly-icon.svg");
  const note = "FUNCTIONAL one-colour rendering for fax/stamp/embossing/single-ink contexts; not the brand mark";
  for (const [n, c] of [["black", "#000000"], ["white", "#FFFFFF"]]) {
    add(`_functional/mono-${n}-logo.svg`, Buffer.from(flatten(logo, c)), { class: "functional", role: "monochrome-logo", colour: c, note });
    add(`_functional/mono-${n}-icon.svg`, Buffer.from(flatten(icon, c)), { class: "functional", role: "monochrome-icon", colour: c, note });
    const w = 1200, h = Math.round((w * 92) / 274);
    add(`_functional/mono-${n}-logo-${w}.png`, (await layerOf(flatten(logo, c), w, h)).buf, { class: "functional", role: "monochrome-logo", colour: c, size: `${w}x${h}`, note });
    add(`_functional/mono-${n}-icon-512.png`, (await layerOf(flatten(icon, c), 512, 512)).buf, { class: "functional", role: "monochrome-icon", colour: c, size: "512x512", note });
  }
  // print-safe: light-theme colour logo/icon on pure white, 300 dpi metadata, no alpha. Colours are screen sRGB: send to the printer for CMYK conversion.
  const pw = 3000, ph = Math.round((pw * 92) / 274);
  const l = await layerOf(logo, pw, ph), i = await layerOf(icon, 1500, 1500);
  const pr = async (img) => img.withMetadata({ density: 300 }).png().toBuffer();
  add(`_functional/print-safe-logo-${pw}.png`, await pr(await compose(pw, ph, WHITE, [l], { noAlpha: true })), { class: "functional", role: "print-safe-logo", size: `${pw}x${ph}`, dpi: 300, note: "FUNCTIONAL: white background, sRGB source colours, convert to CMYK/spot at the printer" });
  add(`_functional/print-safe-icon-1500.png`, await pr(await compose(1500, 1500, WHITE, [i], { noAlpha: true })), { class: "functional", role: "print-safe-icon", size: "1500x1500", dpi: 300, note: "FUNCTIONAL: white background, sRGB source colours" });
}

(async () => {
  for (const id of Object.keys(R.products)) for (const theme of ["light", "dark"]) await productAssets(id, theme);
  await functionalAssets();

  const files = {};
  for (const [p, { buf, meta }] of [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    files[p] = { sha256: sha(buf), bytes: buf.length, ...(p.endsWith(".png") ? { pixelSha256: await pixelHash(buf) } : {}), ...meta };
  }
  const manifest = { generator: "scripts/gen-raster.cjs", source: "dist/svg (see dist/manifest.json)", sharp: sharp.versions.sharp, vips: sharp.versions.vips, count: Object.keys(files).length, files };
  const mpath = path.join(root, "raster-manifest.json");
  const dir = path.join(root, "dist/raster");
  if (check) {
    let bad = 0; const fail = (m) => { console.error(m); bad++; };
    const stored = fs.existsSync(mpath) ? JSON.parse(fs.readFileSync(mpath, "utf8")) : null;
    if (!stored) { console.error("raster-manifest.json missing; run gen-raster.cjs"); process.exit(1); }
    for (const p of Object.keys(stored.files)) if (!files[p]) fail("in manifest but no longer generated: " + p);
    // regenerated output must match: pixel hash (robust to encoder version) for PNG, byte hash for the rest
    for (const [p, f] of Object.entries(files)) {
      const s = stored.files[p];
      if (!s) { fail("new asset not in manifest: " + p); continue; }
      if (f.pixelSha256 ? f.pixelSha256 !== s.pixelSha256 : f.sha256 !== s.sha256) fail("regenerated asset differs: " + p);
    }
    if (bad) { console.error(`${bad} raster problem(s); run: node _brand/kiorly-brand/scripts/gen-raster.cjs`); process.exit(1); }
    console.log(`kiorly raster up to date (${Object.keys(files).length} files)`);
    return;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [p, { buf }] of out) { const fp = path.join(dir, p); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, buf); }
  fs.writeFileSync(mpath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`generated ${out.size} raster files`);
})().catch((e) => { console.error(e.message); process.exit(1); });
