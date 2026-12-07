/**
 * Consent-based patient marketplace acquisition (pure, no I/O).
 *
 * Composes provider operating mode, eligibility, invitation state transitions,
 * consent purpose codes and attribution classification for the Kiorly → Kiorex
 * organic growth flywheel. Products own persistence, messaging and Passport;
 * this module never creates a Kiorex account, never merges medical identities,
 * and never assumes invitation permission from a staff member.
 *
 * Distinct from:
 * - E09 / ADR-109 provider onboarding (`provider-onboarding.ts`)
 * - Clinic `RegistrationInvitesService` (tenant self-registration QR / WhatsApp to `/register/:token`, not marketplace activation)
 * - Growth `PatientAcquisitionRecorded` (booking attribution, not Kiorly registration invitations)
 *
 * Default posture: acquisition disabled. Callers must keep product flags OFF until
 * counsel and pilot approval. See ADR-110.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export type AcquisitionOperatingMode =
  | "STANDALONE"
  | "CONNECTED_NO_ACQUISITION"
  | "CONSENT_BASED"
  | "PATIENT_INITIATED";

export type VerticalKind = "CLINIC" | "NURSE" | "PHYSIO" | "PHARMACY" | "LAB" | "RADIOLOGY" | "DENTAL";

/** Invitation / activation workflow states (ADR-110). Separate from consent and link status. */
export type AcquisitionWorkflowState =
  | "LOCAL_PATIENT_REGISTERED"
  | "ELIGIBILITY_PENDING"
  | "NOT_ELIGIBLE"
  | "INVITATION_PERMISSION_PENDING"
  | "INVITATION_DECLINED"
  | "INVITATION_AUTHORIZED"
  | "INVITATION_QUEUED"
  | "INVITATION_SENT"
  | "INVITATION_DELIVERED"
  | "INVITATION_FAILED"
  | "INVITATION_EXPIRED"
  | "ACTIVATION_STARTED"
  | "IDENTITY_VERIFICATION_PENDING"
  | "IDENTITY_VERIFIED"
  | "IDENTITY_CONFLICT"
  | "CONSENT_PENDING"
  | "CONSENT_DECLINED"
  | "ACCOUNT_ACTIVATED"
  | "EXISTING_ACCOUNT_LINKED"
  | "COMPLETED"
  | "CANCELLED"
  | "REVOKED";

export type AcquisitionWorkflowEvent =
  | "EVALUATE_ELIGIBILITY"
  | "MARK_NOT_ELIGIBLE"
  | "REQUEST_INVITATION_PERMISSION"
  | "DECLINE_INVITATION"
  | "AUTHORIZE_INVITATION"
  | "QUEUE_INVITATION"
  | "MARK_SENT"
  | "MARK_DELIVERED"
  | "MARK_FAILED"
  | "EXPIRE"
  | "START_ACTIVATION"
  | "START_IDENTITY_VERIFICATION"
  | "IDENTITY_OK"
  | "IDENTITY_CONFLICT"
  | "REQUEST_CONSENT"
  | "DECLINE_CONSENT"
  | "ACTIVATE_NEW_ACCOUNT"
  | "LINK_EXISTING_ACCOUNT"
  | "COMPLETE"
  | "CANCEL"
  | "REVOKE";

/** Purpose-specific permissions (never bundle marketing into activation). */
export const ACQUISITION_CONSENT_PURPOSES = [
  "INVITATION_PERMISSION",
  "ACCOUNT_ACTIVATION",
  "IDENTITY_LINKING",
  "CLINICAL_DATA_ACCESS",
  "CROSS_PROVIDER_SHARING",
  "MARKETING",
  "OPTIONAL_ANALYTICS",
  "GUARDIAN_AUTHORIZATION",
] as const;
export type AcquisitionConsentPurpose = (typeof ACQUISITION_CONSENT_PURPOSES)[number];

export type AttributionKind =
  | "NEW_KIOREX_USER"
  | "EXISTING_ACCOUNT_LINKED"
  | "REACTIVATED_USER"
  | "DUPLICATE_OR_INVALID_INVITE"
  | "PATIENT_INITIATED";

