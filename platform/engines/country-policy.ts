// WP7 / POL-01 (spec 28): country policy document, lifecycle (maker-checker, versions, impact analysis, rollback, scheduling, pinning) and the fail-closed decidePolicy.
// Pure, no I/O. The product stores the registry; every mutation returns a new registry plus an audit entry. Evidence labels: every fixture value is UNVERIFIED (see country-policy-fixtures.ts).
import { decideMakerChecker } from "./maker-checker.ts";

export type EvidenceLabel = "BUILT" | "FIXTURE_TESTED" | "OFF" | "UNVERIFIED" | "NEEDS_HUMAN";
export type ControlledRule = "BLOCK" | "RESTRICT" | "ALLOW";
export type PolicyState = "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
export type LegalValidation = "PENDING" | "VALIDATED";
export type PolicyEnv = "production" | "staging" | "sandbox" | "test";

/** Regulatory configuration: owned by regulatory/legal, never editable with a commercial permission. */
export interface RegulatoryConfig {
  issuance: { allowed: boolean };
  doctorLicence: { required: boolean };
  pharmacistLicence: { required: boolean };
  signature: { requiredTypes: string[] };
  facilitySeal: { required: boolean };
  documentFields: string[];
  validityDays: number;
  refills: { allowed: boolean; max: number };
  substitution: { allowed: boolean; requiresPrescriberConsent: boolean };
  /** Per medication class (e.g. "NARCOTIC", "PSYCHOTROPIC"); a class not listed falls to `controlledDefault`. */
  controlled: { classes: Record<string, ControlledRule>; controlledDefault: ControlledRule };
  telemedicine: { allowed: boolean };
  crossBorderPrescription: { allowed: boolean };
  pharmacyFulfilment: { allowed: boolean };
  payment: { eligible: boolean };
  delivery: { allowed: boolean };
  consent: { requiredForPharmacySharing: boolean };
  residency: { region: string; crossBorderTransferAllowed: boolean };
  retentionYears: number;
  nationalSubmission: { required: boolean };
  nationalAck: { required: boolean };
  offlineFallback: { allowed: boolean };
}
/** Commercial configuration: marketing, pricing and general operations. Cannot weaken a regulatory restriction (the types do not even contain one). */
export interface CommercialConfig { fulfilmentFeePct?: number; marketingBanner?: string; pilotPharmacyIds?: string[] }
export const REGULATORY_KEYS: readonly (keyof RegulatoryConfig)[] = ["issuance","doctorLicence","pharmacistLicence","signature","facilitySeal","documentFields","validityDays","refills","substitution","controlled","telemedicine","crossBorderPrescription","pharmacyFulfilment","payment","delivery","consent","residency","retentionYears","nationalSubmission","nationalAck","offlineFallback"];

export interface PolicyVersion {
  country: string;
  version: number;
  state: PolicyState;
  /** ISO instant from which this version applies once APPROVED (scheduling). */
  effectiveFrom: string;
  regulatory: RegulatoryConfig;
  commercial: CommercialConfig;
  /** Evidence label per regulatory key. A production decision needs legalValidation VALIDATED regardless. */
  evidence: Record<keyof RegulatoryConfig, EvidenceLabel>;
  legalValidation: LegalValidation;
  legalValidationRef?: string;
  makerId: string;
  checkerId?: string;
  approvedAt?: string;
  note: string;
  rollbackOf?: number;
}
export interface AuditEntry { at: string; actor: string; action: string; country: string; version?: number; detail?: string }
export interface PolicyRegistry { versions: readonly PolicyVersion[]; audit: readonly AuditEntry[] }
export const emptyRegistry = (): PolicyRegistry => ({ versions: [], audit: [] });

export interface Actor { id: string; permissions: readonly string[] }
export const PERM = { editRegulatory: "policy.regulatory.edit", approveRegulatory: "policy.regulatory.approve", editCommercial: "policy.commercial.edit", approveCommercial: "policy.commercial.approve", validateLegal: "policy.legal.validate" } as const;

