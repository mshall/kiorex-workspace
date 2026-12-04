// E09 provider onboarding policy packs (ADR-109, backlog OB-02, OB-03): versioned, effective-dated, composable layers of
// country x vertical x organisation type x operating mode x organisation, with approval and rollback metadata. Packs are data: a new country or vertical
// is a new layer, never a code change. Unknown markets fail closed. Every regulator mapping is NEEDS_COUNSEL_REVIEW until counsel signs it off.
// Tax registration is document evidence only (ADR-011): no tax-authority integration exists or is implied.
import type { CountryPolicyPack, CredentialRequirement, DocumentRequirement, OperatingMode, OrganizationType, VerticalKind } from "./provider-onboarding.ts";

export type RegulatoryReview = "NEEDS_COUNSEL_REVIEW" | "COUNSEL_APPROVED";
export type LayerStatus = "DRAFT" | "APPROVED" | "RETIRED";
export interface PackScope { country: string; vertical?: VerticalKind; organizationType?: OrganizationType; operatingMode?: OperatingMode; orgRef?: string }
export interface PolicySettings {
  renewalOpenDays: number;
  /** Days before a credential's expiry at which reminders go out (the onboarding default is 90/60/30/14/7/0). */
  credentialReminderDays: number[];
  marketplaceTwoPersonApproval: boolean;
  allowStraightThrough: boolean;
  manualReviewWhen: CountryPolicyPack["manualReviewWhen"];
  /** Below this document-intelligence confidence the document goes to manual review. */
  lowConfidenceThreshold: number;
  /** Days an unsubmitted or stalled application stays open before it EXPIRES (renewal path: EXPIRED -> AWAITING_SUBMISSION). */
  applicationExpiryDays: number;
}
export interface LayerPatch {
  documents?: { add?: DocumentRequirement[]; remove?: string[] };
  credentials?: { add?: CredentialRequirement[]; remove?: string[] };
  settings?: Partial<PolicySettings>;
  /** Country layer only: what the market supports. */
  supports?: { verticals?: VerticalKind[]; organizationTypes?: OrganizationType[]; operatingModes?: OperatingMode[] };
}
export interface LayerMeta {
  version: string; effectiveFrom: string; effectiveTo?: string; status: LayerStatus;
  /** People who approved this layer (two for an APPROVED layer: maker-checker). */ approvedBy: string[]; approvedAt?: string;
  changeReason: string; supersedes?: string; rollbackOf?: string; regulatoryReview: RegulatoryReview; reviewNote?: string;
}
export interface PolicyLayer { scope: PackScope; meta: LayerMeta; patch: LayerPatch }
export interface ResolvedPolicy extends CountryPolicyPack {
  credentialReminderDays: number[]; lowConfidenceThreshold: number; applicationExpiryDays: number;
  /** Worst review status among the layers used (NEEDS_COUNSEL_REVIEW unless every layer is counsel-approved). */ regulatoryReview: RegulatoryReview;
  provenance: Array<{ scope: string; version: string; regulatoryReview: RegulatoryReview }>;
  taxRegistration: { evidence: "DOCUMENT_ONLY"; taxAuthorityIntegration: false };
}

export class PolicyPackError extends Error {
  readonly code: "UNKNOWN_MARKET" | "UNSUPPORTED_VERTICAL" | "UNSUPPORTED_ORGANIZATION_TYPE" | "UNSUPPORTED_OPERATING_MODE" | "INVALID_LAYER" | "DUPLICATE_VERSION" | "NO_SUCH_VERSION";
  constructor(code: PolicyPackError["code"], message: string) { super(message); this.name = "PolicyPackError"; this.code = code; }
}
const bad = (code: PolicyPackError["code"], m: string): never => { throw new PolicyPackError(code, m); };

export const scopeKey = (s: PackScope): string => [s.country.toUpperCase(), s.vertical ?? "*", s.organizationType ?? "*", s.operatingMode ?? "*", s.orgRef ?? "*"].join("/");
const SEMVER = /^\d+\.\d+\.\d+$/;
const cmpVer = (a: string, b: string) => { const x = a.split(".").map(Number); const y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! - y[i]!; return 0; };
const day = (s: string) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) bad("INVALID_LAYER", `date ${s} must be YYYY-MM-DD`); return s; };

