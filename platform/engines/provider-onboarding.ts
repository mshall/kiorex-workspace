import { composeLayers, defaultPolicyRegistry, EGYPT_POLICY_LAYERS, PolicyPackError, type PolicyPackRegistry, type ResolvedPolicy } from "./provider-policy-packs.ts";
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
  /** TAX_REGISTRATION documents are evidence only (ADR-011): never sent to or checked with a tax authority. */
  evidence?: "DOCUMENT_ONLY";
}

export interface CredentialRequirement {
  key: string;
  kind: "PROFESSIONAL_LICENCE" | "SYNDICATE_REGISTRATION" | "SPECIALTY_CERTIFICATE" | "RADIATION_SAFETY" | "FACILITY_LICENCE" | "COMMERCIAL_REGISTRATION" | "OTHER";
  required: boolean;
  registry?: "EMS" | "EDA" | "MOH" | "COMMERCIAL_REGISTRY" | "OTHER" | "DENTAL_SYNDICATE" | "NURSING_SYNDICATE" | "PHYSIO_SYNDICATE" | "PHARMACISTS_SYNDICATE";
  verticals?: VerticalKind[];
  organizationTypes?: OrganizationType[];
  operatingModes?: OperatingMode[];
  /** Document task keys that evidence this credential: the credential task waits for them (workflow dependencies). */
  evidence?: string[];
  /** Regulator mappings stay NEEDS_COUNSEL_REVIEW until counsel signs them off (N-5). */
  review?: "NEEDS_COUNSEL_REVIEW" | "COUNSEL_APPROVED";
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
  manualReviewWhen: Array<"HIGH_RISK" | "FIXTURE_VERIFICATION" | "LOW_OCR_CONFIDENCE" | "NAME_MISMATCH" | "DUPLICATE_SIGNAL" | "EXPIRED_CREDENTIAL" | "SANCTIONS_HIT">;
}

/**
 * Egypt launch pack, flattened from the versioned layers in provider-policy-packs.ts (EGYPT_POLICY_LAYERS) so existing callers keep working. New code
 * resolves through `packFor(market)` / `resolvePolicy(...)`, which apply effective dates, organisation layers and fail closed for unknown markets.
 * Regulator mappings are NEEDS_COUNSEL_REVIEW (N-5); tax registration is document evidence only (ADR-011).
 */
export const EGYPT_POLICY_PACK_V1: CountryPolicyPack = (() => {
  const p = composeLayers(EGYPT_POLICY_LAYERS, "EG", "2026-12-04");
  return { countryCode: "EG", version: "eg-provider-onboarding-1.1.0", effectiveFrom: "2026-12-04", supportedVerticals: p.supportedVerticals, supportedOrganizationTypes: p.supportedOrganizationTypes, supportedOperatingModes: p.supportedOperatingModes, documents: p.documents, credentials: p.credentials, renewalOpenDays: p.renewalOpenDays, marketplaceTwoPersonApproval: p.marketplaceTwoPersonApproval, allowStraightThrough: p.allowStraightThrough, manualReviewWhen: p.manualReviewWhen };
})();

let REGISTRY: PolicyPackRegistry | null = null;
/** The engine's policy registry (Egypt layers built in). Products may load more markets with `loadPolicyPackJson(json, policyRegistry())`. */
export const policyRegistry = (): PolicyPackRegistry => (REGISTRY ??= defaultPolicyRegistry());
/** Replace the registry (tests, or a product that loads packs from contracts at boot). */
export const usePolicyRegistry = (r: PolicyPackRegistry): void => { REGISTRY = r; };
/** Resolve the policy for an applicant (N-8: the market is honoured; an unknown market throws PolicyPackError UNKNOWN_MARKET, fail closed). */
export function resolvePolicy(q: { country: string; verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode; orgRef?: string; on?: string }): ResolvedPolicy {
  return policyRegistry().resolve({ ...q, on: q.on ?? new Date().toISOString().slice(0, 10) });
}
/** The full country pack for a market (all verticals, organisation types and modes the market supports). Unknown market: throws (fail closed). */
export function packFor(market: string, on: string = new Date().toISOString().slice(0, 10)): ResolvedPolicy {
  const r = policyRegistry(); const base = r.active({ country: market.toUpperCase() }, on);
  if (!base) throw new PolicyPackError("UNKNOWN_MARKET", `no approved onboarding policy for market ${market.toUpperCase()} on ${on}`);
  const sup = base.patch.supports ?? {};
  const layers = [base, ...(sup.verticals ?? []).map((v) => r.active({ country: market.toUpperCase(), vertical: v }, on)).filter((x): x is NonNullable<typeof x> => !!x)];
  return composeLayers(layers, market.toUpperCase(), on);
}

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

