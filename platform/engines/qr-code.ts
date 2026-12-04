// QR Code encoder (ISO/IEC 18004), byte mode, versions 1-10, error correction level M: enough for a document verification URL (up to 213 bytes).
// Used by the document engine (S17) to print a verification QR on sealed PDFs. Pure and deterministic; no dependency.

const ECC_PER_BLOCK_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const QR_MAX_VERSION = 10;

const rawModules = (v: number) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
export const dataCodewords = (v: number) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK_M[v]! * BLOCKS_M[v]!;
/** Largest byte payload per version at level M. */
export const capacityBytes = (v: number) => Math.floor((dataCodewords(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);

// GF(2^8) with the QR polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
export function gfMul(x: number, y: number): number { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; }
export function rsDivisor(degree: number): number[] {
  const r = new Array<number>(degree).fill(0); r[degree - 1] = 1; let root = 1;
  for (let i = 0; i < degree; i++) { for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j]!, root); if (j + 1 < r.length) r[j]! ^= r[j + 1]!; } root = gfMul(root, 0x02); }
  return r;
}
/** Reed-Solomon error-correction codewords for one block. */
export function rsRemainder(data: number[], divisor: number[]): number[] {
  const r = new Array<number>(divisor.length).fill(0);
  for (const b of data) { const f = b ^ r.shift()!; r.push(0); divisor.forEach((d, i) => { r[i]! ^= gfMul(d, f); }); }
  return r;
}
/** 15-bit format information (level M = 00) for a mask, BCH(15,5) then XOR 0x5412. */
export function formatBits(mask: number): number { const data = (0 << 3) | mask; let rem = data; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537); return ((data << 10) | rem) ^ 0x5412; }
/** 18-bit version information (versions 7+), BCH(18,6). */
export function versionBits(v: number): number { let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25); return (v << 12) | rem; }

export interface QrMatrix { version: number; size: number; mask: number; modules: boolean[][] }

/** Encode bytes (UTF-8 for strings) into the smallest version that fits; throws when the payload exceeds version 10. */
export function encodeQr(payload: string | Buffer, forceMask?: number): QrMatrix {
  const bytes = typeof payload === "string" ? Buffer.from(payload, "utf8") : payload;
  let v = 1; while (v <= QR_MAX_VERSION && bytes.length > capacityBytes(v)) v++;
  if (v > QR_MAX_VERSION) throw new RangeError(`payload of ${bytes.length} bytes exceeds QR version ${QR_MAX_VERSION} (max ${capacityBytes(QR_MAX_VERSION)})`);
  // data bit stream: mode 0100, count, bytes, terminator, byte pad, pad codewords
  const bits: number[] = []; const put = (val: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  const cap = dataCodewords(v) * 8; put(0, Math.min(4, cap - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  // blocks, ECC, interleave
  const nb = BLOCKS_M[v]!; const ecLen = ECC_PER_BLOCK_M[v]!; const raw = Math.floor(rawModules(v) / 8); const nShort = nb - (raw % nb); const shortLen = Math.floor(raw / nb);
  const div = rsDivisor(ecLen); const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nb; i++) { const dat = data.slice(k, k + shortLen - ecLen + (i < nShort ? 0 : 1)); k += dat.length; const ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc)); }
  const all: number[] = []; for (let i = 0; i < blocks[0]!.length; i++) blocks.forEach((b, j) => { if (i !== shortLen - ecLen || j >= nShort) all.push(b[i]!); });
  // function patterns
  const size = v * 4 + 17; const mod = Array.from({ length: size }, () => new Array<boolean>(size).fill(false)); const fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => { mod[y]![x] = dark; fn[y]![x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); const x = cx + dx; const y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const al = ALIGN[v]!; const last = al.length - 1;
  for (let i = 0; i <= last; i++) for (let j = 0; j <= last; j++) { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i]! + dx, al[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  const drawFormat = (mask: number) => {
    const b = formatBits(mask); const bit = (i: number) => ((b >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true);
  };
  drawFormat(0);
  if (v >= 7) { const vb = versionBits(v); for (let i = 0; i < 18; i++) { const d = ((vb >>> i) & 1) !== 0; const a = size - 11 + (i % 3); const b = Math.floor(i / 3); set(a, b, d); set(b, a, d); } }
  // codewords in the zig-zag
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) { const x = right - j; const up = ((right + 1) & 2) === 0; const y = up ? size - 1 - vert : vert; if (!fn[y]![x] && bi < all.length * 8) { mod[y]![x] = ((all[bi >>> 3]! >>> (7 - (bi & 7))) & 1) !== 0; bi++; } } }
  const masked = (mask: number) => { const m = mod.map((r) => [...r]); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (fn[y]![x]) continue; const inv = [(x + y) % 2 === 0, y % 2 === 0, x % 3 === 0, (x + y) % 3 === 0, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, ((x * y) % 2) + ((x * y) % 3) === 0, (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (((x + y) % 2) + ((x * y) % 3)) % 2 === 0][mask]!; if (inv) m[y]![x] = !m[y]![x]; } return m; };
  let best = { mask: 0, score: Infinity, m: mod };
  for (let mask = 0; mask < 8; mask++) { if (forceMask !== undefined && mask !== forceMask) continue; drawFormat(mask); const m = masked(mask); const s = penalty(m); if (s < best.score) best = { mask, score: s, m }; }
  return { version: v, size, mask: best.mask, modules: best.m };
}

/** Mask penalty (rules N1-N4). Any mask gives a valid symbol; the lowest score reads best. */
export function penalty(m: boolean[][]): number {
  const n = m.length; let s = 0; let dark = 0;
  const line = (get: (i: number) => boolean) => { let run = 1; let p = 0; const seq: number[] = []; for (let i = 0; i < n; i++) { seq.push(get(i) ? 1 : 0); if (i > 0 && get(i) === get(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
    const str = seq.join(""); for (const pat of ["10111010000", "00001011101"]) { let k = str.indexOf(pat); while (k >= 0) { p += 40; k = str.indexOf(pat, k + 1); } } return p; };
  for (let y = 0; y < n; y++) s += line((x) => m[y]![x]!);
  for (let x = 0; x < n; x++) s += line((y) => m[y]![x]!);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y]![x]; if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) s += 3; }
  for (const r of m) for (const c of r) if (c) dark++;
  const total = n * n; s += Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return s;
}
