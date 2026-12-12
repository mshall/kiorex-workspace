// WP8: terminology mapping tables for e-Rx FHIR. Codes are stored as OPAQUE (system URI + code). This module ships NO licensed content: no SNOMED CT concept list,
// no ATC index, no ICD tables. It validates the SHAPE of a code, and maps only what a caller-supplied table (loaded from a licensed source by the deployer) contains.
// Nothing here claims coverage of any national drug list or market (NOT claimed for Egypt or anywhere else). Licensing status is flagged and tracked as X-16 in the dependency register.
import { FHIR_BASE } from "./fhir-erx-types.ts";

export const CODE_SYSTEMS = {
  ATC: "http://www.whocc.no/atc",
  UCUM: "http://unitsofmeasure.org",
  ICD10: "http://hl7.org/fhir/sid/icd-10",
  ICD11: "http://id.who.int/icd/release/11/mms",
  SNOMED: "http://snomed.info/sct",
  KIORLY_DRUG: `${FHIR_BASE}/CodeSystem/drug-product`,
  KIORLY_FORM: `${FHIR_BASE}/CodeSystem/dosage-form`,
  KIORLY_ROUTE: `${FHIR_BASE}/CodeSystem/route`,
  KIORLY_FREQ: `${FHIR_BASE}/CodeSystem/frequency`,
  KIORLY_ALLERGY: `${FHIR_BASE}/CodeSystem/allergy`,
} as const;

export type Licensing = "OPEN" | "LICENSED_NEEDS_AGREEMENT" | "KIORLY_LOCAL";
/** Machine-readable licensing flags; mirrored by dependency register item X-16. A system flagged LICENSED_NEEDS_AGREEMENT may be carried as opaque codes but no table of its content may be committed. */
export const SYSTEM_LICENSING: Record<string, { licensing: Licensing; note: string }> = {
  [CODE_SYSTEMS.ATC]: { licensing: "LICENSED_NEEDS_AGREEMENT", note: "WHO Collaborating Centre; use of the index is subject to its terms (X-16)" },
  [CODE_SYSTEMS.SNOMED]: { licensing: "LICENSED_NEEDS_AGREEMENT", note: "SNOMED International affiliate licence per country (X-16)" },
  [CODE_SYSTEMS.ICD10]: { licensing: "LICENSED_NEEDS_AGREEMENT", note: "WHO terms apply to content; codes are carried as opaque values (X-16)" },
  [CODE_SYSTEMS.ICD11]: { licensing: "LICENSED_NEEDS_AGREEMENT", note: "WHO terms (X-16)" },
  [CODE_SYSTEMS.UCUM]: { licensing: "OPEN", note: "UCUM is free to use" },
  [CODE_SYSTEMS.KIORLY_DRUG]: { licensing: "KIORLY_LOCAL", note: "Kiorly-local catalogue ids" },
  [CODE_SYSTEMS.KIORLY_FORM]: { licensing: "KIORLY_LOCAL", note: "Kiorly-local" },
  [CODE_SYSTEMS.KIORLY_ROUTE]: { licensing: "KIORLY_LOCAL", note: "Kiorly-local" },
  [CODE_SYSTEMS.KIORLY_FREQ]: { licensing: "KIORLY_LOCAL", note: "Kiorly-local" },
  [CODE_SYSTEMS.KIORLY_ALLERGY]: { licensing: "KIORLY_LOCAL", note: "Kiorly-local" },
};
export const licensedSystems = (): string[] => Object.entries(SYSTEM_LICENSING).filter(([, v]) => v.licensing === "LICENSED_NEEDS_AGREEMENT").map(([k]) => k);

