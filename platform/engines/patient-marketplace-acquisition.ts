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