export interface AcquisitionConfig {
  enabled: boolean;
  operatingMode: AcquisitionOperatingMode;
  requireInvitationPermission: boolean;
  requireIdentityVerification: boolean;
  allowExistingAccountLinking: boolean;
  allowNewAccountActivation: boolean;
  historicalPatientInvitationsEnabled: boolean;
  invitationExpirationHours: number;
  maximumInvitationAttempts: number;
  reminderEnabled: boolean;
  allowedChannels: ReadonlyArray<"WHATSAPP" | "SMS" | "EMAIL" | "QR_CODE" | "IN_APP">;
}

export const DEFAULT_ACQUISITION_CONFIG: AcquisitionConfig = {
  enabled: false,
  operatingMode: "STANDALONE",
  requireInvitationPermission: true,
  requireIdentityVerification: true,
  allowExistingAccountLinking: true,
  allowNewAccountActivation: true,
  historicalPatientInvitationsEnabled: false,
  invitationExpirationHours: 24,
  maximumInvitationAttempts: 2,
  reminderEnabled: false,
  allowedChannels: ["WHATSAPP", "SMS", "QR_CODE"] as const,
};

export interface EligibilityInput {
  config: AcquisitionConfig;
  marketCode: string;
  vertical: VerticalKind;
  /** ISO date of birth when known; minors need guardian path (market rules decide). */
  dateOfBirth?: string | null;
  contactVerified: boolean;
  messagingConsentForInviteChannel: boolean;
  priorInvitationCount: number;
  patientOptedOut: boolean;
  alreadyLinkedToKiorex: boolean;
  fraudRiskScore?: number; // 0..1; above threshold blocks
  isHistoricalBackfill?: boolean;
  /** Patient-initiated QR / portal (Mode D) bypasses unsolicited invitation but not consent. */
  patientInitiated?: boolean;
  now?: Date;
  /** Market minimum age for self-activation without guardian; default 18. */
  minSelfActivationAgeYears?: number;
}

export type EligibilityReasonCode =
  | "ACQUISITION_DISABLED"
  | "MODE_STANDALONE"
  | "MODE_CONNECTED_NO_ACQUISITION"
  | "ALREADY_LINKED"
  | "OPTED_OUT"
  | "CONTACT_UNVERIFIED"
  | "MESSAGING_CONSENT_MISSING"
  | "INVITE_ATTEMPTS_EXCEEDED"
  | "HISTORICAL_BACKFILL_DISABLED"
  | "FRAUD_RISK"
  | "MINOR_NEEDS_GUARDIAN"
  | "MODE_REQUIRES_PATIENT_INITIATION"
  | "ELIGIBLE";

export interface EligibilityResult {
  eligible: boolean;
  reasons: EligibilityReasonCode[];
  nextState: AcquisitionWorkflowState;
  requiresGuardian: boolean;
}

