// S09 core (shared analytics exports): Office Open XML workbook (.xlsx) writer, no library and no zlib (ZIP "stored" entries, CRC-32 computed here).
// Generalised from Kiorly Pharmacy's `common/xlsx-writer.ts` (wave 2), which should now import this instead. Text is always written as an inline string,
// never as a formula, so "=cmd|..." stays text in every spreadsheet program. Money is written from integer minor units as an exact decimal; dates are real
// spreadsheet dates. Deterministic: the same input gives the same bytes (fixed ZIP timestamps).

export type XlsxKind = "text" | "number" | "integer" | "money" | "date" | "percent" | "boolean";
export interface XlsxColumn { header: string; kind?: XlsxKind; /** money: digits after the decimal point (ISO 4217 exponent), default 2 */ exponent?: number; /** characters */ width?: number }
/** A cell: text, number, boolean, null/undefined (empty), ISO date "YYYY-MM-DD" for date columns, or integer minor units for money columns. Percent columns take a fraction (0.14 = 14%). */
export type XlsxValue = string | number | boolean | null | undefined;
export interface XlsxSheet { name: string; columns: XlsxColumn[]; rows: ReadonlyArray<ReadonlyArray<XlsxValue>>; rightToLeft?: boolean; freezeHeader?: boolean; autoFilter?: boolean }

export const XLSX_MAX_ROWS = 1_048_576;
export const XLSX_MAX_COLUMNS = 16_384;
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export class XlsxError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "XlsxError"; this.code = code; }
}
const bad = (code: string, m: string): never => { throw new XlsxError(code, m); };

/** XML text: escapes markup and drops characters XML 1.0 forbids (control characters, lone surrogates). */
export const xmlText = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "").replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"));
/** Column letters: 0 -> A, 25 -> Z, 26 -> AA. */
export function columnName(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= XLSX_MAX_COLUMNS) bad("XLSX_BAD_COLUMN", `column ${index}`);
  let out = ""; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out; return out;
}
/** Sheet names: at most 31 characters, none of \ / ? * [ ] :, not blank, unique within the workbook (case-insensitive). */
export function sheetName(name: string, taken: Set<string>): string {
  let n = name.replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Sheet";
  for (let i = 2; taken.has(n.toLowerCase()); i++) { const suffix = ` (${i})`; n = `${n.slice(0, 31 - suffix.length)}${suffix}`; }
  taken.add(n.toLowerCase()); return n;
}
/** Exact decimal from integer minor units (no floating point): 150050 with exponent 2 -> "1500.50". */
export function minorToDecimal(minor: number, exponent: number): string {
  if (!Number.isSafeInteger(minor)) bad("XLSX_BAD_MONEY", "money cells take integer minor units");
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 4) bad("XLSX_BAD_MONEY", "exponent 0..4");
  const neg = minor < 0; const a = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const s = exponent ? `${a.slice(0, -exponent)}.${a.slice(-exponent)}` : a; return neg ? `-${s}` : s;
}
/** Spreadsheet date serial (1900 date system, days since 1899-12-30) of a calendar date. */
export function dateSerial(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) bad("XLSX_BAD_DATE", `date cells take YYYY-MM-DD, got ${JSON.stringify(iso)}`);
  const t = Date.UTC(Number(m![1]), Number(m![2]) - 1, Number(m![3])); const d = new Date(t);
  if (d.getUTCMonth() !== Number(m![2]) - 1 || d.getUTCDate() !== Number(m![3])) bad("XLSX_BAD_DATE", `no such date ${iso}`);
  return Math.round((t - Date.UTC(1899, 11, 30)) / 86_400_000);
}

// Style indexes in styles.xml (cellXfs order below).
const XF = { text: 0, header: 1, integer: 2, money2: 3, money0: 4, money3: 5, money4: 6, date: 7, percent: 8, number: 9 } as const;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="#,##0.000"/><numFmt numFmtId="166" formatCode="#,##0.0000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function cellXml(v: XlsxValue, ref: string, col: XlsxColumn): string {
  if (v === null || v === undefined || v === "") return "";
  const kind = col.kind ?? "text";
  const str = (s: string, xf = XF.text) => `<c r="${ref}" t="inlineStr"${xf ? ` s="${xf}"` : ""}><is><t xml:space="preserve">${xmlText(s)}</t></is></c>`;
  const num = (n: string, xf: number) => `<c r="${ref}" s="${xf}"><v>${n}</v></c>`;
  if (typeof v === "boolean") return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  switch (kind) {
    case "money": { if (typeof v !== "number") return str(String(v)); const e = col.exponent ?? 2; return num(minorToDecimal(v, e), e === 0 ? XF.money0 : e === 3 ? XF.money3 : e === 4 ? XF.money4 : XF.money2); }
    case "date": return typeof v === "string" ? num(String(dateSerial(v)), XF.date) : bad("XLSX_BAD_DATE", `${ref}: date cells take YYYY-MM-DD`);
    case "integer": if (typeof v === "number") { if (!Number.isSafeInteger(v)) bad("XLSX_BAD_NUMBER", `${ref}: not an integer`); return num(String(v), XF.integer); } return str(String(v));
    case "number": case "percent": if (typeof v === "number") { if (!Number.isFinite(v)) bad("XLSX_BAD_NUMBER", `${ref}: not a finite number`); return num(String(v), kind === "percent" ? XF.percent : XF.number); } return str(String(v));
    default: return typeof v === "number" ? (Number.isFinite(v) ? num(String(v), XF.number) : bad("XLSX_BAD_NUMBER", `${ref}: not a finite number`)) : str(String(v));
  }
}

