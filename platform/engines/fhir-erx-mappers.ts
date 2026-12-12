// WP8: pure mappers from the rx.v2 canonical form (plus small neutral input records for events that rx.v2 does not hold) to FHIR R4 (4.0.1) resources.
// No I/O, no clock, no randomness: ids are deterministic (same input, same output), so a bundle can be diffed and re-sent idempotently.
// Fail closed: a CONTROLLED line, an AI actor in a human-only role, or an unknown status never maps to something that looks dispensable. Synthetic data only in tests.
import { CODE_SYSTEMS, lookup, parseQuantity, quantityOf, type Coding, type TerminologyTables } from "./fhir-erx-terminology.ts";
import { EXT, PROFILES, countryExtension, identifierRef, mapIdentifier, profileFor, slug, type IdentifierSystems } from "./fhir-erx-extensions.ts";
import { FHIR_BASE, ref, type Issue, type MapResult, type Ref, type Resource, type RxStatus, type RxV2, type RxV2Line } from "./fhir-erx-types.ts";

export interface MapOptions {
  tables?: TerminologyTables;
  identifierSystems?: IdentifierSystems;
  /** "pharmacist" (default) is minimised: indication only when the doctor allowed disclosure, no legal identifiers. "prescriber" is the doctor's own record. */
  audience?: "pharmacist" | "prescriber";
  /** Legal identifiers (national id, passport) are exported only when this is true AND audience is "prescriber". Default false. */
  includeLegalIds?: boolean;
  /** Attach Kiorly profile canonicals in meta.profile (default true). */
  profiles?: boolean;
}
const SYS_RX = `${FHIR_BASE}/identifier/rx`;
/** FHIR `id` is [A-Za-z0-9\-.]{1,64}. */
export const fid = (s: string): string => (s.replace(/[^A-Za-z0-9\-.]/g, "-").slice(0, 64) || "x");
const meta = (type: string, o?: MapOptions) => (o?.profiles === false ? {} : profileFor(type) ? { meta: { profile: profileFor(type) } } : {});
const warn = (code: string, path: string, message: string): Issue => ({ severity: "warning", code, path, message });
const err = (code: string, path: string, message: string): Issue => ({ severity: "error", code, path, message });
const text = (t: string) => ({ text: t });

export const ids = {
  patient: (rx: RxV2) => fid(rx.patient.patientId),
  practitioner: (rx: RxV2) => fid(rx.prescriber.doctorId),
  role: (rx: RxV2) => fid(`${rx.prescriber.doctorId}-${rx.facility.facilityId}`),
  organization: (rx: RxV2) => fid(rx.facility.facilityId),
  medication: (rx: RxV2, l: { lineNo: number }) => fid(`${rx.rxId}-l${l.lineNo}-med`),
  request: (rx: RxV2, l: { lineNo: number }) => fid(`${rx.rxId}-l${l.lineNo}`),
};

/** rx status (15 spec states) to MedicationRequest.status. Anything not dispensable maps away from "active"; an unknown value becomes "unknown", never "active". */
export function medicationRequestStatus(s: RxStatus | string): { status: string; reason?: string } {
  switch (s) {
    case "DRAFT": case "CLINICAL_REVIEW_REQUIRED": case "READY_FOR_SIGNATURE": case "SIGNATURE_PENDING": case "SIGNATURE_FAILED": return { status: "draft" };
    case "SIGNED": return { status: "draft", reason: "signed, not yet issued" };
    case "ISSUED": case "DISPENSING_IN_PROGRESS": case "PARTIALLY_DISPENSED": return { status: "active" };
    case "FULLY_DISPENSED": return { status: "completed" };
    case "EXPIRED": return { status: "stopped", reason: "expired" };
    case "CANCELLED": return { status: "cancelled", reason: "cancelled" };
    case "REVOKED": return { status: "cancelled", reason: "revoked" };
    case "SUPERSEDED": return { status: "stopped", reason: "superseded" };
    case "REJECTED": return { status: "cancelled", reason: "rejected" };
    default: return { status: "unknown" };
  }
}

