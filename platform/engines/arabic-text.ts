// Arabic text for server-made documents (S17): contextual shaping to Unicode presentation forms (isolated, final, initial, medial; lam-alef ligatures)
// and the Unicode bidirectional algorithm for one line (rules W1-W7, N1-N2, I1-I2, L1-L2 and bracket mirroring; no explicit embeddings), so a PDF can draw
// glyphs left to right in visual order. Pure; the PDF writer maps the result to glyphs of an embedded font.

// [isolated, final, initial, medial] for dual-joining letters; [isolated, final] for right-joining ones.
const FORMS: Record<number, number[]> = {
  0x0621: [0xfe80], 0x0622: [0xfe81, 0xfe82], 0x0623: [0xfe83, 0xfe84], 0x0624: [0xfe85, 0xfe86], 0x0625: [0xfe87, 0xfe88], 0x0626: [0xfe89, 0xfe8a, 0xfe8b, 0xfe8c],
  0x0627: [0xfe8d, 0xfe8e], 0x0628: [0xfe8f, 0xfe90, 0xfe91, 0xfe92], 0x0629: [0xfe93, 0xfe94], 0x062a: [0xfe95, 0xfe96, 0xfe97, 0xfe98], 0x062b: [0xfe99, 0xfe9a, 0xfe9b, 0xfe9c],
  0x062c: [0xfe9d, 0xfe9e, 0xfe9f, 0xfea0], 0x062d: [0xfea1, 0xfea2, 0xfea3, 0xfea4], 0x062e: [0xfea5, 0xfea6, 0xfea7, 0xfea8], 0x062f: [0xfea9, 0xfeaa], 0x0630: [0xfeab, 0xfeac],
  0x0631: [0xfead, 0xfeae], 0x0632: [0xfeaf, 0xfeb0], 0x0633: [0xfeb1, 0xfeb2, 0xfeb3, 0xfeb4], 0x0634: [0xfeb5, 0xfeb6, 0xfeb7, 0xfeb8], 0x0635: [0xfeb9, 0xfeba, 0xfebb, 0xfebc],
  0x0636: [0xfebd, 0xfebe, 0xfebf, 0xfec0], 0x0637: [0xfec1, 0xfec2, 0xfec3, 0xfec4], 0x0638: [0xfec5, 0xfec6, 0xfec7, 0xfec8], 0x0639: [0xfec9, 0xfeca, 0xfecb, 0xfecc],
  0x063a: [0xfecd, 0xfece, 0xfecf, 0xfed0], 0x0641: [0xfed1, 0xfed2, 0xfed3, 0xfed4], 0x0642: [0xfed5, 0xfed6, 0xfed7, 0xfed8], 0x0643: [0xfed9, 0xfeda, 0xfedb, 0xfedc],
  0x0644: [0xfedd, 0xfede, 0xfedf, 0xfee0], 0x0645: [0xfee1, 0xfee2, 0xfee3, 0xfee4], 0x0646: [0xfee5, 0xfee6, 0xfee7, 0xfee8], 0x0647: [0xfee9, 0xfeea, 0xfeeb, 0xfeec],
  0x0648: [0xfeed, 0xfeee], 0x0649: [0xfeef, 0xfef0], 0x064a: [0xfef1, 0xfef2, 0xfef3, 0xfef4],
  0x067e: [0xfb56, 0xfb57, 0xfb58, 0xfb59], 0x0686: [0xfb7a, 0xfb7b, 0xfb7c, 0xfb7d], 0x0698: [0xfb8a, 0xfb8b], 0x06a9: [0xfb8e, 0xfb8f, 0xfb90, 0xfb91], 0x06af: [0xfb92, 0xfb93, 0xfb94, 0xfb95], 0x06cc: [0xfbfc, 0xfbfd, 0xfbfe, 0xfbff],
};
const LAM_ALEF: Record<number, [number, number]> = { 0x0622: [0xfef5, 0xfef6], 0x0623: [0xfef7, 0xfef8], 0x0625: [0xfef9, 0xfefa], 0x0627: [0xfefb, 0xfefc] };
const TATWEEL = 0x0640;
const isTransparent = (c: number) => (c >= 0x064b && c <= 0x065f) || c === 0x0670 || (c >= 0x06d6 && c <= 0x06ed);
const joinType = (c: number): "D" | "R" | "U" | "C" | "T" => { if (isTransparent(c)) return "T"; if (c === TATWEEL) return "C"; const f = FORMS[c]; if (!f) return "U"; return f.length === 4 ? "D" : f.length === 2 ? "R" : "U"; };

