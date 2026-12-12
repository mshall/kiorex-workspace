// V5.1 Part 13 autonomous procurement: pure decisions only. It recommends, validates and matches; it never sends an order, pays or posts to a ledger.
// Default authority is DRAFT. An order can be AUTO_SUBMIT only when every condition of Part 13 §72 holds. Money is integer minor units, one currency.
// Extends E27 procurement.ts (approval tiers, simple match); does not replace it.

export interface StockPosition { sku: string; onHand: number; onOrder: number; avgDailyDemand: number; leadDays: number; safetyStock: number; minLevel: number; maxLevel: number; shortDatedQty?: number }
export interface Reorder { sku: string; status: "REORDER" | "OK" | "BLOCKED"; qty: number; reason: string }

/** Order up to the maximum when projected cover over the lead time falls below safety stock. Short-dated stock does not count as cover. */
export function reorder(p: StockPosition): Reorder {
  for (const [k, v] of Object.entries(p)) if (k !== "sku" && v !== undefined && (!Number.isFinite(v as number) || (v as number) < 0)) return { sku: p.sku, status: "BLOCKED", qty: 0, reason: `invalid ${k}` };
  if (p.maxLevel < p.minLevel) return { sku: p.sku, status: "BLOCKED", qty: 0, reason: "max level below min level" };
  const usable = Math.max(0, p.onHand - (p.shortDatedQty ?? 0)) + p.onOrder;
  const need = p.avgDailyDemand * p.leadDays + p.safetyStock;
  if (usable >= Math.max(need, p.minLevel)) return { sku: p.sku, status: "OK", qty: 0, reason: "cover is sufficient" };
  const qty = Math.max(0, Math.ceil(p.maxLevel - usable));
  return qty > 0 ? { sku: p.sku, status: "REORDER", qty, reason: `usable ${usable} below need ${Math.ceil(Math.max(need, p.minLevel))}` } : { sku: p.sku, status: "OK", qty: 0, reason: "already at maximum" };
}

export interface SupplierQuote { supplierId: string; approved: boolean; unitMinor: number; minOrderQty: number; leadDays: number; currency: string; expiresOn?: string }
export interface SupplierChoice { supplierId: string | null; ranked: Array<{ supplierId: string; totalMinor: number; leadDays: number }>; rejected: Array<{ supplierId: string; why: string }> }
/** Cheapest approved, unexpired, same-currency quote that can meet the lead-time limit. An unapproved supplier is never chosen, however cheap. */
export function chooseSupplier(qty: number, quotes: readonly SupplierQuote[], q: { currency: string; on: string; maxLeadDays?: number }): SupplierChoice {
  const ranked: SupplierChoice["ranked"] = []; const rejected: SupplierChoice["rejected"] = [];
  for (const s of quotes) {
    const why = !s.approved ? "unapproved supplier" : s.currency !== q.currency ? "other currency" : s.expiresOn && s.expiresOn < q.on ? "quote expired" : qty < s.minOrderQty ? "below minimum order quantity" : q.maxLeadDays !== undefined && s.leadDays > q.maxLeadDays ? "lead time too long" : !Number.isInteger(s.unitMinor) || s.unitMinor < 0 ? "invalid price" : null;
    if (why) rejected.push({ supplierId: s.supplierId, why }); else ranked.push({ supplierId: s.supplierId, totalMinor: s.unitMinor * qty, leadDays: s.leadDays });
  }
  ranked.sort((a, b) => a.totalMinor - b.totalMinor || a.leadDays - b.leadDays || a.supplierId.localeCompare(b.supplierId));
  return { supplierId: ranked[0]?.supplierId ?? null, ranked, rejected };
}

export interface Budget { limitMinor: number; committedMinor: number; currency: string }
export const budgetAvailable = (b: Budget): number => b.limitMinor - b.committedMinor;

export type Authority = "DRAFT" | "NEEDS_APPROVAL" | "AUTO_SUBMIT" | "BLOCKED";
export interface PurchasePolicy {
  autoPurchaseEnabled: boolean; supplierIntegrationQualified: boolean; autoLimitMinor: number; eligibleSkus: readonly string[];
  duplicateGuardActive: boolean; recordingAndReconciliationReady: boolean; requireApprovalAboveMinor: number;
}
export interface OrderDecision { authority: Authority; reasons: string[]; approvalsRequired: number }
/** §72: automatic submission only when all conditions hold; any doubt falls back to a draft. Never lowers a mandatory approval. */
export function decideOrder(o: { sku: string; totalMinor: number; currency: string; budget: Budget; policy: PurchasePolicy; duplicateOfOpenOrder: boolean; approvalsRequiredByTier: number }): OrderDecision {
  const r: string[] = [];
  if (o.budget.currency !== o.currency) return { authority: "BLOCKED", reasons: ["budget currency differs from order currency"], approvalsRequired: o.approvalsRequiredByTier };
  if (o.duplicateOfOpenOrder) return { authority: "BLOCKED", reasons: ["an open order already covers this item"], approvalsRequired: o.approvalsRequiredByTier };
  if (o.totalMinor > budgetAvailable(o.budget)) return { authority: "BLOCKED", reasons: ["budget exceeded"], approvalsRequired: o.approvalsRequiredByTier };
  const p = o.policy;
  if (!p.autoPurchaseEnabled) r.push("automatic purchasing is not enabled for this organisation");
  if (!p.supplierIntegrationQualified) r.push("supplier integration not qualified");
  if (!p.eligibleSkus.includes(o.sku)) r.push("item not eligible for automatic purchase");
  if (!p.duplicateGuardActive) r.push("duplicate purchase guard not active");
  if (!p.recordingAndReconciliationReady) r.push("commitment cannot yet be recorded and reconciled");
  if (o.totalMinor > p.autoLimitMinor) r.push("above the automatic purchase limit");
  if (o.totalMinor > p.requireApprovalAboveMinor || o.approvalsRequiredByTier > 0 && o.totalMinor > p.autoLimitMinor) r.push("approval tier requires a human");
  if (r.length === 0) return { authority: "AUTO_SUBMIT", reasons: ["all automatic purchase conditions hold"], approvalsRequired: 0 };
  return { authority: r.some((x) => x.includes("approval tier") || x.includes("limit")) ? "NEEDS_APPROVAL" : "DRAFT", reasons: r, approvalsRequired: Math.max(1, o.approvalsRequiredByTier) };
}