export function validateLayer(l: PolicyLayer): void {
  if (!/^[A-Z]{2}$/.test(l.scope.country)) bad("INVALID_LAYER", "country is ISO 3166-1 alpha-2");
  if (!SEMVER.test(l.meta.version)) bad("INVALID_LAYER", `version ${l.meta.version} is not semver`);
  day(l.meta.effectiveFrom); if (l.meta.effectiveTo) { day(l.meta.effectiveTo); if (l.meta.effectiveTo <= l.meta.effectiveFrom) bad("INVALID_LAYER", "effectiveTo must be after effectiveFrom"); }
  if (!l.meta.changeReason?.trim()) bad("INVALID_LAYER", "every layer records why it changed");
  if (l.meta.status === "APPROVED") {
    const who = new Set(l.meta.approvedBy); if (who.size < 2) bad("INVALID_LAYER", "an APPROVED layer needs two different approvers");
    if (!l.meta.approvedAt) bad("INVALID_LAYER", "an APPROVED layer records approvedAt");
  }
  const isCountry = !l.scope.vertical && !l.scope.organizationType && !l.scope.operatingMode && !l.scope.orgRef;
  if (l.patch.supports && !isCountry) bad("INVALID_LAYER", "only the country layer declares supported verticals, types and modes");
  for (const r of [...(l.patch.credentials?.add ?? [])]) if (r.registry && r.review === undefined) bad("INVALID_LAYER", `credential ${r.key} maps to a regulator: record its review status`);
  for (const r of [...(l.patch.documents?.add ?? []), ...(l.patch.credentials?.add ?? [])]) if (!/^[a-z][a-z0-9_]{1,60}$/.test(r.key)) bad("INVALID_LAYER", `requirement key ${r.key}`);
  for (const d of l.patch.documents?.add ?? []) if (d.kind === "TAX_REGISTRATION" && d.evidence !== "DOCUMENT_ONLY") bad("INVALID_LAYER", "tax registration is document evidence only (ADR-011)");
}

/** Layers are appended, never edited: a change is a new version, a rollback re-issues an earlier version's content as a new version. */
export class PolicyPackRegistry {
  private readonly layers: PolicyLayer[] = [];
  register(l: PolicyLayer): void {
    validateLayer(l);
    const k = scopeKey(l.scope);
    if (this.layers.some((x) => scopeKey(x.scope) === k && x.meta.version === l.meta.version)) bad("DUPLICATE_VERSION", `${k} ${l.meta.version} exists`);
    this.layers.push(structuredClone(l));
  }
  history(scope: PackScope): readonly PolicyLayer[] { const k = scopeKey(scope); return this.layers.filter((x) => scopeKey(x.scope) === k).sort((a, b) => cmpVer(a.meta.version, b.meta.version)); }
  markets(): string[] { return [...new Set(this.layers.filter((l) => scopeKey(l.scope).endsWith("/*/*/*/*")).map((l) => l.scope.country))].sort(); }
  /** The layer in force for a scope on a date: APPROVED, effective, highest version among those effective. */
  active(scope: PackScope, on: string): PolicyLayer | null {
    const xs = this.history(scope).filter((l) => l.meta.status === "APPROVED" && l.meta.effectiveFrom <= on && (!l.meta.effectiveTo || on < l.meta.effectiveTo));
    return xs.sort((a, b) => (a.meta.effectiveFrom === b.meta.effectiveFrom ? cmpVer(b.meta.version, a.meta.version) : a.meta.effectiveFrom < b.meta.effectiveFrom ? 1 : -1))[0] ?? null;
  }
  /** Re-issues an earlier version's content as the next version, effective from `on`, with rollback metadata (two approvers required, as for any change). */
  rollback(scope: PackScope, toVersion: string, r: { on: string; approvedBy: string[]; approvedAt: string; reason: string }): PolicyLayer {
    const h = this.history(scope); const target = h.find((l) => l.meta.version === toVersion) ?? bad("NO_SUCH_VERSION", `${scopeKey(scope)} has no ${toVersion}`);
    const latest = h.at(-1)!; const [a, b, c] = latest.meta.version.split(".").map(Number);
    const next: PolicyLayer = { scope: { ...scope }, patch: structuredClone(target.patch), meta: { ...target.meta, version: `${a}.${b}.${c! + 1}`, effectiveFrom: r.on, effectiveTo: undefined, status: "APPROVED", approvedBy: r.approvedBy, approvedAt: r.approvedAt, changeReason: r.reason, supersedes: latest.meta.version, rollbackOf: toVersion } };
    if (next.meta.effectiveTo === undefined) delete next.meta.effectiveTo;
    this.register(next); return next;
  }

