// Surgical Care & Medical Travel — coordinated domain state machines + derived journey status.
// Product ownership: kiorex-platform surgical-care domain (not a new shared logical engine number).
// Reuses pathway patterns; does NOT replace clinical SoR in Clinic/Dental/Hospital systems.
// Safety: commercial acceptance, payment success, and AI output never advance clinical readiness.
// No I/O. Money stays in Kiorly Pay / product ledgers.

export class SurgicalJourneyError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalJourneyError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalJourneyError(code, message);
};

/** Derived patient-visible journey status (not a single source of truth for every sub-domain). */
export type JourneyStatus =
  | "INQUIRY_CREATED"
  | "CASE_INTAKE_IN_PROGRESS"
  | "DOCUMENTS_PENDING"
  | "MEDICAL_ASSESSMENT_PENDING"
  | "UNDER_MEDICAL_REVIEW"
  | "ADDITIONAL_ASSESSMENT_REQUIRED"
  | "TREATMENT_PROPOSED"
  | "QUOTATION_PENDING"
  | "QUOTATION_ISSUED"
  | "PATIENT_ACCEPTED"
  | "INSURANCE_PENDING"
  | "PAYMENT_PENDING"
  | "SCHEDULING_PENDING"
  | "MEDICAL_READINESS_PENDING"
  | "PROCEDURE_CONFIRMED"
  | "PRE_OPERATIVE_PHASE"
  | "PROCEDURE_IN_PROGRESS"
  | "PROCEDURE_COMPLETED"
  | "RECOVERY_IN_PROGRESS"
  | "DISCHARGE_PENDING"
  | "FOLLOW_UP_IN_PROGRESS"
  | "JOURNEY_COMPLETED"
  | "ON_HOLD"
  | "CANCELLED"
  | "COMPLICATION_ESCALATED";

export const JOURNEY_STATUSES: readonly JourneyStatus[] = [
  "INQUIRY_CREATED",
  "CASE_INTAKE_IN_PROGRESS",
  "DOCUMENTS_PENDING",
  "MEDICAL_ASSESSMENT_PENDING",
  "UNDER_MEDICAL_REVIEW",
  "ADDITIONAL_ASSESSMENT_REQUIRED",
  "TREATMENT_PROPOSED",
  "QUOTATION_PENDING",
  "QUOTATION_ISSUED",
  "PATIENT_ACCEPTED",
  "INSURANCE_PENDING",
  "PAYMENT_PENDING",
  "SCHEDULING_PENDING",
  "MEDICAL_READINESS_PENDING",
  "PROCEDURE_CONFIRMED",
  "PRE_OPERATIVE_PHASE",
  "PROCEDURE_IN_PROGRESS",
  "PROCEDURE_COMPLETED",
  "RECOVERY_IN_PROGRESS",
  "DISCHARGE_PENDING",
  "FOLLOW_UP_IN_PROGRESS",
  "JOURNEY_COMPLETED",
  "ON_HOLD",
  "CANCELLED",
  "COMPLICATION_ESCALATED",
] as const;

export type QuotationState = "DRAFT" | "ISSUED" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "WITHDRAWN";
export type PaymentState = "NOT_REQUIRED" | "PENDING" | "PARTIAL" | "SETTLED" | "REFUND_PENDING" | "REFUNDED";
export type InsuranceState = "UNKNOWN" | "PENDING_VERIFICATION" | "AUTHORIZED" | "DENIED" | "NOT_APPLICABLE";
export type ClinicalAssessmentState =
  | "NOT_STARTED"
  | "PENDING"
  | "ADDITIONAL_INFO_REQUIRED"
  | "SECOND_OPINION_PENDING"
  | "PROPOSED"
  | "UNSUITABLE"
  | "REFERRED"
  | "COMPLETED";
export type MedicalReadinessState = "NOT_STARTED" | "PENDING" | "APPROVED" | "BLOCKED";
export type FacilityReservationState = "NONE" | "HOLD" | "CONFIRMED" | "EXPIRED" | "CANCELLED";
export type AccommodationState = "NONE" | "REQUESTED" | "HOLD" | "CONFIRMED" | "CANCELLED" | "EXTENDED";
export type TransportState = "NONE" | "REQUESTED" | "SCHEDULED" | "COMPLETED" | "CANCELLED";
export type RecoveryState =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "TRAVEL_CLEARANCE_PENDING"
  | "CLEARED"
  | "FOLLOW_UP_IN_PROGRESS"
  | "FOLLOW_UP_COMPLETE"
  | "ESCALATED";
