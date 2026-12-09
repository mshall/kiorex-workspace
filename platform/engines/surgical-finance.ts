// Surgical financial allocation helpers — NOT a second ledger.
// All money movement remains Kiorly Pay / product postRevenue paths.
// GMV is never platform revenue. Insurance UNKNOWN until verified.

export class SurgicalFinanceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalFinanceError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalFinanceError(code, message);
};

const minor = (n: unknown, what: string): number => {
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) fail("FINANCE_BAD_AMOUNT", `${what} must be a non-negative integer of minor units`);
  return n as number;
};

export type InsuranceCoverageLabel = "UNKNOWN" | "PENDING_VERIFICATION" | "AUTHORIZED" | "DENIED" | "NOT_APPLICABLE";

export interface CaseFinancialSnapshot {
  caseRef: string;
  quotationId: string;
  currency: string;
  gmvMinor: number;
  patientPayableMinor: number;
  depositRequiredMinor: number;
  depositCollectedMinor: number;
  insuranceLabel: InsuranceCoverageLabel;
  insuranceEstimateMinor?: number;
  authorizedPlatformFeeMinor: number;
  /**
   * Partner liabilities keyed by explicit namespace:
   * `med:…` medical partners, `travel:…` travel partners.
   * Unprefixed keys are classified as unrecognized (never assumed medical).
   */
  providerLiabilities: Record<string, number>;
  refundedMinor: number;
  /**
   * Settled platform fee from the authoritative Pay/ledger allocation — never inferred from deposits.
   * Omit or 0 when settlement has not posted.
   */
  settledPlatformFeeMinor?: number;
  /** Explicit contractual basis for economics — insurance label alone is insufficient. */
  contractualBasisConfirmed?: boolean;
}

export interface UnitEconomics {
  caseRef: string;
  gmvMinor: number;
  platformRevenueMinor: number;
  collectedPlatformRevenueMinor: number;
  medicalPartnerLiabilitiesMinor: number;
  travelPartnerLiabilitiesMinor: number;
  unrecognizedPartnerLiabilitiesMinor: number;
  estimatedContributionMarginMinor: number | null;
  /** True only when contractualBasisConfirmed is set — never inferred from insurance alone. */
  confirmedContractual: boolean;
  /** This builder trusts a caller-supplied snapshot: it is a simulation, never an authoritative figure. */
  basis: "CLIENT_SNAPSHOT_SIMULATION";
}

export function assertInsuranceHonesty(label: InsuranceCoverageLabel, displayAsApproved: boolean): void {
  if (displayAsApproved && (label === "UNKNOWN" || label === "PENDING_VERIFICATION")) {
    fail("FINANCE_INSURANCE_MISREPRESENTATION", "unknown or pending coverage must not be shown as approved");
  }
}

export function buildUnitEconomics(s: CaseFinancialSnapshot, costs: {
  coordinationMinor?: number;
  messagingMinor?: number;
  aiMinor?: number;
  paymentProcessingMinor?: number;
  refundLossMinor?: number;
}): UnitEconomics {
  minor(s.gmvMinor, "gmvMinor");
  minor(s.authorizedPlatformFeeMinor, "authorizedPlatformFeeMinor");
  if (s.authorizedPlatformFeeMinor > s.gmvMinor) fail("FINANCE_FEE_GT_GMV", "platform fee cannot exceed GMV");
  const medical = Object.entries(s.providerLiabilities)
    .filter(([k]) => k.startsWith("med:"))
    .reduce((a, [, v]) => a + minor(v, "providerLiabilities.med"), 0);
  const travel = Object.entries(s.providerLiabilities)
    .filter(([k]) => k.startsWith("travel:"))
    .reduce((a, [, v]) => a + minor(v, "providerLiabilities.travel"), 0);
  const unrecognized = Object.entries(s.providerLiabilities)
    .filter(([k]) => !k.startsWith("med:") && !k.startsWith("travel:"))
    .reduce((a, [, v]) => a + minor(v, "providerLiabilities.unrecognized"), 0);
  const varCosts =
    (costs.coordinationMinor ?? 0) +
    (costs.messagingMinor ?? 0) +
    (costs.aiMinor ?? 0) +
    (costs.paymentProcessingMinor ?? 0) +
    (costs.refundLossMinor ?? 0);
  for (const [k, v] of Object.entries(costs)) {
    if (v !== undefined) minor(v, k);
  }
  // Collected platform revenue comes only from settled ledger allocations — never from gross deposits.
  const settled = s.settledPlatformFeeMinor ?? 0;
  minor(settled, "settledPlatformFeeMinor");
  if (settled > s.authorizedPlatformFeeMinor) {
    fail("FINANCE_SETTLED_GT_AUTHORIZED", "settled platform fee cannot exceed authorized platform fee");
  }
  const collected = settled;
  const margin = s.authorizedPlatformFeeMinor - varCosts;
  return {
    caseRef: s.caseRef,
    gmvMinor: s.gmvMinor,
    platformRevenueMinor: s.authorizedPlatformFeeMinor,
    collectedPlatformRevenueMinor: collected,
    medicalPartnerLiabilitiesMinor: medical,
    travelPartnerLiabilitiesMinor: travel,
    unrecognizedPartnerLiabilitiesMinor: unrecognized,
    estimatedContributionMarginMinor: margin,
    // A client-supplied flag can never confirm the contractual basis; use buildAuthoritativeUnitEconomics.
    confirmedContractual: false,
    basis: "CLIENT_SNAPSHOT_SIMULATION",
  };
}

