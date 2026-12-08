// E34 Insurance Adapter SDK (programme 2026-12-08): capability registry, operating modes, routing rules,
// and error normalisation. Pure — no I/O, no secrets, no invented partner connectivity.
// REAL / LIVE partner calls stay EXTERNALLY_BLOCKED until sandbox credentials + founder approval.
// Contract-pinned claim/eligibility enums remain in insurance-core.ts (contracts 1.56.0 parity).

export type CapabilitySupport =
  | "SUPPORTED"
  | "UNSUPPORTED"
  | "MANUAL_ONLY"
  | "FILE_BASED"
  | "SANDBOX_ONLY"
  | "PARTNER_API"
  | "CERTIFICATION_REQUIRED"
  | "EXTERNALLY_BLOCKED";

export type InsuranceCapability =
  | "getCapabilities"
  | "verifyMembership"
  | "checkEligibility"
  | "checkCoverage"
  | "getBenefitLimits"
  | "getProviderNetwork"
  | "getContractedTariffs"
  | "requestPreAuthorization"
  | "getAuthorizationStatus"
  | "updateAuthorization"
  | "cancelAuthorization"
  | "submitClaim"
  | "getClaimStatus"
  | "correctClaim"
  | "cancelClaim"
  | "submitAppeal"
  | "fetchRemittances"
  | "getSettlementStatus"
  | "getDrugFormulary"
  | "checkPrescriptionCoverage"
  | "processWebhook"
  | "healthCheck";

export const INSURANCE_CAPABILITIES: readonly InsuranceCapability[] = [
  "getCapabilities", "verifyMembership", "checkEligibility", "checkCoverage", "getBenefitLimits",
  "getProviderNetwork", "getContractedTariffs", "requestPreAuthorization", "getAuthorizationStatus",
  "updateAuthorization", "cancelAuthorization", "submitClaim", "getClaimStatus", "correctClaim",
  "cancelClaim", "submitAppeal", "fetchRemittances", "getSettlementStatus", "getDrugFormulary",
  "checkPrescriptionCoverage", "processWebhook", "healthCheck",
];

export type OperatingMode = "MANUAL" | "SEMI_AUTOMATED" | "SANDBOX_INTEGRATED" | "PRODUCTION_INTEGRATED";
export const OPERATING_MODES: readonly OperatingMode[] = ["MANUAL", "SEMI_AUTOMATED", "SANDBOX_INTEGRATED", "PRODUCTION_INTEGRATED"];

const MODE_NEXT: Record<OperatingMode, OperatingMode[]> = {
  MANUAL: ["SEMI_AUTOMATED", "SANDBOX_INTEGRATED"],
  SEMI_AUTOMATED: ["SANDBOX_INTEGRATED", "MANUAL"],
  SANDBOX_INTEGRATED: ["PRODUCTION_INTEGRATED", "SEMI_AUTOMATED", "MANUAL"],
  PRODUCTION_INTEGRATED: ["SANDBOX_INTEGRATED", "SEMI_AUTOMATED", "MANUAL"],
};

export type PartnerLifecycleStatus =
  | "DISCOVERY"
  | "PUBLIC_DOCUMENTATION_AVAILABLE"
  | "PARTNER_DOCUMENTATION_REQUIRED"
  | "SANDBOX_REQUESTED"
  | "SANDBOX_CONFIGURED"
  | "SANDBOX_VERIFIED"
  | "UAT_PENDING"
  | "CERTIFICATION_PENDING"
  | "PRODUCTION_APPROVED"
  | "LIVE"
  | "SUSPENDED"
  | "DISABLED";

export type InsuranceNormalizedError =
  | "AUTHENTICATION_FAILED"
  | "AUTHORIZATION_FAILED"
  | "INVALID_MEMBERSHIP"
  | "POLICY_EXPIRED"
  | "COVERAGE_UNKNOWN"
  | "SERVICE_NOT_COVERED"
  | "AUTHORIZATION_REQUIRED"
  | "INVALID_CLAIM"
  | "DUPLICATE_CLAIM"
  | "RATE_LIMITED"
  | "PARTNER_UNAVAILABLE"
  | "REQUEST_TIMEOUT"
  | "UNKNOWN_TRANSACTION_STATE"
  | "UNSUPPORTED_OPERATION"
  | "EXTERNAL_BLOCKED"
  | "CREDENTIALS_MISSING"
  | "CREDENTIALS_EXPIRED";

