// WP8 (FH-01) FHIR for e-Prescription: shared types and constants. Pure, no I/O (engine rule E1).
// Declared version: FHIR R4 (4.0.1), the ONLY supported version (see _docs/erx/digital-trust/fhir/README.md). No R5/R4B/STU3 output or input.
// Input type: a structural copy of `rx.v2` as published by kiorly-erx-core 0.5.0 (RxV2Content, RxStatus). The workspace has no npm dependency on that package,
// so the shape is restated here; a structural-compatibility test pins the field names the mappers read. Replace by an import when the package is a workspace dependency.
export const FHIR_VERSION = "4.0.1" as const;
export const FHIR_BASE = "https://kiorly.com/fhir"; // same namespace base as the Clinic export mapper (apps/api/src/fhir, HOST_DEFAULTS.fhirNamespaceBase)
export const EXTENSION_PROFILE_VERSION = "1.0.0" as const;

export type ControlledClass = "NONE" | "RESTRICTED" | "CONTROLLED";
export type SubstitutionPermission = "NOT_PERMITTED" | "GENERIC_PERMITTED" | "DOCTOR_APPROVAL_REQUIRED";
export interface RxV2Line {
  lineNo: number; medicationId?: string; brandName?: string; genericName: string; ingredients: { name: string; strength?: string; unit?: string }[];
  strength: string; concentration?: string; dosageForm: string; dose: string; route: string; frequency: string; duration?: string; startDate?: string; endDate?: string;
  quantity: number; quantityUnit: string; dispensingRestrictions?: string; administrationInstructions?: string; prn?: { allowed: boolean; instructions?: string };
  maxFrequencyPer24h?: number; refillsAuthorised: number; substitution: SubstitutionPermission; controlledClass: ControlledClass; controlledSchedule?: string;
  indication?: { text: string; code?: string; disclosure: "NONE" | "PHARMACIST" };
}
export interface RxV2 {
  schema: "rx.v2"; rxId: string; reference: string; version: number; previousRxId?: string | null; replacesRxId?: string | null; country: string; jurisdiction?: string;
  type: "STANDARD" | "CHRONIC"; issuedAt: string; validUntil: string;
  patient: { patientId: string; name: string; dateOfBirth?: string; ageYears?: number; legalIdentifiers?: { type: string; value: string }[]; allergies?: string[]; guardian?: { name: string; relationship: string }; representative?: { name: string; authorityRef: string } };
  prescriber: { doctorId: string; name: string; licenceNumber: string; specialty?: string; prescribingAuthority?: string; regulatoryIdentifiers?: { type: string; value: string }[]; certificateRef?: string };
  facility: { facilityId: string; name: string; licence?: string; address?: string; contact?: string; sealRef?: string };
  lines: RxV2Line[];
}
export const RX_STATUSES = ["DRAFT", "CLINICAL_REVIEW_REQUIRED", "READY_FOR_SIGNATURE", "SIGNATURE_PENDING", "SIGNATURE_FAILED", "SIGNED", "ISSUED", "DISPENSING_IN_PROGRESS", "PARTIALLY_DISPENSED", "FULLY_DISPENSED", "EXPIRED", "CANCELLED", "REVOKED", "SUPERSEDED", "REJECTED"] as const;
export type RxStatus = (typeof RX_STATUSES)[number];

/** Minimal FHIR JSON shapes. Untyped bodies on purpose: the validator is the contract, not a generated model. */
export interface Resource { resourceType: string; id?: string; meta?: { profile?: string[]; tag?: unknown[] }; [k: string]: unknown }
export type Ref = { reference: string; display?: string };
export const ref = (type: string, id: string, display?: string): Ref => ({ reference: `${type}/${id}`, ...(display ? { display } : {}) });

/** Resource types this module produces and validates. */
export const SUPPORTED_RESOURCE_TYPES = [
  "Patient", "Practitioner", "PractitionerRole", "Organization", "Encounter", "Medication", "MedicationRequest", "MedicationDispense", "MedicationStatement",
  "AllergyIntolerance", "DetectedIssue", "DocumentReference", "Provenance", "AuditEvent", "Consent", "Task", "Communication",
] as const;
export type SupportedResourceType = (typeof SUPPORTED_RESOURCE_TYPES)[number];

export type Issue = { severity: "error" | "warning"; code: string; path: string; message: string };
export type MapResult<T> = { ok: true; resource: T; warnings: Issue[] } | { ok: false; issues: Issue[] };
