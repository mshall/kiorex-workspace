// S12 credential-expiry rule: whether a staff member's licences and certificates allow an act (sign a radiology report, dispense, practise a visit) on a date,
// and which expiry alerts are due. Shapes follow @kiorex/contracts 1.56.0 types/credential.schema.json; Passport (kiorex-account) carries the credential claim.
// Blocking is a SAFETY control, never a flag (ADR-025): only the alerts sit behind `<vertical>.credential_alerts`. Fail-safe: an unverified, suspended,
// revoked or expired credential, or a missing one, never grants a right. Verification is recorded by a person, never inferred here.
import { addDays, assertIsoDate, compareDates, daysBetween } from "./day-math.ts";

export type CredentialKind = "PROFESSIONAL_LICENCE" | "SYNDICATE_REGISTRATION" | "SPECIALTY_CERTIFICATE" | "RADIATION_SAFETY" | "CPR_BLS" | "OTHER";
export type CredentialStatus = "UNVERIFIED" | "VERIFIED" | "EXPIRED" | "SUSPENDED" | "REVOKED";
export const CREDENTIAL_KINDS: readonly CredentialKind[] = ["PROFESSIONAL_LICENCE", "SYNDICATE_REGISTRATION", "SPECIALTY_CERTIFICATE", "RADIATION_SAFETY", "CPR_BLS", "OTHER"];
export const CREDENTIAL_STATUSES: readonly CredentialStatus[] = ["UNVERIFIED", "VERIFIED", "EXPIRED", "SUSPENDED", "REVOKED"];
export interface Credential {
  credentialId: string; orgRef: string; staffRef: string; kind: CredentialKind; issuer: string; number: string; status: CredentialStatus;
  issuedOn?: string; expiresOn?: string; verifiedBy?: string; verifiedAt?: string; documentRef?: string;
  /** Speciality or scope written on the certificate (e.g. "radiology"), used when a right needs a specific one. */ scope?: string;
}

/** The status on a date: a VERIFIED credential past its expiry date is EXPIRED, whatever the stored status says. */
export function effectiveStatus(c: Credential, on: string): CredentialStatus {
  assertIsoDate(on, "on");
  if (c.status === "SUSPENDED" || c.status === "REVOKED" || c.status === "EXPIRED") return c.status;
  if (c.expiresOn && compareDates(on, c.expiresOn) > 0) return "EXPIRED";
  if (c.issuedOn && compareDates(on, c.issuedOn) < 0) return "UNVERIFIED"; // not valid yet
  return c.status;
}

/** A right (an act a product gates) and the credentials it needs. Each requirement is one kind, optionally with a scope; `anyOf` lets one of several kinds satisfy it. */
export interface RightRule { right: string; requires: Array<{ anyOf: CredentialKind[]; scope?: string }> }
export interface RightDecision { allowed: boolean; right: string; reasons: string[]; satisfiedBy: string[]; expiresOn?: string }
/**
 * Decide whether a staff member holds a right on a date. Every requirement must be met by a VERIFIED, in-date credential of the same organisation.
 * The decision carries the earliest expiry among the credentials used, so a product can cache it no longer than that.
 */
export function decideRight(rule: RightRule, credentials: Credential[], q: { orgRef: string; staffRef: string; on: string }): RightDecision {
  const mine = credentials.filter((c) => c.orgRef === q.orgRef && c.staffRef === q.staffRef);
  const reasons: string[] = []; const used: Credential[] = [];
  for (const req of rule.requires) {
    const cands = mine.filter((c) => req.anyOf.includes(c.kind) && (!req.scope || c.scope === req.scope));
    const good = cands.filter((c) => effectiveStatus(c, q.on) === "VERIFIED").sort((a, b) => (a.expiresOn && b.expiresOn ? compareDates(b.expiresOn, a.expiresOn) : a.expiresOn ? 1 : -1));
    if (good[0]) { used.push(good[0]); continue; }
    const want = `${req.anyOf.join(" or ")}${req.scope ? ` (${req.scope})` : ""}`;
    reasons.push(cands.length ? `${want}: ${cands.map((c) => effectiveStatus(c, q.on)).join(", ")}` : `${want}: none on file`);
  }
  const exp = used.map((c) => c.expiresOn).filter((x): x is string => !!x).sort(compareDates)[0];
  return { allowed: reasons.length === 0, right: rule.right, reasons, satisfiedBy: used.map((c) => c.credentialId), ...(exp ? { expiresOn: exp } : {}) };
}