export class InsuranceAdapterError extends Error {
  readonly code: InsuranceNormalizedError;
  readonly externalCode?: string;
  readonly externalRef?: string;
  readonly retryable: boolean;
  constructor(code: InsuranceNormalizedError, message: string, opts: { externalCode?: string; externalRef?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = "InsuranceAdapterError";
    this.code = code;
    this.externalCode = opts.externalCode;
    this.externalRef = opts.externalRef;
    this.retryable = opts.retryable ?? false;
  }
}

export type CapabilityMap = Partial<Record<InsuranceCapability, CapabilitySupport>>;

export interface AdapterDescriptor {
  adapterId: string;
  partnerRef: string;
  label: string;
  protocols: Array<"REST" | "SOAP" | "FHIR" | "EDI" | "XML" | "CSV" | "XLSX" | "SFTP" | "WEBHOOK" | "MANUAL" | "BATCH_FILE">;
  lifecycle: PartnerLifecycleStatus;
  operatingMode: OperatingMode;
  capabilities: CapabilityMap;
  /** Secret store refs only — never raw credentials. */
  credentialRefs?: string[];
  markets: string[];
  notes?: string;
}

export function capabilityOf(d: AdapterDescriptor, op: InsuranceCapability): CapabilitySupport {
  if (op === "getCapabilities" || op === "healthCheck") return d.capabilities[op] ?? "SUPPORTED";
  return d.capabilities[op] ?? "UNSUPPORTED";
}

export function assertCapability(d: AdapterDescriptor, op: InsuranceCapability): CapabilitySupport {
  const s = capabilityOf(d, op);
  if (s === "UNSUPPORTED") throw new InsuranceAdapterError("UNSUPPORTED_OPERATION", `${d.adapterId} does not support ${op}`);
  if (s === "EXTERNALLY_BLOCKED" || s === "CERTIFICATION_REQUIRED") {
    throw new InsuranceAdapterError("EXTERNAL_BLOCKED", `${d.adapterId}:${op} is ${s}; partner approval required`, { retryable: false });
  }
  if (s === "SANDBOX_ONLY" && d.operatingMode === "PRODUCTION_INTEGRATED") {
    throw new InsuranceAdapterError("EXTERNAL_BLOCKED", `${d.adapterId}:${op} is sandbox-only`, { retryable: false });
  }
  return s;
}

/** Operating-mode transitions preserve claim/membership history outside this pure helper. */
export function canTransitionOperatingMode(from: OperatingMode, to: OperatingMode): boolean {
  return MODE_NEXT[from].includes(to);
}

export function transitionOperatingMode(from: OperatingMode, to: OperatingMode): OperatingMode {
  if (!canTransitionOperatingMode(from, to)) {
    throw new InsuranceAdapterError("UNSUPPORTED_OPERATION", `illegal operating-mode transition ${from} -> ${to}`);
  }
  return to;
}

export interface RouteQuery {
  market: string;
  insurerRef?: string;
  administratorRef?: string;
  financialPayerRef?: string;
  planRef?: string;
  networkRef?: string;
  providerContractRef?: string;
  branchRef?: string;
  serviceCategory?: string;
  operation: InsuranceCapability;
}

export type RouteDecision =
  | { ok: true; adapterId: string; support: CapabilitySupport; reason: string }
  | { ok: false; status: "PENDING" | "UNAVAILABLE"; reason: string; manualFallback: true };

/**
 * Insurance routing never fails over a claim to an unrelated financial payer.
 * Alternative adapters are accepted only when they share the same financialPayerRef (or none is set).
 */
export function routeInsurance(adapters: AdapterDescriptor[], q: RouteQuery): RouteDecision {
  const marketOk = adapters.filter((a) => a.markets.includes(q.market) && a.lifecycle !== "DISABLED" && a.lifecycle !== "SUSPENDED");
  const samePayer = marketOk.filter((a) => {
    if (!q.financialPayerRef) return true;
    return a.partnerRef === q.financialPayerRef || a.partnerRef === q.administratorRef || a.partnerRef === q.insurerRef;
  });
  const candidates = (samePayer.length ? samePayer : []).filter((a) => {
    const s = capabilityOf(a, q.operation);
    return s !== "UNSUPPORTED";
  });
  if (!candidates.length) {
    return { ok: false, status: "UNAVAILABLE", reason: `no authorized route for ${q.operation} in ${q.market}`, manualFallback: true };
  }
  const prefer = (s: CapabilitySupport) =>
    ({ PARTNER_API: 0, SANDBOX_ONLY: 1, FILE_BASED: 2, MANUAL_ONLY: 3, CERTIFICATION_REQUIRED: 4, EXTERNALLY_BLOCKED: 5, SUPPORTED: 0, UNSUPPORTED: 9 } as Record<CapabilitySupport, number>)[s];
  const ranked = [...candidates].sort((a, b) => prefer(capabilityOf(a, q.operation)) - prefer(capabilityOf(b, q.operation)));
  const best = ranked[0]!;
  const support = capabilityOf(best, q.operation);
  if (support === "EXTERNALLY_BLOCKED" || support === "CERTIFICATION_REQUIRED") {
    return { ok: false, status: "PENDING", reason: `${best.adapterId} requires partner enablement for ${q.operation}`, manualFallback: true };
  }
  return { ok: true, adapterId: best.adapterId, support, reason: `routed to ${best.adapterId}` };
}

export function normalizePartnerHttpError(status: number, body?: { code?: string; message?: string; id?: string }): InsuranceAdapterError {
  const msg = body?.message ?? `partner HTTP ${status}`;
  const ext = { externalCode: body?.code ?? String(status), externalRef: body?.id, retryable: false as boolean };
  if (status === 401) return new InsuranceAdapterError("AUTHENTICATION_FAILED", msg, ext);
  if (status === 403) return new InsuranceAdapterError("AUTHORIZATION_FAILED", msg, ext);
  if (status === 404) return new InsuranceAdapterError("INVALID_MEMBERSHIP", msg, ext);
  if (status === 409) return new InsuranceAdapterError("DUPLICATE_CLAIM", msg, ext);
  if (status === 422) return new InsuranceAdapterError("INVALID_CLAIM", msg, ext);
  if (status === 429) return new InsuranceAdapterError("RATE_LIMITED", msg, { ...ext, retryable: true });
  if (status === 408 || status >= 500) return new InsuranceAdapterError("PARTNER_UNAVAILABLE", msg, { ...ext, retryable: true });
  return new InsuranceAdapterError("UNKNOWN_TRANSACTION_STATE", msg, { ...ext, retryable: true });
}

/** Manual + mock descriptors always available; never report LIVE. */
export function builtInManualAdapter(markets: string[] = ["EG"]): AdapterDescriptor {
  const manualOps = Object.fromEntries(INSURANCE_CAPABILITIES.map((c) => [c, c === "processWebhook" ? "UNSUPPORTED" : "MANUAL_ONLY"])) as CapabilityMap;
  return {
    adapterId: "insurance.manual",
    partnerRef: "manual",
    label: "Manual insurance operations",
    protocols: ["MANUAL"],
    lifecycle: "LIVE",
    operatingMode: "MANUAL",
    capabilities: { ...manualOps, getCapabilities: "SUPPORTED", healthCheck: "SUPPORTED" },
    markets,
    notes: "Production-capable manual mode: staff records payer answers with audit evidence. Never treated as electronically verified.",
  };
}

export function builtInMockAdapter(markets: string[] = ["EG"]): AdapterDescriptor {
  const mockOps = Object.fromEntries(INSURANCE_CAPABILITIES.map((c) => [c, "SUPPORTED"])) as CapabilityMap;
  return {
    adapterId: "insurance.mock",
    partnerRef: "mock",
    label: "Deterministic mock payer",
    protocols: ["REST"],
    lifecycle: "SANDBOX_VERIFIED",
    operatingMode: "SANDBOX_INTEGRATED",
    capabilities: { ...mockOps, processWebhook: "UNSUPPORTED" },
    markets,
    notes: "SIMULATED only. Must never be labelled as LIVE coverage or real payer approval.",
  };
}

export type VerificationProvenance =
  | "PATIENT_DECLARED"
  | "PROVIDER_RECORDED"
  | "MANUALLY_VERIFIED"
  | "EXTERNALLY_VERIFIED"
  | "SIMULATED";

/** Simulated answers must never be presented as real coverage. */
export function coverageLabel(provenance: VerificationProvenance, eligible: boolean): { displayAsApproved: boolean; label: string } {
  if (provenance === "SIMULATED") return { displayAsApproved: false, label: "SIMULATED_NOT_LIVE" };
  if (!eligible) return { displayAsApproved: false, label: "NOT_APPROVED" };
  if (provenance === "EXTERNALLY_VERIFIED" || provenance === "MANUALLY_VERIFIED") return { displayAsApproved: true, label: "VERIFIED" };
  return { displayAsApproved: false, label: "UNVERIFIED" };
}