/** Statuses no ordinary transition leaves (EXPIRED is not one: its renewal path EXPIRED -> AWAITING_SUBMISSION is reachable, N-7). */
const TERMINAL: ApplicationStatus[] = ["ACTIVATED", "REJECTED", "WITHDRAWN", "SUSPENDED"];
/** Statuses whose activation gates are always closed (N-6). */
export const GATE_CLOSED_STATUSES: readonly ApplicationStatus[] = ["REJECTED", "WITHDRAWN", "EXPIRED", "SUSPENDED"];

export function requirementsFor(
  pack: CountryPolicyPack,
  q: { verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode },
): { documents: DocumentRequirement[]; credentials: CredentialRequirement[] } {
  const match = <T extends { verticals?: VerticalKind[]; organizationTypes?: OrganizationType[]; operatingModes?: OperatingMode[] }>(row: T) =>
    (!row.verticals || row.verticals.some((v) => q.verticals.includes(v))) &&
    (!row.organizationTypes || row.organizationTypes.includes(q.organizationType)) &&
    (!row.operatingModes || row.operatingModes.includes(q.operatingMode));
  // one row per key: the last matching row wins (a more specific layer's row comes later)
  const dedupe = <T extends { key: string }>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.key, r] as const)).values()];
  return {
    documents: dedupe(pack.documents.filter(match)),
    credentials: dedupe(pack.credentials.filter(match)),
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
  if (app.riskSignals.includes("SANCTIONS_HIT")) reasons.push("SANCTIONS_HIT"); // its own reason: BLOCK (was pushed as HIGH_RISK, so the SANCTIONS branch below was dead, N-7)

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

export type GateName = keyof ActivationGates;
export type GateReason =
  | "NO_TASKS" | "STATUS_NOT_ELIGIBLE" | "UNKNOWN_MARKET" | "MANDATORY_UNMET" | "NOT_PRODUCTION_VERIFIED" | "RISK_BLOCK" | "MANUAL_REVIEW_REQUIRED"
  | "AGREEMENTS_UNSIGNED" | "SUBSCRIPTION_NOT_READY" | "WORKSPACE_NOT_PROVISIONED" | "PAY_NOT_READY" | "MARKETPLACE_NOT_REQUESTED" | "MARKETPLACE_NOT_ELIGIBLE";
export interface ActivationDecision { gates: ActivationGates; reasons: Record<GateName, Array<{ code: GateReason; detail?: string }>>; unmetMandatory: string[] }
/**
 * Deterministic activation policy with reason codes (N-6). A gate opens only when ALL hold: the status is eligible (never REJECTED, WITHDRAWN, EXPIRED or
 * SUSPENDED); the application has tasks; every mandatory requirement of the pack for this applicant is VERIFIED (missing = unmet); verification is
 * PRODUCTION; risk is not BLOCK and needs no manual review; agreements are signed; plus the gate's own prerequisites. Without a pack the market's pack is
 * resolved; an unknown market closes every gate.
 */
export function activationDecision(app: ProviderApplicationDraft, risk: { tier: RiskTier; forceManualReview: boolean }, pack?: CountryPolicyPack): ActivationDecision {
  const common: Array<{ code: GateReason; detail?: string }> = [];
  let p = pack;
  if (!p) { try { p = packFor(app.countryCode); } catch { common.push({ code: "UNKNOWN_MARKET", detail: app.countryCode }); } }
  if (GATE_CLOSED_STATUSES.includes(app.status)) common.push({ code: "STATUS_NOT_ELIGIBLE", detail: app.status });
  if (Object.keys(app.tasks).length === 0) common.push({ code: "NO_TASKS" });
  const unmet: string[] = [];
  if (p) { const req = requirementsFor(p, app); for (const r of [...req.documents, ...req.credentials]) if (r.required && app.tasks[r.key] !== "VERIFIED") unmet.push(r.key); }
  for (const [k, t] of Object.entries(app.tasks)) if (t !== "VERIFIED" && t !== "NOT_REQUESTED" && t !== "SUPERSEDED" && !unmet.includes(k)) unmet.push(k);
  if (unmet.length) common.push({ code: "MANDATORY_UNMET", detail: unmet.sort().join(",") });
  if (app.verificationMode !== "PRODUCTION") common.push({ code: "NOT_PRODUCTION_VERIFIED", detail: app.verificationMode });
  if (risk.tier === "BLOCK") common.push({ code: "RISK_BLOCK" });
  if (risk.forceManualReview) common.push({ code: "MANUAL_REVIEW_REQUIRED" });
  if (app.agreementsSigned !== true) common.push({ code: "AGREEMENTS_UNSIGNED" });
  const marketplaceWanted = app.operatingMode === "KIOREX_MARKETPLACE" || app.operatingMode === "COMBINED";
  const own: Record<GateName, Array<{ code: GateReason; detail?: string }>> = {
    softwareSubscription: [...(app.subscriptionReady ? [] : [{ code: "SUBSCRIPTION_NOT_READY" as const }]), ...(app.workspaceProvisioned ? [] : [{ code: "WORKSPACE_NOT_PROVISIONED" as const }])],
    marketplaceParticipation: [...(marketplaceWanted ? [] : [{ code: "MARKETPLACE_NOT_REQUESTED" as const }]), ...(app.marketplaceEligible ? [] : [{ code: "MARKETPLACE_NOT_ELIGIBLE" as const }]), ...(app.payReady ? [] : [{ code: "PAY_NOT_READY" as const }])],
    paymentAcceptance: app.payReady ? [] : [{ code: "PAY_NOT_READY" }],
    payoutEligibility: [...(app.payReady ? [] : [{ code: "PAY_NOT_READY" as const }]), ...(marketplaceWanted ? [] : [{ code: "MARKETPLACE_NOT_REQUESTED" as const }])],
    regulatedClinical: [],
  };
  const reasons = Object.fromEntries((Object.keys(own) as GateName[]).map((g) => [g, [...common, ...own[g]]])) as ActivationDecision["reasons"];
  const gates = Object.fromEntries((Object.keys(own) as GateName[]).map((g) => [g, reasons[g].length === 0])) as unknown as ActivationGates;
  return { gates, reasons, unmetMandatory: unmet.sort() };
}
/** The five gates as booleans (see activationDecision for the reasons). Closed for an application with no tasks, an ineligible status or any unmet mandatory requirement. */
export function activationGates(app: ProviderApplicationDraft, risk: { tier: RiskTier; forceManualReview: boolean }, pack?: CountryPolicyPack): ActivationGates {
  return activationDecision(app, risk, pack).gates;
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
  // stale applications expire (N-7: something now enters EXPIRED); renewal then reopens them
  for (const st of ["DRAFT", "AWAITING_SUBMISSION", "AWAITING_DOCUMENTS", "AWAITING_PROVIDER_ACTION", "AWAITING_AGREEMENT", "AWAITING_PAYMENT"] as ApplicationStatus[]) allowed[st] = [...(allowed[st] ?? []), "EXPIRED"];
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

/**
 * Deterministic document-intelligence FIXTURE (no model call; it never reads the document). It runs only when the caller says `{ mode: "FIXTURE" }` and the
 * environment is not production (N-1); otherwise it refuses with a REVIEW result carrying no extracted fields. Real analysis goes through the
 * DocumentIntelligencePort (provider-ocr.ts). Either way nothing is verified from it: `decisionRequired` is always true.
 */
export function analyseDocumentFixture(i: DocumentIntelligenceInput, opts: { mode?: VerificationMode; environment?: string } = {}): DocumentIntelligenceResult & { source: "FIXTURE" | "FIXTURE_REFUSED" } {
  if (opts.mode !== "FIXTURE" || /^prod/i.test(opts.environment ?? "")) {
    return { classification: "UNKNOWN", quality: "OK", confidence: 0, extracted: {}, recommendation: "REVIEW", decisionRequired: true, tamperIndicators: [], source: "FIXTURE_REFUSED" };
  }
  return { ...analyseDocumentFixtureUnguarded(i), source: "FIXTURE" };
}
function analyseDocumentFixtureUnguarded(i: DocumentIntelligenceInput): DocumentIntelligenceResult {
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

/** Registries a vertical's professionals and premises are checked against in Egypt (N-5: each profession its own syndicate). NEEDS_COUNSEL_REVIEW. */
export function defaultRegistriesForVertical(vertical: VerticalKind): GovernmentRegistry[] {
  switch (vertical) {
    case "PHARMACY": return ["EDA", "PHARMACISTS_SYNDICATE"];
    case "LAB": return ["MOH"];
    case "RADIOLOGY": return ["MOH", "EMS"];
    case "DENTAL": return ["DENTAL_SYNDICATE"];
    case "NURSE": return ["NURSING_SYNDICATE"];
    case "PHYSIO": return ["PHYSIO_SYNDICATE"];
    default: return ["EMS"];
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
  const countryCode = (input.countryCode ?? "EG").toUpperCase().slice(0, 2) || "EG";
  const pack = countryCode === "EG" ? EGYPT_POLICY_PACK_V1 : packFor(countryCode); // N-8: the market is honoured; unknown markets throw
  const draft: ProviderApplicationDraft = {
    applicationId: input.applicationId,
    countryCode,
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

// ─────────────────────────────── shared advice (OB-06) ───────────────────────────────
/**
 * What only KIOREX may say about a provider: verification mode, risk signals, scores, task outcomes and activation facts, from Kiorex-held records. Never
 * from partner input (a partner could otherwise declare PRODUCTION and clear manual review). Absent records mean FIXTURE: manual review, no activation.
 */
export interface KiorexVerification {
  verificationMode?: VerificationMode; riskSignals?: string[]; duplicateScore?: number; ocrConfidenceMin?: number;
  tasks?: Record<string, TaskStatus>; agreementsSigned?: boolean; subscriptionReady?: boolean; payReady?: boolean; workspaceProvisioned?: boolean; marketplaceEligible?: boolean;
}
export interface ProviderPolicyAdvice {
  policyVersion: string; countryCode: string; vertical: VerticalKind; verticals: VerticalKind[]; operatingMode: OperatingMode; organizationType: OrganizationType;
  documents: Array<{ key: string; kind: string; required: boolean }>;
  credentials: Array<{ key: string; kind: string; required: boolean; registry?: string }>;
  risk: { tier: RiskTier; reasons: string[]; forceManualReview: boolean };
  activationGates: ActivationGates; gateReasons: ActivationDecision["reasons"]; unmetMandatory: string[];
  straightThroughEligible: boolean;
  regulatoryReview: ResolvedPolicy["regulatoryReview"]; provenance: ResolvedPolicy["provenance"];
  /** Advice is display only: products never auto-activate, and FIXTURE / SIMULATED never count as production. */
  productionVerificationRequired: true; decisionRequired: true;
  governmentRegistryIntegration: GovernmentRegistryIntegrationStatus;
}
const ORG_TYPES: readonly OrganizationType[] = ["INDEPENDENT_PROFESSIONAL", "SINGLE_BRANCH", "MULTI_BRANCH", "MULTI_VERTICAL", "ENTERPRISE_GROUP", "HOSPITAL", "DEPARTMENT", "FRANCHISE"];
const MODES: readonly OperatingMode[] = ["KIORLY_STANDALONE", "KIOREX_MARKETPLACE", "COMBINED"];
/**
 * One helper for every product (replaces the six copied adapters: platform, Clinic, Pharmacy, Lab, Radiology, Dental). The product maps its own kind to
 * the verticals, passes what the applicant SAID about itself (organisation type, operating mode, as untrusted strings) and what KIOREX recorded
 * (`verification`). The market is honoured (N-8); an unknown market throws PolicyPackError UNKNOWN_MARKET (fail closed).
 */
export function adviceFor(input: {
  verticals: VerticalKind[]; market?: string | null; organizationType?: string | null; operatingMode?: string | null;
  defaultOperatingMode?: OperatingMode; verification?: KiorexVerification | null; status?: ApplicationStatus; orgRef?: string; on?: string;
  governmentRegistry?: { kycWireEnabled?: boolean; liveConfirmedByFounder?: boolean };
}): ProviderPolicyAdvice {
  const verticals = [...new Set(input.verticals.length ? input.verticals : (["CLINIC"] as VerticalKind[]))];
  const country = (input.market ?? "EG").toUpperCase().slice(0, 2) || "EG";
  const organizationType: OrganizationType = ORG_TYPES.includes(input.organizationType as OrganizationType) ? (input.organizationType as OrganizationType) : verticals.length > 1 ? "MULTI_VERTICAL" : "SINGLE_BRANCH";
  const operatingMode: OperatingMode = MODES.includes(input.operatingMode as OperatingMode) ? (input.operatingMode as OperatingMode) : (input.defaultOperatingMode ?? "KIOREX_MARKETPLACE");
  const pack = resolvePolicy({ country, verticals, organizationType, operatingMode, ...(input.orgRef ? { orgRef: input.orgRef } : {}), ...(input.on ? { on: input.on } : {}) });
  const v = input.verification ?? {};
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
  const draft = seedRequiredTasks({
    applicationId: "advice", countryCode: country, verticals, organizationType, operatingMode, status: input.status ?? "SUBMITTED",
    verificationMode: v.verificationMode === "PRODUCTION" || v.verificationMode === "SIMULATED" ? v.verificationMode : "FIXTURE",
    tasks: { ...(v.tasks ?? {}) }, riskSignals: Array.isArray(v.riskSignals) ? v.riskSignals.filter((x): x is string => typeof x === "string").slice(0, 20) : [],
    ocrConfidenceMin: num(v.ocrConfidenceMin), duplicateScore: num(v.duplicateScore),
    agreementsSigned: v.agreementsSigned === true, subscriptionReady: v.subscriptionReady === true, payReady: v.payReady === true, workspaceProvisioned: v.workspaceProvisioned === true, marketplaceEligible: v.marketplaceEligible === true,
    policyVersion: pack.version,
  }, pack);
  const risk = assessRisk(draft, pack); const decision = activationDecision(draft, risk, pack); const req = requirementsFor(pack, draft);
  return {
    policyVersion: pack.version, countryCode: country, vertical: verticals[0]!, verticals, operatingMode, organizationType,
    documents: req.documents.map((d) => ({ key: d.key, kind: d.kind, required: d.required })),
    credentials: req.credentials.map((c) => ({ key: c.key, kind: c.kind, required: c.required, ...(c.registry ? { registry: c.registry } : {}) })),
    risk, activationGates: decision.gates, gateReasons: decision.reasons, unmetMandatory: decision.unmetMandatory,
    straightThroughEligible: straightThroughEligible(draft, pack), regulatoryReview: pack.regulatoryReview, provenance: pack.provenance,
    productionVerificationRequired: true, decisionRequired: true,
    governmentRegistryIntegration: governmentRegistryStatus({ registry: defaultRegistriesForVertical(verticals[0]!)[0]!, ...(input.governmentRegistry ?? {}) }).integrationStatus,
  };
}