export interface ExpiryAlert { credentialId: string; orgRef: string; staffRef: string; kind: CredentialKind; expiresOn: string; daysLeft: number; threshold: number; level: "NOTICE" | "WARNING" | "EXPIRED"; dedupeKey: string }
export const DEFAULT_ALERT_DAYS: readonly number[] = [90, 60, 30, 7, 0];
/**
 * Alerts due on a date: for each credential the tightest threshold it has crossed (90, 60, 30, 7 days, then expired). The dedupe key is per credential, expiry date
 * and threshold, so a daily job raises each alert once and a renewed credential (new expiry date) starts again.
 */
export function expiryAlerts(credentials: Credential[], orgRef: string, on: string, thresholds: readonly number[] = DEFAULT_ALERT_DAYS): ExpiryAlert[] {
  assertIsoDate(on, "on"); const t = [...thresholds].sort((a, b) => a - b); const out: ExpiryAlert[] = [];
  for (const c of credentials) {
    if (c.orgRef !== orgRef || !c.expiresOn || c.status === "REVOKED") continue;
    const left = daysBetween(on, c.expiresOn);
    const th = left < 0 ? -1 : t.find((x) => left <= x); if (th === undefined) continue;
    const level = left < 0 ? "EXPIRED" : left <= 30 ? "WARNING" : "NOTICE";
    out.push({ credentialId: c.credentialId, orgRef, staffRef: c.staffRef, kind: c.kind, expiresOn: c.expiresOn, daysLeft: left, threshold: th, level, dedupeKey: `cred:${c.credentialId}:${c.expiresOn}:${th}` });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Records a person's verification of a credential they checked against the issuer; refuses self-verification and verification of an expired document. */
export function verify(c: Credential, by: { verifierRef: string; at: string; on: string }): Credential {
  if (by.verifierRef === c.staffRef) throw new Error("a staff member cannot verify their own credential");
  if (c.status === "REVOKED" || c.status === "SUSPENDED") throw new Error(`credential is ${c.status}`);
  if (c.expiresOn && compareDates(by.on, c.expiresOn) > 0) throw new Error("credential already expired");
  return { ...c, status: "VERIFIED", verifiedBy: by.verifierRef, verifiedAt: by.at };
}

/** The renewal window: on or after `days` before expiry a renewal may be uploaded without losing the current right. */
export const renewalOpensOn = (c: Credential, days = 90): string | null => (c.expiresOn ? addDays(c.expiresOn, -days) : null);

// ─────────────────────────────── provider onboarding lifecycle (ADR-109) ───────────────────────────────
/** Onboarding reminder offsets (days before expiry). The policy pack can set its own (ResolvedPolicy.credentialReminderDays); pass them to expiryAlerts. */
export const ONBOARDING_REMINDER_DAYS: readonly number[] = [90, 60, 30, 14, 7, 0];
export interface CapabilityRule { capability: string; requires: RightRule["requires"] }
export interface CapabilityRestrictions {
  allowed: string[]; restricted: Array<{ capability: string; reasons: string[]; expiresOn?: string }>;
  /** Credential gaps narrow capabilities; they never suspend the whole organisation (a suspension is a separate, human decision). */
  organisationSuspended: false;
}
/**
 * Which capabilities a staff member (or the organisation's responsible professional) keeps on a date: each capability is decided on its own credentials,
 * so an expired radiation-safety certificate restricts imaging and nothing else.
 */
export function capabilityRestrictions(rules: readonly CapabilityRule[], credentials: Credential[], q: { orgRef: string; staffRef: string; on: string }): CapabilityRestrictions {
  const allowed: string[] = []; const restricted: CapabilityRestrictions["restricted"] = [];
  for (const r of rules) {
    const d = decideRight({ right: r.capability, requires: r.requires }, credentials, q);
    if (d.allowed) allowed.push(r.capability); else restricted.push({ capability: r.capability, reasons: d.reasons });
  }
  return { allowed: allowed.sort(), restricted: restricted.sort((a, b) => (a.capability < b.capability ? -1 : 1)), organisationSuspended: false };
}
