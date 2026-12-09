// V4.2 Financial Intelligence: the authoritative management-metric definitions. Pure; a product supplies facts from its own records.
// Not a ledger and not statutory statements (ADR-011). A source a product does not supply is UNSUPPORTED, never zero; costs are never invented.
// Money is integer minor units in ONE currency per computation; other currencies are excluded and disclosed, never converted.

export type FactKind =
  | "REVENUE_BOOKED" | "PAYMENT_COLLECTED" | "DISCOUNT" | "REFUND" | "DIRECT_COST" | "OPERATING_EXPENSE"
  | "RECEIVABLE_OPEN" | "PAYABLE_OPEN" | "CASH_BALANCE" | "INVENTORY_VALUE";

export interface FiFact {
  kind: FactKind;
  /** Non-negative integer minor units. Reversals are REFUND / credit rows in the product, not negative facts. CASH_BALANCE may be negative (overdraft). */
  amountMinor: number;
  currency: string;
  orgRef: string;
  branchRef?: string;
  /** Flows: the accounting date. Balances (open items, cash, inventory): the snapshot date. YYYY-MM-DD. */
  occurredOn: string;
  sourceType: string;
  sourceId: string;
  /** OPERATING_EXPENSE only: varies with activity (used by contribution margin). */
  variable?: boolean;
  /** Balances only: which account / store the snapshot belongs to. Defaults to one snapshot set per kind. */
  account?: string;
}

export interface SourceCoverage { status: "complete" | "partial"; asOf: string; /** partial only: share of source lines with a known amount, 0..10000. */ knownBps?: number }
/** What the product actually supplies. A kind that is absent is not supplied. */
export type Coverage = Partial<Record<FactKind, SourceCoverage>>;

export interface FiScope { orgRef: string; branchRef?: string; currency: string; from: string; to: string }

export type MetricStatus = "OK" | "INSUFFICIENT_DATA" | "UNSUPPORTED";
export interface SourceRef { sourceType: string; sourceId: string }
export interface MetricDefinition {
  id: string; name: { en: string; ar: string }; formula: string; basis: string;
  /** Source kinds that must be supplied. */
  requires: readonly FactKind[];
  /** All of `requires` must be "complete" (no estimate allowed). */
  strict?: boolean;
}

export interface MetricValue {
  id: string; status: MetricStatus; valueMinor: number | null; currency: string;
  nature: "ACTUAL" | "ESTIMATED"; basis: string; formula: string;
  orgRef: string; branchRef?: string; from: string; to: string;
  completenessBps: number; freshAsOf: string | null;
  missing: FactKind[]; notes: string[]; sources: SourceRef[];
}

const def = (id: string, en: string, ar: string, formula: string, basis: string, requires: FactKind[], strict?: boolean): MetricDefinition => ({ id, name: { en, ar }, formula, basis, requires, ...(strict ? { strict } : {}) });
const REV: FactKind[] = ["REVENUE_BOOKED", "DISCOUNT", "REFUND"];

