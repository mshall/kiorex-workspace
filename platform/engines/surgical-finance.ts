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
    confirmedContractual: s.contractualBasisConfirmed === true,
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
