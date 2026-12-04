// E09 provider risk engine (ADR-109, OB-08): configurable tiers and indicators with explainable reason codes. Inputs come ONLY from records Kiorex holds
// (its own verification records, blind indexes it computed, screening it ran): the input type is branded `source: "KIOREX"` and anything else is refused,
// so a partner can never lower its own risk. Blind indexes follow the patient-identity approach: HMAC with a Kiorex-held key over a normalised value, so
// duplicates are found without storing national ids or licence numbers in clear.
import { createHmac } from "node:crypto";
import type { RiskTier } from "./provider-onboarding.ts";
import type { ScreeningResult } from "./provider-sanctions.ts";

export type Indicator =
  | "DUPLICATE_NATIONAL_ID" | "DUPLICATE_LICENCE_NUMBER" | "DOCUMENT_REUSED" | "NAME_MISMATCH" | "DOB_MISMATCH" | "EXPIRED_CREDENTIAL"
  | "FAILED_ATTEMPTS" | "BANK_OWNER_CONFLICT" | "BANK_ACCOUNT_SHARED" | "SANCTIONS_MATCH" | "SANCTIONS_POTENTIAL_MATCH" | "NOT_SCREENED" | "LOW_DOCUMENT_CONFIDENCE" | "FIXTURE_VERIFICATION";

/** Normalise then HMAC-SHA256 with a Kiorex-held key (rotate by re-indexing). Digits only for numbers; Arabic and Latin names folded. */
export function blindIndex(key: string, kind: "NATIONAL_ID" | "LICENCE_NUMBER" | "NAME" | "BANK_ACCOUNT", value: string): string {
  if (key.length < 32) throw new Error("blind-index key must be at least 32 characters (a Kiorex secret, never a constant)");
  let v = value.normalize("NFKC").trim().toLowerCase();
  if (kind !== "NAME") v = v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[^0-9a-z]/g, "");
  else v = v.replace(/[ً-ٰٟ]/g, "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ");
  return createHmac("sha256", key).update(`${kind}:${v}`).digest("hex");
}

/** What Kiorex recorded about an application. Every count and match was computed by Kiorex; nothing here is a partner-declared field. */
export interface KiorexRiskRecords {
  source: "KIOREX";
  applicationId: string;
  /** Other applications/providers sharing this blind index (computed by Kiorex). */ nationalIdMatches: string[]; licenceNumberMatches: string[];
  /** Other applications whose uploaded documents have the same SHA-256. */ documentHashReuse: Array<{ documentKey: string; otherApplicationId: string }>;
  /** Kiorex's own comparisons between KYC, licence and documents. */ inconsistencies: Array<"NAME_MISMATCH" | "DOB_MISMATCH">;
  expiredCredentials: string[];
  failedAttempts: { verification: number; login: number };
  /** Bank: account holder name (blind index) vs the legal entity name, and other organisations using the same account (blind index). */ bankHolderMatchesEntity: boolean | null; bankAccountSharedWith: string[];
  sanctions: ScreeningResult | null;
  documentConfidenceMin: number | null;
  verificationMode: "FIXTURE" | "SIMULATED" | "PRODUCTION";
}
export interface RiskConfig {
  weights: Record<Indicator, number>;
  /** Score bands (inclusive lower bounds). */ tiers: { MEDIUM: number; HIGH: number; BLOCK: number };
  /** Indicators that BLOCK on their own, whatever the score. */ blockOn: Indicator[];
  /** Indicators that always force manual review. */ reviewOn: Indicator[];
  failedAttemptsThreshold: number; lowConfidenceThreshold: number;
}
export const DEFAULT_RISK_CONFIG: Readonly<RiskConfig> = Object.freeze<RiskConfig>({
  weights: { DUPLICATE_NATIONAL_ID: 60, DUPLICATE_LICENCE_NUMBER: 60, DOCUMENT_REUSED: 50, NAME_MISMATCH: 40, DOB_MISMATCH: 40, EXPIRED_CREDENTIAL: 30, FAILED_ATTEMPTS: 20, BANK_OWNER_CONFLICT: 45, BANK_ACCOUNT_SHARED: 50, SANCTIONS_MATCH: 100, SANCTIONS_POTENTIAL_MATCH: 50, NOT_SCREENED: 10, LOW_DOCUMENT_CONFIDENCE: 15, FIXTURE_VERIFICATION: 15 },
  tiers: { MEDIUM: 10, HIGH: 40, BLOCK: 100 },
  blockOn: ["SANCTIONS_MATCH"],
  reviewOn: ["DUPLICATE_NATIONAL_ID", "DUPLICATE_LICENCE_NUMBER", "DOCUMENT_REUSED", "NAME_MISMATCH", "DOB_MISMATCH", "BANK_OWNER_CONFLICT", "BANK_ACCOUNT_SHARED", "SANCTIONS_POTENTIAL_MATCH", "NOT_SCREENED", "FIXTURE_VERIFICATION", "LOW_DOCUMENT_CONFIDENCE", "EXPIRED_CREDENTIAL"],
  failedAttemptsThreshold: 3, lowConfidenceThreshold: 0.85,
});
export interface RiskReason { code: Indicator; weight: number; evidence: string[] }
export interface RiskAssessment { tier: RiskTier; score: number; reasons: RiskReason[]; forceManualReview: boolean; configVersion: string; inputsFrom: "KIOREX" }