export const METRICS: Readonly<Record<string, MetricDefinition>> = Object.fromEntries([
  def("FI.REV.BOOKED", "Booked revenue (before discounts)", "الإيراد المسجل قبل الخصم", "sum(REVENUE_BOOKED)", "invoice date (accrual)", ["REVENUE_BOOKED"]),
  def("FI.DISCOUNT", "Discounts", "الخصومات", "sum(DISCOUNT)", "invoice date (accrual)", ["DISCOUNT"]),
  def("FI.REFUND", "Refunds", "المبالغ المستردة", "sum(REFUND)", "refund date", ["REFUND"]),
  def("FI.REV.NET", "Net revenue", "صافي الإيراد", "booked - discounts - refunds", "accrual", REV),
  def("FI.CASH.COLLECTED", "Collections received", "المحصل فعلياً", "sum(PAYMENT_COLLECTED)", "cash, settlement date", ["PAYMENT_COLLECTED"]),
  def("FI.COST.DIRECT", "Direct costs", "التكاليف المباشرة", "sum(DIRECT_COST)", "accrual", ["DIRECT_COST"]),
  def("FI.MARGIN.GROSS", "Gross margin (not net profit)", "هامش الربح الإجمالي (ليس صافي الربح)", "net revenue - direct costs", "accrual, management", [...REV, "DIRECT_COST"]),
  def("FI.OPEX", "Operating expenses", "المصروفات التشغيلية", "sum(OPERATING_EXPENSE)", "accrual", ["OPERATING_EXPENSE"]),
  def("FI.MARGIN.CONTRIBUTION", "Contribution margin", "هامش المساهمة", "gross margin - variable operating expenses", "accrual, management", [...REV, "DIRECT_COST", "OPERATING_EXPENSE"]),
  def("FI.PROFIT.NET", "Net operating result (management estimate basis, not statutory)", "صافي نتيجة التشغيل (إداري وليس قوائم قانونية)", "gross margin - operating expenses", "management accrual, not statutory (ADR-011)", [...REV, "DIRECT_COST", "OPERATING_EXPENSE"], true),
  def("FI.AR.OUTSTANDING", "Receivables outstanding", "المستحقات لنا", "sum(open receivables, latest snapshot)", "open items", ["RECEIVABLE_OPEN"]),
  def("FI.AP.OUTSTANDING", "Payables outstanding", "المستحقات علينا", "sum(open payables, latest snapshot)", "open items", ["PAYABLE_OPEN"]),
  def("FI.CASH.BALANCE", "Cash balance", "رصيد النقدية", "sum(latest balance per account)", "cash, point in time", ["CASH_BALANCE"]),
  def("FI.INV.VALUE", "Inventory value at cost", "قيمة المخزون بالتكلفة", "sum(latest stock valuation)", "cost, point in time", ["INVENTORY_VALUE"]),
].map((d) => [d.id, d]));

const BALANCES: ReadonlySet<FactKind> = new Set<FactKind>(["RECEIVABLE_OPEN", "PAYABLE_OPEN", "CASH_BALANCE", "INVENTORY_VALUE"]);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Validates, scopes and (for balances) keeps only the latest snapshot per account and branch. */
function scopeFacts(scope: FiScope, facts: readonly FiFact[]) {
  if (!ISO.test(scope.from) || !ISO.test(scope.to) || scope.from > scope.to) throw new Error("invalid period");
  const seen = new Set<string>();
  const otherCurrency = new Set<FactKind>();
  const inScope: FiFact[] = [];
  for (const f of facts) {
    if (f.orgRef !== scope.orgRef) throw new Error(`fact ${f.sourceType}:${f.sourceId} belongs to another organisation`);
    if (!Number.isSafeInteger(f.amountMinor)) throw new Error(`amount must be integer minor units (${f.sourceType}:${f.sourceId})`);
    if (f.amountMinor < 0 && f.kind !== "CASH_BALANCE") throw new Error(`negative ${f.kind} refused (${f.sourceType}:${f.sourceId})`);
    if (!ISO.test(f.occurredOn)) throw new Error(`invalid date (${f.sourceType}:${f.sourceId})`);
    const key = JSON.stringify([f.kind, f.sourceType, f.sourceId, BALANCES.has(f.kind) ? f.occurredOn : ""]);
    if (seen.has(key)) throw new Error(`duplicate source record ${f.kind} ${f.sourceType}:${f.sourceId}`);
    seen.add(key);
    if (scope.branchRef !== undefined && f.branchRef !== scope.branchRef) continue;
    if (BALANCES.has(f.kind) ? f.occurredOn > scope.to : f.occurredOn < scope.from || f.occurredOn > scope.to) continue;
    if (f.currency !== scope.currency) { otherCurrency.add(f.kind); continue; }
    inScope.push(f);
  }
  const group = (f: FiFact) => JSON.stringify([f.kind, f.account ?? "", f.branchRef ?? ""]);
  const latest = new Map<string, string>();
  for (const f of inScope) if (BALANCES.has(f.kind) && f.occurredOn > (latest.get(group(f)) ?? "")) latest.set(group(f), f.occurredOn);
  return { rows: inScope.filter((f) => !BALANCES.has(f.kind) || f.occurredOn === latest.get(group(f))), otherCurrency };
}

