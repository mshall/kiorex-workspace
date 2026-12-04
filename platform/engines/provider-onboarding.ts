/**
 * E09 shared Provider Onboarding orchestration (pure, no I/O).
 *
 * Composes country/vertical policy packs, application state, deterministic risk,
 * activation gates and document-intelligence *recommendations*. Nothing here
 * approves a mandatory credential, enables marketplace listing, or provisions a
 * tenant — products and ops remain the systems of record (ADR-040, ADR-025).
 *
 * Mock / fixture verification must never approve a real provider: callers must
 * keep `verificationMode: 'FIXTURE' | 'SIMULATED'` out of production activation.
 */
export type OperatingMode = "KIORLY_STANDALONE" | "KIOREX_MARKETPLACE" | "COMBINED";
export type OrganizationType =
  | "INDEPENDENT_PROFESSIONAL"
  | "SINGLE_BRANCH"
  | "MULTI_BRANCH"
  | "MULTI_VERTICAL"
  | "ENTERPRISE_GROUP"
  | "HOSPITAL"
  | "DEPARTMENT"
  | "FRANCHISE";
export type VerticalKind = "CLINIC" | "NURSE" | "PHYSIO" | "PHARMACY" | "LAB" | "RADIOLOGY" | "DENTAL";
export type ApplicationStatus =
  | "DRAFT"
  | "AWAITING_SUBMISSION"
  | "SUBMITTED"
  | "AWAITING_DOCUMENTS"
  | "DOCUMENTS_PROCESSING"
  | "AWAITING_VERIFICATION"
  | "VERIFICATION_IN_PROGRESS"
  | "AWAITING_PROVIDER_ACTION"
  | "AWAITING_MANUAL_REVIEW"
  | "AWAITING_AGREEMENT"
  | "AWAITING_PAYMENT"
  | "PROVISIONING"
  | "CONFIGURATION_IN_PROGRESS"
  | "AWAITING_READINESS"
  | "READY_FOR_ACTIVATION"
  | "ACTIVATED"
  | "RESTRICTED"
  | "REJECTED"
  | "SUSPENDED"
  | "WITHDRAWN"
  | "EXPIRED";

export type TaskStatus =
  | "NOT_REQUESTED"
  | "REQUIRED"
  | "SUBMITTED"
  | "PROCESSING"
  | "VERIFIED"
  | "UNVERIFIED"
  | "INCONCLUSIVE"
  | "REJECTED"
  | "EXPIRED"
  | "REVOKED"
  | "SUPERSEDED";

export type RiskTier = "LOW" | "MEDIUM" | "HIGH" | "BLOCK";
export type VerificationMode = "FIXTURE" | "SIMULATED" | "PRODUCTION";

export interface DocumentRequirement {
  key: string;
  kind: string;
  required: boolean;
  verticals?: VerticalKind[];
  organizationTypes?: OrganizationType[];
  operatingModes?: OperatingMode[];
}

export interface CredentialRequirement {
  key: string;
  kind: "PROFESSIONAL_LICENCE" | "SYNDICATE_REGISTRATION" | "SPECIALTY_CERTIFICATE" | "RADIATION_SAFETY" | "FACILITY_LICENCE" | "COMMERCIAL_REGISTRATION" | "OTHER";
  required: boolean;
  registry?: "EMS" | "EDA" | "MOH" | "COMMERCIAL_REGISTRY" | "OTHER";
  verticals?: VerticalKind[];
}

export interface CountryPolicyPack {
  countryCode: string;
  version: string;
  effectiveFrom: string;
  supportedVerticals: VerticalKind[];
  supportedOrganizationTypes: OrganizationType[];
  supportedOperatingModes: OperatingMode[];
  documents: DocumentRequirement[];
  credentials: CredentialRequirement[];
  /** Days before credential expiry to open renewal (default 90). */
  renewalOpenDays: number;
  /** When true, marketplace activation needs a second ops person (ADR-040). */
  marketplaceTwoPersonApproval: boolean;
  /** Straight-through only when risk is LOW and every required task is VERIFIED by a non-fixture source. */
  allowStraightThrough: boolean;
  manualReviewWhen: Array<"HIGH_RISK" | "FIXTURE_VERIFICATION" | "LOW_OCR_CONFIDENCE" | "NAME_MISMATCH" | "DUPLICATE_SIGNAL" | "EXPIRED_CREDENTIAL">;
}