export interface PoLine { id: string; qty: number; unitMinor: number }
export interface GoodsReceipt { id: string; lines: Array<{ id: string; qty: number; unitMinor?: number }>; returnedQty?: Record<string, number> }
export interface SupplierInvoice { id: string; supplierRef: string; number: string; totalMinor: number; lines: Array<{ id: string; qty: number; unitMinor: number }>; creditNote?: boolean }
export type MatchKind = "DUPLICATE_INVOICE" | "NOT_ON_PO" | "OVER_RECEIVED" | "INVOICED_ABOVE_RECEIVED" | "PRICE_ABOVE_PO" | "TOTAL_MISMATCH" | "NO_RECEIPT" | "PARTIAL_DELIVERY";
export interface MatchIssue { kind: MatchKind; ref?: string; detail: string }
export interface ThreeWay { status: "MATCHED" | "PARTIAL" | "EXCEPTION"; payable: false; issues: MatchIssue[]; receivedValueMinor: number; invoicedValueMinor: number }
/** PO vs receipts vs invoices, tolerance in minor units per line. `payable` is always false: matching is evidence for a human or maker-checker, not payment. */
export function threeWayMatch(po: readonly PoLine[], receipts: readonly GoodsReceipt[], invoices: readonly SupplierInvoice[], o: { toleranceMinor: number; seenInvoiceKeys?: ReadonlySet<string> }): ThreeWay {
  const issues: MatchIssue[] = []; const ordered = new Map(po.map((l) => [l.id, l])); const got = new Map<string, number>(); const inv = new Map<string, number>();
  let rv = 0, iv = 0; const seen = new Set(o.seenInvoiceKeys ?? []);
  for (const r of receipts) for (const l of r.lines) {
    const net = l.qty - (r.returnedQty?.[l.id] ?? 0); got.set(l.id, (got.get(l.id) ?? 0) + net);
    const p = ordered.get(l.id); if (!p) { issues.push({ kind: "NOT_ON_PO", ref: l.id, detail: "received item is not on the order" }); continue; }
    rv += net * (l.unitMinor ?? p.unitMinor);
  }
  for (const i of invoices) {
    const key = `${i.supplierRef}|${i.number}`; if (seen.has(key)) issues.push({ kind: "DUPLICATE_INVOICE", ref: i.id, detail: "same supplier and invoice number already recorded" }); seen.add(key);
    const sign = i.creditNote ? -1 : 1; let sum = 0;
    for (const l of i.lines) {
      const p = ordered.get(l.id); inv.set(l.id, (inv.get(l.id) ?? 0) + sign * l.qty); sum += sign * l.qty * l.unitMinor;
      if (!p) issues.push({ kind: "NOT_ON_PO", ref: l.id, detail: "invoiced item is not on the order" });
      else if (!i.creditNote && l.unitMinor - p.unitMinor > o.toleranceMinor) issues.push({ kind: "PRICE_ABOVE_PO", ref: l.id, detail: `invoiced at ${l.unitMinor}, ordered at ${p.unitMinor}` });
    }
    if (Math.abs(sum - sign * i.totalMinor) > o.toleranceMinor) issues.push({ kind: "TOTAL_MISMATCH", ref: i.id, detail: `lines sum to ${sum}, invoice total ${sign * i.totalMinor}` });
    iv += sign * i.totalMinor;
  }
  if (invoices.length && !receipts.length) issues.push({ kind: "NO_RECEIPT", detail: "invoice without any goods receipt" });
  let partial = false;
  for (const [id, p] of ordered) {
    const g = got.get(id) ?? 0, n = inv.get(id) ?? 0;
    if (g > p.qty) issues.push({ kind: "OVER_RECEIVED", ref: id, detail: `received ${g}, ordered ${p.qty}` });
    if (n > g) issues.push({ kind: "INVOICED_ABOVE_RECEIVED", ref: id, detail: `invoiced ${n}, received ${g}` });
    if (g < p.qty && receipts.length) partial = true;
  }
  if (partial && !issues.length) issues.push({ kind: "PARTIAL_DELIVERY", detail: "delivery incomplete; match is partial" });
  const hard = issues.some((x) => x.kind !== "PARTIAL_DELIVERY");
  return { status: hard ? "EXCEPTION" : partial ? "PARTIAL" : issues.length || !invoices.length ? "EXCEPTION" : "MATCHED", payable: false, issues, receivedValueMinor: rv, invoicedValueMinor: iv };
}

export type ProcurementExceptionKind = "PRICE_INCREASE" | "DUPLICATE_ORDER" | "UNAVAILABLE_SUPPLIER" | "BELOW_MIN_ORDER" | "BUDGET_VIOLATION" | "SHORT_DATED" | "UNAPPROVED_SUPPLIER";
/** Unexpected price rise versus the last paid price, in basis points over the configured threshold. */
export const priceIncrease = (lastMinor: number, nowMinor: number, thresholdBps: number): boolean => lastMinor > 0 && ((nowMinor - lastMinor) * 10_000) / lastMinor > thresholdBps;