const TRANSITIONS: Record<AcquisitionWorkflowState, Partial<Record<AcquisitionWorkflowEvent, AcquisitionWorkflowState>>> = {
  LOCAL_PATIENT_REGISTERED: { EVALUATE_ELIGIBILITY: "ELIGIBILITY_PENDING", CANCEL: "CANCELLED" },
  ELIGIBILITY_PENDING: {
    MARK_NOT_ELIGIBLE: "NOT_ELIGIBLE",
    REQUEST_INVITATION_PERMISSION: "INVITATION_PERMISSION_PENDING",
    AUTHORIZE_INVITATION: "INVITATION_AUTHORIZED",
    START_ACTIVATION: "ACTIVATION_STARTED",
    CANCEL: "CANCELLED",
  },
  NOT_ELIGIBLE: { CANCEL: "CANCELLED", EVALUATE_ELIGIBILITY: "ELIGIBILITY_PENDING" },
  INVITATION_PERMISSION_PENDING: {
    DECLINE_INVITATION: "INVITATION_DECLINED",
    AUTHORIZE_INVITATION: "INVITATION_AUTHORIZED",
    CANCEL: "CANCELLED",
    EXPIRE: "INVITATION_EXPIRED",
  },
  INVITATION_DECLINED: { CANCEL: "CANCELLED" },
  INVITATION_AUTHORIZED: { QUEUE_INVITATION: "INVITATION_QUEUED", CANCEL: "CANCELLED", EXPIRE: "INVITATION_EXPIRED" },
  INVITATION_QUEUED: { MARK_SENT: "INVITATION_SENT", MARK_FAILED: "INVITATION_FAILED", CANCEL: "CANCELLED", EXPIRE: "INVITATION_EXPIRED" },
  INVITATION_SENT: {
    MARK_DELIVERED: "INVITATION_DELIVERED",
    MARK_FAILED: "INVITATION_FAILED",
    START_ACTIVATION: "ACTIVATION_STARTED",
    EXPIRE: "INVITATION_EXPIRED",
    CANCEL: "CANCELLED",
  },
  INVITATION_DELIVERED: { START_ACTIVATION: "ACTIVATION_STARTED", EXPIRE: "INVITATION_EXPIRED", CANCEL: "CANCELLED" },
  INVITATION_FAILED: { QUEUE_INVITATION: "INVITATION_QUEUED", CANCEL: "CANCELLED", EXPIRE: "INVITATION_EXPIRED" },
  INVITATION_EXPIRED: { EVALUATE_ELIGIBILITY: "ELIGIBILITY_PENDING", CANCEL: "CANCELLED" },
  ACTIVATION_STARTED: {
    START_IDENTITY_VERIFICATION: "IDENTITY_VERIFICATION_PENDING",
    REQUEST_CONSENT: "CONSENT_PENDING",
    CANCEL: "CANCELLED",
    EXPIRE: "INVITATION_EXPIRED",
  },
  IDENTITY_VERIFICATION_PENDING: {
    IDENTITY_OK: "IDENTITY_VERIFIED",
    IDENTITY_CONFLICT: "IDENTITY_CONFLICT",
    CANCEL: "CANCELLED",
    EXPIRE: "INVITATION_EXPIRED",
  },
  IDENTITY_VERIFIED: { REQUEST_CONSENT: "CONSENT_PENDING", CANCEL: "CANCELLED" },
  IDENTITY_CONFLICT: { CANCEL: "CANCELLED", START_IDENTITY_VERIFICATION: "IDENTITY_VERIFICATION_PENDING" },
  CONSENT_PENDING: {
    DECLINE_CONSENT: "CONSENT_DECLINED",
    ACTIVATE_NEW_ACCOUNT: "ACCOUNT_ACTIVATED",
    LINK_EXISTING_ACCOUNT: "EXISTING_ACCOUNT_LINKED",
    CANCEL: "CANCELLED",
  },
  CONSENT_DECLINED: { CANCEL: "CANCELLED" },
  ACCOUNT_ACTIVATED: { COMPLETE: "COMPLETED", REVOKE: "REVOKED" },
  EXISTING_ACCOUNT_LINKED: { COMPLETE: "COMPLETED", REVOKE: "REVOKED" },
  COMPLETED: { REVOKE: "REVOKED" },
  CANCELLED: {},
  REVOKED: {},
};

export function transitionAcquisition(state: AcquisitionWorkflowState, event: AcquisitionWorkflowEvent): AcquisitionWorkflowState {
  const next = TRANSITIONS[state]?.[event];
  if (!next) throw new Error(`invalid_acquisition_transition:${state}+${event}`);
  return next;
}

function ageYears(dob: string, now: Date): number | null {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age -= 1;
  return age;
}

/**
 * Deterministic eligibility. Never performs cross-tenant lookups; callers supply
 * already-authorized local facts only. Does not disclose whether a Kiorex account exists.
 */