// ───────────── E3: authoritative read model (quotation + contract + posted ledger entries) ─────────────
export type Provenance = "LEDGER_POSTED" | "AUTHORIZED_QUOTATION" | "ESTIMATE" | "UNKNOWN";
/** A figure with its origin. `valueMinor: null` means unknown — it must be rendered as unknown, never as 0. */
export interface Labelled { valueMinor: number | null; provenance: Provenance; sourceRefs: string[]; note?: string }

export interface AuthorizedQuotation {
  quotationId: string;
  caseRef: string;
  /** Only an ACCEPTED (patient-accepted, immutable) quotation is authoritative. */
  status: "ACCEPTED";
  currency: string;
  gmvMinor: number;
  /** null = no signed contract/commission config on record: the fee is UNKNOWN, never assumed 0. */
  platformFeeMinor: number | null;
  contractRef: string | null;
  /** Partner liabilities per the accepted quotation; keys `med:` / `travel:`, anything else is unrecognized. */
  providerLiabilities: Record<string, number>;
}

export type LedgerFactKind = "DEPOSIT_COLLECTED" | "PLATFORM_FEE_SETTLED" | "REFUND" | "PROVIDER_PAID" | "TAX" | "DEDUCTION";
/** A posted entry read from the owning ledger (Kiorly Pay / product ledger). The engine never creates these. */
export interface LedgerFact {
  entryId: string;
  caseRef: string;
  kind: LedgerFactKind;
  amountMinor: number;
  currency: string;
  posted: boolean;
  /** Entry id this one reverses (same kind). */
  reversalOf?: string;
}

export interface AuthoritativeUnitEconomics {
  caseRef: string;
  quotationId: string;
  contractRef: string;
  currency: string;
  basis: "AUTHORITATIVE";
  gmv: Labelled;
  contractedPlatformFee: Labelled;
  collectedPatientFunds: Labelled;
  collectedPlatformRevenue: Labelled;
  /** Needs an approved accounting recognition policy — unknown until one is wired. */
  recognizedRevenue: Labelled;
  medicalPartnerLiabilities: Labelled;
  travelPartnerLiabilities: Labelled;
  unrecognizedPartnerLiabilities: Labelled;
  refunds: Labelled;
  providerPaid: Labelled;
  estimatedContributionMargin: Labelled;
}

const lab = (valueMinor: number | null, provenance: Provenance, sourceRefs: string[], note?: string): Labelled => ({ valueMinor, provenance, sourceRefs, ...(note ? { note } : {}) });