/** Egypt launch pack — configuration only; no fabricated government API. */
export const EGYPT_POLICY_PACK_V1: CountryPolicyPack = {
  countryCode: "EG",
  version: "eg-provider-onboarding-1.0.0",
  effectiveFrom: "2026-12-04",
  supportedVerticals: ["CLINIC", "NURSE", "PHYSIO", "PHARMACY", "LAB", "RADIOLOGY", "DENTAL"],
  supportedOrganizationTypes: [
    "INDEPENDENT_PROFESSIONAL",
    "SINGLE_BRANCH",
    "MULTI_BRANCH",
    "MULTI_VERTICAL",
    "ENTERPRISE_GROUP",
    "HOSPITAL",
    "DEPARTMENT",
    "FRANCHISE",
  ],
  supportedOperatingModes: ["KIORLY_STANDALONE", "KIOREX_MARKETPLACE", "COMBINED"],
  renewalOpenDays: 90,
  marketplaceTwoPersonApproval: true,
  allowStraightThrough: true,
  manualReviewWhen: ["HIGH_RISK", "FIXTURE_VERIFICATION", "LOW_OCR_CONFIDENCE", "NAME_MISMATCH", "DUPLICATE_SIGNAL", "EXPIRED_CREDENTIAL"],
  documents: [
    { key: "national_id", kind: "NATIONAL_ID", required: true },
    { key: "commercial_registration", kind: "COMMERCIAL_REGISTRATION", required: true, organizationTypes: ["SINGLE_BRANCH", "MULTI_BRANCH", "MULTI_VERTICAL", "ENTERPRISE_GROUP", "HOSPITAL", "FRANCHISE"] },
    { key: "facility_licence", kind: "FACILITY_LICENCE", required: true, organizationTypes: ["SINGLE_BRANCH", "MULTI_BRANCH", "MULTI_VERTICAL", "ENTERPRISE_GROUP", "HOSPITAL", "FRANCHISE", "DEPARTMENT"] },
    { key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true },
    { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true, verticals: ["CLINIC", "NURSE", "PHYSIO", "DENTAL", "PHARMACY"] },
    { key: "pharmacy_licence", kind: "PHARMACY_LICENCE", required: true, verticals: ["PHARMACY"] },
    { key: "lab_licence", kind: "LAB_LICENCE", required: true, verticals: ["LAB"] },
    { key: "radiation_safety", kind: "RADIATION_SAFETY", required: true, verticals: ["RADIOLOGY"] },
    { key: "bank_proof", kind: "BANK_OWNERSHIP", required: true, operatingModes: ["KIOREX_MARKETPLACE", "COMBINED"] },
  ],
  credentials: [
    { key: "ems_licence", kind: "PROFESSIONAL_LICENCE", required: true, registry: "EMS", verticals: ["CLINIC", "NURSE", "PHYSIO", "DENTAL"] },
    { key: "eda_pharmacy", kind: "PROFESSIONAL_LICENCE", required: true, registry: "EDA", verticals: ["PHARMACY"] },
    { key: "moh_facility", kind: "FACILITY_LICENCE", required: true, registry: "MOH" },
    { key: "radiation", kind: "RADIATION_SAFETY", required: true, registry: "MOH", verticals: ["RADIOLOGY"] },
  ],
};

export interface ProviderApplicationDraft {
  applicationId: string;
  countryCode: string;
  verticals: VerticalKind[];
  organizationType: OrganizationType;
  operatingMode: OperatingMode;
  status: ApplicationStatus;
  verificationMode: VerificationMode;
  /** Opaque refs only — no PHI in this pure model. */
  legalEntityRef?: string;
  facilityRef?: string;
  applicantRef?: string;
  tasks: Record<string, TaskStatus>;
  riskSignals: string[];
  ocrConfidenceMin?: number;
  duplicateScore?: number;
  agreementsSigned?: boolean;
  subscriptionReady?: boolean;
  payReady?: boolean;
  workspaceProvisioned?: boolean;
  marketplaceEligible?: boolean;
  policyVersion: string;
}