export type Result<T> = ({ ok: true } & T) | { ok: false; code: string; reason: string };
const fail = (code: string, reason: string): { ok: false; code: string; reason: string } => ({ ok: false, code, reason });
const has = (a: Actor, p: string) => a.permissions.includes(p);
const log = (r: PolicyRegistry, e: AuditEntry): readonly AuditEntry[] => [...r.audit, e];
const latest = (r: PolicyRegistry, country: string): number => Math.max(0, ...r.versions.filter((v) => v.country === country).map((v) => v.version));
const withVersion = (r: PolicyRegistry, v: PolicyVersion, e: AuditEntry): PolicyRegistry => ({ versions: [...r.versions.filter((x) => !(x.country === v.country && x.version === v.version)), v], audit: log(r, e) });
const clone = <T>(x: T): T => structuredClone(x);

export interface ProposeInput { country: string; effectiveFrom: string; regulatory?: Partial<RegulatoryConfig>; commercial?: Partial<CommercialConfig>; note: string; now: string }
/**
 * Propose a new version (copy of the newest version of the country plus the change). Touching a regulatory key needs the regulatory edit permission; a
 * commercial change needs the commercial one; a commercial-only editor can never alter a regulatory value. Changed regulatory keys lose their evidence
 * label (back to UNVERIFIED) and legal validation goes back to PENDING.
 */
