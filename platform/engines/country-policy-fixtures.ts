// WP7: country policy fixtures. EVERY value here is UNVERIFIED: engineering placeholders chosen to be restrictive, not legal facts and not a claim about what any
// authority requires. A fixture is a DRAFT: it takes maker-checker approval to be used in a test environment and legal validation (counsel) to be used in production.
import type { EvidenceLabel, PolicyVersion, RegulatoryConfig } from "./country-policy.ts";
import { REGULATORY_KEYS } from "./country-policy.ts";

const allUnverified = (): Record<keyof RegulatoryConfig, EvidenceLabel> => Object.fromEntries(REGULATORY_KEYS.map((k) => [k, "UNVERIFIED" as const])) as Record<keyof RegulatoryConfig, EvidenceLabel>;
/** Restrictive baseline: anything that would open a regulated capability starts closed. */
const restrictive = (region: string): RegulatoryConfig => ({
  issuance: { allowed: true }, doctorLicence: { required: true }, pharmacistLicence: { required: true },
  signature: { requiredTypes: [] }, facilitySeal: { required: true }, documentFields: ["patientId", "prescriberId", "facilityId", "issuedAt", "medication", "dose", "quantity"],
  validityDays: 14, refills: { allowed: false, max: 0 }, substitution: { allowed: false, requiresPrescriberConsent: true },
  controlled: { classes: {}, controlledDefault: "BLOCK" }, telemedicine: { allowed: false }, crossBorderPrescription: { allowed: false },
  pharmacyFulfilment: { allowed: false }, payment: { eligible: false }, delivery: { allowed: false }, consent: { requiredForPharmacySharing: true },
  residency: { region, crossBorderTransferAllowed: false }, retentionYears: 0, nationalSubmission: { required: false }, nationalAck: { required: false }, offlineFallback: { allowed: true },
});
const skeleton = (country: string, region: string, note: string): PolicyVersion => ({ country, version: 1, state: "DRAFT", effectiveFrom: "2026-12-12T00:00:00Z", regulatory: restrictive(region), commercial: {}, evidence: allUnverified(), legalValidation: "PENDING", makerId: "fixture", note });

/** Egypt: UNVERIFIED engineering placeholder values (14-day validity is the existing clinic default, not a legal finding; retention 0 means "not determined"). */
export const egyptPolicyFixture = (): PolicyVersion => skeleton("EG", "EG", "UNVERIFIED Egypt fixture: no value is a verified legal requirement");
export const ksaPolicySkeleton = (): PolicyVersion => skeleton("SA", "SA", "UNVERIFIED skeleton: KSA not researched");
export const uaePolicySkeleton = (): PolicyVersion => skeleton("AE", "AE", "UNVERIFIED skeleton: UAE not researched");
export const allFixtures = (): PolicyVersion[] => [egyptPolicyFixture(), ksaPolicySkeleton(), uaePolicySkeleton()];