export interface Coding { system: string; code: string; display?: string; version?: string }
/** Shape checks only. A passing code is well-formed, NOT known to exist. */
export const SHAPE = {
  atc: /^[A-Z](\d{2}([A-Z]([A-Z]\d{0,2})?)?)?$/, // level 1 to 5 prefixes, e.g. N, N02, N02B, N02BE, N02BE01
  icd10: /^[A-TV-Z]\d{2}(\.\d{1,4})?$/,
  snomed: /^[1-9]\d{5,17}$/,
  ucum: /^[A-Za-z0-9%\[\]{}/.*^\-+_()'"]+$/,
} as const;
export function codingShapeIssue(c: Coding): string | null {
  if (!c.system || !c.code) return "system and code are both required";
  if (c.system === CODE_SYSTEMS.ATC && !SHAPE.atc.test(c.code)) return "not an ATC-shaped code";
  if (c.system === CODE_SYSTEMS.ICD10 && !SHAPE.icd10.test(c.code)) return "not an ICD-10-shaped code";
  if (c.system === CODE_SYSTEMS.SNOMED && !SHAPE.snomed.test(c.code)) return "not a SNOMED CT identifier shape";
  if (c.system === CODE_SYSTEMS.UCUM && !SHAPE.ucum.test(c.code)) return "not a UCUM-shaped code";
  return null;
}

/** UCUM codes for the quantity units the e-Rx canonical form uses. Unit words that are counts use UCUM annotations (curly braces), which UCUM defines as dimensionless. */
const UCUM_UNITS: Record<string, string> = {
  mg: "mg", g: "g", gram: "g", mcg: "ug", "µg": "ug", ug: "ug", kg: "kg", ml: "mL", l: "L", iu: "[IU]", "%": "%", meq: "meq",
  tablet: "{tablet}", tablets: "{tablet}", tab: "{tablet}", capsule: "{capsule}", capsules: "{capsule}", cap: "{capsule}", ampoule: "{ampoule}", ampoules: "{ampoule}",
  vial: "{vial}", vials: "{vial}", sachet: "{sachet}", sachets: "{sachet}", patch: "{patch}", patches: "{patch}", drop: "[drp]", drops: "[drp]", puff: "{puff}", puffs: "{puff}",
  bottle: "{bottle}", bottles: "{bottle}", box: "{box}", boxes: "{box}", tube: "{tube}", tubes: "{tube}", suppository: "{suppository}", suppositories: "{suppository}",
};
export const ucumFor = (unit: string): string | undefined => UCUM_UNITS[unit.trim().toLowerCase()];
export function quantityOf(value: number, unit: string): { value: number; unit: string; system?: string; code?: string } {
  const u = ucumFor(unit);
  return u ? { value, unit, system: CODE_SYSTEMS.UCUM, code: u } : { value, unit };
}
/** "500 mg" / "2.5ml" -> numeric quantity; undefined when the text is not a plain number plus unit (kept as text by the caller). */
export function parseQuantity(text: string): { value: number; unit: string; system?: string; code?: string } | undefined {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([A-Za-zµ%]+)\s*$/.exec(text);
  if (!m) return undefined;
  const v = Number(m[1]);
  return Number.isFinite(v) ? quantityOf(v, m[2]!) : undefined;
}

/** Caller-supplied mapping table: local key -> external codings. The deployer loads this from a licensed source; Kiorly commits no licensed rows. */
export type TerminologyTable = Record<string, Coding[]>;
export interface TerminologyTables { drugProduct?: TerminologyTable; dosageForm?: TerminologyTable; route?: TerminologyTable; indication?: TerminologyTable; allergy?: TerminologyTable }
export const EMPTY_TABLES: TerminologyTables = {};
/** Returns shape-valid external codings for a local key; malformed rows are dropped (and reported) rather than emitted. */
export function lookup(table: TerminologyTable | undefined, key: string | undefined): { codings: Coding[]; dropped: { coding: Coding; reason: string }[] } {
  const out = { codings: [] as Coding[], dropped: [] as { coding: Coding; reason: string }[] };
  if (!table || !key) return out;
  for (const c of table[key] ?? []) { const r = codingShapeIssue(c); if (r) out.dropped.push({ coding: c, reason: r }); else out.codings.push(c); }
  return out;
}
/** What fraction of lines carry at least one external coding. A measure for the deployer's own table, never a claim about a market. */
export function codedShare(rows: readonly { externalCodings: number }[]): { total: number; coded: number; share: number; marketCoverageClaimed: false } {
  const coded = rows.filter((r) => r.externalCodings > 0).length;
  return { total: rows.length, coded, share: rows.length ? coded / rows.length : 0, marketCoverageClaimed: false };
}