export interface ActivationGates {
  softwareSubscription: boolean;
  marketplaceParticipation: boolean;
  paymentAcceptance: boolean;
  payoutEligibility: boolean;
  regulatedClinical: boolean;
}

const TERMINAL: ApplicationStatus[] = ["ACTIVATED", "REJECTED", "WITHDRAWN", "EXPIRED", "SUSPENDED"];

export function requirementsFor(
  pack: CountryPolicyPack,
  q: { verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode },
): { documents: DocumentRequirement[]; credentials: CredentialRequirement[] } {
  const match = <T extends { verticals?: VerticalKind[]; organizationTypes?: OrganizationType[]; operatingModes?: OperatingMode[] }>(row: T) =>
    (!row.verticals || row.verticals.some((v) => q.verticals.includes(v))) &&
    (!row.organizationTypes || row.organizationTypes.includes(q.organizationType)) &&
    (!row.operatingModes || row.operatingModes.includes(q.operatingMode));
  return {
    documents: pack.documents.filter(match),
    credentials: pack.credentials.filter(match),
  };
}

export function assessRisk(app: ProviderApplicationDraft, pack: CountryPolicyPack): { tier: RiskTier; reasons: string[]; forceManualReview: boolean } {
  const reasons: string[] = [];
  if (app.verificationMode !== "PRODUCTION") reasons.push("FIXTURE_VERIFICATION");
  if ((app.ocrConfidenceMin ?? 1) < 0.85) reasons.push("LOW_OCR_CONFIDENCE");
  if ((app.duplicateScore ?? 0) >= 0.8) reasons.push("DUPLICATE_SIGNAL");
  if (app.riskSignals.includes("NAME_MISMATCH")) reasons.push("NAME_MISMATCH");
  if (app.riskSignals.includes("EXPIRED_CREDENTIAL")) reasons.push("EXPIRED_CREDENTIAL");
  if (app.riskSignals.includes("SUSPICIOUS_DOCUMENT")) reasons.push("HIGH_RISK");
  if (app.riskSignals.includes("SANCTIONS_HIT")) reasons.push("HIGH_RISK");

  let tier: RiskTier = "LOW";
  if (reasons.includes("HIGH_RISK") || reasons.includes("SANCTIONS_HIT")) tier = "BLOCK";
  else if (reasons.includes("DUPLICATE_SIGNAL") || reasons.includes("NAME_MISMATCH") || reasons.includes("EXPIRED_CREDENTIAL")) tier = "HIGH";
  else if (reasons.includes("LOW_OCR_CONFIDENCE") || reasons.includes("FIXTURE_VERIFICATION")) tier = "MEDIUM";

  const forceManualReview =
    tier === "BLOCK" ||
    tier === "HIGH" ||
    reasons.some((r) => pack.manualReviewWhen.includes(r as (typeof pack.manualReviewWhen)[number]));

  return { tier, reasons, forceManualReview };
}

export function activationGates(app: ProviderApplicationDraft, risk: { tier: RiskTier; forceManualReview: boolean }): ActivationGates {
  const requiredOk = Object.values(app.tasks).every((t) => t === "VERIFIED" || t === "NOT_REQUESTED" || t === "SUPERSEDED");
  const productionOk = app.verificationMode === "PRODUCTION";
  const base = requiredOk && !risk.forceManualReview && risk.tier !== "BLOCK" && productionOk && app.agreementsSigned === true;
  const marketplaceWanted = app.operatingMode === "KIOREX_MARKETPLACE" || app.operatingMode === "COMBINED";
  return {
    softwareSubscription: !!(base && app.subscriptionReady && app.workspaceProvisioned),
    marketplaceParticipation: !!(base && marketplaceWanted && app.marketplaceEligible && app.payReady),
    paymentAcceptance: !!(base && app.payReady),
    payoutEligibility: !!(base && app.payReady && marketplaceWanted),
    regulatedClinical: !!(base && requiredOk && productionOk),
  };
}