  /**
   * Compose the policy for an applicant on a date: country, then each vertical, organisation type, operating mode and organisation layer in force, most
   * specific last (a later layer's requirement with the same key replaces the earlier one; `remove` drops it). Unknown market or unsupported combination
   * fails closed.
   */
  resolve(q: { country: string; verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode; orgRef?: string; on: string }): ResolvedPolicy {
    const country = q.country.toUpperCase(); day(q.on);
    const base = this.active({ country }, q.on) ?? bad("UNKNOWN_MARKET", `no approved onboarding policy for market ${country} on ${q.on}`);
    const sup = base.patch.supports ?? {};
    for (const v of q.verticals) if (!sup.verticals?.includes(v)) bad("UNSUPPORTED_VERTICAL", `${v} is not supported in ${country}`);
    if (!sup.organizationTypes?.includes(q.organizationType)) bad("UNSUPPORTED_ORGANIZATION_TYPE", `${q.organizationType} is not supported in ${country}`);
    if (!sup.operatingModes?.includes(q.operatingMode)) bad("UNSUPPORTED_OPERATING_MODE", `${q.operatingMode} is not supported in ${country}`);
    const used: PolicyLayer[] = [base];
    for (const v of q.verticals) { const l = this.active({ country, vertical: v }, q.on); if (l) used.push(l); }
    for (const v of q.verticals) { const l = this.active({ country, vertical: v, organizationType: q.organizationType }, q.on); if (l) used.push(l); }
    const ot = this.active({ country, organizationType: q.organizationType }, q.on); if (ot) used.push(ot);
    const om = this.active({ country, operatingMode: q.operatingMode }, q.on); if (om) used.push(om);
    if (q.orgRef) { const o = this.active({ country, orgRef: q.orgRef }, q.on); if (o) used.push(o); }
    return composeLayers(used, country, q.on);
  }
}

const DEFAULT_SETTINGS: PolicySettings = { renewalOpenDays: 90, credentialReminderDays: [90, 60, 30, 14, 7, 0], marketplaceTwoPersonApproval: true, allowStraightThrough: true, manualReviewWhen: ["HIGH_RISK", "FIXTURE_VERIFICATION", "LOW_OCR_CONFIDENCE", "NAME_MISMATCH", "DUPLICATE_SIGNAL", "EXPIRED_CREDENTIAL"], lowConfidenceThreshold: 0.85, applicationExpiryDays: 60 };

/** Apply layers in order (each layer's vertical scope tags its requirements with that vertical, so a multi-vertical union stays filterable). */
export function composeLayers(used: readonly PolicyLayer[], country: string, on: string): ResolvedPolicy {
  const docs = new Map<string, DocumentRequirement>(); const creds = new Map<string, CredentialRequirement>();
  let settings: PolicySettings = { ...DEFAULT_SETTINGS }; let review: RegulatoryReview = "COUNSEL_APPROVED";
  const tag = <T extends { verticals?: VerticalKind[] }>(r: T, l: PolicyLayer): T => (l.scope.vertical && !r.verticals ? { ...r, verticals: [l.scope.vertical] } : { ...r });
  for (const l of used) {
    for (const k of l.patch.documents?.remove ?? []) docs.delete(k);
    for (const k of l.patch.credentials?.remove ?? []) creds.delete(k);
    for (const d of l.patch.documents?.add ?? []) docs.set(d.key, mergeRow(docs.get(d.key), tag(d, l), l));
    for (const c of l.patch.credentials?.add ?? []) creds.set(c.key, mergeRow(creds.get(c.key), tag(c, l), l));
    settings = { ...settings, ...(l.patch.settings ?? {}) };
    if (l.meta.regulatoryReview === "NEEDS_COUNSEL_REVIEW") review = "NEEDS_COUNSEL_REVIEW";
  }
  for (const c of creds.values()) if (c.registry && c.review !== "COUNSEL_APPROVED") review = "NEEDS_COUNSEL_REVIEW";
  const sup = used[0]!.patch.supports ?? {};
  return {
    countryCode: country, version: used.map((l) => `${scopeKey(l.scope)}@${l.meta.version}`).join("+"), effectiveFrom: on,
    supportedVerticals: [...(sup.verticals ?? [])], supportedOrganizationTypes: [...(sup.organizationTypes ?? [])], supportedOperatingModes: [...(sup.operatingModes ?? [])],
    documents: [...docs.values()], credentials: [...creds.values()],
    renewalOpenDays: settings.renewalOpenDays, marketplaceTwoPersonApproval: settings.marketplaceTwoPersonApproval, allowStraightThrough: settings.allowStraightThrough, manualReviewWhen: [...settings.manualReviewWhen],
    credentialReminderDays: [...settings.credentialReminderDays].sort((a, b) => b - a), lowConfidenceThreshold: settings.lowConfidenceThreshold, applicationExpiryDays: settings.applicationExpiryDays,
    regulatoryReview: review, provenance: used.map((l) => ({ scope: scopeKey(l.scope), version: l.meta.version, regulatoryReview: l.meta.regulatoryReview })),
    taxRegistration: { evidence: "DOCUMENT_ONLY", taxAuthorityIntegration: false },
  };
}
/** Two layers adding the same key for different verticals widen its vertical list; a layer for the same (or no) vertical replaces it. */
function mergeRow<T extends { verticals?: VerticalKind[] }>(prev: T | undefined, next: T, l: PolicyLayer): T {
  if (prev && l.scope.vertical && prev.verticals && next.verticals && !l.scope.organizationType) return { ...next, verticals: [...new Set([...prev.verticals, ...next.verticals])] };
  return next;
}