// ---- demographics, practitioner, organisation -----------------------------------------------------------------------------------------------------------
export function toPatient(rx: RxV2, o: MapOptions = {}): MapResult<Resource> {
  const warnings: Issue[] = [];
  const p = rx.patient;
  const identifier: unknown[] = [{ use: "usual", system: `${FHIR_BASE}/identifier/patient`, value: p.patientId }];
  if (o.includeLegalIds && o.audience === "prescriber") for (const l of p.legalIdentifiers ?? []) identifier.push(mapIdentifier(l, o.identifierSystems));
  else if (p.legalIdentifiers?.length) warnings.push(warn("LEGAL_IDS_WITHHELD", "Patient.identifier", "legal identifiers not exported (data minimisation)"));
  if (!p.dateOfBirth) warnings.push(warn("AGE_ONLY", "Patient.birthDate", "only an age is held, no birthDate emitted"));
  const contact: unknown[] = [];
  if (p.guardian) contact.push({ relationship: [text(p.guardian.relationship)], name: text(p.guardian.name), extension: [{ url: EXT.guardian, valueCode: "guardian" }] });
  if (p.representative) contact.push({ relationship: [text("representative")], name: text(p.representative.name), extension: [{ url: EXT.guardian, valueCode: "representative" }] });
  return { ok: true, warnings, resource: { resourceType: "Patient", id: ids.patient(rx), ...meta("Patient", o), identifier, name: [{ use: "official", text: p.name }], ...(p.dateOfBirth ? { birthDate: p.dateOfBirth.slice(0, 10) } : {}), ...(contact.length ? { contact } : {}) } };
}
export function toPractitioner(rx: RxV2, o: MapOptions = {}): Resource {
  const d = rx.prescriber;
  return {
    resourceType: "Practitioner", id: ids.practitioner(rx), ...meta("Practitioner", o),
    identifier: [mapIdentifier({ type: "licence", value: d.licenceNumber }, o.identifierSystems), ...(d.regulatoryIdentifiers ?? []).map((i) => mapIdentifier(i, o.identifierSystems, "secondary"))],
    name: [{ use: "official", text: d.name }],
  };
}
export function toPractitionerRole(rx: RxV2, o: MapOptions = {}): Resource {
  const d = rx.prescriber;
  return {
    resourceType: "PractitionerRole", id: ids.role(rx), ...meta("PractitionerRole", o), active: true,
    practitioner: ref("Practitioner", ids.practitioner(rx), d.name), organization: ref("Organization", ids.organization(rx), rx.facility.name),
    ...(d.prescribingAuthority ? { code: [text(d.prescribingAuthority)] } : {}), ...(d.specialty ? { specialty: [text(d.specialty)] } : {}),
  };
}
export function toOrganization(rx: RxV2, o: MapOptions = {}): Resource {
  const f = rx.facility;
  return {
    resourceType: "Organization", id: ids.organization(rx), ...meta("Organization", o), active: true,
    identifier: [{ use: "usual", system: `${FHIR_BASE}/identifier/facility`, value: f.facilityId }, ...(f.licence ? [mapIdentifier({ type: "facility-licence", value: f.licence }, o.identifierSystems)] : [])],
    name: f.name, ...(f.address ? { address: [{ text: f.address }] } : {}), ...(f.contact ? { telecom: [{ system: "other", value: f.contact }] } : {}),
  };
}
export interface EncounterInput { encounterId: string; patientId: string; practitionerId: string; organizationId: string; status: "planned" | "in-progress" | "finished" | "cancelled"; start?: string; end?: string; classCode?: "AMB" | "VR" | "HH" | "EMER" }
export function toEncounter(e: EncounterInput, o: MapOptions = {}): Resource {
  return {
    resourceType: "Encounter", id: fid(e.encounterId), ...meta("Encounter", o), status: e.status,
    class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: e.classCode ?? "AMB" },
    subject: ref("Patient", fid(e.patientId)), participant: [{ individual: ref("Practitioner", fid(e.practitionerId)) }], serviceProvider: ref("Organization", fid(e.organizationId)),
    ...(e.start || e.end ? { period: { ...(e.start ? { start: e.start } : {}), ...(e.end ? { end: e.end } : {}) } } : {}),
  };
}