/** Deterministic, explainable assessment. Same records and config give the same answer; every point of the score names its evidence. */
export function assessProviderRisk(r: KiorexRiskRecords, cfg: RiskConfig = DEFAULT_RISK_CONFIG, configVersion = "default-1"): RiskAssessment {
  if ((r as { source?: unknown }).source !== "KIOREX") throw new Error("risk inputs must be Kiorex-held records (source KIOREX); partner-supplied fields are never risk evidence");
  const out: RiskReason[] = []; const add = (code: Indicator, evidence: string[]) => out.push({ code, weight: cfg.weights[code], evidence: evidence.slice(0, 10) });
  const others = (xs: string[]) => xs.filter((x) => x !== r.applicationId);
  if (others(r.nationalIdMatches).length) add("DUPLICATE_NATIONAL_ID", others(r.nationalIdMatches));
  if (others(r.licenceNumberMatches).length) add("DUPLICATE_LICENCE_NUMBER", others(r.licenceNumberMatches));
  const reuse = r.documentHashReuse.filter((d) => d.otherApplicationId !== r.applicationId); if (reuse.length) add("DOCUMENT_REUSED", reuse.map((d) => `${d.documentKey}@${d.otherApplicationId}`));
  for (const i of [...new Set(r.inconsistencies)]) add(i, []);
  if (r.expiredCredentials.length) add("EXPIRED_CREDENTIAL", r.expiredCredentials);
  if (r.failedAttempts.verification + r.failedAttempts.login >= cfg.failedAttemptsThreshold) add("FAILED_ATTEMPTS", [`verification:${r.failedAttempts.verification}`, `login:${r.failedAttempts.login}`]);
  if (r.bankHolderMatchesEntity === false) add("BANK_OWNER_CONFLICT", ["holder name differs from the legal entity"]);
  const shared = others(r.bankAccountSharedWith); if (shared.length) add("BANK_ACCOUNT_SHARED", shared);
  if (!r.sanctions || r.sanctions.screened !== "VENDOR") add("NOT_SCREENED", [r.sanctions ? "fixture screening is not a clearance" : "not screened"]);
  if (r.sanctions?.outcome === "MATCH") add("SANCTIONS_MATCH", [r.sanctions.reference]);
  else if (r.sanctions?.outcome === "POTENTIAL_MATCH") add("SANCTIONS_POTENTIAL_MATCH", [r.sanctions.reference]);
  if (r.documentConfidenceMin !== null && r.documentConfidenceMin < cfg.lowConfidenceThreshold) add("LOW_DOCUMENT_CONFIDENCE", [String(r.documentConfidenceMin)]);
  if (r.verificationMode !== "PRODUCTION") add("FIXTURE_VERIFICATION", [r.verificationMode]);
  const score = out.reduce((s, x) => s + x.weight, 0);
  const tier: RiskTier = out.some((x) => cfg.blockOn.includes(x.code)) || score >= cfg.tiers.BLOCK ? "BLOCK" : score >= cfg.tiers.HIGH ? "HIGH" : score >= cfg.tiers.MEDIUM ? "MEDIUM" : "LOW";
  return { tier, score, reasons: out, forceManualReview: tier === "BLOCK" || tier === "HIGH" || out.some((x) => cfg.reviewOn.includes(x.code)), configVersion, inputsFrom: "KIOREX" };
}
/** The risk signals the onboarding draft carries (provider-onboarding assessRisk vocabulary), from an assessment. */
export function toDraftSignals(a: RiskAssessment): string[] {
  const m: Partial<Record<Indicator, string>> = { NAME_MISMATCH: "NAME_MISMATCH", DOB_MISMATCH: "NAME_MISMATCH", EXPIRED_CREDENTIAL: "EXPIRED_CREDENTIAL", SANCTIONS_MATCH: "SANCTIONS_HIT", DOCUMENT_REUSED: "SUSPICIOUS_DOCUMENT", BANK_ACCOUNT_SHARED: "SUSPICIOUS_DOCUMENT" };
  return [...new Set(a.reasons.map((x) => m[x.code]).filter((x): x is string => !!x))];
}