export function proposeVersion(reg: PolicyRegistry, actor: Actor, input: ProposeInput): Result<{ registry: PolicyRegistry; version: PolicyVersion }> {
  const base = reg.versions.filter((v) => v.country === input.country).sort((a, b) => b.version - a.version)[0];
  if (!base) return fail("NO_BASE", `no base version for ${input.country}: seed it with seedVersion`);
  const regKeys = Object.keys(input.regulatory ?? {}) as (keyof RegulatoryConfig)[];
  const unknown = regKeys.filter((k) => !REGULATORY_KEYS.includes(k)); if (unknown.length) return fail("UNKNOWN_KEY", `unknown regulatory keys: ${unknown.join(",")}`);
  if (regKeys.length && !has(actor, PERM.editRegulatory)) return fail("REGULATORY_PERMISSION", "regulatory fields need policy.regulatory.edit; a commercial permission cannot change them");
  if (input.commercial && Object.keys(input.commercial).length && !has(actor, PERM.editCommercial)) return fail("COMMERCIAL_PERMISSION", "commercial fields need policy.commercial.edit");
  if (!regKeys.length && !Object.keys(input.commercial ?? {}).length) return fail("EMPTY_CHANGE", "nothing to change");
  if (Number.isNaN(Date.parse(input.effectiveFrom))) return fail("BAD_DATE", "effectiveFrom must be an ISO instant");
  const evidence = clone(base.evidence); for (const k of regKeys) evidence[k] = "UNVERIFIED";
  const v: PolicyVersion = { ...clone(base), version: latest(reg, input.country) + 1, state: "PENDING_APPROVAL", effectiveFrom: input.effectiveFrom, regulatory: { ...clone(base.regulatory), ...clone(input.regulatory ?? {}) }, commercial: { ...clone(base.commercial), ...clone(input.commercial ?? {}) }, evidence,
    legalValidation: regKeys.length ? "PENDING" : base.legalValidation, legalValidationRef: regKeys.length ? undefined : base.legalValidationRef, makerId: actor.id, checkerId: undefined, approvedAt: undefined, note: input.note, rollbackOf: undefined };
  return { ok: true, version: v, registry: withVersion(reg, v, { at: input.now, actor: actor.id, action: "PROPOSE", country: v.country, version: v.version, detail: `regulatory:[${regKeys.join(",")}] commercial:[${Object.keys(input.commercial ?? {}).join(",")}]` }) };
}
/** Seed the first version of a country (DRAFT, never effective until it goes through approval like any other). */
export function seedVersion(reg: PolicyRegistry, v: PolicyVersion, now: string): PolicyRegistry {
  if (reg.versions.some((x) => x.country === v.country)) throw new Error(`country ${v.country} already seeded`);
  return withVersion(reg, v, { at: now, actor: v.makerId, action: "SEED", country: v.country, version: v.version });
}
const find = (reg: PolicyRegistry, country: string, version: number) => reg.versions.find((v) => v.country === country && v.version === version);
const changedRegulatory = (reg: PolicyRegistry, v: PolicyVersion): boolean => {
  const prev = reg.versions.filter((x) => x.country === v.country && x.version < v.version && x.state === "APPROVED").sort((a, b) => b.version - a.version)[0];
  return !prev || REGULATORY_KEYS.some((k) => JSON.stringify(prev.regulatory[k]) !== JSON.stringify(v.regulatory[k]));
};
/** Maker-checker approval: a different person, holding the approve permission matching what changed. */
export function approveVersion(reg: PolicyRegistry, actor: Actor, country: string, version: number, now: string): Result<{ registry: PolicyRegistry; version: PolicyVersion }> {
  const v = find(reg, country, version); if (!v) return fail("NOT_FOUND", "no such version");
  const needsReg = changedRegulatory(reg, v);
  const qualified = needsReg ? has(actor, PERM.approveRegulatory) : has(actor, PERM.approveRegulatory) || has(actor, PERM.approveCommercial);
  const verdict = decideMakerChecker({ state: v.state, makerId: v.makerId }, { id: actor.id, qualified }, "PENDING_APPROVAL");
  if (!verdict.ok) return fail(verdict.code, `approval refused: ${verdict.code}`);
  const next: PolicyVersion = { ...v, state: "APPROVED", checkerId: actor.id, approvedAt: now };
  return { ok: true, version: next, registry: withVersion(reg, next, { at: now, actor: actor.id, action: "APPROVE", country, version }) };
}
export function rejectVersion(reg: PolicyRegistry, actor: Actor, country: string, version: number, now: string, why: string): Result<{ registry: PolicyRegistry }> {
  const v = find(reg, country, version); if (!v) return fail("NOT_FOUND", "no such version");
  const verdict = decideMakerChecker({ state: v.state, makerId: v.makerId }, { id: actor.id, qualified: has(actor, PERM.approveRegulatory) || has(actor, PERM.approveCommercial) }, "PENDING_APPROVAL");
  if (!verdict.ok) return fail(verdict.code, `rejection refused: ${verdict.code}`);
  return { ok: true, registry: withVersion(reg, { ...v, state: "REJECTED", checkerId: actor.id }, { at: now, actor: actor.id, action: "REJECT", country, version, detail: why }) };
}
/** Record counsel's legal validation of a version (a separate permission; engineering approval is not legal validation). The reference is mandatory. */
export function recordLegalValidation(reg: PolicyRegistry, actor: Actor, country: string, version: number, ref: string, now: string): Result<{ registry: PolicyRegistry }> {
  const v = find(reg, country, version); if (!v) return fail("NOT_FOUND", "no such version");
  if (!has(actor, PERM.validateLegal)) return fail("LEGAL_PERMISSION", "needs policy.legal.validate");
  if (!ref.trim()) return fail("NO_EVIDENCE", "a legal validation needs an opinion reference");
  if (v.state !== "APPROVED") return fail("NOT_APPROVED", "approve the version first");
  return { ok: true, registry: withVersion(reg, { ...v, legalValidation: "VALIDATED", legalValidationRef: ref }, { at: now, actor: actor.id, action: "LEGAL_VALIDATE", country, version, detail: ref }) };
}
/** Rollback = a NEW pending version copying an earlier approved one (history is never rewritten) that still needs a checker. */
export function rollbackTo(reg: PolicyRegistry, actor: Actor, country: string, targetVersion: number, effectiveFrom: string, now: string): Result<{ registry: PolicyRegistry; version: PolicyVersion }> {
  const t = find(reg, country, targetVersion); if (!t || t.state !== "APPROVED") return fail("BAD_TARGET", "rollback target must be an APPROVED version");
  if (!has(actor, PERM.editRegulatory)) return fail("REGULATORY_PERMISSION", "rollback needs policy.regulatory.edit");
  const v: PolicyVersion = { ...clone(t), version: latest(reg, country) + 1, state: "PENDING_APPROVAL", effectiveFrom, makerId: actor.id, checkerId: undefined, approvedAt: undefined, rollbackOf: targetVersion, note: `rollback to v${targetVersion}` };
  return { ok: true, version: v, registry: withVersion(reg, v, { at: now, actor: actor.id, action: "ROLLBACK_PROPOSE", country, version: v.version, detail: `to v${targetVersion}` }) };
}

