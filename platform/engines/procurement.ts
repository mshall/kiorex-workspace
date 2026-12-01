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
export function threeWayMatch(po: PO, received: Line[], invoice: Line[], toleranceMinor = 0): { ok: boolean; problems: string[] } {
  const problems: string[] = []; const q = (ls: Line[]) => { const m = new Map<string, number>(); ls.forEach((l) => m.set(l.sku, (m.get(l.sku) ?? 0) + l.qty)); return m; };
  const pq = q(po.lines), rq = q(received), iq = q(invoice);
  for (const [sku, n] of iq) { if ((rq.get(sku) ?? 0) < n) problems.push(`invoiced ${sku} more than received`); if ((pq.get(sku) ?? 0) < n) problems.push(`invoiced ${sku} more than ordered`); }
  if (Math.abs(total(invoice) - total(po.lines)) > toleranceMinor && total(invoice) > total(po.lines)) problems.push("invoice total exceeds PO total");
  return { ok: problems.length === 0, problems };
}