/** Loader for the JSON form (kiorex-contracts `policy-packs/provider-onboarding/<CC>.json`, schema owned by close-platform): `{ layers: PolicyLayer[] }`. */
export function loadPolicyPackJson(json: unknown, into: PolicyPackRegistry = new PolicyPackRegistry()): PolicyPackRegistry {
  const j = json as { layers?: unknown };
  if (!j || typeof j !== "object" || !Array.isArray(j.layers)) bad("INVALID_LAYER", "a policy pack file is { layers: [...] }");
  for (const l of j.layers as PolicyLayer[]) into.register(l);
  return into;
}

// ─────────────────────────────── Egypt (first market) ───────────────────────────────
const NCR: RegulatoryReview = "NEEDS_COUNSEL_REVIEW";
const ENTITY_TYPES: OrganizationType[] = ["SINGLE_BRANCH", "MULTI_BRANCH", "MULTI_VERTICAL", "ENTERPRISE_GROUP", "HOSPITAL", "FRANCHISE"];
const approved = (version: string, reason: string, reviewNote: string): LayerMeta => ({ version, effectiveFrom: "2026-12-04", status: "APPROVED", approvedBy: ["kiorex-ops-maker", "kiorex-ops-checker"], approvedAt: "2026-12-04T00:00:00Z", changeReason: reason, regulatoryReview: NCR, reviewNote });
const NOTE = "Regulator mapping drafted from public sources; counsel and regulatory review pending (verification report N-5). Not legal advice.";
/** Egypt layers. Each health profession has its own syndicate (N-5): medical, dental, nursing, physiotherapy and pharmacists. */
export const EGYPT_POLICY_LAYERS: readonly PolicyLayer[] = Object.freeze([
  { scope: { country: "EG" }, meta: approved("1.1.0", "Egypt launch pack moved to versioned layers; separate syndicates per profession (N-5)", NOTE), patch: {
    supports: { verticals: ["CLINIC", "NURSE", "PHYSIO", "PHARMACY", "LAB", "RADIOLOGY", "DENTAL"], organizationTypes: ["INDEPENDENT_PROFESSIONAL", ...ENTITY_TYPES, "DEPARTMENT"], operatingModes: ["KIORLY_STANDALONE", "KIOREX_MARKETPLACE", "COMBINED"] },
    documents: { add: [
      { key: "national_id", kind: "NATIONAL_ID", required: true },
      { key: "commercial_registration", kind: "COMMERCIAL_REGISTRATION", required: true, organizationTypes: ENTITY_TYPES },
      { key: "tax_registration_card", kind: "TAX_REGISTRATION", required: true, organizationTypes: ENTITY_TYPES, evidence: "DOCUMENT_ONLY" },
      { key: "facility_licence", kind: "FACILITY_LICENCE", required: true, organizationTypes: [...ENTITY_TYPES, "DEPARTMENT"] },
      { key: "bank_proof", kind: "BANK_OWNERSHIP", required: true, operatingModes: ["KIOREX_MARKETPLACE", "COMBINED"] },
    ] },
    credentials: { add: [
      { key: "commercial_registry_entry", kind: "COMMERCIAL_REGISTRATION", required: true, registry: "COMMERCIAL_REGISTRY", organizationTypes: ENTITY_TYPES, evidence: ["commercial_registration"], review: NCR },
      { key: "moh_facility", kind: "FACILITY_LICENCE", required: true, registry: "MOH", organizationTypes: [...ENTITY_TYPES, "DEPARTMENT"], evidence: ["facility_licence"], review: NCR },
    ] },
  } },
  { scope: { country: "EG", vertical: "CLINIC" }, meta: approved("1.1.0", "Physicians: Egyptian Medical Syndicate", NOTE), patch: {
    documents: { add: [{ key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }, { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true }] },
    credentials: { add: [{ key: "ems_licence", kind: "PROFESSIONAL_LICENCE", required: true, registry: "EMS", evidence: ["professional_licence", "syndicate_card"], review: NCR }] },
  } },
  { scope: { country: "EG", vertical: "DENTAL" }, meta: approved("1.1.0", "Dentists: Egyptian Dental Syndicate, not the Medical Syndicate (N-5)", NOTE), patch: {
    documents: { add: [{ key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }, { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true }] },
    credentials: { add: [{ key: "dental_syndicate", kind: "SYNDICATE_REGISTRATION", required: true, registry: "DENTAL_SYNDICATE", evidence: ["professional_licence", "syndicate_card"], review: NCR }] },
  } },
  { scope: { country: "EG", vertical: "NURSE" }, meta: approved("1.1.0", "Nurses: Egyptian Nursing Syndicate (N-5)", NOTE), patch: {
    documents: { add: [{ key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }, { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true }] },
    credentials: { add: [{ key: "nursing_syndicate", kind: "SYNDICATE_REGISTRATION", required: true, registry: "NURSING_SYNDICATE", evidence: ["professional_licence", "syndicate_card"], review: NCR }] },
  } },
  { scope: { country: "EG", vertical: "PHYSIO" }, meta: approved("1.1.0", "Physiotherapists: their own syndicate (N-5)", NOTE), patch: {
    documents: { add: [{ key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }, { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true }] },
    credentials: { add: [{ key: "physio_syndicate", kind: "SYNDICATE_REGISTRATION", required: true, registry: "PHYSIO_SYNDICATE", evidence: ["professional_licence", "syndicate_card"], review: NCR }] },
  } },
  { scope: { country: "EG", vertical: "PHARMACY" }, meta: approved("1.1.0", "Pharmacy premises (EDA) and the pharmacist's syndicate card now has a matching credential (N-5)", NOTE), patch: {
    documents: { add: [{ key: "pharmacy_licence", kind: "PHARMACY_LICENCE", required: true }, { key: "syndicate_card", kind: "SYNDICATE_REGISTRATION", required: true }, { key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }] },
    credentials: { add: [
      { key: "eda_pharmacy", kind: "FACILITY_LICENCE", required: true, registry: "EDA", evidence: ["pharmacy_licence"], review: NCR },
      { key: "pharmacists_syndicate", kind: "SYNDICATE_REGISTRATION", required: true, registry: "PHARMACISTS_SYNDICATE", evidence: ["syndicate_card", "professional_licence"], review: NCR },
    ] },
  } },
  { scope: { country: "EG", vertical: "LAB" }, meta: approved("1.1.0", "Laboratory premises plus the lab director's professional licence (N-5)", NOTE), patch: {
    documents: { add: [{ key: "lab_licence", kind: "LAB_LICENCE", required: true }, { key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true }] },
    credentials: { add: [{ key: "lab_director_licence", kind: "PROFESSIONAL_LICENCE", required: true, registry: "MOH", evidence: ["professional_licence"], review: NCR }] },
  } },
  { scope: { country: "EG", vertical: "RADIOLOGY" }, meta: approved("1.1.0", "Radiology: radiation safety; an independent radiologist also holds an MOH facility credential (N-5)", NOTE), patch: {
    documents: { add: [
      { key: "radiation_safety", kind: "RADIATION_SAFETY", required: true }, { key: "professional_licence", kind: "PROFESSIONAL_LICENCE", required: true },
      { key: "radiology_facility_licence", kind: "FACILITY_LICENCE", required: true, organizationTypes: ["INDEPENDENT_PROFESSIONAL"] },
    ] },
    credentials: { add: [
      { key: "radiation", kind: "RADIATION_SAFETY", required: true, registry: "MOH", evidence: ["radiation_safety"], review: NCR },
      { key: "ems_licence", kind: "PROFESSIONAL_LICENCE", required: true, registry: "EMS", evidence: ["professional_licence"], review: NCR },
      { key: "moh_radiology_facility", kind: "FACILITY_LICENCE", required: true, registry: "MOH", organizationTypes: ["INDEPENDENT_PROFESSIONAL"], evidence: ["radiology_facility_licence"], review: NCR },
    ] },
  } },
] satisfies PolicyLayer[]);

/** The default registry: Egypt layers loaded. Products resolve through `packFor` (provider-onboarding) or this registry. */
export function defaultPolicyRegistry(): PolicyPackRegistry { const r = new PolicyPackRegistry(); for (const l of EGYPT_POLICY_LAYERS) r.register(structuredClone(l) as PolicyLayer); return r; }