/** Idempotent status transition. Returns null when the transition is illegal. */
export function transition(app: ProviderApplicationDraft, to: ApplicationStatus, risk: { forceManualReview: boolean; tier: RiskTier }): ProviderApplicationDraft | null {
  if (app.status === to) return app;
  if (TERMINAL.includes(app.status)) {
    // Suspended may move to RESTRICTED or back to review; keep pure engine conservative.
    if (!(app.status === "SUSPENDED" && (to === "RESTRICTED" || to === "AWAITING_MANUAL_REVIEW"))) return null;
  }
  const allowed: Partial<Record<ApplicationStatus, ApplicationStatus[]>> = {
    DRAFT: ["AWAITING_SUBMISSION", "SUBMITTED", "WITHDRAWN"],
    AWAITING_SUBMISSION: ["SUBMITTED", "WITHDRAWN"],
    SUBMITTED: ["AWAITING_DOCUMENTS", "DOCUMENTS_PROCESSING", "AWAITING_VERIFICATION", "AWAITING_MANUAL_REVIEW", "REJECTED"],
    AWAITING_DOCUMENTS: ["DOCUMENTS_PROCESSING", "AWAITING_PROVIDER_ACTION", "WITHDRAWN"],
    DOCUMENTS_PROCESSING: ["AWAITING_VERIFICATION", "AWAITING_PROVIDER_ACTION", "AWAITING_MANUAL_REVIEW"],
    AWAITING_VERIFICATION: ["VERIFICATION_IN_PROGRESS", "AWAITING_MANUAL_REVIEW", "AWAITING_PROVIDER_ACTION"],
    VERIFICATION_IN_PROGRESS: ["AWAITING_MANUAL_REVIEW", "AWAITING_AGREEMENT", "AWAITING_PROVIDER_ACTION", "REJECTED"],
    AWAITING_PROVIDER_ACTION: ["DOCUMENTS_PROCESSING", "AWAITING_VERIFICATION", "AWAITING_AGREEMENT", "WITHDRAWN"],
    AWAITING_MANUAL_REVIEW: ["AWAITING_AGREEMENT", "AWAITING_PROVIDER_ACTION", "REJECTED", "RESTRICTED"],
    AWAITING_AGREEMENT: ["AWAITING_PAYMENT", "PROVISIONING", "REJECTED"],
    AWAITING_PAYMENT: ["PROVISIONING", "AWAITING_PROVIDER_ACTION", "REJECTED"],
    PROVISIONING: ["CONFIGURATION_IN_PROGRESS", "AWAITING_READINESS", "AWAITING_MANUAL_REVIEW"],
    CONFIGURATION_IN_PROGRESS: ["AWAITING_READINESS"],
    AWAITING_READINESS: ["READY_FOR_ACTIVATION", "AWAITING_PROVIDER_ACTION"],
    READY_FOR_ACTIVATION: ["ACTIVATED", "RESTRICTED"],
    ACTIVATED: ["RESTRICTED", "SUSPENDED"],
    RESTRICTED: ["AWAITING_MANUAL_REVIEW", "READY_FOR_ACTIVATION", "SUSPENDED"],
    SUSPENDED: ["AWAITING_MANUAL_REVIEW", "RESTRICTED"],
    REJECTED: [],
    WITHDRAWN: [],
    EXPIRED: ["AWAITING_SUBMISSION"],
  };
  if (risk.tier === "BLOCK" && to === "ACTIVATED") return null;
  if (risk.forceManualReview && to === "ACTIVATED") return null;
  if (app.verificationMode !== "PRODUCTION" && to === "ACTIVATED") return null;
  const next = allowed[app.status];
  if (!next?.includes(to)) return null;
  return { ...app, status: to };
}

/**
 * Straight-through eligibility: LOW risk, production verification, every required
 * document/credential task VERIFIED, agreements signed. Never true for fixture mode.
 */
export function straightThroughEligible(app: ProviderApplicationDraft, pack: CountryPolicyPack): boolean {
  if (!pack.allowStraightThrough) return false;
  if (app.verificationMode !== "PRODUCTION") return false;
  const req = requirementsFor(pack, app);
  for (const d of req.documents.filter((x) => x.required)) {
    if (app.tasks[d.key] !== "VERIFIED") return false;
  }
  for (const c of req.credentials.filter((x) => x.required)) {
    if (app.tasks[c.key] !== "VERIFIED") return false;
  }
  const risk = assessRisk(app, pack);
  return risk.tier === "LOW" && !risk.forceManualReview && app.agreementsSigned === true;
}

