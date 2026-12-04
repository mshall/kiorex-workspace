// Shared formula-safe CSV writer (S09/S18 exports, catalogue templates and backups). Built on ledgerExport's formula guard and quoting (`csvCell`), so every
// Kiorly product writes CSV the same way: text starting with = + - @ tab or CR is neutralised (plain numbers stay numeric), RFC 4180 quoting, CRLF lines,
// UTF-8 with a byte-order mark by default so spreadsheet programs open Arabic text correctly. Money is written from integer minor units, exactly.
import { csvCell, neutraliseFormula } from "./ledger-export.ts";
import { minorToDecimal } from "./xlsx-writer.ts";

export type CsvValue = string | number | boolean | null | undefined;
export interface CsvOptions {
  /** Field separator: "," (default), ";" (common in Arabic/European Excel locales) or a tab. */ delimiter?: "," | ";" | "\t";
  /** "minimal" (default): quote only fields that need it; "all": quote every field (as ledgerExport does). */ quote?: "minimal" | "all";
  /** Byte-order mark at the start (default true). */ bom?: boolean;
  /** Line ending (default CRLF, RFC 4180). */ eol?: "\r\n" | "\n";
  /** Text for booleans (default "true"/"false"). */ booleans?: [string, string];
}

/** One field: value to text, formula guard, then quoting. Non-finite numbers are refused (they would hide an error as text). */
export function csvField(v: CsvValue, o: CsvOptions = {}): string {
  let s: string;
  if (v === null || v === undefined) s = "";
  else if (typeof v === "number") { if (!Number.isFinite(v)) throw new RangeError("CSV numbers must be finite"); s = String(v); }
  else if (typeof v === "boolean") s = (o.booleans ?? ["true", "false"])[v ? 0 : 1];
  else s = v;
  if ((o.quote ?? "minimal") === "all") return csvCell(s);
  const safe = neutraliseFormula(s);
  return safe.includes('"') || safe.includes(o.delimiter ?? ",") || /[\r\n]/.test(safe) || /^\s|\s$/.test(safe) ? csvCell(s) : safe;
}

/** Rows to a CSV document (the first row is usually the header). Every row may have its own length; nothing is padded or cut. */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<CsvValue>>, o: CsvOptions = {}): string {
  const d = o.delimiter ?? ","; const eol = o.eol ?? "\r\n";
  const body = rows.map((r) => r.map((v) => csvField(v, o)).join(d)).join(eol);
  return `${o.bom ?? true ? "﻿" : ""}${body}${rows.length ? eol : ""}`;
}
/** Header plus rows, the common case: `csvDocument(["SKU", "Qty"], [["A1", 3]])`. */
export const csvDocument = (header: readonly string[], rows: ReadonlyArray<ReadonlyArray<CsvValue>>, o: CsvOptions = {}): string => toCsv([header, ...rows], o);
/** UTF-8 bytes of a CSV document, ready to send as `text/csv; charset=utf-8`. */
export const csvBytes = (csv: string): Buffer => Buffer.from(csv, "utf8");
/** Money cell from integer minor units, exact (no floating point): moneyCell(150050) = "1500.50", moneyCell(1250, 3) = "1.250". */
export const moneyCell = (minor: number, exponent = 2): string => minorToDecimal(minor, exponent);
export const CSV_MIME = "text/csv; charset=utf-8";