function sheetXml(s: XlsxSheet): string {
  const ncol = s.columns.length; if (!ncol) bad("XLSX_NO_COLUMNS", `${s.name}: at least one column`);
  if (ncol > XLSX_MAX_COLUMNS) bad("XLSX_TOO_WIDE", `${s.name}: more than ${XLSX_MAX_COLUMNS} columns`);
  if (s.rows.length + 1 > XLSX_MAX_ROWS) bad("XLSX_TOO_LONG", `${s.name}: more than ${XLSX_MAX_ROWS - 1} data rows`);
  const freeze = s.freezeHeader ?? true; const last = columnName(ncol - 1);
  const view = `<sheetViews><sheetView workbookViewId="0"${s.rightToLeft ? ' rightToLeft="1"' : ""}>${freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ""}</sheetView></sheetViews>`;
  const cols = `<cols>${s.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(255, Math.max(4, c.width ?? Math.min(60, Math.max(10, c.header.length + 2))))}" customWidth="1"/>`).join("")}</cols>`;
  const head = `<row r="1">${s.columns.map((c, i) => `<c r="${columnName(i)}1" t="inlineStr" s="${XF.header}"><is><t xml:space="preserve">${xmlText(c.header)}</t></is></c>`).join("")}</row>`;
  const body = s.rows.map((r, ri) => { if (r.length > ncol) bad("XLSX_ROW_TOO_LONG", `${s.name} row ${ri + 2}: ${r.length} cells for ${ncol} columns`); return `<row r="${ri + 2}">${r.map((v, ci) => cellXml(v, `${columnName(ci)}${ri + 2}`, s.columns[ci]!)).join("")}</row>`; }).join("");
  const filter = s.autoFilter ?? true ? `<autoFilter ref="A1:${last}${s.rows.length + 1}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${last}${s.rows.length + 1}"/>${view}${cols}<sheetData>${head}${body}</sheetData>${filter}</worksheet>`;
}

/** Build a workbook. Sheets keep their order; names are made valid and unique. */
export function xlsxWorkbook(sheets: XlsxSheet[], meta: { title?: string; createdAt?: string } = {}): Buffer {
  if (!sheets.length) bad("XLSX_NO_SHEETS", "at least one sheet");
  const taken = new Set<string>(); const names = sheets.map((s) => sheetName(s.name, taken));
  const files: Array<[string, string]> = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ["docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${meta.title ? `<dc:title>${xmlText(meta.title)}</dc:title>` : ""}<dc:creator>Kiorex</dc:creator>${meta.createdAt ? `<dcterms:created xsi:type="dcterms:W3CDTF">${xmlText(meta.createdAt)}</dcterms:created>` : ""}</cp:coreProperties>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlText(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${sheets.some((s) => s.autoFilter ?? true) ? `<definedNames>${sheets.map((s, i) => (s.autoFilter ?? true ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlText(names[i]!.replace(/'/g, "''"))}'!$A$1:$${columnName(s.columns.length - 1)}$${s.rows.length + 1}</definedName>` : "")).join("")}</definedNames>` : ""}</workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ];
  return zipStore(files.map(([n, x]) => [n, Buffer.from(x, "utf8")]));
}
/** One-sheet shortcut with text columns (Pharmacy's former `xlsx(sheetName, header, rows)`). */
export const xlsxSimple = (name: string, header: readonly string[], rows: ReadonlyArray<ReadonlyArray<XlsxValue>>): Buffer => xlsxWorkbook([{ name, columns: header.map((h) => ({ header: h })), rows }]);

// ───────────────────────────── ZIP (stored entries) ─────────────────────────────
const CRC_TABLE = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
/** CRC-32 (ISO-HDLC, the ZIP checksum). */
export function crc32(data: Uint8Array): number { let c = -1; for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8); return (c ^ -1) >>> 0; }
/** ZIP archive of uncompressed entries with UTF-8 names and a fixed 1980-01-01 timestamp (deterministic). Up to 65 535 entries and 4 GiB. */
export function zipStore(entries: Array<[string, Buffer]>): Buffer {
  if (entries.length > 0xffff) bad("ZIP_TOO_MANY", "more than 65535 entries");
  const out: Buffer[] = []; const dir: Buffer[] = []; let at = 0; const DOS_DATE = 0x0021; const DOS_TIME = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name, "utf8"); const crc = crc32(data);
    if (at + 30 + n.length + data.length > 0xffffffff) bad("ZIP_TOO_LARGE", "archive over 4 GiB");
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt16LE(DOS_TIME, 10); h.writeUInt16LE(DOS_DATE, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26); h.writeUInt16LE(0, 28);
    out.push(h, n, data);
    const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(0x0800, 8); d.writeUInt16LE(0, 10); d.writeUInt16LE(DOS_TIME, 12); d.writeUInt16LE(DOS_DATE, 14);
    d.writeUInt32LE(crc, 16); d.writeUInt32LE(data.length, 20); d.writeUInt32LE(data.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    dir.push(d, n); at += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(dir); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...out, cd, end]);
}