export interface DocumentIntelligenceInput {
  documentRef: string;
  mimeType: string;
  byteLength: number;
  /** Fixture hooks: filename or label tags like #blur #mismatch */
  label?: string;
}
export interface DocumentIntelligenceResult {
  classification: string;
  quality: "OK" | "BLUR" | "CROP" | "UNSUPPORTED";
  confidence: number;
  extracted: Record<string, string>;
  recommendation: "ACCEPT" | "REPLACE" | "REVIEW";
  /** Always true — AI/OCR is never authoritative for mandatory credentials. */
  decisionRequired: true;
  tamperIndicators: string[];
}

/** Deterministic document intelligence fixture (no model call). */
export function analyseDocumentFixture(i: DocumentIntelligenceInput): DocumentIntelligenceResult {
  if (i.byteLength <= 0 || i.byteLength > 15_000_000) {
    return { classification: "UNKNOWN", quality: "UNSUPPORTED", confidence: 0, extracted: {}, recommendation: "REPLACE", decisionRequired: true, tamperIndicators: ["SIZE"] };
  }
  const label = i.label ?? "";
  if (/#blur/i.test(label)) {
    return { classification: "UNKNOWN", quality: "BLUR", confidence: 0.4, extracted: {}, recommendation: "REPLACE", decisionRequired: true, tamperIndicators: [] };
  }
  if (/#tamper/i.test(label)) {
    return { classification: "NATIONAL_ID", quality: "OK", confidence: 0.55, extracted: {}, recommendation: "REVIEW", decisionRequired: true, tamperIndicators: ["PIXEL_ANOMALY"] };
  }
  if (/#mismatch/i.test(label)) {
    return {
      classification: "PROFESSIONAL_LICENCE",
      quality: "OK",
      confidence: 0.91,
      extracted: { fullName: "OTHER PERSON", licenceNumber: "EG-000" },
      recommendation: "REVIEW",
      decisionRequired: true,
      tamperIndicators: ["NAME_MISMATCH"],
    };
  }
  return {
    classification: /licence|license/i.test(label) ? "PROFESSIONAL_LICENCE" : /id/i.test(label) ? "NATIONAL_ID" : "GENERIC",
    quality: "OK",
    confidence: 0.93,
    extracted: { fullName: "FIXTURE NAME", licenceNumber: "EG-12345" },
    recommendation: "ACCEPT",
    decisionRequired: true,
    tamperIndicators: [],
  };
}

/** Seed required tasks from the policy pack (idempotent). */
export function seedRequiredTasks(app: ProviderApplicationDraft, pack: CountryPolicyPack): ProviderApplicationDraft {
  const req = requirementsFor(pack, app);
  const tasks = { ...app.tasks };
  for (const d of req.documents) {
    if (tasks[d.key] === undefined) tasks[d.key] = d.required ? "REQUIRED" : "NOT_REQUESTED";
  }
  for (const c of req.credentials) {
    if (tasks[c.key] === undefined) tasks[c.key] = c.required ? "REQUIRED" : "NOT_REQUESTED";
  }
  return { ...app, tasks, policyVersion: pack.version };
}

// ─── Government registry gate (human confirmation; no live I/O here) ─────────

export type GovernmentRegistry = NonNullable<CredentialRequirement["registry"]>;
export type GovernmentRegistryIntegrationStatus =
  | "AWAITING_HUMAN_CONFIRMATION"
  | "FIXTURE_ADVISORY_ONLY"
  | "LIVE_ENABLED";

export type GovernmentRegistryGate = {
  registry: GovernmentRegistry;
  integrationStatus: GovernmentRegistryIntegrationStatus;
  liveIntegrationAllowed: boolean;
  humanVerificationRequired: true;
  note: string;
};

const GOV_NOTE: Record<GovernmentRegistryIntegrationStatus, string> = {
  AWAITING_HUMAN_CONFIRMATION:
    "Live government registry APIs are not confirmed. Humans verify licences; fixture advice never auto-approves.",
  FIXTURE_ADVISORY_ONLY:
    "KYC wire is ON in fixture/simulated mode only. A person still records verify_licence before go-live.",
  LIVE_ENABLED:
    "Live government registry calls are enabled after founder confirmation. Human verify_licence remains mandatory.",
};

