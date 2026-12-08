// Canonical surgical procedure catalogue shapes + publication gates.
// Clinical descriptions require qualified review; higher-complexity procedures are not auto-enabled.
// Market packs / country packs control availability — never hard-code Egypt as the only market.

export class SurgicalCatalogueError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalCatalogueError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalCatalogueError(code, message);
};

export type ProcedureSpecialty =
  | "DENTAL_ORAL"
  | "HAIR_RESTORATION"
  | "PLASTIC_RECONSTRUCTIVE"
  | "OPHTHALMOLOGY"
  | "ORTHOPEDICS"
  | "BARIATRIC"
  | "GENERAL_SURGERY"
  | "ENT"
  | "UROLOGY"
  | "GYNECOLOGY"
  | "FERTILITY"
  | "OTHER_APPROVED";

export type PublicationStatus = "DRAFT" | "CLINICAL_REVIEW" | "APPROVED" | "PUBLISHED" | "SUSPENDED" | "ARCHIVED";
export type ComplexityTier = "LOW" | "MODERATE" | "HIGH" | "RESTRICTED";

export interface LocalizedText {
  en: string;
  ar: string;
}

export interface ProcedureRecord {
  procedureId: string;
  specialty: ProcedureSpecialty;
  name: LocalizedText;
  patientFriendlyDescription: LocalizedText;
  terminologyMappings?: Array<{ system: string; code: string }>;
  facilityRequirements: string[];
  privilegeRequirements: string[];
  assessmentPrerequisites: string[];
  requiredDocuments: string[];
  indicativePriceAvailable: boolean;
  insuranceConfigurable: boolean;
  complexity: ComplexityTier;
  /** Market codes where published (ISO-like: EG, SA, AE, …). */
  marketsEnabled: string[];
  publicationStatus: PublicationStatus;
  clinicalReviewBy?: string;
  clinicalReviewedAt?: string;
  /** Must stay false until human approval for the category in that market. */
  categoryApprovedByMarket: Record<string, boolean>;
}

export function assertCanPublish(p: ProcedureRecord, market: string): void {
  if (p.publicationStatus !== "APPROVED" && p.publicationStatus !== "PUBLISHED") {
    fail("CATALOGUE_NOT_APPROVED", "procedure must be APPROVED before publish");
  }
  if (!p.clinicalReviewBy || !p.clinicalReviewedAt) {
    fail("CATALOGUE_CLINICAL_REVIEW_REQUIRED", "clinical review required before publication");
  }
  if (!p.name.en.trim() || !p.name.ar.trim()) fail("CATALOGUE_I18N_REQUIRED", "EN and AR names required");
  if (!p.patientFriendlyDescription.en.trim() || !p.patientFriendlyDescription.ar.trim()) {
    fail("CATALOGUE_DESCRIPTION_REQUIRED", "EN and AR descriptions required");
  }
  if (p.complexity === "RESTRICTED" || p.complexity === "HIGH") {
    if (p.categoryApprovedByMarket[market] !== true) {
      fail("CATALOGUE_CATEGORY_NOT_ENABLED", `market ${market} has not approved ${p.complexity} procedures`);
    }
  }
  if (p.categoryApprovedByMarket[market] !== true) {
    fail("CATALOGUE_MARKET_NOT_ENABLED", `procedure category not approved for market ${market}`);
  }
}

export function publishForMarket(p: ProcedureRecord, market: string): ProcedureRecord {
  assertCanPublish(p, market);
  const markets = p.marketsEnabled.includes(market) ? p.marketsEnabled : [...p.marketsEnabled, market];
  return { ...p, publicationStatus: "PUBLISHED", marketsEnabled: markets };
}

export function isDiscoverable(p: ProcedureRecord, market: string): boolean {
  return (
    p.publicationStatus === "PUBLISHED" &&
    p.marketsEnabled.includes(market) &&
    p.categoryApprovedByMarket[market] === true
  );
}

/** Ranking must not use commission or expected platform revenue. */
export type MarketplaceSortKey = "RELEVANCE" | "PRICE_ASC" | "PRICE_DESC" | "DISTANCE" | "VERIFICATION";

export function assertSortKeyAllowed(key: string): MarketplaceSortKey {
  if (key === "COMMISSION" || key === "SPONSORSHIP_REVENUE") {
    fail("CATALOGUE_RANKING_FORBIDDEN", "providers must not be ranked solely by commission or sponsorship revenue");
  }
  if (key !== "RELEVANCE" && key !== "PRICE_ASC" && key !== "PRICE_DESC" && key !== "DISTANCE" && key !== "VERIFICATION") {
    fail("CATALOGUE_RANKING_FORBIDDEN", `unknown sort key ${key}`);
  }
  return key as MarketplaceSortKey;
}

export interface SearchFilters {
  procedureId?: string;
  specialty?: ProcedureSpecialty;
  location?: string;
  facilityRef?: string;
  specialistRef?: string;
  language?: "ar" | "en";
  priceMinMinor?: number;
  priceMaxMinor?: number;
  packageType?: string;
  insurance?: boolean;
  accommodation?: boolean;
  accessibility?: boolean;
  internationalPatientService?: boolean;
}

export function filterProcedures(list: ProcedureRecord[], market: string, f: SearchFilters): ProcedureRecord[] {
  return list.filter((p) => {
    if (!isDiscoverable(p, market)) return false;
    if (f.procedureId && p.procedureId !== f.procedureId) return false;
    if (f.specialty && p.specialty !== f.specialty) return false;
    return true;
  });
}
