// Medical travel gateway — provider-agnostic orchestration.
// Manual mode is a complete operational capability. Do not invent external API endpoints.
// Ordinary ride-hailing must never substitute for clinically required medical transport.

export class SurgicalTravelError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalTravelError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalTravelError(code, message);
};

export type TravelIntegrationMode = "MANUAL" | "SEMI_AUTOMATED" | "FIXTURE_INTEGRATED" | "SANDBOX_INTEGRATED" | "PRODUCTION_INTEGRATED";

export type TransportClass =
  | "ORDINARY_PASSENGER"
  | "ACCESSIBLE"
  | "NON_EMERGENCY_PATIENT"
  | "LICENSED_MEDICAL"
  | "EMERGENCY_MEDICAL";

export type AccommodationClass = "HOTEL" | "SERVICED_APARTMENT" | "MEDICALLY_SUPPORTED_RECOVERY" | "HOSPITAL_ACCOMMODATION_REF";

export type ReservationStatus = "REQUESTED" | "HOLD" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "COMPLETED" | "FAILED";

export interface TravelPartnerCapability {
  partnerId: string;
  kind: "HOTEL" | "TRANSPORT" | "FACILITATOR" | "INTERPRETER" | "CONCIERGE";
  markets: string[];
  mode: TravelIntegrationMode;
  /** Documented only when a real contract + API exists — never invent URLs. */
  documentedApiBaseUrl?: string;
  contractApproved: boolean;
}

export interface AccommodationReservation {
  reservationId: string;
  partnerId: string;
  accommodationClass: AccommodationClass;
  roomType: string;
  occupancy: number;
  accessibilityFeatures: string[];
  checkIn: string;
  checkOut: string;
  status: ReservationStatus;
  confirmationRef?: string;
  medicallySupportedQualified: boolean;
  companionCapacity?: number;
}

export interface TransportReservation {
  reservationId: string;
  partnerId: string;
  transportClass: TransportClass;
  pickup: string;
  destination: string;
  scheduledAt: string;
  status: ReservationStatus;
  clinicallyRequiredMedicalTransport: boolean;
  accessibilityNotes?: string;
  fareMinor?: number;
  currency?: string;
}

const MODE_ORDER: TravelIntegrationMode[] = [
  "MANUAL",
  "SEMI_AUTOMATED",
  "FIXTURE_INTEGRATED",
  "SANDBOX_INTEGRATED",
  "PRODUCTION_INTEGRATED",
];

export function transitionIntegrationMode(from: TravelIntegrationMode, to: TravelIntegrationMode): TravelIntegrationMode {
  const fi = MODE_ORDER.indexOf(from);
  const ti = MODE_ORDER.indexOf(to);
  if (ti < fi) fail("TRAVEL_MODE_REGRESSION", `cannot move ${from} -> ${to}`);
  if (ti > fi + 1) fail("TRAVEL_MODE_SKIP", `must advance one step at a time (${from} -> ${MODE_ORDER[fi + 1]})`);
  if (to === "PRODUCTION_INTEGRATED") {
    fail("TRAVEL_PRODUCTION_EXTERNALLY_BLOCKED", "production travel integration requires contract, sandbox evidence and founder approval");
  }
  return to;
}

export function assertAccommodationListing(r: AccommodationReservation): void {
  if (r.accommodationClass === "MEDICALLY_SUPPORTED_RECOVERY" && !r.medicallySupportedQualified) {
    fail("TRAVEL_RECOVERY_NOT_QUALIFIED", "ordinary hotels must not be marketed as medically supported recovery");
  }
}

export function assertTransportBooking(t: TransportReservation): void {
  if (t.clinicallyRequiredMedicalTransport) {
    if (t.transportClass === "ORDINARY_PASSENGER") {
      fail("TRAVEL_ORDINARY_NOT_MEDICAL", "ordinary passenger transport cannot satisfy clinically required medical transport");
    }
    if (t.transportClass !== "LICENSED_MEDICAL" && t.transportClass !== "NON_EMERGENCY_PATIENT" && t.transportClass !== "EMERGENCY_MEDICAL") {
      fail("TRAVEL_MEDICAL_CLASS_REQUIRED", "clinically required transport needs an authorized medical transport class");
    }
  }
}