export function computeMetrics(scope: FiScope, facts: readonly FiFact[], coverage: Coverage): MetricValue[] {
  const { rows, otherCurrency } = scopeFacts(scope, facts);
  const total = (kind: FactKind, only?: (f: FiFact) => boolean) => rows.reduce((a, f) => (f.kind === kind && (!only || only(f)) ? a + f.amountMinor : a), 0);
  const net = () => total("REVENUE_BOOKED") - total("DISCOUNT") - total("REFUND");
  const gross = () => net() - total("DIRECT_COST");
  const formulas: Record<string, () => number> = {
    "FI.REV.BOOKED": () => total("REVENUE_BOOKED"), "FI.DISCOUNT": () => total("DISCOUNT"), "FI.REFUND": () => total("REFUND"), "FI.REV.NET": net,
    "FI.CASH.COLLECTED": () => total("PAYMENT_COLLECTED"), "FI.COST.DIRECT": () => total("DIRECT_COST"), "FI.MARGIN.GROSS": gross, "FI.OPEX": () => total("OPERATING_EXPENSE"),
    "FI.MARGIN.CONTRIBUTION": () => gross() - total("OPERATING_EXPENSE", (f) => f.variable === true), "FI.PROFIT.NET": () => gross() - total("OPERATING_EXPENSE"),
    "FI.AR.OUTSTANDING": () => total("RECEIVABLE_OPEN"), "FI.AP.OUTSTANDING": () => total("PAYABLE_OPEN"), "FI.CASH.BALANCE": () => total("CASH_BALANCE"), "FI.INV.VALUE": () => total("INVENTORY_VALUE"),
  };
  return Object.values(METRICS).map((d) => {
    const missing = d.requires.filter((k) => !coverage[k]);
    const supplied = d.requires.flatMap((k) => (coverage[k] ? [coverage[k]!] : []));
    const completenessBps = missing.length ? 0 : Math.min(...supplied.map((c) => (c.status === "complete" ? 10_000 : Math.max(0, Math.min(10_000, c.knownBps ?? 0)))));
    const notes = d.requires.filter((k) => otherCurrency.has(k)).map((k) => `${k}: rows in other currencies are excluded and not converted`);
    const partial = supplied.some((c) => c.status !== "complete");
    const stale = supplied.some((c) => c.asOf < scope.to);
    if (stale) notes.push("at least one source is older than the period end");
    const status: MetricStatus = missing.length ? "UNSUPPORTED" : completenessBps === 0 || (d.strict && partial) ? "INSUFFICIENT_DATA" : "OK";
    return {
      id: d.id, status, valueMinor: status === "OK" ? formulas[d.id]() : null, currency: scope.currency,
      nature: partial || stale || missing.length ? "ESTIMATED" : "ACTUAL", basis: d.basis, formula: d.formula,
      orgRef: scope.orgRef, ...(scope.branchRef !== undefined ? { branchRef: scope.branchRef } : {}), from: scope.from, to: scope.to,
      completenessBps, freshAsOf: supplied.length ? supplied.map((c) => c.asOf).sort()[0] : null, missing, notes,
      sources: rows.filter((f) => d.requires.includes(f.kind)).map((f) => ({ sourceType: f.sourceType, sourceId: f.sourceId })),
    } satisfies MetricValue;
  });
}

export interface MetricChange { id: string; currentMinor: number | null; priorMinor: number | null; deltaMinor: number | null; changeBps: number | null; comparable: boolean }
/** Compares two results of the same organisation, branch and currency. Not comparable when either side has no value or their completeness differs. */
export function compareMetrics(current: readonly MetricValue[], prior: readonly MetricValue[]): MetricChange[] {
  return current.map((c) => {
    const p = prior.find((x) => x.id === c.id);
    if (p && (p.orgRef !== c.orgRef || p.branchRef !== c.branchRef || p.currency !== c.currency)) throw new Error("comparison across organisation, branch or currency refused");
    const comparable = !!p && c.valueMinor !== null && p.valueMinor !== null && c.completenessBps === p.completenessBps;
    const deltaMinor = comparable ? c.valueMinor! - p!.valueMinor! : null;
    return { id: c.id, currentMinor: c.valueMinor, priorMinor: p?.valueMinor ?? null, deltaMinor, changeBps: comparable && p!.valueMinor !== 0 ? Math.round((deltaMinor! * 10_000) / Math.abs(p!.valueMinor!)) : null, comparable };
  });
}
