// S17 document engine: real server-made PDFs (invoices, reports, letters, labels) with Arabic shaping, right-to-left layout and a QR verification seal.
// The font is INJECTED as TrueType bytes (a licensed Arabic font is a stated dependency); the engine embeds a subset of only the glyphs used, renumbered,
// with a ToUnicode map so text can be searched and copied. Text whose glyphs the font lacks is refused (never drawn as empty boxes).
// Seal hook, two steps: documentHash(spec) -> the product's seal service issues a verification code and URL -> renderPdf(spec, font, { seal }).
// Deterministic: the same spec, font and createdAt give the same bytes. Source design: Radiology `sealed-document.ts` (HTML print), which this replaces.
import { createHash } from "node:crypto";
import { toVisual } from "./arabic-text.ts";
import { encodeQr } from "./qr-code.ts";

export class DocumentError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "DocumentError"; this.code = code; }
}
const die = (code: string, m: string): never => { throw new DocumentError(code, m); };

// ───────────────────────────── TrueType reading ─────────────────────────────
export interface Font { bytes: Buffer; tables: Map<string, { offset: number; length: number }>; unitsPerEm: number; ascender: number; descender: number; bbox: [number, number, number, number]; numGlyphs: number; longLoca: boolean; advances: number[]; cmap: Map<number, number>; name: string }
export function parseTrueType(bytes: Buffer, name = "KiorexDocFont"): Font {
  if (bytes.length < 12) die("FONT_INVALID", "not a font file");
  const tag = bytes.toString("latin1", 0, 4); if (tag === "OTTO") die("FONT_UNSUPPORTED", "CFF-based OpenType fonts are not supported; use a TrueType-outline font");
  if (bytes.readUInt32BE(0) !== 0x00010000 && tag !== "true") die("FONT_INVALID", "not a TrueType font (a .ttc collection must be split first)");
  const n = bytes.readUInt16BE(4); const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < n; i++) { const o = 12 + i * 16; tables.set(bytes.toString("latin1", o, o + 4), { offset: bytes.readUInt32BE(o + 8), length: bytes.readUInt32BE(o + 12) }); }
  const t = (k: string) => tables.get(k) ?? die("FONT_INVALID", `font has no ${k} table`);
  const head = t("head").offset; const hhea = t("hhea").offset; const maxp = t("maxp").offset; const hmtx = t("hmtx").offset; t("loca"); t("glyf");
  const numGlyphs = bytes.readUInt16BE(maxp + 4); const nh = bytes.readUInt16BE(hhea + 34);
  const advances: number[] = []; for (let g = 0; g < numGlyphs; g++) advances.push(bytes.readUInt16BE(hmtx + 4 * Math.min(g, nh - 1)));
  return { bytes, tables, unitsPerEm: bytes.readUInt16BE(head + 18), ascender: bytes.readInt16BE(hhea + 4), descender: bytes.readInt16BE(hhea + 6),
    bbox: [bytes.readInt16BE(head + 36), bytes.readInt16BE(head + 38), bytes.readInt16BE(head + 40), bytes.readInt16BE(head + 42)], numGlyphs, longLoca: bytes.readInt16BE(head + 50) === 1, advances, cmap: tables.has("cmap") ? readCmap(bytes, tables.get("cmap")!.offset) : new Map<number, number>(), name: name.replace(/[^A-Za-z0-9-]/g, "") || "KiorexDocFont" };
}
/** Unicode -> glyph id from the best cmap subtable: (3,10) format 12, else (3,1)/(0,x) format 4. */
export function readCmap(b: Buffer, at: number): Map<number, number> {
  const n = b.readUInt16BE(at + 2); const subs: Array<{ p: number; e: number; off: number }> = [];
  for (let i = 0; i < n; i++) subs.push({ p: b.readUInt16BE(at + 4 + i * 8), e: b.readUInt16BE(at + 6 + i * 8), off: at + b.readUInt32BE(at + 8 + i * 8) });
  const rank = (s: { p: number; e: number; off: number }) => { const f = b.readUInt16BE(s.off); return f === 12 && (s.p === 3 || s.p === 0) ? 3 : f === 4 && ((s.p === 3 && s.e === 1) || s.p === 0) ? 2 : 0; };
  const best = subs.filter((s) => rank(s) > 0).sort((x, y) => rank(y) - rank(x))[0] ?? die("FONT_INVALID", "no Unicode cmap");
  const m = new Map<number, number>(); const o = best.off;
  if (b.readUInt16BE(o) === 12) { const groups = b.readUInt32BE(o + 12); for (let g = 0; g < groups; g++) { const p = o + 16 + g * 12; const s = b.readUInt32BE(p); const e = b.readUInt32BE(p + 4); const gid = b.readUInt32BE(p + 8); for (let c = s; c <= e && c - s < 0x20000; c++) m.set(c, gid + (c - s)); } return m; }
  const seg2 = b.readUInt16BE(o + 6); const endP = o + 14; const startP = endP + seg2 + 2; const deltaP = startP + seg2; const rangeP = deltaP + seg2;
  for (let i = 0; i < seg2 / 2; i++) {
    const end = b.readUInt16BE(endP + 2 * i); const start = b.readUInt16BE(startP + 2 * i); const delta = b.readInt16BE(deltaP + 2 * i); const ro = b.readUInt16BE(rangeP + 2 * i);
    for (let c = start; c <= end && c !== 0xffff; c++) { let g: number; if (ro === 0) g = (c + delta) & 0xffff; else { const a = rangeP + 2 * i + ro + 2 * (c - start); g = a + 1 < b.length ? b.readUInt16BE(a) : 0; if (g) g = (g + delta) & 0xffff; } if (g) m.set(c, g); }
  }
  return m;
}
const glyphRange = (f: Font, g: number): [number, number] => { const loca = f.tables.get("loca")!.offset; const glyf = f.tables.get("glyf")!.offset; return f.longLoca ? [glyf + f.bytes.readUInt32BE(loca + 4 * g), glyf + f.bytes.readUInt32BE(loca + 4 * g + 4)] : [glyf + 2 * f.bytes.readUInt16BE(loca + 2 * g), glyf + 2 * f.bytes.readUInt16BE(loca + 2 * g + 2)]; };
/** Component glyph ids of a composite glyph, with the byte offsets of their indices (for renumbering). */
function components(f: Font, g: number): Array<{ gid: number; at: number }> {
  const [s, e] = glyphRange(f, g); if (e - s < 10 || f.bytes.readInt16BE(s) >= 0) return [];
  const out: Array<{ gid: number; at: number }> = []; let p = s + 10; let flags: number;
  do { flags = f.bytes.readUInt16BE(p); out.push({ gid: f.bytes.readUInt16BE(p + 2), at: p + 2 - s }); p += 4 + (flags & 0x0001 ? 4 : 2) + (flags & 0x0008 ? 2 : flags & 0x0040 ? 4 : flags & 0x0080 ? 8 : 0); } while (flags & 0x0020 && p < e);
  return out;
}
const pad4 = (b: Buffer) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
const checksum = (b: Buffer) => { const p = pad4(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
/** A TrueType subset holding glyph 0 plus `used` (and composite components), renumbered densely. Returns the font bytes and old -> new glyph ids. */
export function subsetFont(f: Font, used: Iterable<number>): { bytes: Buffer; map: Map<number, number>; advances: number[] } {
  const keep = new Set<number>([0]); const stack = [...used];
  while (stack.length) { const g = stack.pop()!; if (keep.has(g) || g >= f.numGlyphs) continue; keep.add(g); for (const c of components(f, g)) stack.push(c.gid); }
  for (const g of [...keep]) for (const c of components(f, g)) keep.add(c.gid);
  const order = [...keep].sort((a, b) => a - b); const map = new Map(order.map((g, i) => [g, i]));
  const glyphs: Buffer[] = []; const loca: number[] = [0];
  for (const g of order) { const [s, e] = glyphRange(f, g); const d = Buffer.from(f.bytes.subarray(s, e)); for (const c of components(f, g)) d.writeUInt16BE(map.get(c.gid)!, c.at); const p = pad4(d); glyphs.push(p); loca.push(loca.at(-1)! + p.length); }
  const tbl = (k: string) => { const x = f.tables.get(k); return x ? Buffer.from(f.bytes.subarray(x.offset, x.offset + x.length)) : null; };
  const head = tbl("head")!; head.writeUInt32BE(0, 8); head.writeInt16BE(1, 50);
  const hhea = tbl("hhea")!; hhea.writeUInt16BE(order.length, 34);
  const maxp = tbl("maxp")!; maxp.writeUInt16BE(order.length, 4);
  const hmtxOld = f.tables.get("hmtx")!.offset; const nhOld = f.bytes.readUInt16BE(f.tables.get("hhea")!.offset + 34);
  const hmtx = Buffer.alloc(order.length * 4); const advances: number[] = [];
  order.forEach((g, i) => { const adv = f.advances[g]!; const lsb = g < nhOld ? f.bytes.readInt16BE(hmtxOld + 4 * g + 2) : f.bytes.readInt16BE(hmtxOld + 4 * nhOld + 2 * (g - nhOld)); hmtx.writeUInt16BE(adv, 4 * i); hmtx.writeInt16BE(lsb, 4 * i + 2); advances.push(adv); });
  const locaB = Buffer.alloc(loca.length * 4); loca.forEach((v, i) => locaB.writeUInt32BE(v, 4 * i));
  const out: Array<[string, Buffer]> = [["glyf", Buffer.concat(glyphs)], ["head", head], ["hhea", hhea], ["hmtx", hmtx], ["loca", locaB], ["maxp", maxp]];
  for (const k of ["cvt ", "fpgm", "prep"]) { const b = tbl(k); if (b) out.push([k, b]); }
  out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const n = out.length; const es = Math.floor(Math.log2(n)); const sr = 16 * 2 ** es;
  const dir = Buffer.alloc(12 + 16 * n); dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(n, 4); dir.writeUInt16BE(sr, 6); dir.writeUInt16BE(es, 8); dir.writeUInt16BE(n * 16 - sr, 10);
  let off = dir.length; const bodies: Buffer[] = [];
  out.forEach(([k, b], i) => { const o = 12 + 16 * i; dir.write(k, o, "latin1"); dir.writeUInt32BE(checksum(b), o + 4); dir.writeUInt32BE(off, o + 8); dir.writeUInt32BE(b.length, o + 12); const p = pad4(b); bodies.push(p); off += p.length; });
  const font = Buffer.concat([dir, ...bodies]);
  const headAt = dir.readUInt32BE(12 + 16 * out.findIndex((x) => x[0] === "head") + 8); font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, headAt + 8);
  return { bytes: font, map, advances };
}

// ───────────────────────────── document model ─────────────────────────────
export type Block =
  | { kind: "title" | "heading"; text: string }
  | { kind: "paragraph"; text: string; size?: number }
  | { kind: "fields"; rows: Array<[string, string]> }
  | { kind: "table"; columns: string[]; rows: string[][]; widths?: number[]; align?: Array<"start" | "end"> }
  | { kind: "rule" } | { kind: "spacer"; height: number };
export interface DocumentSpec { direction: "rtl" | "ltr"; title: string; blocks: Block[]; createdAt: string; footerText?: string; pageSize?: "A4" | "A5" }
export interface Seal { verificationCode: string; verifyUrl: string; labels?: { code: string; verify: string; seal: string } }
const SEAL_LABELS = { rtl: { code: "رمز التحقق", verify: "تحقق من المستند", seal: "الختم" }, ltr: { code: "Verification code", verify: "Verify this document", seal: "Seal" } };

/** SHA-256 over the canonical content (title, direction and blocks; not the creation time). The seal service signs/records this hash. */
export function documentHash(spec: DocumentSpec): string {
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
  return createHash("sha256").update(JSON.stringify(canon({ title: spec.title, direction: spec.direction, blocks: spec.blocks }))).digest("hex");
}

export interface DrawText { x: number; y: number; size: number; gids: number[]; width: number; color?: [number, number, number] }
export interface PageOps { texts: DrawText[]; lines: Array<[number, number, number, number]>; rects: Array<[number, number, number, number]> }
const SIZES = { A4: [595.28, 841.89], A5: [419.53, 595.28] } as const;
const INK: [number, number, number] = [0.106, 0.122, 0.231]; const INDIGO: [number, number, number] = [0.216, 0.188, 0.639]; const MUTED: [number, number, number] = [0.35, 0.37, 0.45];

/** Render the document. Throws FONT_MISSING_GLYPHS when the font cannot draw a character (names the code points). */
export function renderPdf(spec: DocumentSpec, font: Font, opts: { seal?: Seal; documentId?: string } = {}): Buffer {
  const l = layoutDocument(spec, font, opts);
  return writePdf(spec, font, l.pages, l.used, l.toUnicode, l.width, l.height, opts.documentId);
}
export interface Layout { pages: PageOps[]; width: number; height: number; used: Set<number>; toUnicode: Map<number, number>; qrBox?: { x: number; y: number; w: number; h: number } }
/** Page layout without writing bytes: every text run with its position and width, lines, QR modules (used by renderPdf, and by tests to check overlaps). */
export function layoutDocument(spec: DocumentSpec, font: Font, opts: { seal?: Seal } = {}): Layout {
  const [W, H] = SIZES[spec.pageSize ?? "A4"]; const M = 48; const left = M; const right = W - M; const width = right - left; const rtl = spec.direction === "rtl";
  const used = new Set<number>(); const missing = new Set<number>(); const toUnicode = new Map<number, number>();
  const glyphs = (visual: string) => [...visual].map((ch) => { const cp = ch.codePointAt(0)!; const g = font.cmap.get(cp) ?? (cp === 0xa0 ? font.cmap.get(0x20) : undefined); if (!g) { if (cp !== 0x200f && cp !== 0x200e) missing.add(cp); return 0; } used.add(g); if (!toUnicode.has(g)) toUnicode.set(g, cp); return g; });
  const widthOf = (gids: number[], size: number) => gids.reduce((s, g) => s + font.advances[g]!, 0) * size / font.unitsPerEm;
  /** Every line takes the document's direction (like HTML dir="rtl"), so a cell that starts with a Latin code still aligns with the page. */
  const lineDir = (_s: string): "ltr" | "rtl" => spec.direction;
  const wrap = (text: string, size: number, max: number): string[] => {
    const out: string[] = [];
    for (const hard of text.split("\n")) {
      const words = hard.split(/ +/).filter((x) => x.length); let cur = "";
      for (const w of words) {
        const cand = cur ? `${cur} ${w}` : w;
        if (widthOf(glyphs(toVisual(cand, lineDir(cand))), size) <= max) { cur = cand; continue; }
        if (cur) out.push(cur); cur = "";
        if (widthOf(glyphs(toVisual(w, lineDir(w))), size) <= max) { cur = w; continue; }
        let piece = ""; for (const ch of w) { if (widthOf(glyphs(toVisual(piece + ch, lineDir(w))), size) > max && piece) { out.push(piece); piece = ""; } piece += ch; } cur = piece;
      }
      out.push(cur);
    }
    return out;
  };
  const pages: PageOps[] = []; let page: PageOps = { texts: [], lines: [], rects: [] }; pages.push(page);
  // Seal footer, measured before the body so the reserved space fits it: QR on one side, text wrapped in the column beside it (never over the QR).
  const Q = 80; const sealX0 = rtl ? left + Q + 12 : left; const sealX1 = rtl ? right : right - Q - 12;
  const sealL = opts.seal ? (opts.seal.labels ?? SEAL_LABELS[spec.direction]) : undefined;
  const sealLines: Array<[string, number, [number, number, number]]> = opts.seal && sealL ? [
    ...wrap(`${sealL.verify}: ${opts.seal.verifyUrl}`, 9, sealX1 - sealX0).map((t): [string, number, [number, number, number]] => [t, 9, INDIGO]),
    ...wrap(`${sealL.code}: ${opts.seal.verificationCode}`, 10, sealX1 - sealX0).map((t): [string, number, [number, number, number]] => [t, 10, INK]),
    ...wrap(`${sealL.seal}: ${documentHash(spec)}`, 7, sealX1 - sealX0).map((t): [string, number, [number, number, number]] => [t, 7, MUTED]),
  ] : [];
  const sealH = Math.max(Q, sealLines.reduce((a, [, sz]) => a + sz * 1.5, 0));
  const bottom = M + (opts.seal ? sealH + 38 : 28); let y = H - M;
  const newPage = () => { page = { texts: [], lines: [], rects: [] }; pages.push(page); y = H - M; };
  const need = (h: number) => { if (y - h < bottom) newPage(); };
  /** Draw one line inside [x0, x1]; `align` start follows the line's paragraph direction. */
  const put = (s: string, size: number, x0: number, x1: number, color: [number, number, number] = INK, align: "start" | "end" = "start") => {
    const d = lineDir(s); const g = glyphs(toVisual(s, d)); const w = widthOf(g, size); const startRight = (d === "rtl") !== (align === "end");
    page.texts.push({ x: startRight ? x1 - w : x0, y, size, gids: g, width: w, color });
  };
  const para = (text: string, size: number, color: [number, number, number] = INK) => { for (const l of wrap(text, size, width)) { need(size * 1.5); y -= size * 1.5; put(l, size, left, right, color); } };
  const colsX = (fr: number[]) => { const tot = fr.reduce((a, b) => a + b, 0); const xs: Array<[number, number]> = []; let acc = 0; for (const f of fr) { const a = left + (acc / tot) * width; acc += f; const b = left + (acc / tot) * width; xs.push(rtl ? [right - (b - left), right - (a - left)] : [a, b]); } return xs; };
  for (const b of spec.blocks) {
    if (b.kind === "title") { para(b.text, 18, INDIGO); need(10); y -= 6; page.lines.push([left, y, right, y]); y -= 6; }
    else if (b.kind === "heading") { need(30); y -= 8; para(b.text, 13, INDIGO); }
    else if (b.kind === "paragraph") { para(b.text, b.size ?? 10.5); y -= 4; }
    else if (b.kind === "rule") { need(12); y -= 6; page.lines.push([left, y, right, y]); y -= 6; }
    else if (b.kind === "spacer") { y -= b.height; if (y < bottom) newPage(); }
    else if (b.kind === "fields") {
      const [lx, vx] = colsX([35, 65]);
      for (const [label, value] of b.rows) { const ll = wrap(label, 10, lx![1] - lx![0] - 6); const vl = wrap(value, 10.5, vx![1] - vx![0]); const n = Math.max(ll.length, vl.length); need(n * 15);
        const top = y; ll.forEach((l, i) => { y = top - (i + 1) * 15; put(l, 10, lx![0], lx![1] - 6, MUTED); }); vl.forEach((l, i) => { y = top - (i + 1) * 15; put(l, 10.5, vx![0], vx![1]); }); y = top - n * 15; }
      y -= 4;
    } else if (b.kind === "table") {
      const xs = colsX(b.widths ?? b.columns.map(() => 1)); const size = 9.5; const lh = 13.5;
      const row = (cells: string[], color: [number, number, number]) => { const ws = cells.map((c, i) => wrap(c, size, xs[i]![1] - xs[i]![0] - 8)); const n = Math.max(1, ...ws.map((w) => w.length)); need(n * lh + 6); const top = y;
        ws.forEach((lines, i) => lines.forEach((l, k) => { y = top - (k + 1) * lh; put(l, size, xs[i]![0] + 4, xs[i]![1] - 4, color, b.align?.[i] ?? "start"); })); y = top - n * lh - 4; page.lines.push([left, y + 1, right, y + 1]); };
      row(b.columns, INDIGO); for (const r of b.rows) { if (r.length !== b.columns.length) die("DOC_BAD_TABLE", "every row has one cell per column"); row(r, INK); }
      y -= 6;
    }
  }
  if (missing.size) die("FONT_MISSING_GLYPHS", `the font cannot draw: ${[...missing].map((c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`).join(", ")}`);
  // footers: page numbers on every page, the seal on the last
  const total = pages.length;
  pages.forEach((p, i) => { page = p; y = M - 10; put(`${spec.footerText ? `${spec.footerText}  ·  ` : ""}${i + 1} / ${total}`, 8, left, right, MUTED, "end"); });
  let qrBox: Layout["qrBox"];
  if (opts.seal) {
    page = pages[total - 1]!; const s = opts.seal; const qr = encodeQr(s.verifyUrl); const q = Q; const mod = q / (qr.size + 8);
    const blockTop = M + 4 + sealH;
    const qx = rtl ? left : right - q; const qy = blockTop - q; qrBox = { x: qx, y: qy, w: q, h: q }; // module rectangles overlap slightly so no hairline seams appear between them
    for (let r = 0; r < qr.size; r++) { let c = 0; while (c < qr.size) { if (!qr.modules[r]![c]) { c++; continue; } let e = c; while (e < qr.size && qr.modules[r]![e]) e++; page.rects.push([qx + (c + 4) * mod, qy + q - (r + 5) * mod - 0.03, (e - c) * mod + 0.03, mod + 0.06]); c = e; } }
    page.lines.push([left, blockTop + 8, right, blockTop + 8]);
    y = blockTop; for (const [t, sz, color] of sealLines) { y -= sz * 1.5; put(t, sz, sealX0, sealX1, color); }
    if (missing.size) die("FONT_MISSING_GLYPHS", `the font cannot draw: ${[...missing].map((c) => `U+${c.toString(16).toUpperCase()}`).join(", ")}`);
  }
  return { pages, width: W, height: H, used, toUnicode, ...(qrBox ? { qrBox } : {}) };
}

const pdfHexText = (s: string) => `<FEFF${[...Buffer.from(s, "utf16le")].reduce((a, _b, i, arr) => (i % 2 ? a : a + arr[i + 1]!.toString(16).padStart(2, "0") + arr[i]!.toString(16).padStart(2, "0")), "").toUpperCase()}>`;
const num = (n: number) => (Math.round(n * 100) / 100).toString();
function writePdf(spec: DocumentSpec, font: Font, pages: PageOps[], used: Set<number>, toUni: Map<number, number>, W: number, H: number, documentId?: string): Buffer {
  const sub = subsetFont(font, used); const k = 1000 / font.unitsPerEm;
  const tagSeed = createHash("sha256").update(sub.bytes).digest(); const tag = [...tagSeed.subarray(0, 6)].map((b) => String.fromCharCode(65 + (b % 26))).join("");
  const base = `${tag}+${font.name}`;
  const objs: Array<string | Buffer> = []; const add = (o: string | Buffer) => { objs.push(o); return objs.length; };
  const stream = (dict: string, data: Buffer) => Buffer.concat([Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]);
  const fontFile = add(stream(`/Length1 ${sub.bytes.length}`, sub.bytes));
  const newIds = [...sub.map.entries()].sort((a, b) => a[1] - b[1]);
  const fd = add(`<< /Type /FontDescriptor /FontName /${base} /Flags 4 /FontBBox [${font.bbox.map((v) => Math.round(v * k)).join(" ")}] /ItalicAngle 0 /Ascent ${Math.round(font.ascender * k)} /Descent ${Math.round(font.descender * k)} /CapHeight ${Math.round(font.ascender * k * 0.7)} /StemV 80 /FontFile2 ${fontFile} 0 R >>`);
  const wArr = newIds.map(([, n]) => `${n} [${Math.round(sub.advances[n]! * k)}]`).join(" ");
  const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${fd} 0 R /DW 1000 /W [${wArr}] /CIDToGIDMap /Identity >>`);
  const bf = newIds.filter(([o]) => toUni.has(o)).map(([o, n]) => { const cp = toUni.get(o)!; const u = Buffer.from(String.fromCodePoint(cp), "utf16le"); let hex = ""; for (let i = 0; i < u.length; i += 2) hex += u[i + 1]!.toString(16).padStart(2, "0") + u[i]!.toString(16).padStart(2, "0"); return `<${n.toString(16).padStart(4, "0").toUpperCase()}> <${hex.toUpperCase()}>`; });
  const chunks: string[] = []; for (let i = 0; i < bf.length; i += 100) chunks.push(`${bf.slice(i, i + 100).length} beginbfchar\n${bf.slice(i, i + 100).join("\n")}\nendbfchar`);
  const cmapTxt = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
  const tu = add(stream("", Buffer.from(cmapTxt, "latin1")));
  const f1 = add(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
  const pagesId = objs.length + 1 + pages.length * 2; const pageIds: number[] = [];
  for (const p of pages) {
    let c = "q 0.75 w 0.84 0.85 0.91 RG\n"; for (const [x1, y1, x2, y2] of p.lines) c += `${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S\n`;
    if (p.rects.length) { c += "0 0 0 rg\n"; for (const [x, y, w, h] of p.rects) c += `${num(x)} ${num(y)} ${num(w)} ${num(h)} re\n`; c += "f\n"; }
    for (const t of p.texts) { if (!t.gids.length) continue; const [r, g, b] = t.color ?? INK; c += `BT ${r} ${g} ${b} rg /F1 ${num(t.size)} Tf ${num(t.x)} ${num(t.y)} Td <${t.gids.map((x) => sub.map.get(x)!.toString(16).padStart(4, "0")).join("")}> Tj ET\n`; }
    c += "Q\n";
    const content = add(stream("", Buffer.from(c, "latin1")));
    pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(W)} ${num(H)}] /Resources << /Font << /F1 ${f1} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  if (add(`<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`) !== pagesId) die("DOC_INTERNAL", "page tree id");
  const d = new Date(spec.createdAt); if (!Number.isFinite(d.getTime())) die("DOC_BAD_DATE", "createdAt must be an instant");
  const pdfDate = `D:${d.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
  const info = add(`<< /Title ${pdfHexText(spec.title)} /Producer (Kiorex document engine) /CreationDate (${pdfDate}) >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (${spec.direction === "rtl" ? "ar" : "en"}) /ViewerPreferences << /Direction /${spec.direction === "rtl" ? "R2L" : "L2R"} >> >>`);
  const parts: Buffer[] = [Buffer.from("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n", "latin1")]; const offsets: number[] = []; let len = parts[0]!.length;
  objs.forEach((o, i) => { offsets.push(len); const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), typeof o === "string" ? Buffer.from(o, "latin1") : o, Buffer.from("\nendobj\n", "latin1")]); parts.push(b); len += b.length; });
  const id = createHash("md5").update(documentId ?? documentHash(spec)).digest("hex");
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${len}\n%%EOF\n`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}