// ---- medication, request ---------------------------------------------------------------------------------------------------------------------------------
function externalCodings(table: Record<string, Coding[]> | undefined, key: string | undefined, path: string, warnings: Issue[]): Coding[] {
  const r = lookup(table, key);
  for (const d of r.dropped) warnings.push(warn("TERMINOLOGY_ROW_DROPPED", path, `${d.coding.system}|${d.coding.code}: ${d.reason}`));
  return r.codings;
}
export function toMedication(rx: RxV2, l: RxV2Line, o: MapOptions = {}): MapResult<Resource> {
  const warnings: Issue[] = [];
  const key = l.medicationId;
  const coding: Coding[] = [...(key ? [{ system: CODE_SYSTEMS.KIORLY_DRUG, code: key, display: l.brandName ?? l.genericName }] : []), ...externalCodings(o.tables?.drugProduct, key, `lines[${l.lineNo - 1}].medicationId`, warnings)];
  if (!coding.some((c) => c.system !== CODE_SYSTEMS.KIORLY_DRUG)) warnings.push(warn("NO_EXTERNAL_CODING", `lines[${l.lineNo - 1}]`, "no ATC, SNOMED CT or other external code from the supplied tables; text and local code only"));
  const formCodes = [{ system: CODE_SYSTEMS.KIORLY_FORM, code: slug(l.dosageForm), display: l.dosageForm }, ...externalCodings(o.tables?.dosageForm, slug(l.dosageForm), `lines[${l.lineNo - 1}].dosageForm`, warnings)];
  const ingredient = l.ingredients.map((g) => {
    const q = g.strength && g.unit && Number.isFinite(Number(g.strength)) ? quantityOf(Number(g.strength), g.unit) : g.strength ? parseQuantity(g.strength) : undefined;
    return { itemCodeableConcept: text(g.name), isActive: true, ...(q ? { strength: { numerator: q, denominator: { value: 1, unit: l.dosageForm, ...(quantityOf(1, l.dosageForm).code ? { system: CODE_SYSTEMS.UCUM, code: quantityOf(1, l.dosageForm).code } : {}) } } } : {}) };
  });
  return {
    ok: true, warnings,
    resource: {
      resourceType: "Medication", id: ids.medication(rx, l), ...meta("Medication", o),
      code: { ...(coding.length ? { coding } : {}), text: [l.brandName, l.genericName, l.strength].filter(Boolean).join(" ") },
      form: { coding: formCodes, text: l.dosageForm }, ingredient,
      ...(l.controlledClass !== "NONE" ? { extension: [{ url: EXT.controlledClass, valueCode: l.controlledClass }] } : {}),
    },
  };
}
export interface AiDraft { lineNo: number; modelId: string; modelVersion?: string; draftedAt: string }
export interface LineStatusInput { status: RxStatus | string }
export function toMedicationRequest(rx: RxV2, l: RxV2Line, status: RxStatus | string, o: MapOptions = {}, ai?: AiDraft): MapResult<Resource> {
  const at = `lines[${l.lineNo - 1}]`;
  if (l.controlledClass === "CONTROLLED") return { ok: false, issues: [err("CONTROLLED_NOT_PERMITTED", `${at}.controlledClass`, "controlled substances are not exported as an e-Rx order (fail closed)")] };
  if (!["NONE", "RESTRICTED"].includes(l.controlledClass)) return { ok: false, issues: [err("UNKNOWN_CONTROLLED_CLASS", `${at}.controlledClass`, "unknown controlled class")] };
  const warnings: Issue[] = [];
  const st = medicationRequestStatus(status);
  if (st.status === "unknown") warnings.push(warn("UNKNOWN_STATUS", "status", `status "${String(status)}" is not a known rx state; mapped to "unknown"`));
  const qd = parseQuantity(l.dose);
  const dosage: Record<string, unknown> = {
    sequence: l.lineNo,
    text: [l.dose, l.route, l.frequency, l.duration].filter(Boolean).join(", "),
    ...(l.administrationInstructions ? { patientInstruction: l.administrationInstructions } : {}),
    timing: { code: { coding: [{ system: CODE_SYSTEMS.KIORLY_FREQ, code: slug(l.frequency) }], text: l.frequency }, ...(l.startDate || l.endDate ? { repeat: { boundsPeriod: { ...(l.startDate ? { start: l.startDate } : {}), ...(l.endDate ? { end: l.endDate } : {}) } } } : {}) },
    route: { coding: [{ system: CODE_SYSTEMS.KIORLY_ROUTE, code: slug(l.route), display: l.route }, ...externalCodings(o.tables?.route, slug(l.route), `${at}.route`, warnings)], text: l.route },
    ...(qd ? { doseAndRate: [{ doseQuantity: qd }] } : {}),
    ...(l.prn?.allowed ? { asNeededBoolean: true, ...(l.prn.instructions ? { additionalInstruction: [text(l.prn.instructions)] } : {}) } : { asNeededBoolean: false }),
    ...(l.maxFrequencyPer24h ? { maxDosePerPeriod: { numerator: { value: l.maxFrequencyPer24h, unit: "dose", system: CODE_SYSTEMS.UCUM, code: "{dose}" }, denominator: { value: 24, unit: "h", system: CODE_SYSTEMS.UCUM, code: "h" } } } : {}),
  };
  if (!qd) warnings.push(warn("DOSE_NOT_NUMERIC", `${at}.dose`, "dose kept as text only"));
  const allowedGeneric = l.substitution === "GENERIC_PERMITTED"; // DOCTOR_APPROVAL_REQUIRED and NOT_PERMITTED are both "not allowed" here
  const prescriberView = o.audience === "prescriber";
  const showIndication = l.indication && (prescriberView || l.indication.disclosure === "PHARMACIST");
  const reasonCode = showIndication ? [{ ...(l.indication!.code ? { coding: [...externalCodings(o.tables?.indication, l.indication!.code, `${at}.indication`, warnings)] } : {}), text: l.indication!.text }] : undefined;
  if (l.indication && !showIndication) warnings.push(warn("INDICATION_WITHHELD", `${at}.indication`, "indication not shared with this audience"));
  const extension: unknown[] = [countryExtension({ country: rx.country, jurisdiction: rx.jurisdiction, rxSchema: rx.schema, rxVersion: rx.version }), { url: EXT.rxSchema, valueCode: rx.schema }, ...(l.controlledClass !== "NONE" ? [{ url: EXT.controlledClass, valueCode: l.controlledClass }] : [])];
  if (ai && ai.lineNo === l.lineNo) extension.push({ url: EXT.aiDrafted, valueBoolean: true });
  if (l.indication) extension.push({ url: EXT.indicationDisclosure, valueCode: l.indication.disclosure });
  return {
    ok: true, warnings,
    resource: {
      resourceType: "MedicationRequest", id: ids.request(rx, l), ...meta("MedicationRequest", o), extension,
      identifier: [{ use: "official", system: SYS_RX, value: `${rx.rxId}/${l.lineNo}` }],
      status: st.status, ...(st.reason ? { statusReason: text(st.reason) } : {}), intent: "order",
      medicationReference: ref("Medication", ids.medication(rx, l)), subject: ref("Patient", ids.patient(rx), rx.patient.name),
      authoredOn: rx.issuedAt, requester: ref("Practitioner", ids.practitioner(rx), rx.prescriber.name), performerType: { text: "pharmacist" },
      groupIdentifier: { system: SYS_RX, value: rx.rxId },
      ...(rx.replacesRxId ? { priorPrescription: identifierRef(SYS_RX, rx.replacesRxId) } : {}),
      ...(reasonCode ? { reasonCode } : {}),
      dosageInstruction: [dosage],
      dispenseRequest: {
        validityPeriod: { start: rx.issuedAt, end: rx.validUntil }, numberOfRepeatsAllowed: l.refillsAuthorised, quantity: quantityOf(l.quantity, l.quantityUnit),
        ...(l.dispensingRestrictions ? { extension: [{ url: `${FHIR_BASE}/StructureDefinition/kiorly-dispensing-restrictions`, valueString: l.dispensingRestrictions }] } : {}),
      },
      substitution: { allowedBoolean: allowedGeneric, ...(!allowedGeneric ? { reason: text(l.substitution === "DOCTOR_APPROVAL_REQUIRED" ? "doctor approval required" : "not permitted") } : {}) },
      ...(rx.patient.allergies?.length ? { supportingInformation: rx.patient.allergies.map((a) => ref("AllergyIntolerance", allergyId(rx, a))) } : {}),
    },
  };
}
const allergyId = (rx: RxV2, a: string) => fid(`${rx.patient.patientId}-al-${slug(a)}`);

