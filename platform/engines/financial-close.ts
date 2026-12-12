// V5.1 Parts 77, 78, 83, 85: cash reconciliation, uncertain bank matching and period-close preparation. Pure and deterministic. Rules: a physical cash count is a
// human input that is never invented; a fuzzy bank match is only a candidate until a second person confirms it; a period with unresolved material discrepancies
// cannot be finalised; nothing here moves money, posts balancing entries, or changes an earlier transaction (corrections are new, reversing records).
export interface CashShift { openingMinor: number; cashSalesMinor: number; cashRefundsMinor: number; cashExpensesMinor: number; movementsInMinor: number; movementsOutMinor: number; countedMinor: number | null; countedBy?: string; reviewedBy?: string }
export interface CashClose { expectedMinor: number; differenceMinor: number | null; state: "AWAITING_COUNT" | "BALANCED" | "DIFFERENCE_NEEDS_REVIEW" | "REVIEWED"; problems: string[] }
export function closeCash(s: CashShift, tolerance = 0): CashClose {
  const problems: string[] = [];
  for (const [k, v] of Object.entries(s)) if (typeof v === "number" && !Number.isSafeInteger(v)) problems.push(`${k} must be integer minor units`);
  for (const k of ["cashSalesMinor", "cashRefundsMinor", "cashExpensesMinor", "movementsInMinor", "movementsOutMinor"] as const) if (s[k] < 0) problems.push(`${k} must not be negative`);
  const expected = s.openingMinor + s.cashSalesMinor - s.cashRefundsMinor - s.cashExpensesMinor + s.movementsInMinor - s.movementsOutMinor;
  if (s.countedMinor === null) return { expectedMinor: expected, differenceMinor: null, state: "AWAITING_COUNT", problems };
  if (!s.countedBy) problems.push("a counted amount needs the person who counted it");
  const diff = s.countedMinor - expected;
  if (Math.abs(diff) <= tolerance) return { expectedMinor: expected, differenceMinor: diff, state: "BALANCED", problems };
  if (s.reviewedBy && s.reviewedBy === s.countedBy) problems.push("the reviewer must differ from the person who counted");
  return { expectedMinor: expected, differenceMinor: diff, state: s.reviewedBy && s.reviewedBy !== s.countedBy ? "REVIEWED" : "DIFFERENCE_NEEDS_REVIEW", problems };
}

export interface BankLine { id: string; date: string; amountMinor: number; reference: string; currency: string }
export interface LedgerReceipt { id: string; date: string; amountMinor: number; reference: string; currency: string; settled: boolean }
export type BankMatchKind = "EXACT" | "CANDIDATE" | "GROUPED_CANDIDATE" | "UNMATCHED";
export interface BankMatch { lineId: string; kind: BankMatchKind; receiptIds: string[]; reason: string; needsConfirmation: boolean }
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
/** EXACT = same currency, amount and reference. CANDIDATE = same currency and amount within 3 days, or a reference match with a different amount (partial payment). GROUPED = several receipts sum to one deposit. Only EXACT is final. */
export function matchBank(lines: BankLine[], receipts: LedgerReceipt[]): BankMatch[] {
  const used = new Set<string>(); const out: BankMatch[] = [];
  for (const l of lines) {
    const open = receipts.filter((r) => !r.settled && !used.has(r.id) && r.currency === l.currency);
    const exact = open.filter((r) => r.amountMinor === l.amountMinor && r.reference !== "" && r.reference === l.reference);
    if (exact.length === 1) { used.add(exact[0]!.id); out.push({ lineId: l.id, kind: "EXACT", receiptIds: [exact[0]!.id], reason: "amount, currency and reference agree", needsConfirmation: false }); continue; }
    if (exact.length > 1) { out.push({ lineId: l.id, kind: "CANDIDATE", receiptIds: exact.map((r) => r.id), reason: "several receipts fit; a person chooses", needsConfirmation: true }); continue; }
    const near = open.filter((r) => r.amountMinor === l.amountMinor && dayDiff(r.date, l.date) <= 3);
    if (near.length) { out.push({ lineId: l.id, kind: "CANDIDATE", receiptIds: near.map((r) => r.id), reason: "same amount within 3 days, reference differs", needsConfirmation: true }); continue; }
    const byRef = open.filter((r) => r.reference !== "" && r.reference === l.reference);
    if (byRef.length) { out.push({ lineId: l.id, kind: "CANDIDATE", receiptIds: byRef.map((r) => r.id), reason: "reference agrees, amount differs (partial or over-payment)", needsConfirmation: true }); continue; }
    const group = groupSum(open.filter((r) => dayDiff(r.date, l.date) <= 3), l.amountMinor);
    if (group) { out.push({ lineId: l.id, kind: "GROUPED_CANDIDATE", receiptIds: group, reason: "receipts sum to the deposit", needsConfirmation: true }); continue; }
    out.push({ lineId: l.id, kind: "UNMATCHED", receiptIds: [], reason: "no receipt fits", needsConfirmation: true });
  }
  return out;
}
function groupSum(rs: LedgerReceipt[], target: number): string[] | null {
  const a = rs.slice(0, 12);
  for (let mask = 1; mask < 1 << a.length; mask++) { let t = 0; const ids: string[] = []; for (let i = 0; i < a.length; i++) if (mask & (1 << i)) { t += a[i]!.amountMinor; ids.push(a[i]!.id); } if (t === target && ids.length > 1) return ids; }
  return null;
}
/** A candidate becomes settled only when a second person confirms it. */
export function confirmCandidate(m: BankMatch, proposedBy: string, confirmedBy: string): { ok: boolean; reason?: string } {
  if (m.kind === "UNMATCHED") return { ok: false, reason: "nothing to confirm" };
  if (!m.needsConfirmation) return { ok: true };
  return proposedBy === confirmedBy ? { ok: false, reason: "maker and checker must differ" } : { ok: true };
}