export function evaluateAcquisitionEligibility(input: EligibilityInput): EligibilityResult {
  const reasons: EligibilityReasonCode[] = [];
  const now = input.now ?? new Date();
  const minAge = input.minSelfActivationAgeYears ?? 18;
  let requiresGuardian = false;

  if (!input.config.enabled) reasons.push("ACQUISITION_DISABLED");
  if (input.config.operatingMode === "STANDALONE") reasons.push("MODE_STANDALONE");
  if (input.config.operatingMode === "CONNECTED_NO_ACQUISITION" && !input.patientInitiated) {
    reasons.push("MODE_CONNECTED_NO_ACQUISITION");
  }
  if (input.config.operatingMode === "PATIENT_INITIATED" && !input.patientInitiated) {
    reasons.push("MODE_REQUIRES_PATIENT_INITIATION");
  }
  if (input.alreadyLinkedToKiorex) reasons.push("ALREADY_LINKED");
  if (input.patientOptedOut) reasons.push("OPTED_OUT");
  if (!input.contactVerified) reasons.push("CONTACT_UNVERIFIED");
  if (!input.patientInitiated && !input.messagingConsentForInviteChannel) reasons.push("MESSAGING_CONSENT_MISSING");
  if (input.priorInvitationCount >= input.config.maximumInvitationAttempts) reasons.push("INVITE_ATTEMPTS_EXCEEDED");
  if (input.isHistoricalBackfill && !input.config.historicalPatientInvitationsEnabled) {
    reasons.push("HISTORICAL_BACKFILL_DISABLED");
  }
  if ((input.fraudRiskScore ?? 0) >= 0.85) reasons.push("FRAUD_RISK");

  if (input.dateOfBirth) {
    const age = ageYears(input.dateOfBirth, now);
    if (age !== null && age < minAge) {
      requiresGuardian = true;
      reasons.push("MINOR_NEEDS_GUARDIAN");
    }
  }

  // Blocking reasons exclude ELIGIBLE; guardian is a path, not an automatic deny when Mode D + guardian auth exists —
  // for P0 we treat MINOR_NEEDS_GUARDIAN as not eligible for unsolicited automation (staff/guardian must use Mode D).
  const blocking = reasons.filter((r) => r !== "MINOR_NEEDS_GUARDIAN");
  const minorBlocksUnsolicited = requiresGuardian && !input.patientInitiated;
  const eligible =
    blocking.length === 0 &&
    !minorBlocksUnsolicited &&
    (input.config.operatingMode === "CONSENT_BASED" ||
      (input.config.operatingMode === "PATIENT_INITIATED" && !!input.patientInitiated) ||
      (input.config.operatingMode === "CONNECTED_NO_ACQUISITION" && !!input.patientInitiated));

  if (eligible) reasons.push("ELIGIBLE");

  let nextState: AcquisitionWorkflowState = "NOT_ELIGIBLE";
  if (eligible) {
    if (input.patientInitiated) nextState = "ACTIVATION_STARTED";
    else if (input.config.requireInvitationPermission) nextState = "INVITATION_PERMISSION_PENDING";
    else nextState = "INVITATION_AUTHORIZED";
  }

  return { eligible, reasons, nextState, requiresGuardian };
}

/** Classify attribution after activation. Existing accounts are never NEW_KIOREX_USER. */
export function classifyAttribution(o: {
  patientInitiated: boolean;
  hadExistingKiorexAccount: boolean;
  inviteInvalidOrDuplicate: boolean;
  reactivatedAfterDormancy?: boolean;
}): AttributionKind {
  if (o.inviteInvalidOrDuplicate) return "DUPLICATE_OR_INVALID_INVITE";
  if (o.patientInitiated && !o.hadExistingKiorexAccount) return "PATIENT_INITIATED";
  if (o.hadExistingKiorexAccount && o.reactivatedAfterDormancy) return "REACTIVATED_USER";
  if (o.hadExistingKiorexAccount) return "EXISTING_ACCOUNT_LINKED";
  return "NEW_KIOREX_USER";
}

/**
 * Invitation message payload must be PHI-free. Throws if clinical terms sneak in.
 * Allowed: provider display name, branch label, opaque activation URL, locale.
 */
export function assertInvitationPayloadSafe(payload: Record<string, unknown>): void {
  const forbidden = /\b(diagnos|prescri|lab\s*result|radiolog|hiv|cancer|pregnan|medication|dose|mg\b|clinical|chart)\b/i;
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === "string" && forbidden.test(v)) throw new Error(`invitation_payload_unsafe:${k}`);
    if (typeof v === "string" && /patientId|nationalId|nid|mrn/i.test(k) && v.length > 0) {
      throw new Error(`invitation_payload_unsafe_key:${k}`);
    }
  }
}