// ---- allergies, dispense, statement ----------------------------------------------------------------------------------------------------------------------
export function toAllergies(rx: RxV2, o: MapOptions = {}): Resource[] {
  return (rx.patient.allergies ?? []).map((a) => ({
    resourceType: "AllergyIntolerance", id: allergyId(rx, a), ...meta("AllergyIntolerance", o),
    clinicalStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical", code: "active" }] },
    code: { coding: [{ system: CODE_SYSTEMS.KIORLY_ALLERGY, code: slug(a) }, ...lookup(o.tables?.allergy, slug(a)).codings], text: a },
    patient: ref("Patient", ids.patient(rx)),
  }));
}
export interface DispenseInput {
  dispenseId: string; rx: RxV2; lineNo: number; status: "preparation" | "in-progress" | "cancelled" | "on-hold" | "completed" | "entered-in-error" | "stopped" | "declined";
  pharmacyId: string; pharmacistId: string; quantity: number; quantityUnit?: string; whenHandedOver?: string; daysSupply?: number;
  substitution?: { made: boolean; reason?: string }; entitlementRef?: string;
}
export function toMedicationDispense(d: DispenseInput, o: MapOptions = {}): MapResult<Resource> {
  const l = d.rx.lines.find((x) => x.lineNo === d.lineNo);
  if (!l) return { ok: false, issues: [err("LINE_NOT_FOUND", "lineNo", `rx has no line ${d.lineNo}`)] };
  if (!(d.quantity > 0)) return { ok: false, issues: [err("QUANTITY_MUST_BE_POSITIVE", "quantity", "dispensed quantity must be positive")] };
  const sub = d.substitution ?? { made: false };
  if (sub.made && l.substitution !== "GENERIC_PERMITTED") return { ok: false, issues: [err("SUBSTITUTION_NOT_PERMITTED", "substitution", `the prescription does not permit substitution (${l.substitution})`)] };
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "MedicationDispense", id: fid(d.dispenseId), ...meta("MedicationDispense", o), status: d.status,
      medicationReference: ref("Medication", ids.medication(d.rx, l)), subject: ref("Patient", ids.patient(d.rx)),
      performer: [{ actor: ref("Practitioner", fid(d.pharmacistId)) }, { actor: ref("Organization", fid(d.pharmacyId)) }],
      authorizingPrescription: [ref("MedicationRequest", ids.request(d.rx, l))],
      quantity: quantityOf(d.quantity, d.quantityUnit ?? l.quantityUnit), ...(d.daysSupply ? { daysSupply: { value: d.daysSupply, unit: "d", system: CODE_SYSTEMS.UCUM, code: "d" } } : {}),
      ...(d.whenHandedOver ? { whenHandedOver: d.whenHandedOver } : {}),
      substitution: { wasSubstituted: sub.made, ...(sub.reason ? { reason: [text(sub.reason)] } : {}) },
      ...(d.entitlementRef ? { identifier: [{ system: `${FHIR_BASE}/identifier/dispensing-entitlement`, value: d.entitlementRef }] } : {}),
    },
  };
}
export interface StatementInput { id: string; rx: RxV2; lineNo: number; status: "active" | "completed" | "entered-in-error" | "intended" | "stopped" | "on-hold" | "unknown" | "not-taken"; dateAsserted: string; sourcePractitionerId?: string; effectiveStart?: string; effectiveEnd?: string }
export function toMedicationStatement(s: StatementInput, o: MapOptions = {}): MapResult<Resource> {
  const l = s.rx.lines.find((x) => x.lineNo === s.lineNo);
  if (!l) return { ok: false, issues: [err("LINE_NOT_FOUND", "lineNo", `rx has no line ${s.lineNo}`)] };
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "MedicationStatement", id: fid(s.id), ...meta("MedicationStatement", o), status: s.status, medicationReference: ref("Medication", ids.medication(s.rx, l)),
      subject: ref("Patient", ids.patient(s.rx)), dateAsserted: s.dateAsserted, basedOn: [ref("MedicationRequest", ids.request(s.rx, l))],
      ...(s.sourcePractitionerId ? { informationSource: ref("Practitioner", fid(s.sourcePractitionerId)) } : {}),
      ...(s.effectiveStart ? { effectivePeriod: { start: s.effectiveStart, ...(s.effectiveEnd ? { end: s.effectiveEnd } : {}) } } : {}),
      dosage: [{ sequence: l.lineNo, text: [l.dose, l.route, l.frequency].join(", ") }],
    },
  };
}

