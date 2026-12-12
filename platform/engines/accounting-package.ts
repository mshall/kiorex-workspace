// V5.1 Parts 11 and 84: the provider accounting export package. One build produces CSV, Excel, a versioned JSON and a PDF specification from the same rows,
// with the metadata an external accountant needs (organisation, branch, period, currency, generation time, report version, source document references, a
// completeness indicator and an audit record). It terminates at export: nothing here submits to, formats for or notifies a tax authority, and the package says so.
import { buildExport, LEDGER_EXPORT_COLUMNS, type LedgerDoc, type VatConfig, type ExportResult } from "./ledger-export.ts";
import { xlsxWorkbook, XLSX_MIME, type XlsxSheet } from "./xlsx-writer.ts";
import type { DocumentSpec } from "./pdf-document.ts";
import { INTERNAL_DOCUMENT_NOTICE, assertNotProhibited } from "./tax-boundary.ts";
import { createHash } from "node:crypto";

export const ACCOUNTING_PACKAGE_VERSION = "1.0.0";
export const EXPORT_NOT_A_SUBMISSION = "ACCOUNTING_EXPORT_ONLY_NOT_A_TAX_SUBMISSION";

export interface PackageQuery { orgRef: string; branchRef: string; month: string; currency: string; generatedAt: string; generatedBy: string; role: string }
export interface Completeness {
  documents: number; lines: number; problems: number; unknownVatCategories: number; creditNotesWithoutOriginal: number;
  /** Document numbers expected in the period (from the numbering sequence) that are absent from the export; the accountant must see gaps. */
  missingDocNos: string[]; complete: boolean;
}
export interface ExportAuditEntry { at: string; by: string; role: string; orgRef: string; branchRef: string; month: string; format: string[]; contentHash: string; rowCount: number }
export interface AccountingPackage {
  meta: { packageVersion: string; kind: typeof EXPORT_NOT_A_SUBMISSION; orgRef: string; branchRef: string; month: string; currency: string; generatedAt: string; generatedBy: string; timezone: string; notice: typeof INTERNAL_DOCUMENT_NOTICE; sourceDocNos: string[] };
  columns: readonly string[]; result: ExportResult; completeness: Completeness; csv: string; json: string; xlsx: Buffer; xlsxMime: string; pdfSpec: DocumentSpec; audit: ExportAuditEntry;
}
/** Roles that may create an export. Reception, clinical and nursing roles may not. */
export const EXPORT_ROLES = new Set(["ORG_ADMIN", "ACCOUNTANT", "FINANCE_MANAGER", "OWNER"]);

