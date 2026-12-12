// V5 Automated migration and onboarding (Part 18): the safe import pipeline. Pure; a product supplies rows and persists the outcome.
// Dry run first; an import applies only the exact dry run that was approved (hash match); every imported row carries its provenance; duplicates are
// reported, never silently merged; historical receipts become opening balances, never new revenue; a discrepancy in an opening balance is shown, never
// "balanced away". A batch lists what to reverse (safe compensation).

export interface FieldRule { target: string; source: string; required?: boolean; type: "string" | "integer" | "date" | "money"; unique?: boolean }
export interface DryRunReport {
  batchId: string; total: number; valid: number; errors: { row: number; field: string; message: string }[];
  duplicates: { key: string; rows: number[] }[]; accepted: Record<string, unknown>[]; fingerprint: string;
}

function hash(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); }
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function dryRun(batchId: string, rows: readonly Record<string, string>[], rules: readonly FieldRule[]): DryRunReport {
  const errors: DryRunReport["errors"] = [];
  const accepted: Record<string, unknown>[] = [];
  const keyRows = new Map<string, number[]>();
  const uniq = rules.find((r) => r.unique);
  rows.forEach((raw, idx) => {
    const row = idx + 1;
    const out: Record<string, unknown> = { _provenance: { batchId, sourceRow: row } };
    let ok = true;
    for (const r of rules) {
      const v = (raw[r.source] ?? "").trim();
      if (!v) { if (r.required) { errors.push({ row, field: r.target, message: "required value is missing" }); ok = false; } continue; }
      if (r.type === "integer") { if (!/^-?\d+$/.test(v)) { errors.push({ row, field: r.target, message: "not an integer" }); ok = false; continue; } out[r.target] = Number(v); }
      else if (r.type === "money") { if (!/^\d+(\.\d{1,2})?$/.test(v)) { errors.push({ row, field: r.target, message: "not a money amount (digits with at most 2 decimals)" }); ok = false; continue; } const [a, b = ""] = v.split("."); out[r.target] = Number(a) * 100 + Number((b + "00").slice(0, 2)); }
      else if (r.type === "date") { if (!isDate(v)) { errors.push({ row, field: r.target, message: "not a date (YYYY-MM-DD)" }); ok = false; continue; } out[r.target] = v; }
      else out[r.target] = v;
    }
    if (uniq && out[uniq.target] !== undefined) { const k = String(out[uniq.target]).toLowerCase(); keyRows.set(k, [...(keyRows.get(k) ?? []), row]); }
    if (ok) accepted.push(out);
  });
  const duplicates = [...keyRows.entries()].filter(([, r]) => r.length > 1).map(([key, r]) => ({ key, rows: r }));
  // rows that share a unique key are held back for a person to resolve; nothing is merged automatically
  const dupRows = new Set(duplicates.flatMap((d) => d.rows));
  const clean = accepted.filter((a) => !dupRows.has((a._provenance as { sourceRow: number }).sourceRow));
  return { batchId, total: rows.length, valid: clean.length, errors, duplicates, accepted: clean, fingerprint: hash(JSON.stringify({ batchId, clean })) };
}

export type ApplyResult = { ok: true; applied: number; reversible: string[] } | { ok: false; code: "NOT_APPROVED" | "REPORT_CHANGED" | "HAS_UNRESOLVED_ERRORS" };
/** Applies only the dry run that was approved. `approvedFingerprint` is what the approver saw; errors and duplicates must be resolved or explicitly waived. */
export function applyApproved(report: DryRunReport, approvedFingerprint: string | null, waived: { errors: boolean; duplicates: boolean }): ApplyResult {
  if (!approvedFingerprint) return { ok: false, code: "NOT_APPROVED" };
  if (approvedFingerprint !== report.fingerprint) return { ok: false, code: "REPORT_CHANGED" };
  if ((report.errors.length && !waived.errors) || (report.duplicates.length && !waived.duplicates)) return { ok: false, code: "HAS_UNRESOLVED_ERRORS" };
  return { ok: true, applied: report.accepted.length, reversible: report.accepted.map((a) => `${report.batchId}:${(a._provenance as { sourceRow: number }).sourceRow}`) };
}

export type HistoricalClass = "OPENING_BALANCE" | "NEEDS_REVIEW";
/** A historical receipt, payment or invoice is never new revenue. Anything dated inside the new system's period needs a person. */
export function classifyHistorical(occurredOn: string, goLiveOn: string): HistoricalClass { return occurredOn < goLiveOn ? "OPENING_BALANCE" : "NEEDS_REVIEW"; }

export interface BalanceCheck { account: string; sourceMinor: number; importedMinor: number }
export function reconcileOpening(checks: readonly BalanceCheck[]): { reconciled: boolean; discrepancies: { account: string; differenceMinor: number }[]; balancingEntryCreated: false } {
  const discrepancies = checks.filter((c) => c.sourceMinor !== c.importedMinor).map((c) => ({ account: c.account, differenceMinor: c.importedMinor - c.sourceMinor }));
  return { reconciled: discrepancies.length === 0, discrepancies, balancingEntryCreated: false };
}
