// World-Class v2 Financial Intelligence foundations (8 Dec 2026).
// Pure metric helpers over already-authoritative product facts. Not a ledger.
// Rules: never treat booked revenue as cash; never treat gross as net; never mix platform SaaS with provider revenue;
// incomplete cost data lowers confidence — it must not invent costs; AI may explain these figures but must not fabricate them.

export type MoneyMinor = number;
export type IsoDate = string; // YYYY-MM-DD
export type PeriodKey = string; // YYYY-MM or ISO week / custom label provided by caller

export type MetricBasis = "accrual_or_invoice" | "cash" | "open_items" | "estimate";

export interface MoneyPoint {
  amountMinor: MoneyMinor;
  currency: string;
  asOf?: IsoDate;
  basis: MetricBasis;
  estimated?: boolean;
}

export interface DimensionalAmount extends MoneyPoint {
  orgRef: string;
  branchRef?: string;
  dimension?: Record<string, string>;
}

function assertMinor(n: number, label = "amount"): void {
  if (!Number.isSafeInteger(n)) throw new Error(`${label} must be integer minor units`);
}

/** Sum minor units; all rows must share currency. */
export function sumMinor(rows: Array<{ amountMinor: MoneyMinor; currency: string }>, currency: string): MoneyMinor {
  let total = 0;
  for (const r of rows) {
    assertMinor(r.amountMinor);
    if (r.currency !== currency) throw new Error(`currency mismatch: expected ${currency}, got ${r.currency}`);
    total += r.amountMinor;
  }
  return total;
}

export interface BookedVsCash {
  bookedRevenueMinor: MoneyMinor;
  cashCollectedMinor: MoneyMinor;
  currency: string;
  /** True when callers might confuse the two — UI must show both labels. */
  mustNotEquate: true;
  gapMinor: MoneyMinor;
}

/** Distinguish booked revenue from cash collections. */
export function bookedVersusCash(input: {
  bookedInvoiceTotalsMinor: MoneyMinor[];
  settledPaymentsMinor: MoneyMinor[];
  currency: string;
}): BookedVsCash {
  for (const n of [...input.bookedInvoiceTotalsMinor, ...input.settledPaymentsMinor]) assertMinor(n);
  const bookedRevenueMinor = input.bookedInvoiceTotalsMinor.reduce((a, b) => a + b, 0);
  const cashCollectedMinor = input.settledPaymentsMinor.reduce((a, b) => a + b, 0);
  return {
    bookedRevenueMinor,
    cashCollectedMinor,
    currency: input.currency,
    mustNotEquate: true,
    gapMinor: bookedRevenueMinor - cashCollectedMinor,
  };
}

export type AgeBucket = "0_30" | "31_60" | "61_90" | "90_PLUS";

export interface ArOpenItem {
  balanceMinor: MoneyMinor;
  currency: string;
  dueDate: IsoDate;
  payerClass?: string;
}

export interface ArAgeing {
  currency: string;
  asOf: IsoDate;
  buckets: Record<AgeBucket, MoneyMinor>;
  totalMinor: MoneyMinor;
}

function daysBetween(a: IsoDate, b: IsoDate): number {
  const ms = Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z");
  if (!Number.isFinite(ms)) throw new Error("invalid ISO date");
  return Math.floor(ms / 86_400_000);
}

/** Age open receivables by due date. Negative balances refused. */
export function ageReceivables(items: ArOpenItem[], asOf: IsoDate, currency: string): ArAgeing {
  const buckets: Record<AgeBucket, MoneyMinor> = { "0_30": 0, "31_60": 0, "61_90": 0, "90_PLUS": 0 };
  let totalMinor = 0;
  for (const it of items) {
    assertMinor(it.balanceMinor, "balance");
    if (it.balanceMinor < 0) throw new Error("negative AR balance refused; use credit notes");
    if (it.currency !== currency) throw new Error("currency mismatch");
    if (it.balanceMinor === 0) continue;
    const age = Math.max(0, daysBetween(it.dueDate, asOf));
    const bucket: AgeBucket = age <= 30 ? "0_30" : age <= 60 ? "31_60" : age <= 90 ? "61_90" : "90_PLUS";
    buckets[bucket] += it.balanceMinor;
    totalMinor += it.balanceMinor;
  }
  return { currency, asOf, buckets, totalMinor };
}