export function buildAccountingPackage(docs: LedgerDoc[], q: PackageQuery, vat: VatConfig, opts: { expectedDocNos?: string[]; timezone?: string; fonts?: "rtl" | "ltr" } = {}): AccountingPackage {
  if (!EXPORT_ROLES.has(q.role)) throw new Error("EXPORT_ROLE_NOT_ALLOWED");
  assertNotProhibited("ACTION_ID", "accounting_export");
  const scoped = docs.filter((d) => d.orgRef === q.orgRef && d.branchRef === q.branchRef && d.docDate.startsWith(q.month));
  const wrongCurrency = scoped.filter((d) => d.currency !== q.currency).map((d) => d.docNo);
  if (wrongCurrency.length) throw new Error(`MIXED_CURRENCY: ${wrongCurrency.slice(0, 5).join(",")}`);
  const result = buildExport(docs, { orgRef: q.orgRef, branchRef: q.branchRef, month: q.month }, vat);
  const have = new Set(scoped.map((d) => d.docNo));
  const missing = (opts.expectedDocNos ?? []).filter((n) => !have.has(n));
  const completeness: Completeness = {
    documents: scoped.length, lines: result.rows.length, problems: result.problems.length,
    unknownVatCategories: result.problems.filter((p) => /unknown VAT category/.test(p)).length,
    creditNotesWithoutOriginal: result.problems.filter((p) => /names the original document/.test(p)).length,
    missingDocNos: missing, complete: result.problems.length === 0 && missing.length === 0,
  };
  const sourceDocNos = scoped.map((d) => d.docNo).sort();
  const meta: AccountingPackage["meta"] = { packageVersion: ACCOUNTING_PACKAGE_VERSION, kind: EXPORT_NOT_A_SUBMISSION, orgRef: q.orgRef, branchRef: q.branchRef, month: q.month, currency: q.currency, generatedAt: q.generatedAt, generatedBy: q.generatedBy, timezone: opts.timezone ?? "Africa/Cairo", notice: INTERNAL_DOCUMENT_NOTICE, sourceDocNos };
  const json = JSON.stringify({ meta, completeness, columns: LEDGER_EXPORT_COLUMNS, rows: result.rows, totals: result.totals, problems: result.problems }, null, 2);
  const sheets: XlsxSheet[] = [
    { name: "Ledger", columns: LEDGER_EXPORT_COLUMNS.map((h) => ({ header: h })), rows: result.rows.map((r) => LEDGER_EXPORT_COLUMNS.map((c) => r[c])), freezeHeader: true },
    { name: "Totals", columns: [{ header: "currency:vat_category" }, { header: "net_minor", kind: "integer" }, { header: "vat_minor", kind: "integer" }, { header: "gross_minor", kind: "integer" }], rows: Object.entries(result.totals).map(([k, t]) => [k, t.netMinor, t.vatMinor, t.grossMinor]) },
    { name: "Completeness", columns: [{ header: "item" }, { header: "value" }], rows: [["org", q.orgRef], ["branch", q.branchRef], ["month", q.month], ["currency", q.currency], ["generated_at", q.generatedAt], ["report_version", ACCOUNTING_PACKAGE_VERSION], ["documents", String(completeness.documents)], ["problems", String(completeness.problems)], ["missing_doc_numbers", completeness.missingDocNos.join(" ")], ["complete", String(completeness.complete)], ["notice", INTERNAL_DOCUMENT_NOTICE.en]] },
  ];
  const xlsx = xlsxWorkbook(sheets, { title: `Accounting export ${q.orgRef} ${q.month}`, createdAt: q.generatedAt });
  const dir = opts.fonts ?? "ltr";
  const pdfSpec: DocumentSpec = {
    direction: dir, title: dir === "rtl" ? "تصدير محاسبي" : "Accounting export", createdAt: q.generatedAt,
    blocks: [
      { kind: "title", text: dir === "rtl" ? "تصدير محاسبي" : "Accounting export" },
      { kind: "fields", rows: [["Organisation", q.orgRef], ["Branch", q.branchRef], ["Period", q.month], ["Currency", q.currency], ["Generated", q.generatedAt], ["Report version", ACCOUNTING_PACKAGE_VERSION], ["Complete", String(completeness.complete)]] },
      { kind: "table", columns: ["Key", "Net", "VAT", "Gross"], rows: Object.entries(result.totals).map(([k, t]) => [k, String(t.netMinor), String(t.vatMinor), String(t.grossMinor)]) },
      { kind: "paragraph", text: dir === "rtl" ? INTERNAL_DOCUMENT_NOTICE.ar : INTERNAL_DOCUMENT_NOTICE.en },
    ],
  };
  const contentHash = createHash("sha256").update(json).digest("hex");
  const audit: ExportAuditEntry = { at: q.generatedAt, by: q.generatedBy, role: q.role, orgRef: q.orgRef, branchRef: q.branchRef, month: q.month, format: ["csv", "xlsx", "json", "pdf"], contentHash, rowCount: result.rows.length };
  return { meta, columns: LEDGER_EXPORT_COLUMNS, result, completeness, csv: result.csv, json, xlsx, xlsxMime: XLSX_MIME, pdfSpec, audit };
}