export function mergeAcquisitionConfig(partial?: Partial<AcquisitionConfig>): AcquisitionConfig {
  return { ...DEFAULT_ACQUISITION_CONFIG, ...partial, allowedChannels: partial?.allowedChannels ?? DEFAULT_ACQUISITION_CONFIG.allowedChannels };
}

// ── Activation claim tokens (PHI-free; no patient identifiers) ──────────────
// Format: kxpa1.<base64url(json)>.<hmac-sha256-hex>
// Payload may carry provider display name, vertical, market, opaque jti, expiry.
// Never embeds patientId, MRN, national ID, phone, or clinical content.

export const ACTIVATION_TOKEN_PREFIX = "kxpa1";

export interface ActivationClaimPayload {
  v: 1;
  jti: string;
  exp: number; // unix seconds
  providerDisplayName: string;
  vertical: VerticalKind;
  marketCode: string;
  /** Opaque org reference hash (not a raw tenant UUID in logs/UI). */
  orgRef: string;
  /**
   * Opaque provider-local patient binding (SHA-256 hex or similar).
   * Never a raw patientId / MRN / phone. Redeem records this next to Passport `sub`
   * for attribution only — it does **not** authorize clinical chart access.
   */
  patientRef?: string;
  /**
   * Opaque intended-recipient phone binding (SHA-256 hex of a salted E.164).
   * Redeem must match the signed-in Passport verified phone to this bind.
   * Never embeds raw phone digits. Stolen/forwarded invites fail closed.
   */
  recipientBind?: string;
  locale?: "ar" | "en";
  branchLabel?: string;
}

export type ActivationLandingStatus = "READY" | "EXPIRED" | "INVALID" | "FEATURE_DISABLED";

export interface ActivationLandingView {
  status: ActivationLandingStatus;
  providerDisplayName?: string;
  vertical?: VerticalKind;
  marketCode?: string;
  branchLabel?: string;
  locale?: "ar" | "en";
  jti?: string;
}

export type ActivationRedeemDecision =
  | { ok: true; next: "CREATE_ACCOUNT" | "LINK_EXISTING"; attribution: AttributionKind; jti: string }
  | { ok: false; code: "INVALID" | "EXPIRED" | "ALREADY_LINKED" | "FEATURE_DISABLED" | "CONSENT_REQUIRED" };

function b64url(buf: Buffer | string): string {
  const b = typeof buf === "string" ? Buffer.from(buf, "utf8") : buf;
  return b.toString("base64url");
}