export type TravelClearanceState = "NOT_REQUIRED" | "PENDING" | "APPROVED" | "DENIED";
/** Product-persisted procedure phase overlay (Clinic Operation remains SoR). */
export type ProcedurePhase = "NONE" | "PRE_OPERATIVE" | "IN_PROGRESS" | "COMPLETED";
export type InterpreterStatus = "NONE" | "REQUESTED" | "ASSIGNED" | "COMPLETED" | "CANCELLED";

export type ActorRole =
  | "PATIENT"
  | "GUARDIAN"
  | "REPRESENTATIVE"
  | "COORDINATOR"
  | "CLINICIAN"
  | "FACILITY_OPS"
  | "TRAVEL_OPS"
  | "FINANCE_OPS"
  | "MARKETPLACE_ADMIN"
  | "SYSTEM";

export interface DomainStates {
  quotation: QuotationState;
  payment: PaymentState;
  insurance: InsuranceState;
  clinicalAssessment: ClinicalAssessmentState;
  medicalReadiness: MedicalReadinessState;
  facilityReservation: FacilityReservationState;
  accommodation: AccommodationState;
  transport: TransportState;
  recovery: RecoveryState;
  travelClearance: TravelClearanceState;
  procedurePhase: ProcedurePhase;
  onHold: boolean;
  cancelled: boolean;
  complicationEscalated: boolean;
}

export const emptyDomainStates = (): DomainStates => ({
  quotation: "DRAFT",
  payment: "NOT_REQUIRED",
  insurance: "UNKNOWN",
  clinicalAssessment: "NOT_STARTED",
  medicalReadiness: "NOT_STARTED",
  facilityReservation: "NONE",
  accommodation: "NONE",
  transport: "NONE",
  recovery: "NOT_STARTED",
  travelClearance: "NOT_REQUIRED",
  procedurePhase: "NONE",
  onHold: false,
  cancelled: false,
  complicationEscalated: false,
});

/** Derive journey status from coordinated domain states. Explicit terminal flags win. */
export function deriveJourneyStatus(d: DomainStates): JourneyStatus {
  if (d.cancelled) return "CANCELLED";
  if (d.complicationEscalated) return "COMPLICATION_ESCALATED";
  if (d.onHold) return "ON_HOLD";

  if (d.recovery === "ESCALATED") return "COMPLICATION_ESCALATED";
  if (d.recovery === "FOLLOW_UP_COMPLETE") return "JOURNEY_COMPLETED";
  if (d.recovery === "FOLLOW_UP_IN_PROGRESS") return "FOLLOW_UP_IN_PROGRESS";
  if (d.travelClearance === "DENIED") return "DISCHARGE_PENDING";
  if (d.recovery === "CLEARED" && d.travelClearance !== "PENDING") return "JOURNEY_COMPLETED";
  if (d.recovery === "TRAVEL_CLEARANCE_PENDING" || d.travelClearance === "PENDING") return "DISCHARGE_PENDING";
  if (d.recovery === "IN_PROGRESS") return "RECOVERY_IN_PROGRESS";

  if (d.procedurePhase === "COMPLETED") return "PROCEDURE_COMPLETED";
  if (d.procedurePhase === "IN_PROGRESS") return "PROCEDURE_IN_PROGRESS";
  if (d.procedurePhase === "PRE_OPERATIVE") return "PRE_OPERATIVE_PHASE";

  if (d.facilityReservation === "CONFIRMED" && d.medicalReadiness === "APPROVED") {
    if (d.clinicalAssessment === "COMPLETED" || d.clinicalAssessment === "PROPOSED") {
      // Pre-op / in-progress / completed are product-persisted overlays; derived default is confirmed.
      return "PROCEDURE_CONFIRMED";
    }
  }

  if (d.medicalReadiness === "PENDING" || d.medicalReadiness === "BLOCKED") return "MEDICAL_READINESS_PENDING";
  if (d.quotation === "ACCEPTED") {
    if (d.insurance === "PENDING_VERIFICATION") return "INSURANCE_PENDING";
    if (d.payment === "PENDING" || d.payment === "PARTIAL") return "PAYMENT_PENDING";
    if (d.facilityReservation === "HOLD" || d.facilityReservation === "NONE") return "SCHEDULING_PENDING";
    return "PATIENT_ACCEPTED";
  }
  if (d.quotation === "ISSUED") return "QUOTATION_ISSUED";
  if (d.quotation === "DRAFT" && d.clinicalAssessment === "PROPOSED") return "QUOTATION_PENDING";

  if (d.clinicalAssessment === "UNSUITABLE" || d.clinicalAssessment === "REFERRED") return "TREATMENT_PROPOSED";
  if (d.clinicalAssessment === "PROPOSED") return "TREATMENT_PROPOSED";
  if (d.clinicalAssessment === "SECOND_OPINION_PENDING") return "ADDITIONAL_ASSESSMENT_REQUIRED";
  if (d.clinicalAssessment === "ADDITIONAL_INFO_REQUIRED") return "ADDITIONAL_ASSESSMENT_REQUIRED";
  if (d.clinicalAssessment === "PENDING") return "UNDER_MEDICAL_REVIEW";
  if (d.clinicalAssessment === "NOT_STARTED") return "MEDICAL_ASSESSMENT_PENDING";

  return "INQUIRY_CREATED";
}