/** Contextual shaping, logical order in and out. Text without Arabic letters is returned unchanged. */
export function shapeArabic(text: string): string {
  const cps = [...text].map((c) => c.codePointAt(0)!);
  const out: number[] = [];
  const prevJoiner = (i: number) => { for (let k = i - 1; k >= 0; k--) { const t = joinType(cps[k]!); if (t === "T") continue; return t === "D" || t === "C"; } return false; };
  const nextJoiner = (i: number) => { for (let k = i + 1; k < cps.length; k++) { const t = joinType(cps[k]!); if (t === "T") continue; return t === "D" || t === "R" || t === "C"; } return false; };
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i]!; const t = joinType(c);
    if (c === 0x0644) { // lam + alef ligature (alef may follow directly)
      const a = cps[i + 1]; const lig = a !== undefined ? LAM_ALEF[a] : undefined;
      if (lig) { out.push(prevJoiner(i) ? lig[1] : lig[0]); i++; continue; }
    }
    if (t !== "D" && t !== "R") { out.push(c); continue; }
    const f = FORMS[c]!; const p = prevJoiner(i); const n = t === "D" && nextJoiner(i);
    out.push(p && n ? f[3]! : p ? f[1]! : n ? f[2]! : f[0]!);
  }
  return String.fromCodePoint(...out);
}