// ---- safety, document, provenance, audit, consent, task, communication -----------------------------------------------------------------------------------
export interface DetectedIssueInput {
  id: string; patientId: string; identifiedAt: string; authorPractitionerId?: string; implicatedRequestIds: string[]; detail?: string;
  /** "ALERT" has a severity. "UNKNOWN" means the check could not be completed: it is exported as preliminary with no severity and never reads as "no issue". */
  result: "ALERT" | "UNKNOWN"; severity?: "HIGH" | "MODERATE" | "LOW"; category: string; code?: Coding;
  override?: { practitionerId: string; at: string; reason: string; evidenceRef?: string };
}
export function toDetectedIssue(d: DetectedIssueInput, o: MapOptions = {}): MapResult<Resource> {
  if (d.result === "ALERT" && !d.severity) return { ok: false, issues: [err("SEVERITY_REQUIRED", "severity", "an alert needs a severity")] };
  if (d.override && !d.override.reason.trim()) return { ok: false, issues: [err("OVERRIDE_REASON_REQUIRED", "override.reason", "an override needs a reason")] };
  const unknown = d.result === "UNKNOWN";
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "DetectedIssue", id: fid(d.id), ...meta("DetectedIssue", o), status: unknown ? "preliminary" : "final",
      code: { coding: [{ system: `${FHIR_BASE}/CodeSystem/safety-category`, code: slug(d.category) }, ...(d.code && !lookupBad(d.code) ? [d.code] : [])], text: unknown ? `${d.category}: check could not be completed` : d.category },
      ...(!unknown ? { severity: d.severity!.toLowerCase() } : {}), patient: ref("Patient", fid(d.patientId)), identifiedDateTime: d.identifiedAt,
      ...(d.authorPractitionerId ? { author: ref("Practitioner", fid(d.authorPractitionerId)) } : {}),
      implicated: d.implicatedRequestIds.map((i) => ref("MedicationRequest", fid(i))), ...(d.detail ? { detail: d.detail } : {}),
      ...(d.override ? { mitigation: [{ action: { coding: [{ system: `${FHIR_BASE}/CodeSystem/safety-action`, code: "overridden-by-prescriber" }], text: d.override.reason }, date: d.override.at, author: ref("Practitioner", fid(d.override.practitionerId)), ...(d.override.evidenceRef ? { extension: [{ url: EXT.overrideEvidence, valueString: d.override.evidenceRef }] } : {}) }] } : {}),
    },
  };
}
const lookupBad = (c: Coding) => lookup({ x: [c] }, "x").codings.length === 0;

