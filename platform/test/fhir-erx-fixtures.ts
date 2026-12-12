// Synthetic fixtures only: invented names, ids and licence numbers. No real patient, doctor or facility.
import type { RxV2 } from "../engines/fhir-erx-types.ts";
export const RX: RxV2 = {
  schema: "rx.v2", rxId: "rx-0001", reference: "RX-0001-SYN", version: 1, previousRxId: null, replacesRxId: null, country: "eg", jurisdiction: "SYN-REGION", type: "STANDARD",
  issuedAt: "2026-12-12T09:00:00.000Z", validUntil: "2026-12-26T09:00:00.000Z",
  patient: { patientId: "pat-100", name: "Test Patient One", dateOfBirth: "1990-04-01", legalIdentifiers: [{ type: "national-id", value: "SYNTHETIC-000" }], allergies: ["Penicillin"], guardian: { name: "Test Guardian", relationship: "parent" } },
  prescriber: { doctorId: "doc-7", name: "Dr Test Doctor", licenceNumber: "SYN-LIC-77", specialty: "General practice", prescribingAuthority: "general", regulatoryIdentifiers: [{ type: "syndicate", value: "SYN-SYND-1" }] },
  facility: { facilityId: "fac-3", name: "Synthetic Clinic", licence: "SYN-FAC-3", address: "1 Test Street", contact: "+000000000" },
  lines: [
    { lineNo: 1, medicationId: "drug-amox-500", brandName: "Testmox", genericName: "amoxicillin", ingredients: [{ name: "amoxicillin", strength: "500", unit: "mg" }], strength: "500 mg", dosageForm: "capsule", dose: "1 capsule", route: "oral", frequency: "every 8 hours", duration: "7 days", quantity: 21, quantityUnit: "capsule", refillsAuthorised: 0, substitution: "GENERIC_PERMITTED", controlledClass: "NONE", indication: { text: "sinusitis", code: "J01", disclosure: "PHARMACIST" } },
    { lineNo: 2, medicationId: "drug-para-500", genericName: "paracetamol", ingredients: [{ name: "paracetamol", strength: "500 mg" }], strength: "500 mg", dosageForm: "tablet", dose: "2 tablet", route: "oral", frequency: "every 6 hours", quantity: 20, quantityUnit: "tablet", prn: { allowed: true, instructions: "for fever or pain" }, maxFrequencyPer24h: 4, refillsAuthorised: 1, substitution: "DOCTOR_APPROVAL_REQUIRED", controlledClass: "NONE", indication: { text: "pain", disclosure: "NONE" } },
  ],
};
// A table a deployer would load from a licensed source. These rows are SHAPE-valid placeholders for tests, NOT real catalogue content.
export const TABLES = { drugProduct: { "drug-amox-500": [{ system: "http://www.whocc.no/atc", code: "J01CA04" }, { system: "http://snomed.info/sct", code: "1234567" }, { system: "http://www.whocc.no/atc", code: "bad code" }] } };