// ───────────────────────────── bidi (one paragraph, one line) ─────────────────────────────
type B = "L" | "R" | "AL" | "EN" | "AN" | "ES" | "ET" | "CS" | "WS" | "ON" | "NSM";
function bidiClass(c: number): B {
  if (c >= 0x30 && c <= 0x39) return "EN";
  if ((c >= 0x0660 && c <= 0x0669) || c === 0x066b || c === 0x066c) return "AN";
  if (c >= 0x06f0 && c <= 0x06f9) return "EN";
  if (isTransparent(c)) return "NSM";
  if ((c >= 0x0600 && c <= 0x06ff) || (c >= 0x0750 && c <= 0x077f) || (c >= 0xfb50 && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfeff)) return c === 0x060c ? "CS" : c === 0x066a ? "ET" : "AL";
  if ((c >= 0x0590 && c <= 0x05ff)) return "R";
  if (c === 0x2b || c === 0x2d) return "ES";
  if (c === 0x23 || c === 0x24 || c === 0x25 || c === 0xa3 || c === 0xb0 || c === 0x20ac || c === 0xb1) return "ET";
  if (c === 0x2c || c === 0x2e || c === 0x2f || c === 0x3a || c === 0xa0) return "CS";
  if (c === 0x20 || c === 0x09) return "WS";
  if ((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || (c >= 0xc0 && c <= 0x024f && c !== 0xd7 && c !== 0xf7)) return "L";
  return "ON";
}
const MIRROR: Record<number, number> = { 0x28: 0x29, 0x29: 0x28, 0x5b: 0x5d, 0x5d: 0x5b, 0x7b: 0x7d, 0x7d: 0x7b, 0x3c: 0x3e, 0x3e: 0x3c, 0xab: 0xbb, 0xbb: 0xab };
/** Paragraph direction from the first strong character (P2-P3); `fallback` when there is none. */
export function baseDirection(text: string, fallback: "ltr" | "rtl" = "ltr"): "ltr" | "rtl" {
  for (const ch of text) { const b = bidiClass(ch.codePointAt(0)!); if (b === "L") return "ltr"; if (b === "R" || b === "AL") return "rtl"; } return fallback;
}
/** Resolved embedding level per code point (no explicit embeddings). */
export function bidiLevels(text: string, dir: "ltr" | "rtl"): number[] {
  const cps = [...text].map((c) => c.codePointAt(0)!); const n = cps.length; const base = dir === "rtl" ? 1 : 0; const sos: B = base ? "R" : "L";
  const t: B[] = cps.map(bidiClass);
  for (let i = 0; i < n; i++) if (t[i] === "NSM") t[i] = i === 0 ? (sos as B) : t[i - 1]!; // W1
  let lastStrong: B = sos; for (let i = 0; i < n; i++) { if (t[i] === "L" || t[i] === "R" || t[i] === "AL") lastStrong = t[i]!; else if (t[i] === "EN" && lastStrong === "AL") t[i] = "AN"; } // W2
  for (let i = 0; i < n; i++) if (t[i] === "AL") t[i] = "R"; // W3
  for (let i = 1; i < n - 1; i++) { if (t[i] === "ES" && t[i - 1] === "EN" && t[i + 1] === "EN") t[i] = "EN"; else if (t[i] === "CS" && t[i - 1] === t[i + 1] && (t[i - 1] === "EN" || t[i - 1] === "AN")) t[i] = t[i - 1]!; } // W4
  for (let i = 0; i < n; i++) if (t[i] === "ET") { let j = i; while (j < n && t[j] === "ET") j++; if ((i > 0 && t[i - 1] === "EN") || (j < n && t[j] === "EN")) for (let k = i; k < j; k++) t[k] = "EN"; i = j - 1; } // W5
  for (let i = 0; i < n; i++) if (t[i] === "ES" || t[i] === "ET" || t[i] === "CS") t[i] = "ON"; // W6
  lastStrong = sos; for (let i = 0; i < n; i++) { if (t[i] === "L" || t[i] === "R") lastStrong = t[i]!; else if (t[i] === "EN" && lastStrong === "L") t[i] = "L"; } // W7
  const strongOf = (b: B | undefined): "L" | "R" | null => (b === "L" ? "L" : b === "R" || b === "EN" || b === "AN" ? "R" : null);
  for (let i = 0; i < n; i++) if (t[i] === "WS" || t[i] === "ON") { // N1-N2
    let j = i; while (j < n && (t[j] === "WS" || t[j] === "ON")) j++;
    const before = i === 0 ? strongOf(sos) : strongOf(t[i - 1]); const after = j === n ? strongOf(sos) : strongOf(t[j]);
    const d: B = before && before === after ? before : (sos as B); for (let k = i; k < j; k++) t[k] = d; i = j - 1;
  }
  const lv = t.map((b) => (base === 0 ? (b === "R" ? 1 : b === "AN" || b === "EN" ? 2 : 0) : b === "L" || b === "EN" || b === "AN" ? 2 : 1)); // I1-I2
  for (let i = n - 1; i >= 0 && (cps[i] === 0x20 || cps[i] === 0x09); i--) lv[i] = base; // L1 trailing whitespace
  return lv;
}
/** Visual order of one line (L2 reversal, L4 mirroring at odd levels). */
export function visualOrder(text: string, dir: "ltr" | "rtl"): string {
  const cps = [...text].map((c) => c.codePointAt(0)!); const lv = bidiLevels(text, dir);
  const idx = cps.map((_, i) => i); const max = Math.max(0, ...lv); const minOdd = Math.min(...lv.filter((l) => l % 2 === 1), Infinity);
  for (let level = max; level >= minOdd && level >= 1; level--) for (let i = 0; i < idx.length; i++) { if (lv[idx[i]!]! < level) continue; let j = i; while (j < idx.length && lv[idx[j]!]! >= level) j++; idx.splice(i, j - i, ...idx.slice(i, j).reverse()); i = j - 1; }
  return String.fromCodePoint(...idx.map((i) => (lv[i]! % 2 === 1 && MIRROR[cps[i]!] ? MIRROR[cps[i]!]! : cps[i]!)));
}
/** Shape then reorder: what a left-to-right glyph writer must draw for one line. */
export const toVisual = (line: string, dir: "ltr" | "rtl") => visualOrder(shapeArabic(line), dir);
