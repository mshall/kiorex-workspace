// WP9 / ANA-01 (spec section 52): privacy rules for e-Prescription product analytics, as a pure guard. Fails closed.
// Spec 52: aggregate and de-identify; no advertising profiles from identifiable prescription data; never rank or optimise clinicians by prescription volume,
// medication revenue or "unnecessary prescribing". The k floor matches the Platform analytics floor (k = 10).
export const K_ANONYMITY_FLOOR = 10;

/** KPI ids from the spec 52 list. Anything else is refused until it is reviewed and added here. */
export const ERX_KPIS = [
  "prescriptions_created", "prescriptions_signed", "eligible_consult_to_rx_rate", "verification_volume", "pharmacy_participation", "pharmacy_acceptance_rate",
  "fulfilment_rate", "partial_fulfilment_rate", "rx_to_dispense_conversion", "external_pharmacy_usage", "avg_fulfilment_duration", "reported_adherence",
  "followup_booking_rate", "patient_retention", "provider_retention", "cross_vertical_adoption", "signing_cost_per_document", "integration_operating_cost",
] as const;
export type ErxKpi = (typeof ERX_KPIS)[number];

const PERSON_DIMENSIONS = /^(clinician|prescriber|doctor|physician|provider_user|user|staff|patient|subject|person)(_?id|_?ref)?$/i;
const PATIENT_IDENTIFIERS = /^(patient|subject|person|national)(_?id|_?ref)?$|^(email|phone|name|dob|mrn)$/i;
const VOLUME_OR_REVENUE_KPIS = new Set<string>(["prescriptions_created", "prescriptions_signed", "verification_volume", "signing_cost_per_document", "integration_operating_cost"]);
const RANK_WORDS = /(rank|top|leaderboard|best|worst|bottom|score|sort|order)/i;
const PURPOSES = ["product_operations", "quality_safety", "finance_reporting"] as const;

export interface AnalyticsQuery {
  kpi: string;
  groupBy?: readonly string[];
  /** Ordering or ranking request, free text such as "desc by count" or "top 10". */
  orderBy?: string;
  limit?: number;
  purpose?: string;
  /** Distinct people (patients or clinicians) behind each output cell; the caller must supply it. */
  cellSizes?: readonly number[];
}
export type GuardReason = "UNKNOWN_KPI" | "PERSON_LEVEL_DIMENSION" | "CLINICIAN_RANKING" | "PURPOSE_NOT_ALLOWED" | "SMALL_CELL" | "CELL_SIZE_MISSING" | "PATIENT_IDENTIFIER";
export type GuardResult = { allow: true } | { allow: false; reasons: GuardReason[] };

export function guardAnalyticsQuery(q: AnalyticsQuery): GuardResult {
  const r = new Set<GuardReason>();
  if (!(ERX_KPIS as readonly string[]).includes(q.kpi)) r.add("UNKNOWN_KPI");
  const dims = q.groupBy ?? [];
  if (dims.some((x) => PATIENT_IDENTIFIER_TEST(x))) r.add("PATIENT_IDENTIFIER");
  const personDim = dims.some((x) => PERSON_DIMENSIONS.test(x));
  if (personDim) r.add("PERSON_LEVEL_DIMENSION");
  // Per-clinician volume or revenue is refused outright; a ranking of any person-level cut is refused for every KPI.
  if (personDim && (VOLUME_OR_REVENUE_KPIS.has(q.kpi) || RANK_WORDS.test(q.orderBy ?? "") || q.limit !== undefined)) r.add("CLINICIAN_RANKING");
  if (RANK_WORDS.test(q.orderBy ?? "") && /(clinician|prescriber|doctor|provider)/i.test(`${q.orderBy} ${dims.join(" ")}`)) r.add("CLINICIAN_RANKING");
  if (!(PURPOSES as readonly string[]).includes(q.purpose ?? "")) r.add("PURPOSE_NOT_ALLOWED"); // includes advertising and profiling
  if (!q.cellSizes || q.cellSizes.length === 0) r.add("CELL_SIZE_MISSING");
  else if (q.cellSizes.some((n) => !(n >= K_ANONYMITY_FLOOR))) r.add("SMALL_CELL");
  return r.size === 0 ? { allow: true } : { allow: false, reasons: [...r] };
}
function PATIENT_IDENTIFIER_TEST(x: string): boolean { return PATIENT_IDENTIFIERS.test(x); }

/** Drops cells below the floor (suppression) instead of refusing the whole result; the caller still runs guardAnalyticsQuery on the query shape. */
export function suppressSmallCells<T extends { n: number }>(cells: readonly T[]): { shown: T[]; suppressed: number } {
  const shown = cells.filter((c) => c.n >= K_ANONYMITY_FLOOR);
  return { shown, suppressed: cells.length - shown.length };
}