export interface TransitionRequest {
  from: JourneyStatus;
  to: JourneyStatus;
  actor: ActorRole;
  /** When true, clinical readiness must already be APPROVED for procedure confirmation. */
  medicalReadiness?: MedicalReadinessState;
  /** When true, quotation acceptance is recorded separately from clinical consent. */
  clinicalConsentRecorded?: boolean;
  paymentState?: PaymentState;
}

const CLINICAL_ACTORS: ReadonlySet<ActorRole> = new Set(["CLINICIAN", "SYSTEM"]);
const COORD_ACTORS: ReadonlySet<ActorRole> = new Set(["COORDINATOR", "FACILITY_OPS", "MARKETPLACE_ADMIN", "SYSTEM"]);
const PATIENT_ACTORS: ReadonlySet<ActorRole> = new Set(["PATIENT", "GUARDIAN", "REPRESENTATIVE", "SYSTEM"]);

/** Explicit allow-list for high-risk transitions. Unknown pairs fail closed. */
const ALLOWED: ReadonlyArray<{ from: JourneyStatus | "*"; to: JourneyStatus; actors: ReadonlySet<ActorRole> }> = [
  { from: "INQUIRY_CREATED", to: "CASE_INTAKE_IN_PROGRESS", actors: new Set([...PATIENT_ACTORS, ...COORD_ACTORS]) },
  { from: "CASE_INTAKE_IN_PROGRESS", to: "DOCUMENTS_PENDING", actors: new Set([...PATIENT_ACTORS, ...COORD_ACTORS]) },
  { from: "CASE_INTAKE_IN_PROGRESS", to: "MEDICAL_ASSESSMENT_PENDING", actors: COORD_ACTORS },
  { from: "DOCUMENTS_PENDING", to: "MEDICAL_ASSESSMENT_PENDING", actors: new Set([...PATIENT_ACTORS, ...COORD_ACTORS]) },
  { from: "MEDICAL_ASSESSMENT_PENDING", to: "UNDER_MEDICAL_REVIEW", actors: CLINICAL_ACTORS },
  { from: "UNDER_MEDICAL_REVIEW", to: "ADDITIONAL_ASSESSMENT_REQUIRED", actors: CLINICAL_ACTORS },
  { from: "UNDER_MEDICAL_REVIEW", to: "TREATMENT_PROPOSED", actors: CLINICAL_ACTORS },
  { from: "ADDITIONAL_ASSESSMENT_REQUIRED", to: "UNDER_MEDICAL_REVIEW", actors: CLINICAL_ACTORS },
  { from: "TREATMENT_PROPOSED", to: "QUOTATION_PENDING", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS]) },
  { from: "QUOTATION_PENDING", to: "QUOTATION_ISSUED", actors: new Set([...CLINICAL_ACTORS, "FACILITY_OPS", "FINANCE_OPS", "SYSTEM"]) },
  { from: "QUOTATION_ISSUED", to: "PATIENT_ACCEPTED", actors: PATIENT_ACTORS },
  { from: "PATIENT_ACCEPTED", to: "INSURANCE_PENDING", actors: COORD_ACTORS },
  { from: "PATIENT_ACCEPTED", to: "PAYMENT_PENDING", actors: COORD_ACTORS },
  { from: "INSURANCE_PENDING", to: "PAYMENT_PENDING", actors: COORD_ACTORS },
  { from: "PAYMENT_PENDING", to: "SCHEDULING_PENDING", actors: COORD_ACTORS },
  { from: "SCHEDULING_PENDING", to: "MEDICAL_READINESS_PENDING", actors: COORD_ACTORS },
  { from: "MEDICAL_READINESS_PENDING", to: "PROCEDURE_CONFIRMED", actors: CLINICAL_ACTORS },
  { from: "PROCEDURE_CONFIRMED", to: "PRE_OPERATIVE_PHASE", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS]) },
  { from: "PRE_OPERATIVE_PHASE", to: "PROCEDURE_IN_PROGRESS", actors: CLINICAL_ACTORS },
  { from: "PROCEDURE_IN_PROGRESS", to: "PROCEDURE_COMPLETED", actors: CLINICAL_ACTORS },
  { from: "PROCEDURE_COMPLETED", to: "RECOVERY_IN_PROGRESS", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS]) },
  { from: "RECOVERY_IN_PROGRESS", to: "DISCHARGE_PENDING", actors: CLINICAL_ACTORS },
  { from: "DISCHARGE_PENDING", to: "FOLLOW_UP_IN_PROGRESS", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS]) },
  { from: "FOLLOW_UP_IN_PROGRESS", to: "JOURNEY_COMPLETED", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS]) },
  { from: "*", to: "ON_HOLD", actors: COORD_ACTORS },
  { from: "*", to: "CANCELLED", actors: new Set([...PATIENT_ACTORS, ...COORD_ACTORS, "FINANCE_OPS"]) },
  { from: "*", to: "COMPLICATION_ESCALATED", actors: new Set([...CLINICAL_ACTORS, ...COORD_ACTORS, ...PATIENT_ACTORS]) },
];