export interface DocumentInput { id: string; rx: RxV2; documentSha256: string; contentSha256?: string; contentType: string; url?: string; createdAt: string; title?: string; signed: boolean }
export function toDocumentReference(d: DocumentInput, o: MapOptions = {}): MapResult<Resource> {
  if (!/^[0-9a-f]{64}$/.test(d.documentSha256)) return { ok: false, issues: [err("BAD_DIGEST", "documentSha256", "must be 64 lower-case hex characters")] };
  // Attachment.hash in R4 is a SHA-1 base64Binary, so the SHA-256 that the signature binds travels as an identifier and an extension, never in Attachment.hash.
  return {
    ok: true, warnings: d.url ? [] : [warn("NO_URL", "content[0].attachment.url", "no retrieval URL; consumers must fetch by identifier")],
    resource: {
      resourceType: "DocumentReference", id: fid(d.id), ...meta("DocumentReference", o), status: "current", docStatus: d.signed ? "final" : "preliminary",
      identifier: [{ system: `${FHIR_BASE}/identifier/document-sha256`, value: d.documentSha256 }],
      type: { coding: [{ system: `${FHIR_BASE}/CodeSystem/document-type`, code: "erx-prescription" }], text: "e-Prescription document" },
      subject: ref("Patient", ids.patient(d.rx)), date: d.createdAt, author: [ref("Practitioner", ids.practitioner(d.rx))],
      extension: [{ url: EXT.documentSha256, valueString: d.documentSha256 }, ...(d.contentSha256 ? [{ url: EXT.contentSha256, valueString: d.contentSha256 }] : [])],
      context: { related: d.rx.lines.map((l) => ref("MedicationRequest", ids.request(d.rx, l))) },
      content: [{ attachment: { contentType: d.contentType, ...(d.url ? { url: d.url } : {}), title: d.title ?? `Prescription ${d.rx.reference}`, creation: d.createdAt } }],
    },
  };
}

