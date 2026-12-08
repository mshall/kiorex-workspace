// Clinical readiness gates for Surgical Care. SAFETY control — never a feature flag (ADR-025).
// Payment success, quotation acceptance, package availability, and AI output never grant readiness.
import { decideRight, effectiveStatus, type Credential, type RightRule } from "./credential-expiry.ts";
import { SurgicalJourneyError } from "./surgical-journey.ts";

export class SurgicalReadinessError extends SurgicalJourneyError {
  constructor(code: string, message: string) {
    super(code, message);
    this.name = "SurgicalReadinessError";
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalReadinessError(code, message);
};

export type VerificationProvenance = "SELF_REPORTED" | "DOCUMENT_VERIFIED" | "EXTERNALLY_VERIFIED" | "EXPIRED" | "UNVERIFIED";

export interface FacilityPrivilege {
  facilityRef: string;
  procedureRef: string;
  staffRef: string;
  status: "ACTIVE" | "SUSPENDED" | "EXPIRED" | "REVOKED";
  validFrom: string;
  validTo?: string;
  provenance: VerificationProvenance;
  approvedBy?: string;
}

export interface FacilityEligibility {
  facilityRef: string;
  procedureCategory: string;
  status: "APPROVED" | "PENDING" | "SUSPENDED" | "DENIED";
  provenance: VerificationProvenance;
}

export interface ReadinessChecklistItem {
  id: string;
  kind: "IDENTITY" | "ASSESSMENT" | "DIAGNOSTIC" | "CONSENT" | "ANESTHESIA" | "PROVIDER_DEFINED" | "EMERGENCY_ARRANGEMENT";
  required: boolean;
  completed: boolean;
  completedByRole?: "CLINICIAN" | "COORDINATOR" | "PATIENT" | "SYSTEM";
}

export interface ReadinessInput {
  on: string; // ISO date
  patientIdentityVerified: boolean;
  clinicalAssessmentComplete: boolean;
  clinicalConsentRecorded: boolean;
  /** Quotation acceptance — commercial only. */
  quotationAccepted: boolean;
  /** Payment settled — commercial only. */
  paymentSettled: boolean;
  credentials: Credential[];
  privilegeRight: RightRule;
  orgRef: string;
  staffRef: string;
  facilityPrivilege?: FacilityPrivilege;
  facilityEligibility?: FacilityEligibility;
  checklist: ReadinessChecklistItem[];
  emergencyArrangementConfirmed: boolean;
  /** AI or sales systems must never set this true to force approval. */
  aiSuitabilityClaim?: boolean;
}

export interface ReadinessDecision {
  allowed: boolean;
  reasons: string[];
  blockers: string[];
  commercialOk: boolean;
  clinicalOk: boolean;
}

function privilegeActive(p: FacilityPrivilege | undefined, on: string): boolean {
  if (!p) return false;
  if (p.status !== "ACTIVE") return false;
  if (p.provenance === "SELF_REPORTED" || p.provenance === "UNVERIFIED" || p.provenance === "EXPIRED") return false;
  if (p.validTo && p.validTo < on) return false;
  if (p.validFrom > on) return false;
  return true;
}

/**
 * Decide whether medical readiness may be APPROVED.
 * Separates commercialOk (quote+pay) from clinicalOk (credentials, privileges, consent, checklist).
 */
export function decideMedicalReadiness(input: ReadinessInput): ReadinessDecision {
  const reasons: string[] = [];
  const blockers: string[] = [];

  if (input.aiSuitabilityClaim) {
    blockers.push("AI_CANNOT_APPROVE_SURGERY");
  }

  const commercialOk = input.quotationAccepted && input.paymentSettled;
  if (!input.quotationAccepted) reasons.push("quotation not accepted (commercial)");
  if (!input.paymentSettled) reasons.push("payment not settled (commercial)");

  if (!input.patientIdentityVerified) blockers.push("PATIENT_IDENTITY_UNVERIFIED");
  if (!input.clinicalAssessmentComplete) blockers.push("CLINICAL_ASSESSMENT_INCOMPLETE");
  if (!input.clinicalConsentRecorded) blockers.push("CLINICAL_CONSENT_MISSING");
  if (input.quotationAccepted && !input.clinicalConsentRecorded) {
    blockers.push("COMMERCIAL_ACCEPTANCE_IS_NOT_CLINICAL_CONSENT");
  }

  const right = decideRight(input.privilegeRight, input.credentials, {
    orgRef: input.orgRef,
    staffRef: input.staffRef,
    on: input.on,
  });
  if (!right.allowed) blockers.push(`CREDENTIAL_RIGHT_DENIED:${right.reasons.join("|")}`);

  for (const c of input.credentials.filter((x) => x.orgRef === input.orgRef && x.staffRef === input.staffRef)) {
    const st = effectiveStatus(c, input.on);
    if (st === "EXPIRED" || st === "SUSPENDED" || st === "REVOKED" || st === "UNVERIFIED") {
      blockers.push(`CREDENTIAL_${st}:${c.credentialId}`);
    }
  }

  if (!privilegeActive(input.facilityPrivilege, input.on)) {
    blockers.push("FACILITY_PROCEDURE_PRIVILEGE_MISSING");
  }
  if (!input.facilityEligibility || input.facilityEligibility.status !== "APPROVED") {
    blockers.push("FACILITY_CATEGORY_NOT_APPROVED");
  } else if (
    input.facilityEligibility.provenance === "SELF_REPORTED" ||
    input.facilityEligibility.provenance === "UNVERIFIED"
  ) {
    blockers.push("FACILITY_ELIGIBILITY_UNVERIFIED");
  }

  for (const item of input.checklist.filter((c) => c.required)) {
    if (!item.completed) blockers.push(`CHECKLIST_INCOMPLETE:${item.id}`);
    if (item.kind === "CONSENT" || item.kind === "ANESTHESIA" || item.kind === "ASSESSMENT") {
      if (item.completed && item.completedByRole === "COORDINATOR") {
        blockers.push(`CHECKLIST_CLINICAL_ROLE_REQUIRED:${item.id}`);
      }
    }
  }

  if (!input.emergencyArrangementConfirmed) blockers.push("EMERGENCY_ARRANGEMENT_MISSING");

  // Payment never clears clinical blockers.
  const clinicalOk = blockers.length === 0;
  return {
    allowed: clinicalOk,
    reasons,
    blockers,
    commercialOk,
    clinicalOk,
  };
}

/** Assert readiness approval by a clinician actor only. */
export function assertApproveReadiness(decision: ReadinessDecision, actor: "CLINICIAN" | "COORDINATOR" | "AI" | "SYSTEM"): void {
  if (actor === "AI") fail("READINESS_AI_FORBIDDEN", "AI cannot approve medical readiness");
  if (actor === "COORDINATOR") fail("READINESS_COORDINATOR_FORBIDDEN", "coordinators organize care but cannot approve medical readiness");
  if (!decision.allowed) fail("READINESS_BLOCKED", decision.blockers.join(", "));
}

/** Hotels / ordinary transport must not receive clinical document classes. */
export const CLINICAL_DOCUMENT_CLASSES = [
  "MEDICAL_REPORT",
  "LAB_RESULT",
  "IMAGING_REPORT",
  "DICOM_REF",
  "MEDICATION_RECORD",
  "REFERRAL",
  "PROCEDURE_RECORD",
  "DIAGNOSIS",
] as const;

export type PartnerDataClass = "TRAVEL_OPS" | "ACCOMMODATION" | "TRANSPORT_ORDINARY" | "TRANSPORT_MEDICAL" | "FACILITATOR" | "CLINICAL";

export function allowedDocumentClassesForPartner(partner: PartnerDataClass): readonly string[] {
  switch (partner) {
    case "CLINICAL":
    case "TRANSPORT_MEDICAL":
      return [...CLINICAL_DOCUMENT_CLASSES, "IDENTITY", "INSURANCE", "TRAVEL_ITINERARY"];
    case "FACILITATOR":
      return ["IDENTITY", "INSURANCE", "TRAVEL_ITINERARY", "PACKAGE_SUMMARY"];
    case "ACCOMMODATION":
    case "TRANSPORT_ORDINARY":
    case "TRAVEL_OPS":
      return ["TRAVEL_ITINERARY", "ACCESSIBILITY_NEEDS"];
    default:
      return [];
  }
}

export function assertPartnerMayAccessDocument(partner: PartnerDataClass, docClass: string): void {
  if (!allowedDocumentClassesForPartner(partner).includes(docClass)) {
    fail("PARTNER_DOCUMENT_DENIED", `${partner} cannot access ${docClass}`);
  }
}