/**
 * Validate a journey transition. Payment alone never unlocks PROCEDURE_CONFIRMED.
 * Clinical consent is required separately from quotation acceptance.
 */
export function assertJourneyTransition(req: TransitionRequest): void {
  if (req.from === req.to) fail("JOURNEY_NOOP", "from and to are the same");
  const rule = ALLOWED.find((r) => (r.from === "*" || r.from === req.from) && r.to === req.to);
  if (!rule) fail("JOURNEY_ILLEGAL_TRANSITION", `${req.from} -> ${req.to} is not allowed`);
  const allowed = rule!;
  if (!allowed.actors.has(req.actor)) fail("JOURNEY_UNAUTHORIZED_ACTOR", `${req.actor} cannot transition to ${req.to}`);

  if (req.to === "PROCEDURE_CONFIRMED") {
    if (req.medicalReadiness !== "APPROVED") {
      fail("JOURNEY_READINESS_REQUIRED", "PROCEDURE_CONFIRMED requires medicalReadiness APPROVED; payment is not sufficient");
    }
    if (req.clinicalConsentRecorded !== true) {
      fail("JOURNEY_CLINICAL_CONSENT_REQUIRED", "quotation acceptance is not clinical consent");
    }
  }

  if (req.to === "PROCEDURE_CONFIRMED" && req.paymentState === "PENDING") {
    // Commercial gate may still block scheduling in product policy; clinical readiness remains independent.
    // Do not fail here solely for unpaid elective cases — product may allow confirmation with deposit rules.
  }
}

/** Travel fitness is never inferred from days-since-surgery. */
export function assertTravelClearance(input: {
  clinicianApproved: boolean;
  actor: ActorRole;
  genericDaysSinceSurgery?: number;
}): TravelClearanceState {
  if (input.genericDaysSinceSurgery !== undefined && !input.clinicianApproved) {
    fail("TRAVEL_CLEARANCE_NO_GENERIC_RULE", "travel fitness cannot be calculated from days since surgery alone");
  }
  if (!CLINICAL_ACTORS.has(input.actor) && input.actor !== "SYSTEM") {
    fail("TRAVEL_CLEARANCE_UNAUTHORIZED", "only an authorized clinician may approve travel clearance");
  }
  if (!input.clinicianApproved) return "DENIED";
  return "APPROVED";
}