/** The approved version in force at `at`: the newest effectiveFrom <= at among APPROVED versions (ties: higher version). Scheduled-future versions are not in force yet. */
export function activeVersion(reg: PolicyRegistry, country: string, at: string): PolicyVersion | undefined {
  const t = Date.parse(at);
  return reg.versions.filter((v) => v.country === country && v.state === "APPROVED" && Date.parse(v.effectiveFrom) <= t).sort((a, b) => Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom) || b.version - a.version)[0];
}
export interface PolicyPin { country: string; version: number }
/** Scenario 39: the policy version an active prescription is pinned to at issuance; later approvals do not change that prescription's rules. */
export function pinPolicy(reg: PolicyRegistry, country: string, at: string): PolicyPin | undefined { const v = activeVersion(reg, country, at); return v && { country, version: v.version }; }

export interface Impact { country: string; from: number; to: number; changedKeys: string[]; commercialChanged: string[]; loosened: string[]; tightened: string[]; activePinnedToFrom: number; note: string }
const RESTRICTIVE_BOOL: Record<string, (c: RegulatoryConfig) => boolean> = { issuance: (c) => c.issuance.allowed, telemedicine: (c) => c.telemedicine.allowed, delivery: (c) => c.delivery.allowed, pharmacyFulfilment: (c) => c.pharmacyFulfilment.allowed, crossBorderPrescription: (c) => c.crossBorderPrescription.allowed, payment: (c) => c.payment.eligible, substitution: (c) => c.substitution.allowed, offlineFallback: (c) => c.offlineFallback.allowed };
/** Impact analysis between two versions: which keys change, whether a permission is opened (loosened) or closed, and how many active prescriptions stay on the old version (they keep it). */
export function impactAnalysis(reg: PolicyRegistry, country: string, from: number, to: number, activePins: readonly PolicyPin[] = []): Result<{ impact: Impact }> {
  const a = find(reg, country, from), b = find(reg, country, to); if (!a || !b) return fail("NOT_FOUND", "version missing");
  const changedKeys = REGULATORY_KEYS.filter((k) => JSON.stringify(a.regulatory[k]) !== JSON.stringify(b.regulatory[k])) as string[];
  const loosened: string[] = [], tightened: string[] = [];
  for (const [k, f] of Object.entries(RESTRICTIVE_BOOL)) if (f(a.regulatory) !== f(b.regulatory)) (f(b.regulatory) ? loosened : tightened).push(k);
  const rank = { BLOCK: 0, RESTRICT: 1, ALLOW: 2 } as const;
  for (const cls of new Set([...Object.keys(a.regulatory.controlled.classes), ...Object.keys(b.regulatory.controlled.classes)])) {
    const ra = a.regulatory.controlled.classes[cls] ?? a.regulatory.controlled.controlledDefault, rb = b.regulatory.controlled.classes[cls] ?? b.regulatory.controlled.controlledDefault;
    if (rank[rb] > rank[ra]) loosened.push(`controlled:${cls}`); else if (rank[rb] < rank[ra]) tightened.push(`controlled:${cls}`);
  }
  const commercialChanged = (Object.keys({ ...a.commercial, ...b.commercial }) as (keyof CommercialConfig)[]).filter((k) => JSON.stringify(a.commercial[k]) !== JSON.stringify(b.commercial[k]));
  const activePinnedToFrom = activePins.filter((p) => p.country === country && p.version === from).length;
  return { ok: true, impact: { country, from, to, changedKeys, commercialChanged, loosened, tightened, activePinnedToFrom, note: `${activePinnedToFrom} active prescription(s) stay pinned to v${from}; new prescriptions use v${to} from ${b.effectiveFrom}` } };
}