export function buildAuthoritativeUnitEconomics(
  q: AuthorizedQuotation,
  ledger: LedgerFact[] | undefined,
  costs?: { coordinationMinor?: number; messagingMinor?: number; aiMinor?: number; paymentProcessingMinor?: number; refundLossMinor?: number },
): AuthoritativeUnitEconomics {
  if (q.status !== "ACCEPTED") fail("FINANCE_QUOTATION_NOT_ACCEPTED", "only an accepted quotation is authoritative");
  minor(q.gmvMinor, "gmvMinor");
  if (q.platformFeeMinor !== null) minor(q.platformFeeMinor, "platformFeeMinor");
  if (q.platformFeeMinor !== null && q.platformFeeMinor > q.gmvMinor) fail("FINANCE_FEE_GT_GMV", "platform fee cannot exceed GMV");
  const qref = [`quotation:${q.quotationId}`, ...(q.contractRef ? [`contract:${q.contractRef}`] : [])];
  const sum = (pred: (k: string) => boolean) => Object.entries(q.providerLiabilities).filter(([k]) => pred(k)).reduce((a, [, v]) => a + minor(v, "providerLiabilities"), 0);
  const medical = sum((k) => k.startsWith("med:"));
  const travel = sum((k) => k.startsWith("travel:"));
  const unrec = sum((k) => !k.startsWith("med:") && !k.startsWith("travel:"));

  const unknownLedger = (what: string) => lab(null, "UNKNOWN", [], `no posted ledger source supplied for ${what}`);
  let deposits: Labelled, fee: Labelled, refunds: Labelled, paid: Labelled;
  if (ledger === undefined) {
    deposits = unknownLedger("patient funds"); fee = unknownLedger("platform revenue"); refunds = unknownLedger("refunds"); paid = unknownLedger("provider payouts");
  } else {
    const ids = new Set<string>();
    const posted = ledger.filter((f) => {
      if (ids.has(f.entryId)) fail("FINANCE_DUPLICATE_ENTRY", f.entryId);
      ids.add(f.entryId);
      if (f.caseRef !== q.caseRef || f.currency !== q.currency) fail("FINANCE_ENTRY_SCOPE", `${f.entryId} is outside the case/currency`);
      minor(f.amountMinor, "ledger amountMinor");
      return f.posted;
    });
    const byId = new Map(posted.map((f) => [f.entryId, f] as const));
    const net = (kind: LedgerFactKind): { total: number; refs: string[] } => {
      let total = 0; const refs: string[] = [];
      for (const f of posted) {
        if (f.kind !== kind) continue;
        if (f.reversalOf !== undefined) {
          const orig = byId.get(f.reversalOf);
          if (!orig || orig.kind !== kind) fail("FINANCE_REVERSAL_ORPHAN", f.entryId);
          total -= f.amountMinor;
        } else total += f.amountMinor;
        refs.push(`ledger:${f.entryId}`);
      }
      if (total < 0) fail("FINANCE_NEGATIVE_NET", kind);
      return { total, refs };
    };
    const d = net("DEPOSIT_COLLECTED"), f = net("PLATFORM_FEE_SETTLED"), r = net("REFUND"), pp = net("PROVIDER_PAID");
    if (q.platformFeeMinor !== null && f.total > q.platformFeeMinor) fail("FINANCE_SETTLED_GT_AUTHORIZED", "settled platform fee cannot exceed the accepted quotation's fee");
    deposits = lab(d.total, "LEDGER_POSTED", d.refs); fee = lab(f.total, "LEDGER_POSTED", f.refs);
    refunds = lab(r.total, "LEDGER_POSTED", r.refs); paid = lab(pp.total, "LEDGER_POSTED", pp.refs);
  }
  let margin: Labelled = lab(null, "UNKNOWN", [], "variable costs not supplied");
  if (costs && q.platformFeeMinor !== null) {
    for (const [k, v] of Object.entries(costs)) if (v !== undefined) minor(v, k);
    const varCosts = (costs.coordinationMinor ?? 0) + (costs.messagingMinor ?? 0) + (costs.aiMinor ?? 0) + (costs.paymentProcessingMinor ?? 0) + (costs.refundLossMinor ?? 0);
    margin = lab(q.platformFeeMinor - varCosts, "ESTIMATE", qref, "contracted fee minus supplied variable costs; not recognized revenue");
  }
  return {
    caseRef: q.caseRef, quotationId: q.quotationId, contractRef: q.contractRef ?? "UNCONFIGURED", currency: q.currency, basis: "AUTHORITATIVE",
    gmv: lab(q.gmvMinor, "AUTHORIZED_QUOTATION", qref),
    contractedPlatformFee: q.platformFeeMinor === null ? lab(null, "UNKNOWN", [], "no contract/commission config on record for this quotation") : lab(q.platformFeeMinor, "AUTHORIZED_QUOTATION", qref),
    collectedPatientFunds: deposits,
    collectedPlatformRevenue: fee,
    recognizedRevenue: lab(null, "UNKNOWN", [], "no approved revenue-recognition policy wired"),
    medicalPartnerLiabilities: lab(medical, "AUTHORIZED_QUOTATION", qref),
    travelPartnerLiabilities: lab(travel, "AUTHORIZED_QUOTATION", qref),
    unrecognizedPartnerLiabilities: lab(unrec, "AUTHORIZED_QUOTATION", qref),
    refunds, providerPaid: paid, estimatedContributionMargin: margin,
  };
}

