// WP8: Kiorly extensions and profiles for e-Rx FHIR, versioned, plus external identifier mapping. Pure.
// Extensions carry only what base R4 cannot (country context, rx.v2 schema/version, controlled class, AI-drafted marker, document digest). Profile URLs are
// canonical URLs with a version; they are Kiorly-published names, NOT registered with any national authority, and no profile here claims national conformance.
import { EXTENSION_PROFILE_VERSION, FHIR_BASE, type Ref } from "./fhir-erx-types.ts";

export const EXT = {
  country: `${FHIR_BASE}/StructureDefinition/kiorly-country-context`,
  rxSchema: `${FHIR_BASE}/StructureDefinition/kiorly-rx-schema`,
  controlledClass: `${FHIR_BASE}/StructureDefinition/kiorly-controlled-class`,
  aiDrafted: `${FHIR_BASE}/StructureDefinition/kiorly-ai-drafted`,
  documentSha256: `${FHIR_BASE}/StructureDefinition/kiorly-document-sha256`,
  contentSha256: `${FHIR_BASE}/StructureDefinition/kiorly-content-sha256`,
  indicationDisclosure: `${FHIR_BASE}/StructureDefinition/kiorly-indication-disclosure`,
  guardian: `${FHIR_BASE}/StructureDefinition/kiorly-guardian`,
  overrideEvidence: `${FHIR_BASE}/StructureDefinition/kiorly-override-evidence`,
} as const;
export const knownExtensionUrls = (): string[] => Object.values(EXT);

const profile = (name: string) => `${FHIR_BASE}/StructureDefinition/${name}|${EXTENSION_PROFILE_VERSION}`;
/** Versioned Kiorly profile canonicals, keyed by resource type. Adding a field is a minor bump; renaming or removing one is a major bump with a new URL. */
export const PROFILES = {
  MedicationRequest: profile("kiorly-erx-medicationrequest"),
  MedicationDispense: profile("kiorly-erx-medicationdispense"),
  Medication: profile("kiorly-erx-medication"),
  DetectedIssue: profile("kiorly-erx-detectedissue"),
  Provenance: profile("kiorly-erx-provenance"),
  Consent: profile("kiorly-erx-consent"),
  DocumentReference: profile("kiorly-erx-documentreference"),
} as const;
export const profileFor = (type: string): string[] | undefined => (PROFILES as Record<string, string>)[type] ? [(PROFILES as Record<string, string>)[type]!] : undefined;

export interface CountryContext { country: string; jurisdiction?: string; rxSchema: "rx.v2"; rxVersion: number }
/** Country extension, version-stamped. `country` is an ISO 3166-1 alpha-2 code; nothing about a country's own rules is implied by carrying it. */
export function countryExtension(c: CountryContext): Record<string, unknown> {
  return {
    url: EXT.country,
    extension: [
      { url: "version", valueString: EXTENSION_PROFILE_VERSION },
      { url: "country", valueCode: c.country.toUpperCase() },
      ...(c.jurisdiction ? [{ url: "jurisdiction", valueString: c.jurisdiction }] : []),
      { url: "rxSchema", valueCode: c.rxSchema },
      { url: "rxVersion", valueInteger: c.rxVersion },
    ],
  };
}
export function readCountryExtension(resource: object): { version: string; country: string; jurisdiction?: string } | undefined {
  const top = (Array.isArray((resource as { extension?: unknown }).extension) ? (resource as { extension: unknown[] }).extension : []).find((e) => (e as { url?: string })?.url === EXT.country) as { extension?: { url: string; valueString?: string; valueCode?: string }[] } | undefined;
  if (!top?.extension) return undefined;
  const g = (u: string) => top.extension!.find((e) => e.url === u);
  const version = g("version")?.valueString, country = g("country")?.valueCode;
  return version && country ? { version, country, ...(g("jurisdiction")?.valueString ? { jurisdiction: g("jurisdiction")!.valueString } : {}) } : undefined;
}
/** Versions of the country extension this build reads. A newer major version is refused (fail closed), an older minor is accepted. */
export const SUPPORTED_EXTENSION_MAJOR = 1;
export const extensionVersionSupported = (v: string): boolean => /^\d+\.\d+\.\d+$/.test(v) && Number(v.split(".")[0]) === SUPPORTED_EXTENSION_MAJOR;

// ---- external identifiers --------------------------------------------------------------------------------------------------------------------------------
/** Registry mapping an external identifier TYPE (as carried in rx.v2, e.g. "licence", "mrn") to a system URI. Deployers add their own; Kiorly invents no government identifier system. */
export type IdentifierSystems = Record<string, string>;
export const slug = (s: string): string => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
export interface IdentifierInput { type: string; value: string }
/** Maps one external identifier. With no registered system the identifier goes under the Kiorly namespace (`/identifier/<type>`), which is local, not an authority's system. */
export function mapIdentifier(i: IdentifierInput, systems: IdentifierSystems = {}, use: "official" | "usual" | "secondary" = "official"): { use: string; type: { text: string }; system: string; value: string } {
  return { use, type: { text: i.type }, system: systems[i.type] ?? systems[slug(i.type)] ?? `${FHIR_BASE}/identifier/${slug(i.type)}`, value: i.value };
}
export const identifierRef = (system: string, value: string): { identifier: { system: string; value: string } } => ({ identifier: { system, value } });
export const refTo = (r: Ref): Ref => r;