// ---- decidePolicy: fail closed ------------------------------------------------------------------------------------------------------------------------
export type PolicyAction = "read" | "issue" | "sign" | "verify" | "dispense" | "fulfil" | "pay" | "deliver" | "substitute" | "refill" | "submit_national";
export type DenyCode = "UNKNOWN_POLICY" | "UNAPPROVED_POLICY" | "LEGAL_VALIDATION_PENDING" | "PIN_NOT_FOUND" | "KILL_SWITCH" | "NOT_PERMITTED" | "CONTROLLED_BLOCKED" | "CONTROLLED_RESTRICTED" | "LICENCE_REQUIRED" | "SIGNATURE_TYPE" | "CONSENT_REQUIRED" | "TELEMEDICINE_NOT_ALLOWED" | "CROSS_BORDER_NOT_ALLOWED" | "REFILL_LIMIT" | "UNKNOWN_ACTION";
export interface PolicyContext {
  registry: PolicyRegistry; country: string; action: PolicyAction; env: PolicyEnv; now: string;
  /** Pinned version of an active prescription (scenario 39). Without it the version in force at `now` is used. */
  pinnedVersion?: number;
  medicationClass?: string; signatureType?: string; telemedicine?: boolean; crossBorder?: boolean; refillNumber?: number;
  doctorLicenceValid?: boolean; pharmacistLicenceValid?: boolean; patientConsentToPharmacySharing?: boolean; controlledRestrictedApproved?: boolean;
  killSwitch?: { signing?: boolean; dispensing?: boolean };
}
export interface PolicyDecision { allowed: boolean; code: DenyCode | "ALLOWED" | "READ_ALWAYS"; reason: string; version?: number; evidenceNote?: string }
const deny = (code: DenyCode, reason: string, version?: number): PolicyDecision => ({ allowed: false, code, reason, version });
/**
 * Fail closed. Reading existing documentation is never blocked (kill-switch semantics, spec 43). Everything else needs an APPROVED version in force (or the pinned
 * one); in production the version also needs legalValidation VALIDATED, so a fixture or unreviewed policy can never allow anything in production. Unknown action => deny.
 */