export type AgentKind = "HUMAN" | "AI" | "SYSTEM";
export interface ProvenanceAgentInput { kind: AgentKind; id: string; role: "enterer" | "performer" | "author" | "verifier" | "attester" | "informant"; onBehalfOfOrganizationId?: string; modelVersion?: string }
export interface ProvenanceInput { id: string; targets: Ref[]; recorded: string; agents: ProvenanceAgentInput[]; activity?: "CREATE" | "UPDATE" | "DELETE"; signatureWhoPractitionerId?: string }
/** Roles that carry clinical responsibility. An AI agent can never hold one (AI never signs, prescribes, substitutes or dispenses). */
export const HUMAN_ONLY_ROLES: readonly string[] = ["author", "verifier", "attester", "performer"];
export function toProvenance(p: ProvenanceInput, o: MapOptions = {}): MapResult<Resource> {
  const issues: Issue[] = [];
  if (!p.targets.length) issues.push(err("TARGET_REQUIRED", "target", "provenance needs a target"));
  if (!p.agents.length) issues.push(err("AGENT_REQUIRED", "agent", "provenance needs an agent"));
  p.agents.forEach((a, i) => { if (a.kind === "AI" && HUMAN_ONLY_ROLES.includes(a.role)) issues.push(err("AI_ROLE_NOT_PERMITTED", `agent[${i}].type`, `an AI agent cannot be ${a.role}`)); });
  if (issues.length) return { ok: false, issues };
  const who = (a: ProvenanceAgentInput): Record<string, unknown> => a.kind === "HUMAN" ? ref("Practitioner", fid(a.id)) : { type: "Device", identifier: { system: `${FHIR_BASE}/identifier/${a.kind === "AI" ? "ai-model" : "system"}`, value: a.id } };
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "Provenance", id: fid(p.id), ...meta("Provenance", o), target: p.targets, recorded: p.recorded,
      activity: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-DataOperation", code: p.activity ?? "CREATE" }] },
      agent: p.agents.map((a) => ({
        type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/provenance-participant-type", code: a.role }] },
        ...(a.kind === "AI" ? { role: [{ coding: [{ system: `${FHIR_BASE}/CodeSystem/agent-role`, code: "ai-drafter", display: a.modelVersion ? `AI draft assistant ${a.modelVersion}` : "AI draft assistant" }] }], extension: [{ url: EXT.aiDrafted, valueBoolean: true }] } : {}),
        who: who(a), ...(a.onBehalfOfOrganizationId ? { onBehalfOf: ref("Organization", fid(a.onBehalfOfOrganizationId)) } : {}),
      })),
    },
  };
}
/** Provenance for one AI-drafted line: the AI is only the enterer of the draft, and a named human must author (review and accept) it. No human, no provenance (fail closed). */
export function provenanceForAiDraftedLine(rx: RxV2, l: RxV2Line, ai: AiDraft, human: { practitionerId: string; reviewedAt: string }, o: MapOptions = {}): MapResult<Resource> {
  if (!human.practitionerId) return { ok: false, issues: [err("HUMAN_AUTHOR_REQUIRED", "agent", "an AI-drafted line needs a human author")] };
  return toProvenance({
    id: `${rx.rxId}-l${l.lineNo}-prov`, targets: [ref("MedicationRequest", ids.request(rx, l))], recorded: human.reviewedAt,
    agents: [{ kind: "AI", id: ai.modelId, role: "enterer", modelVersion: ai.modelVersion }, { kind: "HUMAN", id: human.practitionerId, role: "author", onBehalfOfOrganizationId: rx.facility.facilityId }],
  }, o);
}