/** Critical medical dependencies must be satisfied before irreversible non-medical bookings. */
export function assertNonMedicalReservationTiming(input: {
  clinicalAssessmentComplete: boolean;
  procedureScheduleConfirmed: boolean;
  reservationKind: "ACCOMMODATION" | "TRANSPORT" | "FLIGHT_REF";
  irreversible: boolean;
}): void {
  if (!input.irreversible) return;
  if (!input.clinicalAssessmentComplete) {
    fail("TRAVEL_BEFORE_CLINICAL", "irreversible travel reservation before clinical assessment is complete");
  }
  if (!input.procedureScheduleConfirmed && input.reservationKind !== "TRANSPORT") {
    fail("TRAVEL_BEFORE_SCHEDULE", "irreversible non-medical reservation before procedure schedule confirmation");
  }
}

export interface DisruptionEvent {
  kind:
    | "DELAYED_ARRIVAL"
    | "CANCELLED_TRAVEL"
    | "SURGERY_DATE_CHANGED"
    | "ACCOMMODATION_UNAVAILABLE"
    | "TRANSPORT_CANCELLED"
    | "EXTENDED_STAY"
    | "TRAVEL_NOT_CLEARED";
  caseRef: string;
}

export interface DisruptionPlan {
  recalculateDependencies: boolean;
  requireProviderAuthorizationForReschedule: boolean;
  affectedReservationKinds: Array<"ACCOMMODATION" | "TRANSPORT" | "FACILITY">;
  patientCommunicationRequired: boolean;
}

export function planDisruption(e: DisruptionEvent): DisruptionPlan {
  const base: DisruptionPlan = {
    recalculateDependencies: true,
    requireProviderAuthorizationForReschedule: e.kind === "SURGERY_DATE_CHANGED",
    affectedReservationKinds: [],
    patientCommunicationRequired: true,
  };
  switch (e.kind) {
    case "ACCOMMODATION_UNAVAILABLE":
      return { ...base, affectedReservationKinds: ["ACCOMMODATION"] };
    case "TRANSPORT_CANCELLED":
    case "DELAYED_ARRIVAL":
      return { ...base, affectedReservationKinds: ["TRANSPORT"] };
    case "SURGERY_DATE_CHANGED":
      return { ...base, affectedReservationKinds: ["ACCOMMODATION", "TRANSPORT", "FACILITY"], requireProviderAuthorizationForReschedule: true };
    case "TRAVEL_NOT_CLEARED":
      return { ...base, affectedReservationKinds: ["TRANSPORT", "ACCOMMODATION"], requireProviderAuthorizationForReschedule: true };
    default:
      return { ...base, affectedReservationKinds: ["ACCOMMODATION", "TRANSPORT"] };
  }
}

/** Minimum fields shared with non-clinical partners (data minimization). */
export function travelPartnerPayload(input: {
  passengerDisplayName: string;
  pickup: string;
  destination: string;
  scheduledAt: string;
  accessibilityNotes?: string;
  /** Must never include diagnosis for ordinary partners. */
  diagnosis?: string;
  partnerKind: "TRANSPORT_ORDINARY" | "ACCOMMODATION" | "FACILITATOR";
}): Record<string, string> {
  if (input.diagnosis && input.partnerKind !== "FACILITATOR") {
    fail("TRAVEL_PHI_MINIMIZATION", "diagnosis must not be shared with ordinary travel/accommodation partners");
  }
  const out: Record<string, string> = {
    passengerDisplayName: input.passengerDisplayName,
    pickup: input.pickup,
    destination: input.destination,
    scheduledAt: input.scheduledAt,
  };
  if (input.accessibilityNotes) out.accessibilityNotes = input.accessibilityNotes;
  return out;
}