export function decidePolicy(ctx: PolicyContext): PolicyDecision {
  if (ctx.action === "read") return { allowed: true, code: "READ_ALWAYS", reason: "reading existing records is never blocked by policy or kill switch" };
  const v = ctx.pinnedVersion !== undefined ? find(ctx.registry, ctx.country, ctx.pinnedVersion) : activeVersion(ctx.registry, ctx.country, ctx.now);
  if (ctx.pinnedVersion !== undefined && !v) return deny("PIN_NOT_FOUND", `pinned version v${ctx.pinnedVersion} not found for ${ctx.country}`);
  if (!v) return deny("UNKNOWN_POLICY", `no approved policy in force for ${ctx.country}`);
  if (v.state !== "APPROVED") return deny("UNAPPROVED_POLICY", `v${v.version} is ${v.state}`, v.version);
  if (ctx.env === "production" && v.legalValidation !== "VALIDATED") return deny("LEGAL_VALIDATION_PENDING", `v${v.version} has no legal validation: not usable in production`, v.version);
  const r = v.regulatory; const ok = (reason = "allowed by policy"): PolicyDecision => ({ allowed: true, code: "ALLOWED", reason, version: v.version, evidenceNote: ctx.env === "production" ? undefined : "non-production: policy values may be UNVERIFIED" });
  const no = (c: DenyCode, why: string) => deny(c, why, v.version);
  switch (ctx.action) {
    case "issue": case "sign": {
      if (ctx.action === "sign" && ctx.killSwitch?.signing) return no("KILL_SWITCH", "signing kill switch is on");
      if (!r.issuance.allowed) return no("NOT_PERMITTED", "issuance not permitted");
      if (r.doctorLicence.required && ctx.doctorLicenceValid !== true) return no("LICENCE_REQUIRED", "valid doctor licence required");
      if (ctx.telemedicine && !r.telemedicine.allowed) return no("TELEMEDICINE_NOT_ALLOWED", "telemedicine prescribing not permitted");
      if (ctx.crossBorder && !r.crossBorderPrescription.allowed) return no("CROSS_BORDER_NOT_ALLOWED", "cross-border prescription not permitted");
      if (ctx.action === "sign") { if (!ctx.signatureType || !r.signature.requiredTypes.includes(ctx.signatureType)) return no("SIGNATURE_TYPE", "signature type not accepted by policy"); }
      if (ctx.medicationClass) { const c = controlledRule(r, ctx.medicationClass); if (c === "BLOCK") return no("CONTROLLED_BLOCKED", `class ${ctx.medicationClass} is blocked`); if (c === "RESTRICT" && !ctx.controlledRestrictedApproved) return no("CONTROLLED_RESTRICTED", `class ${ctx.medicationClass} needs its restricted-class approval`); }
      return ok();
    }
    case "verify": return ok("verification allowed under an approved policy");
    case "dispense": case "fulfil": case "substitute": case "refill": {
      if (ctx.action === "dispense" && ctx.killSwitch?.dispensing) return no("KILL_SWITCH", "dispensing kill switch is on");
      if (!r.pharmacyFulfilment.allowed && ctx.action === "fulfil") return no("NOT_PERMITTED", "pharmacy fulfilment not permitted");
      if (r.pharmacistLicence.required && ctx.pharmacistLicenceValid !== true) return no("LICENCE_REQUIRED", "valid pharmacist licence required");
      if (r.consent.requiredForPharmacySharing && ctx.patientConsentToPharmacySharing !== true) return no("CONSENT_REQUIRED", "patient consent to pharmacy data sharing required");
      if (ctx.medicationClass) { const c = controlledRule(r, ctx.medicationClass); if (c === "BLOCK") return no("CONTROLLED_BLOCKED", `class ${ctx.medicationClass} is blocked`); if (c === "RESTRICT" && !ctx.controlledRestrictedApproved) return no("CONTROLLED_RESTRICTED", `class ${ctx.medicationClass} needs its restricted-class approval`); }
      if (ctx.action === "substitute" && !r.substitution.allowed) return no("NOT_PERMITTED", "substitution not permitted");
      if (ctx.action === "refill") { if (!r.refills.allowed || (ctx.refillNumber ?? 1) > r.refills.max) return no("REFILL_LIMIT", "refill not permitted or limit reached"); }
      return ok();
    }
    case "pay": return r.payment.eligible ? ok() : no("NOT_PERMITTED", "payment not eligible");
    case "deliver": return r.delivery.allowed ? ok() : no("NOT_PERMITTED", "medication delivery is not permitted (scenario 29)");
    case "submit_national": return r.nationalSubmission.required ? ok("national submission required by policy") : no("NOT_PERMITTED", "national submission not part of this policy");
    default: return deny("UNKNOWN_ACTION", `unknown action ${String(ctx.action)}`, v.version);
  }
}
function controlledRule(r: RegulatoryConfig, cls: string): ControlledRule { return r.controlled.classes[cls] ?? r.controlled.controlledDefault; }

/** DR-01 guard for AI and analytics export paths: identifiable data leaves the policy's residency region only when the approved policy allows it. Fails closed. */
export function guardCrossBorderTransfer(ctx: Pick<PolicyContext, "registry" | "country" | "env" | "now" | "pinnedVersion">, t: { identifiable: boolean; destinationRegion: string }): PolicyDecision {
  const v = ctx.pinnedVersion !== undefined ? find(ctx.registry, ctx.country, ctx.pinnedVersion) : activeVersion(ctx.registry, ctx.country, ctx.now);
  if (!t.identifiable) return { allowed: true, code: "ALLOWED", reason: "non-identifiable data", version: v?.version };
  if (!v) return deny("UNKNOWN_POLICY", `no approved policy in force for ${ctx.country}: identifiable export refused`);
  if (ctx.env === "production" && v.legalValidation !== "VALIDATED") return deny("LEGAL_VALIDATION_PENDING", "residency policy not legally validated: identifiable export refused", v.version);
  if (t.destinationRegion.toLowerCase() === v.regulatory.residency.region.toLowerCase()) return { allowed: true, code: "ALLOWED", reason: "same region", version: v.version };
  return v.regulatory.residency.crossBorderTransferAllowed ? { allowed: true, code: "ALLOWED", reason: "cross-border allowed by approved policy", version: v.version } : deny("CROSS_BORDER_NOT_ALLOWED", `identifiable data may not leave ${v.regulatory.residency.region}`, v.version);
}