export interface GrossMarginInput {
  revenueMinor: MoneyMinor;
  directCostMinor: MoneyMinor | null;
  /** 0..10000 = percent of cost lines that have known costs. */
  costCompletenessBps: number;
  currency: string;
}

export interface GrossMarginResult {
  currency: string;
  revenueMinor: MoneyMinor;
  directCostMinor: MoneyMinor | null;
  grossMarginMinor: MoneyMinor | null;
  grossMarginBps: number | null;
  costCompletenessBps: number;
  confidence: "HIGH" | "MEDIUM" | "LOW" | "INSUFFICIENT";
  estimated: boolean;
  label: "gross_margin_not_net_profit";
}

/** Gross margin with explicit completeness. Missing costs → null margin, not zero. */
export function grossMargin(input: GrossMarginInput): GrossMarginResult {
  assertMinor(input.revenueMinor, "revenue");
  if (input.directCostMinor != null) assertMinor(input.directCostMinor, "directCost");
  if (!Number.isInteger(input.costCompletenessBps) || input.costCompletenessBps < 0 || input.costCompletenessBps > 10_000) {
    throw new Error("costCompletenessBps 0..10000");
  }
  const base = {
    currency: input.currency,
    revenueMinor: input.revenueMinor,
    directCostMinor: input.directCostMinor,
    costCompletenessBps: input.costCompletenessBps,
    label: "gross_margin_not_net_profit" as const,
  };
  if (input.directCostMinor == null || input.costCompletenessBps === 0) {
    return { ...base, grossMarginMinor: null, grossMarginBps: null, confidence: "INSUFFICIENT", estimated: true };
  }
  const grossMarginMinor = input.revenueMinor - input.directCostMinor;
  const grossMarginBps = input.revenueMinor === 0 ? null : Math.round((grossMarginMinor * 10_000) / input.revenueMinor);
  const confidence =
    input.costCompletenessBps >= 9000 ? "HIGH" : input.costCompletenessBps >= 6000 ? "MEDIUM" : "LOW";
  return {
    ...base,
    grossMarginMinor,
    grossMarginBps,
    confidence,
    estimated: input.costCompletenessBps < 10_000,
  };
}

export interface PeriodCompare {
  currentMinor: MoneyMinor;
  priorMinor: MoneyMinor;
  currency: string;
  deltaMinor: MoneyMinor;
  /** Basis points decline (positive = decline). Null if prior is 0. */
  declineBps: number | null;
  breached: boolean;
}

/** Detect material revenue decline vs comparable prior period. */
export function revenueDecline(input: {
  currentBookedMinor: MoneyMinor;
  priorBookedMinor: MoneyMinor;
  currency: string;
  thresholdBps?: number; // default 1000 = 10%
}): PeriodCompare {
  assertMinor(input.currentBookedMinor);
  assertMinor(input.priorBookedMinor);
  const thresholdBps = input.thresholdBps ?? 1000;
  const deltaMinor = input.currentBookedMinor - input.priorBookedMinor;
  const declineBps =
    input.priorBookedMinor === 0
      ? null
      : Math.round(((-deltaMinor) * 10_000) / input.priorBookedMinor);
  const breached = declineBps != null && declineBps >= thresholdBps;
  return {
    currentMinor: input.currentBookedMinor,
    priorMinor: input.priorBookedMinor,
    currency: input.currency,
    deltaMinor,
    declineBps,
    breached,
  };
}

export type ActionStatus =
  | "DETECTED"
  | "UNDER_REVIEW"
  | "ASSIGNED"
  | "APPROVAL_REQUIRED"
  | "APPROVED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "VERIFIED"
  | "DISMISSED"
  | "REOPENED";

