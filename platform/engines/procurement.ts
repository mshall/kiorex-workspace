// E27 Procurement: purchase orders with approval tiers by amount, separation of duties, and three-way match (PO, goods receipt, invoice).
export interface Tier { upToMinor: number; approvers: number }
export const DEFAULT_TIERS: Tier[] = [{ upToMinor: 500_000, approvers: 1 }, { upToMinor: 5_000_000, approvers: 2 }, { upToMinor: Number.MAX_SAFE_INTEGER, approvers: 3 }];
export interface Line { sku: string; qty: number; unitMinor: number }
export interface PO { id: string; tenantId: string; requester: string; lines: Line[]; approvals: string[]; state: "DRAFT" | "APPROVED" | "RECEIVED" | "INVOICED" }
export const total = (l: Line[]): number => l.reduce((s, x) => { if (!Number.isInteger(x.qty) || x.qty <= 0 || !Number.isInteger(x.unitMinor) || x.unitMinor < 0) throw new Error("invalid line"); return s + x.qty * x.unitMinor; }, 0);
export const required = (po: PO, tiers: Tier[] = DEFAULT_TIERS): number => tiers.find((t) => total(po.lines) <= t.upToMinor)!.approvers;
export function approve(po: PO, who: string, tiers: Tier[] = DEFAULT_TIERS): PO {
  if (who === po.requester) throw new Error("requester cannot approve own PO"); if (po.approvals.includes(who)) throw new Error("already approved by this person");
  const approvals = [...po.approvals, who]; return { ...po, approvals, state: approvals.length >= required(po, tiers) ? "APPROVED" : "DRAFT" };
}
export const requiredApprovals = (totalMinor: number, tiers: Tier[] = DEFAULT_TIERS): number => (tiers.find((t) => totalMinor <= t.upToMinor) ?? tiers[tiers.length - 1]!).approvers;

export interface MatchPoLine { id: string; qty: number; unitMinor: number }
export interface MatchReceipt { invoiceTotalMinor: number | null; lines: Array<{ id: string; qty: number; unitMinor: number }> }
export type MatchProblemKind = "OVER_RECEIVED" | "NOT_ON_PO" | "COST_ABOVE_PO" | "INVOICE_ABOVE_RECEIVED_VALUE" | "NO_INVOICE" | "NOT_FULLY_RECEIVED";
export interface MatchProblem { kind: MatchProblemKind; id?: string; detail: string; got?: number; want?: number }
export interface MatchResult { ok: boolean; orderedMinor: number; receivedMinor: number; invoicedMinor: number | null; problems: MatchProblem[] }
/** Ordered vs received vs invoiced, integer minor units only. Advisory: it reports, it never blocks. */
export function matchPurchaseOrder(po: MatchPoLine[], receipts: MatchReceipt[], toleranceMinor = 1): MatchResult {
  const problems: MatchProblem[] = []; const want = new Map<string, { qty: number; unit: number }>();
  for (const l of po) { const e = want.get(l.id); want.set(l.id, { qty: (e?.qty ?? 0) + l.qty, unit: l.unitMinor }); }
  const got = new Map<string, number>(); let received = 0; let invoiced = 0; let anyInvoice = false;
  for (const r of receipts) {
    if (r.invoiceTotalMinor !== null) { invoiced += r.invoiceTotalMinor; anyInvoice = true; }
    for (const l of r.lines) {
      got.set(l.id, (got.get(l.id) ?? 0) + l.qty); received += l.unitMinor * l.qty;
      const p = want.get(l.id);
      if (!p) { problems.push({ kind: "NOT_ON_PO", id: l.id, detail: "received an item that is not on the purchase order" }); continue; }
      if (l.unitMinor > p.unit) problems.push({ kind: "COST_ABOVE_PO", id: l.id, detail: `received at ${l.unitMinor}, ordered at ${p.unit}`, got: l.unitMinor, want: p.unit });
    }
  }
  let ordered = 0;
  for (const [id, p] of want) {
    ordered += p.unit * p.qty; const n = got.get(id) ?? 0;
    if (n > p.qty) problems.push({ kind: "OVER_RECEIVED", id, detail: `received ${n}, ordered ${p.qty}`, got: n, want: p.qty });
    else if (n < p.qty && receipts.length) problems.push({ kind: "NOT_FULLY_RECEIVED", id, detail: `received ${n} of ${p.qty}`, got: n, want: p.qty });
  }
  if (receipts.length && !anyInvoice) problems.push({ kind: "NO_INVOICE", detail: "goods were received but no supplier invoice total was recorded" });
  if (anyInvoice && invoiced - received > toleranceMinor) problems.push({ kind: "INVOICE_ABOVE_RECEIVED_VALUE", detail: `invoiced ${invoiced}, received value ${received}`, got: invoiced, want: received });
  return { ok: problems.length === 0, orderedMinor: ordered, receivedMinor: received, invoicedMinor: anyInvoice ? invoiced : null, problems };
}