function signPayload(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    if (ba.length !== bb.length || ba.length === 0) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/** Mint a single-use-capable opaque activation claim. Caller stores jti for replay protection. */
export function mintActivationClaim(
  secret: string,
  input: Omit<ActivationClaimPayload, "v"> & { v?: 1 },
): string {
  if (!secret || secret.length < 16) throw new Error("activation_claim_secret_too_short");
  if (input.patientRef !== undefined) {
    const pr = String(input.patientRef).trim();
    if (!/^[a-f0-9]{32,128}$/i.test(pr)) throw new Error("activation_claim_patient_ref_opaque");
  }
  if (input.recipientBind !== undefined) {
    const rb = String(input.recipientBind).trim();
    if (!/^[a-f0-9]{32,128}$/i.test(rb)) throw new Error("activation_claim_recipient_bind_opaque");
  }
  assertInvitationPayloadSafe({
    providerDisplayName: input.providerDisplayName,
    ...(input.branchLabel ? { branchLabel: input.branchLabel } : {}),
    orgRef: input.orgRef,
  });
  const payload: ActivationClaimPayload = {
    v: 1,
    jti: input.jti,
    exp: input.exp,
    providerDisplayName: input.providerDisplayName.trim(),
    vertical: input.vertical,
    marketCode: input.marketCode.toUpperCase(),
    orgRef: input.orgRef,
    ...(input.patientRef ? { patientRef: String(input.patientRef).trim().toLowerCase() } : {}),
    ...(input.recipientBind ? { recipientBind: String(input.recipientBind).trim().toLowerCase() } : {}),
    ...(input.locale ? { locale: input.locale } : {}),
    ...(input.branchLabel ? { branchLabel: input.branchLabel } : {}),
  };
  if (!payload.providerDisplayName || !payload.jti) throw new Error("activation_claim_incomplete");
  const body = b64url(JSON.stringify(payload));
  return `${ACTIVATION_TOKEN_PREFIX}.${body}.${signPayload(secret, body)}`;
}

/** Verify signature + shape. Does not check replay store — callers do. */
export function verifyActivationClaim(
  secret: string,
  token: string,
  now: Date = new Date(),
): { ok: true; payload: ActivationClaimPayload } | { ok: false; reason: "INVALID" | "EXPIRED" } {
  if (!secret || typeof token !== "string") return { ok: false, reason: "INVALID" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== ACTIVATION_TOKEN_PREFIX) return { ok: false, reason: "INVALID" };
  const [ , body, sig ] = parts;
  if (!body || !sig || !/^[0-9a-f]+$/i.test(sig) || sig.length !== 64) return { ok: false, reason: "INVALID" };
  if (!safeEqualHex(signPayload(secret, body), sig.toLowerCase())) return { ok: false, reason: "INVALID" };
  let payload: ActivationClaimPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ActivationClaimPayload;
  } catch {
    return { ok: false, reason: "INVALID" };
  }
  if (payload?.v !== 1 || !payload.jti || !payload.providerDisplayName || !payload.exp) {
    return { ok: false, reason: "INVALID" };
  }
  if (payload.exp * 1000 <= now.getTime()) return { ok: false, reason: "EXPIRED" };
  try {
    assertInvitationPayloadSafe({
      providerDisplayName: payload.providerDisplayName,
      ...(payload.branchLabel ? { branchLabel: payload.branchLabel } : {}),
      orgRef: payload.orgRef ?? "",
    });
  } catch {
    return { ok: false, reason: "INVALID" };
  }
  return { ok: true, payload };
}

/** Map a verified (or failed) claim into a PHI-free landing view for the patient web. */
export function activationLandingView(
  result: ReturnType<typeof verifyActivationClaim>,
  featureEnabled: boolean,
): ActivationLandingView {
  if (!featureEnabled) return { status: "FEATURE_DISABLED" };
  if (!result.ok) return { status: result.reason === "EXPIRED" ? "EXPIRED" : "INVALID" };
  const p = result.payload;
  return {
    status: "READY",
    providerDisplayName: p.providerDisplayName,
    vertical: p.vertical,
    marketCode: p.marketCode,
    branchLabel: p.branchLabel,
    locale: p.locale,
    jti: p.jti,
  };
}

/**
 * Decide next step after the patient opens an activation link.
 * Never creates accounts here — only returns the UX path. Existing accounts are LINK_EXISTING.
 */
export function decideActivationRedeem(input: {
  featureEnabled: boolean;
  claim: ReturnType<typeof verifyActivationClaim>;
  signedIn: boolean;
  alreadyLinkedToKiorex: boolean;
  consentGrantedForMarketplace: boolean;
}): ActivationRedeemDecision {
  if (!input.featureEnabled) return { ok: false, code: "FEATURE_DISABLED" };
  if (!input.claim.ok) return { ok: false, code: input.claim.reason === "EXPIRED" ? "EXPIRED" : "INVALID" };
  if (input.alreadyLinkedToKiorex) return { ok: false, code: "ALREADY_LINKED" };
  if (!input.consentGrantedForMarketplace) return { ok: false, code: "CONSENT_REQUIRED" };
  const attribution = classifyAttribution({
    patientInitiated: false,
    hadExistingKiorexAccount: input.signedIn,
    inviteInvalidOrDuplicate: false,
  });
  return {
    ok: true,
    next: input.signedIn ? "LINK_EXISTING" : "CREATE_ACCOUNT",
    attribution,
    jti: input.claim.payload.jti,
  };
}