const ACTION_TRANSITIONS: Record<ActionStatus, readonly ActionStatus[]> = {
  DETECTED: ["UNDER_REVIEW", "ASSIGNED", "DISMISSED"],
  UNDER_REVIEW: ["ASSIGNED", "APPROVAL_REQUIRED", "DISMISSED"],
  ASSIGNED: ["APPROVAL_REQUIRED", "IN_PROGRESS", "DISMISSED"],
  APPROVAL_REQUIRED: ["APPROVED", "DISMISSED", "UNDER_REVIEW"],
  APPROVED: ["IN_PROGRESS", "DISMISSED"],
  IN_PROGRESS: ["COMPLETED", "DISMISSED"],
  COMPLETED: ["VERIFIED", "REOPENED"],
  VERIFIED: ["REOPENED"],
  DISMISSED: ["REOPENED"],
  REOPENED: ["UNDER_REVIEW", "ASSIGNED", "APPROVAL_REQUIRED"],
};

export function canTransitionAction(from: ActionStatus, to: ActionStatus): boolean {
  return ACTION_TRANSITIONS[from].includes(to);
}

export function transitionAction(from: ActionStatus, to: ActionStatus): ActionStatus {
  if (!canTransitionAction(from, to)) throw Object.assign(new Error(`illegal action transition ${from} -> ${to}`), { code: "ILLEGAL_ACTION_TRANSITION" });
  return to;
}

export interface DetectedIssue {
  issueId: string;
  category: "financial" | "operational" | "inventory" | "customer" | "quality_safety";
  severity: "P0" | "P1" | "P2";
  ruleId: string;
  orgRef: string;
  branchRef?: string;
  detectedAt: string; // ISO datetime
  metricId?: string;
  currentValue?: number | string;
  expectedOrThreshold?: number | string;
  evidence: string[];
  status: ActionStatus;
  estimatedImpactMinor?: MoneyMinor;
  currency?: string;
  requiresApproval: boolean;
  autoExecute: false;
}

/** Build a DETECTED business issue record (never auto-executes). */
export function detectIssue(partial: Omit<DetectedIssue, "status" | "autoExecute"> & { status?: ActionStatus }): DetectedIssue {
  return {
    ...partial,
    status: partial.status ?? "DETECTED",
    autoExecute: false,
  };
}

export interface NearExpiryLot {
  skuRef: string;
  lotRef: string;
  branchRef: string;
  onHand: number;
  expiryDate: IsoDate;
}

/** Lots within window with positive on-hand — recommendation input only. */
export function nearExpiryLots(lots: NearExpiryLot[], asOf: IsoDate, windowDays: number): NearExpiryLot[] {
  if (!Number.isInteger(windowDays) || windowDays < 0) throw new Error("windowDays must be >= 0 integer");
  return lots.filter((l) => {
    if (l.onHand <= 0) return false;
    const days = daysBetween(asOf, l.expiryDate);
    return days >= 0 && days <= windowDays;
  });
}

/**
 * Inter-branch transfer opportunity: stockout (or zero) at demand branch while surplus exists elsewhere.
 * Does not place orders or move stock.
 */
export function stockoutWithSurplus(input: {
  skuRef: string;
  demandBranchRef: string;
  onHandByBranch: Record<string, number>;
  demandEstimate: number;
}): { opportunity: boolean; surplusBranches: string[]; reason: string } {
  const demandOnHand = input.onHandByBranch[input.demandBranchRef] ?? 0;
  if (demandOnHand > 0 || input.demandEstimate <= 0) {
    return { opportunity: false, surplusBranches: [], reason: "no_stockout_or_no_demand" };
  }
  const surplusBranches = Object.entries(input.onHandByBranch)
    .filter(([b, qty]) => b !== input.demandBranchRef && qty > 0)
    .map(([b]) => b);
  return {
    opportunity: surplusBranches.length > 0,
    surplusBranches,
    reason: surplusBranches.length > 0 ? "transfer_before_purchase" : "stockout_no_surplus",
  };
}

/** Platform SaaS amounts must be excluded from provider FI totals. */
export function excludePlatformRevenue<T extends { source: "PROVIDER" | "PLATFORM_SAAS" }>(rows: T[]): T[] {
  return rows.filter((r) => r.source === "PROVIDER");
}

export const METRIC_IDS = {
  REV_BOOKED: "FI.REV.BOOKED",
  CASH_COLLECTED: "FI.CASH.COLLECTED",
  AR_OUTSTANDING: "FI.AR.OUTSTANDING",
  MARGIN_GROSS: "FI.MARGIN.GROSS",
  CF_FORECAST_30D: "FI.CF.FORECAST_30D",
} as const;