export type RefundReason =
  | "PATIENT_CANCEL"
  | "PROVIDER_CANCEL"
  | "CLINICAL_UNSUITABLE"
  | "SCHEDULE_CHANGE"
  | "TRAVEL_DISRUPTION"
  | "PARTIAL_PACKAGE"
  | "UNPERFORMED_SERVICE";

export interface RefundLine {
  componentId: string;
  amountMinor: number;
  refundableMinor: number;
  policy: "FULL" | "PARTIAL" | "NONE" | "REVIEW";
}

export function calculateComponentRefunds(lines: RefundLine[], reason: RefundReason): {
  refundTotalMinor: number;
  requiresReview: boolean;
  lines: Array<RefundLine & { grantedMinor: number }>;
} {
  let total = 0;
  let review = reason === "TRAVEL_DISRUPTION" || reason === "CLINICAL_UNSUITABLE";
  const out = lines.map((l) => {
    minor(l.amountMinor, "amountMinor");
    minor(l.refundableMinor, "refundableMinor");
    if (l.refundableMinor > l.amountMinor) fail("FINANCE_REFUND_GT_AMOUNT", l.componentId);
    let granted = 0;
    if (l.policy === "FULL") granted = l.refundableMinor;
    else if (l.policy === "PARTIAL") granted = Math.floor(l.refundableMinor / 2);
    else if (l.policy === "NONE") granted = 0;
    else {
      review = true;
      granted = 0;
    }
    if (reason === "CLINICAL_UNSUITABLE" && l.policy !== "NONE") granted = l.refundableMinor;
    if (reason === "PROVIDER_CANCEL") granted = l.refundableMinor;
    total += granted;
    return { ...l, grantedMinor: granted };
  });
  return { refundTotalMinor: total, requiresReview: review, lines: out };
}

/** Idempotent payment callback guard: duplicate paymentRef is a no-op success. */
export function dedupePaymentCallback(seen: Set<string>, paymentRef: string): { applied: boolean; duplicate: boolean } {
  if (!paymentRef.trim()) fail("FINANCE_PAYMENT_REF_REQUIRED", "paymentRef required");
  if (seen.has(paymentRef)) return { applied: false, duplicate: true };
  seen.add(paymentRef);
  return { applied: true, duplicate: false };
}

export function dedupeRefundAttempt(seen: Set<string>, refundRef: string): { applied: boolean; duplicate: boolean } {
  if (!refundRef.trim()) fail("FINANCE_REFUND_REF_REQUIRED", "refundRef required");
  if (seen.has(refundRef)) return { applied: false, duplicate: true };
  seen.add(refundRef);
  return { applied: true, duplicate: false };
}

/** Scenario planner (illustrative planning only — not investor forecast). */
export function planCommercialScenario(input: {
  completedCasesPerMonth: number;
  avgPackageGmvMinor: number;
  platformFeePerCaseMinor: number;
  variableCostPerCaseMinor: number;
  fixedCostAnnualMinor: number;
}): {
  annualGmvMinor: number;
  annualPlatformRevenueMinor: number;
  annualVariableMinor: number;
  annualFixedMinor: number;
  operatingResultMinor: number;
} {
  if (!Number.isInteger(input.completedCasesPerMonth) || input.completedCasesPerMonth < 0) {
    fail("FINANCE_BAD_VOLUME", "completedCasesPerMonth must be a non-negative integer");
  }
  minor(input.avgPackageGmvMinor, "avgPackageGmvMinor");
  minor(input.platformFeePerCaseMinor, "platformFeePerCaseMinor");
  minor(input.variableCostPerCaseMinor, "variableCostPerCaseMinor");
  minor(input.fixedCostAnnualMinor, "fixedCostAnnualMinor");
  const cases = input.completedCasesPerMonth * 12;
  const annualGmvMinor = cases * input.avgPackageGmvMinor;
  const annualPlatformRevenueMinor = cases * input.platformFeePerCaseMinor;
  const annualVariableMinor = cases * input.variableCostPerCaseMinor;
  const operatingResultMinor = annualPlatformRevenueMinor - annualVariableMinor - input.fixedCostAnnualMinor;
  return {
    annualGmvMinor,
    annualPlatformRevenueMinor,
    annualVariableMinor,
    annualFixedMinor: input.fixedCostAnnualMinor,
    operatingResultMinor,
  };
}