export interface AuditEventInput { id: string; code: string; action: "C" | "R" | "U" | "D" | "E"; recorded: string; outcome: "success" | "minor-failure" | "serious-failure" | "major-failure"; agents: { kind: AgentKind; id: string; requestor: boolean }[]; sourceSite: string; entities?: Ref[]; purpose?: string }
export function toAuditEvent(a: AuditEventInput, o: MapOptions = {}): MapResult<Resource> {
  if (!a.agents.length) return { ok: false, issues: [err("AGENT_REQUIRED", "agent", "audit event needs an agent")] };
  const outcome = { success: "0", "minor-failure": "4", "serious-failure": "8", "major-failure": "12" }[a.outcome];
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "AuditEvent", id: fid(a.id), ...meta("AuditEvent", o), type: { system: `${FHIR_BASE}/CodeSystem/erx-audit-event`, code: a.code }, action: a.action, recorded: a.recorded, outcome,
      agent: a.agents.map((g) => ({ requestor: g.requestor, who: g.kind === "HUMAN" ? ref("Practitioner", fid(g.id)) : { type: "Device", identifier: { system: `${FHIR_BASE}/identifier/${g.kind === "AI" ? "ai-model" : "system"}`, value: g.id } } })),
      source: { observer: { type: "Device", identifier: { system: `${FHIR_BASE}/identifier/system`, value: a.sourceSite } } },
      ...(a.entities?.length ? { entity: a.entities.map((w) => ({ what: w })) } : {}),
      ...(a.purpose ? { purposeOfEvent: [text(a.purpose)] } : {}),
    },
  };
}
export interface ConsentInput { id: string; patientId: string; status: "draft" | "proposed" | "active" | "rejected" | "inactive" | "entered-in-error"; dateTime: string; granteeOrganizationId?: string; purpose: string; permit: boolean; periodStart?: string; periodEnd?: string; categoryCode?: string; classes?: string[] }
export function toConsent(c: ConsentInput, o: MapOptions = {}): MapResult<Resource> {
  if (c.periodStart && c.periodEnd && Date.parse(c.periodEnd) < Date.parse(c.periodStart)) return { ok: false, issues: [err("PERIOD_REVERSED", "provision.period", "end before start")] };
  return {
    ok: true, warnings: [],
    resource: {
      resourceType: "Consent", id: fid(c.id), ...meta("Consent", o), status: c.status,
      scope: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/consentscope", code: "patient-privacy" }] },
      category: [{ coding: [{ system: `${FHIR_BASE}/CodeSystem/consent-category`, code: c.categoryCode ?? "erx-sharing" }] }], patient: ref("Patient", fid(c.patientId)), dateTime: c.dateTime,
      ...(c.granteeOrganizationId ? { organization: [ref("Organization", fid(c.granteeOrganizationId))] } : {}),
      policyRule: { text: "Kiorly consent policy; not a statement of legal sufficiency in any jurisdiction" },
      provision: { type: c.permit ? "permit" : "deny", ...(c.periodStart || c.periodEnd ? { period: { ...(c.periodStart ? { start: c.periodStart } : {}), ...(c.periodEnd ? { end: c.periodEnd } : {}) } } : {}), purpose: [{ system: `${FHIR_BASE}/CodeSystem/consent-purpose`, code: slug(c.purpose) }], ...(c.classes?.length ? { class: c.classes.map((x) => ({ system: `${FHIR_BASE}/CodeSystem/data-class`, code: slug(x) })) } : {}) },
    },
  };
}
export interface TaskInput { id: string; status: "draft" | "requested" | "received" | "accepted" | "rejected" | "ready" | "cancelled" | "in-progress" | "on-hold" | "failed" | "completed" | "entered-in-error"; intent: "proposal" | "plan" | "order"; code: string; focus: Ref; forPatientId?: string; authoredOn: string; requesterId?: string; ownerOrganizationId?: string; statusReason?: string }
export function toTask(t: TaskInput, o: MapOptions = {}): Resource {
  return {
    resourceType: "Task", id: fid(t.id), ...meta("Task", o), status: t.status, intent: t.intent, code: { coding: [{ system: `${FHIR_BASE}/CodeSystem/erx-task`, code: slug(t.code) }], text: t.code }, focus: t.focus, authoredOn: t.authoredOn,
    ...(t.forPatientId ? { for: ref("Patient", fid(t.forPatientId)) } : {}), ...(t.requesterId ? { requester: ref("Practitioner", fid(t.requesterId)) } : {}),
    ...(t.ownerOrganizationId ? { owner: ref("Organization", fid(t.ownerOrganizationId)) } : {}), ...(t.statusReason ? { statusReason: text(t.statusReason) } : {}),
  };
}
export interface CommunicationInput { id: string; status: "preparation" | "in-progress" | "completed" | "not-done" | "entered-in-error" | "stopped" | "on-hold"; patientId: string; senderOrganizationId: string; recipientRef: Ref; sent?: string; text: string; category?: string; aboutRef?: Ref }
export function toCommunication(c: CommunicationInput, o: MapOptions = {}): Resource {
  return {
    resourceType: "Communication", id: fid(c.id), ...meta("Communication", o), status: c.status, category: [{ coding: [{ system: `${FHIR_BASE}/CodeSystem/communication-category`, code: slug(c.category ?? "notification") }] }],
    subject: ref("Patient", fid(c.patientId)), recipient: [c.recipientRef], sender: ref("Organization", fid(c.senderOrganizationId)), ...(c.sent ? { sent: c.sent } : {}), ...(c.aboutRef ? { about: [c.aboutRef] } : {}), payload: [{ contentString: c.text }],
  };
}
export { PROFILES };