/**
 * Pure gate for EMS/EDA/MOH (and peers). Callers pass flags — this engine never reads env.
 * Live enable requires both KYC wire and an explicit founder confirmation flag.
 */
export function governmentRegistryStatus(input: {
  registry: GovernmentRegistry;
  kycWireEnabled?: boolean;
  liveConfirmedByFounder?: boolean;
}): GovernmentRegistryGate {
  const wire = Boolean(input.kycWireEnabled);
  const live = Boolean(input.liveConfirmedByFounder);
  if (wire && live) {
    return {
      registry: input.registry,
      integrationStatus: "LIVE_ENABLED",
      liveIntegrationAllowed: true,
      humanVerificationRequired: true,
      note: GOV_NOTE.LIVE_ENABLED,
    };
  }
  if (wire) {
    return {
      registry: input.registry,
      integrationStatus: "FIXTURE_ADVISORY_ONLY",
      liveIntegrationAllowed: false,
      humanVerificationRequired: true,
      note: GOV_NOTE.FIXTURE_ADVISORY_ONLY,
    };
  }
  return {
    registry: input.registry,
    integrationStatus: "AWAITING_HUMAN_CONFIRMATION",
    liveIntegrationAllowed: false,
    humanVerificationRequired: true,
    note: GOV_NOTE.AWAITING_HUMAN_CONFIRMATION,
  };
}

export function defaultRegistriesForVertical(vertical: VerticalKind): GovernmentRegistry[] {
  switch (vertical) {
    case "PHARMACY":
      return ["EDA"];
    case "LAB":
    case "RADIOLOGY":
      return ["MOH"];
    default:
      return ["EMS"];
  }
}

/** Advisory next actions for ops after document intelligence — never closes a credential task. */
export function documentNextActions(r: DocumentIntelligenceResult): string[] {
  const actions = ["HUMAN_REVIEW_REQUIRED"];
  if (r.recommendation === "REPLACE" || r.quality === "BLUR" || r.quality === "CROP" || r.quality === "UNSUPPORTED") {
    actions.push("ASK_PROVIDER_REPLACE_DOCUMENT");
  }
  if (r.recommendation === "REVIEW" || r.tamperIndicators.length > 0) {
    actions.push("ESCALATE_MANUAL_VERIFICATION");
  }
  if (r.recommendation === "ACCEPT") {
    actions.push("RECORD_VERIFY_LICENCE_AFTER_HUMAN_CHECK");
  }
  return actions;
}

/**
 * Mode D enterprise / multi-vertical application seed (pure).
 * Always FIXTURE verification — never production-approves.
 */
export function enterpriseApplicationDraft(input: {
  applicationId: string;
  verticals: VerticalKind[];
  organizationType: Extract<OrganizationType, "MULTI_VERTICAL" | "ENTERPRISE_GROUP" | "HOSPITAL" | "FRANCHISE" | "MULTI_BRANCH">;
  operatingMode?: OperatingMode;
  countryCode?: string;
}): ProviderApplicationDraft {
  const pack = EGYPT_POLICY_PACK_V1;
  const draft: ProviderApplicationDraft = {
    applicationId: input.applicationId,
    countryCode: (input.countryCode ?? "EG").toUpperCase().slice(0, 2) || "EG",
    verticals: input.verticals.length ? input.verticals : ["CLINIC"],
    organizationType: input.organizationType,
    operatingMode: input.operatingMode ?? "COMBINED",
    status: "DRAFT",
    verificationMode: "FIXTURE",
    tasks: {},
    riskSignals: [],
    policyVersion: pack.version,
  };
  return seedRequiredTasks(draft, pack);
}

/**
 * Provider Passport reusable-credential share (scaffold).
 * Cross-org disclosure needs counsel — this never returns allowed:true.
 */
export function providerPassportShareEligibility(_input?: {
  sourceOrgRef?: string;
  targetOrgRef?: string;
  credentialKey?: string;
}): { status: "AWAITING_COUNSEL"; allowed: false; humanConfirmationRequired: true; note: string } {
  return {
    status: "AWAITING_COUNSEL",
    allowed: false,
    humanConfirmationRequired: true,
    note: "Reusable Provider Passport credentials across organisations await counsel and consent design.",
  };
}
