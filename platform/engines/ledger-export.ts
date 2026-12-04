// S18 uniform accountant export: one monthly file per branch with the same columns from every Kiorly product, configurable VAT lines, and the organisation's
// and customer's tax registration numbers printed as recorded. Records only: providers file their own taxes (ADR-011), so nothing here talks to, formats for
// or submits to any tax authority. Money is integer minor units; output amounts are exact decimal strings in the currency's exponent.

export const LEDGER_EXPORT_COLUMNS = [
  "product", "org_ref", "branch_ref", "doc_type", "doc_no", "doc_date", "customer_ref", "customer_tax_no", "line_no", "item_code", "description",
  "quantity", "net_amount", "vat_category", "vat_rate", "vat_amount", "gross_amount", "currency", "payment_method", "org_tax_no", "related_doc_no",
] as const;
export type LedgerColumn = (typeof LEDGER_EXPORT_COLUMNS)[number];

/** A VAT category the organisation configures (rate in basis points, 1400 = 14%). Zero-rated and exempt are separate categories, both 0 bps. */
export interface VatCategory { code: string; rateBps: number; label: string }
export interface VatConfig { categories: VatCategory[]; pricesIncludeVat: boolean; rounding: "LINE" }
export interface DocLine { lineNo: number; itemCode: string; description: string; quantity: number; amountMinor: number; vatCategory: string }
export interface LedgerDoc {
  product: "DENTAL" | "RADIOLOGY" | "PHARMACY" | "NURSE" | "PHYSIO" | "CLINIC"; orgRef: string; branchRef: string; docType: "INVOICE" | "CREDIT_NOTE" | "RECEIPT" | "REFUND";
  docNo: string; docDate: string; customerRef: string; customerTaxNo?: string; orgTaxNo?: string; currency: string; exponent: number; paymentMethod?: string; relatedDocNo?: string; lines: DocLine[];
}
export interface VatLine { netMinor: number; vatMinor: number; grossMinor: number; category: VatCategory }

/** VAT for one line with half-up rounding at line level. With VAT-inclusive prices the VAT is carved out of the gross (gross x r / (1 + r)). */
export function vatLine(amountMinor: number, cat: VatCategory, inclusive: boolean): VatLine {
  if (!Number.isSafeInteger(amountMinor)) throw new Error("amount must be integer minor units");
  if (!Number.isInteger(cat.rateBps) || cat.rateBps < 0 || cat.rateBps > 10_000) throw new Error("rateBps 0..10000");
  const a = BigInt(Math.abs(amountMinor)); const r = BigInt(cat.rateBps); const sign = amountMinor < 0 ? -1 : 1;
  const half = (num: bigint, den: bigint) => (num * 2n + den) / (2n * den);
  if (inclusive) { const vat = Number(half(a * r, 10_000n + r)); return { netMinor: sign * (Number(a) - vat), vatMinor: sign * vat, grossMinor: amountMinor, category: cat }; }
  const vat = Number(half(a * r, 10_000n)); return { netMinor: amountMinor, vatMinor: sign * vat, grossMinor: sign * (Number(a) + vat), category: cat };
}

export const formatMinor = (m: number, exponent: number): string => {
  const neg = m < 0; const a = BigInt(Math.abs(m)); const d = 10n ** BigInt(exponent);
  const s = exponent === 0 ? `${a}` : `${a / d}.${String(a % d).padStart(exponent, "0")}`; return neg ? `-${s}` : s;
};
/**
 * Spreadsheet formula guard: a value starting with = + - @ tab or CR is opened as a formula by spreadsheet programs, so it gets a leading apostrophe.
 * Plain numbers (-12.50, +3) are left as they are so amounts stay numeric; anything else ("-1+cmd", "=SUM(A1)", "@x") is neutralised.
 */
export const neutraliseFormula = (v: string): string => (/^[=+\-@\t\r]/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v) ? `'${v}` : v);
/** Neutralises spreadsheet formulas and quotes every field (RFC 4180). The shared CSV writer (`csvWriter`) builds on this. */
export const csvCell = (v: string): string => `"${neutraliseFormula(v).replace(/"/g, '""')}"`;

export interface ExportResult { rows: Array<Record<LedgerColumn, string>>; csv: string; totals: Record<string, { netMinor: number; vatMinor: number; grossMinor: number }>; problems: string[] }
/**
 * Builds the export for one organisation, branch and month (YYYY-MM). Credit notes and refunds are negative. Every document must be in one currency;
 * an unknown VAT category is a problem, never treated as zero. Totals are per currency and VAT category so the accountant can reconcile them.
 */
export function buildExport(docs: LedgerDoc[], q: { orgRef: string; branchRef: string; month: string }, vat: VatConfig): ExportResult {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)) throw new Error("month must be YYYY-MM");
  const cats = new Map(vat.categories.map((c) => [c.code, c])); const rows: ExportResult["rows"] = []; const totals: ExportResult["totals"] = {}; const problems: string[] = [];
  const mine = docs.filter((d) => d.orgRef === q.orgRef && d.branchRef === q.branchRef && d.docDate.startsWith(q.month)).sort((a, b) => (a.docDate < b.docDate ? -1 : a.docDate > b.docDate ? 1 : a.docNo < b.docNo ? -1 : 1));
  for (const d of mine) {
    const sign = d.docType === "CREDIT_NOTE" || d.docType === "REFUND" ? -1 : 1;
    if ((d.docType === "CREDIT_NOTE" || d.docType === "REFUND") && !d.relatedDocNo) problems.push(`${d.docNo}: a ${d.docType.toLowerCase().replace("_", " ")} names the original document`);
    for (const l of d.lines) {
      const cat = cats.get(l.vatCategory); if (!cat) { problems.push(`${d.docNo} line ${l.lineNo}: unknown VAT category ${l.vatCategory}`); continue; }
      if (l.amountMinor < 0) { problems.push(`${d.docNo} line ${l.lineNo}: negative line on a ${d.docType}; use a credit note`); continue; }
      const v = vatLine(sign * l.amountMinor, cat, vat.pricesIncludeVat);
      const k = `${d.currency}:${cat.code}`; const t = (totals[k] ??= { netMinor: 0, vatMinor: 0, grossMinor: 0 }); t.netMinor += v.netMinor; t.vatMinor += v.vatMinor; t.grossMinor += v.grossMinor;
      const f = (m: number) => formatMinor(m, d.exponent);
      rows.push({ product: d.product, org_ref: d.orgRef, branch_ref: d.branchRef, doc_type: d.docType, doc_no: d.docNo, doc_date: d.docDate, customer_ref: d.customerRef, customer_tax_no: d.customerTaxNo ?? "", line_no: String(l.lineNo), item_code: l.itemCode, description: l.description,
        quantity: String(l.quantity), net_amount: f(v.netMinor), vat_category: cat.code, vat_rate: formatMinor(cat.rateBps, 2), vat_amount: f(v.vatMinor), gross_amount: f(v.grossMinor), currency: d.currency, payment_method: d.paymentMethod ?? "", org_tax_no: d.orgTaxNo ?? "", related_doc_no: d.relatedDocNo ?? "" });
    }
  }
  const csv = [LEDGER_EXPORT_COLUMNS.map(csvCell).join(","), ...rows.map((r) => LEDGER_EXPORT_COLUMNS.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
  return { rows, csv: "﻿" + csv, totals, problems };
}