export type CloseCheckId = "UNRECONCILED_PAYMENTS" | "MISSING_INVOICES" | "OPEN_RECEIVABLES" | "OPEN_PAYABLES" | "INVENTORY_MISMATCH" | "UNRESOLVED_REFUNDS" | "PENDING_ADJUSTMENTS" | "MISSING_COST_RECORDS" | "CASH_DIFFERENCE" | "MIXED_CURRENCY";
export interface CloseInput { period: string; currency: string; counts: Partial<Record<CloseCheckId, number>>; valueMinor: Partial<Record<CloseCheckId, number>>; materialityMinor: number; openedBy: string; approver?: string }
export interface CloseReport { period: string; ready: boolean; blockers: Array<{ check: CloseCheckId; count: number; valueMinor: number; material: boolean }>; informational: Array<{ check: CloseCheckId; count: number }>; canFinalise: boolean; reason: string }
/** Material = any count with value at or above materiality, or any mixed-currency or cash-difference item. Receivables and payables are informational unless they are unreconciled. */
export function prepareClose(i: CloseInput): CloseReport {
  const alwaysBlock = new Set<CloseCheckId>(["MIXED_CURRENCY", "CASH_DIFFERENCE", "UNRECONCILED_PAYMENTS", "UNRESOLVED_REFUNDS", "PENDING_ADJUSTMENTS"]);
  const blockers: CloseReport["blockers"] = []; const informational: CloseReport["informational"] = [];
  for (const [k, c] of Object.entries(i.counts) as Array<[CloseCheckId, number]>) {
    if (!c) continue; const v = i.valueMinor[k] ?? 0; const material = alwaysBlock.has(k) || v >= i.materialityMinor || v === 0 && c > 0 && k !== "OPEN_RECEIVABLES" && k !== "OPEN_PAYABLES";
    if (k === "OPEN_RECEIVABLES" || k === "OPEN_PAYABLES") informational.push({ check: k, count: c }); else blockers.push({ check: k, count: c, valueMinor: v, material });
  }
  const material = blockers.filter((b) => b.material);
  const approverOk = !!i.approver && i.approver !== i.openedBy;
  const ready = material.length === 0;
  return { period: i.period, ready, blockers, informational, canFinalise: ready && approverOk, reason: !ready ? `unresolved material items: ${material.map((b) => b.check).join(", ")}` : !approverOk ? "closing needs an approver other than the preparer" : "ready" };
}
