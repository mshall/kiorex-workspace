import { DOCUMENT_CLASS_INFO, type DocumentClass, type SignatureEvidence, type SignerRole } from "./digital-trust-types.ts";

/**
 * Signing session state machine (DT-06, spec scenarios 19, 36). Pure: every function returns a new session. The session binds the EXACT document hash, a one-time nonce, an expiry and the doctor.
 * A failed, expired or unknown outcome is never "signed": `signingOutcome` is the only thing an Rx flow may read, and it says SIGNED only after verified evidence for the same hash was recorded.
 */
export type ActorKind = 'USER' | 'AI' | 'JOB' | 'ADMIN' | 'OPS' | 'STAFF';
export interface Actor { kind: ActorKind; id: string; role?: SignerRole; /** From the clinician-verification module, not from the request. */ licenseActive?: boolean; prescribingAuthority?: boolean }
export type SessionState = 'CREATED' | 'AUTHORIZED' | 'SIGNING' | 'OUTCOME_UNKNOWN' | 'SIGNED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
export type FailureCode = 'HASH_MISMATCH' | 'NONCE_REPLAY' | 'NONCE_MISMATCH' | 'SESSION_EXPIRED' | 'PROVIDER_REFUSED' | 'EVIDENCE_REJECTED' | 'CANCELLED_BY_CALLER' | 'RECONCILED_NOT_SIGNED';
export interface SigningSession {
  sessionId: string; tenantId: string; documentClass: DocumentClass; documentSha256: string; nonce: string; signerId: string; signerRole: SignerRole; providerId: string; providerSessionId?: string;
  createdAt: string; expiresAt: string; state: SessionState; failure?: FailureCode; evidenceId?: string; history: Array<{ at: string; from: SessionState; to: SessionState; note?: string }>;
}
export type StartRefusal = 'ACTOR_NOT_ALLOWED' | 'AI_ACTOR_REFUSED' | 'AUTOMATED_ACTOR_REFUSED' | 'ADMIN_ACTOR_REFUSED' | 'ROLE_NOT_ALLOWED_FOR_CLASS' | 'LICENSE_NOT_ACTIVE' | 'NO_PRESCRIBING_AUTHORITY' | 'SIGNER_IS_NOT_ACTOR' | 'BAD_HASH' | 'BAD_EXPIRY' | 'MISSING_NONCE';
export type StartResult = { ok: true; session: SigningSession } | { ok: false; code: StartRefusal };
export interface StartInput { sessionId: string; tenantId: string; documentClass: DocumentClass; documentSha256: string; nonce: string; actor: Actor; signerId: string; providerId: string; now: string; ttlSeconds: number }
const SHA256_HEX = /^[0-9a-f]{64}$/;
export const MAX_SESSION_TTL_SECONDS = 900;

/** Who may start a session. Prescriptions: a human user in a prescriber role with an active licence and prescribing authority, signing for THEMSELVES. AI, jobs, admins, ops and unverified staff are refused
 *  for every class that needs a personal signature (all clinical classes); the guard is the same for every document class so a new class cannot open a back door. */
export function startSession(i: StartInput): StartResult {
  const info = DOCUMENT_CLASS_INFO[i.documentClass];
  if (!info) return { ok: false, code: 'ROLE_NOT_ALLOWED_FOR_CLASS' };
  if (i.actor.kind === 'AI') return { ok: false, code: 'AI_ACTOR_REFUSED' };
  if (i.actor.kind === 'JOB') return { ok: false, code: 'AUTOMATED_ACTOR_REFUSED' };
  if (i.actor.kind === 'ADMIN' || i.actor.kind === 'OPS') return { ok: false, code: 'ADMIN_ACTOR_REFUSED' };
  if (i.actor.kind !== 'USER') return { ok: false, code: 'ACTOR_NOT_ALLOWED' };
  if (!i.actor.role || !info.signerRoles.includes(i.actor.role)) return { ok: false, code: 'ROLE_NOT_ALLOWED_FOR_CLASS' };
  if (i.actor.id !== i.signerId) return { ok: false, code: 'SIGNER_IS_NOT_ACTOR' };
  if (info.isPrescription) {
    if (i.actor.licenseActive !== true) return { ok: false, code: 'LICENSE_NOT_ACTIVE' };
    if (i.actor.prescribingAuthority !== true) return { ok: false, code: 'NO_PRESCRIBING_AUTHORITY' };
  }
  if (!SHA256_HEX.test(i.documentSha256)) return { ok: false, code: 'BAD_HASH' };
  if (!i.nonce || i.nonce.length < 16) return { ok: false, code: 'MISSING_NONCE' };
  if (!(i.ttlSeconds > 0 && i.ttlSeconds <= MAX_SESSION_TTL_SECONDS)) return { ok: false, code: 'BAD_EXPIRY' };
  const expiresAt = new Date(Date.parse(i.now) + i.ttlSeconds * 1000).toISOString();
  return { ok: true, session: { sessionId: i.sessionId, tenantId: i.tenantId, documentClass: i.documentClass, documentSha256: i.documentSha256, nonce: i.nonce, signerId: i.signerId, signerRole: i.actor.role, providerId: i.providerId, createdAt: i.now, expiresAt, state: 'CREATED', history: [] } };
}

/** One-time nonce ledger (replay prevention). `consume` is true exactly once per nonce. */
export interface NonceLedger { consume(tenantId: string, nonce: string): boolean }
export class MemoryNonceLedger implements NonceLedger {
  private readonly used = new Set<string>();
  consume(tenantId: string, nonce: string) { const k = `${tenantId}|${nonce}`; if (this.used.has(k)) return false; this.used.add(k); return true; }
}

const move = (s: SigningSession, to: SessionState, at: string, patch: Partial<SigningSession> = {}, note?: string): SigningSession => ({ ...s, ...patch, state: to, history: [...s.history, { at, from: s.state, to, note }] });
const isOpen = (s: SigningSession) => s.state === 'CREATED' || s.state === 'AUTHORIZED' || s.state === 'SIGNING';
export const isExpired = (s: SigningSession, now: string) => Date.parse(now) >= Date.parse(s.expiresAt);

/** Lazy expiry: any step on an open, expired session turns it EXPIRED. */
export function expireIfDue(s: SigningSession, now: string): SigningSession { return isOpen(s) && isExpired(s, now) ? move(s, 'EXPIRED', now, { failure: 'SESSION_EXPIRED' }) : s; }
export type StepResult = { ok: true; session: SigningSession } | { ok: false; session: SigningSession; code: FailureCode };

/** The doctor authorises the exact content: the hash must equal the bound hash and the nonce must be the session's and unused. Any mismatch fails the session (it cannot be retried with other content). */
export function authorize(s: SigningSession, p: { documentSha256: string; nonce: string; providerSessionId: string }, ledger: NonceLedger, now: string): StepResult {
  const e = expireIfDue(s, now); if (e.state === 'EXPIRED') return { ok: false, session: e, code: 'SESSION_EXPIRED' };
  if (e.state !== 'CREATED') return { ok: false, session: e, code: 'PROVIDER_REFUSED' };
  if (p.documentSha256 !== e.documentSha256) return { ok: false, session: move(e, 'FAILED', now, { failure: 'HASH_MISMATCH' }), code: 'HASH_MISMATCH' };
  if (p.nonce !== e.nonce) return { ok: false, session: move(e, 'FAILED', now, { failure: 'NONCE_MISMATCH' }), code: 'NONCE_MISMATCH' };
  if (!ledger.consume(e.tenantId, p.nonce)) return { ok: false, session: move(e, 'FAILED', now, { failure: 'NONCE_REPLAY' }), code: 'NONCE_REPLAY' };
  return { ok: true, session: move(e, 'AUTHORIZED', now, { providerSessionId: p.providerSessionId }) };
}
export function beginSigning(s: SigningSession, now: string): StepResult {
  const e = expireIfDue(s, now); if (e.state === 'EXPIRED') return { ok: false, session: e, code: 'SESSION_EXPIRED' };
  if (e.state !== 'AUTHORIZED') return { ok: false, session: e, code: 'PROVIDER_REFUSED' };
  return { ok: true, session: move(e, 'SIGNING', now) };
}
/** The provider answered with a refusal or the evidence failed the caller's checks: FAILED, never SIGNED. */
export function failSigning(s: SigningSession, code: FailureCode, now: string): SigningSession { return isOpen(s) || s.state === 'OUTCOME_UNKNOWN' ? move(s, 'FAILED', now, { failure: code }) : s; }
/** The provider response was lost (timeout after the request left): outcome UNKNOWN until reconciled. NOT signed, NOT failed (scenario 36). */
export function markOutcomeUnknown(s: SigningSession, now: string): SigningSession { return s.state === 'SIGNING' ? move(s, 'OUTCOME_UNKNOWN', now) : s; }
/** Record verified evidence. The evidence must be for THIS session, tenant and hash, and must not be a refused assurance; otherwise the session fails. */
export function markSigned(s: SigningSession, e: SignatureEvidence, now: string): StepResult {
  if (s.state !== 'SIGNING' && s.state !== 'OUTCOME_UNKNOWN') return { ok: false, session: s, code: 'EVIDENCE_REJECTED' };
  if (e.documentSha256 !== s.documentSha256 || e.sessionId !== s.sessionId || e.tenantId !== s.tenantId || e.signer.signerRef !== s.signerId) return { ok: false, session: move(s, 'FAILED', now, { failure: 'EVIDENCE_REJECTED' }), code: 'EVIDENCE_REJECTED' };
  return { ok: true, session: move(s, 'SIGNED', now, { evidenceId: e.evidenceId }) };
}
export function cancel(s: SigningSession, now: string): SigningSession { return s.state === 'CREATED' || s.state === 'AUTHORIZED' ? move(s, 'CANCELLED', now, { failure: 'CANCELLED_BY_CALLER' }) : s; }

/** What the prescription flow may store. `SIGNATURE_FAILED` for every non-success terminal state, `PENDING` while open or unknown; `SIGNED` only from a SIGNED session with evidence. */
export type SigningOutcome = 'PENDING' | 'SIGNED' | 'SIGNATURE_FAILED';
export function signingOutcome(s: SigningSession): SigningOutcome {
  if (s.state === 'SIGNED' && s.evidenceId) return 'SIGNED';
  if (s.state === 'FAILED' || s.state === 'EXPIRED' || s.state === 'CANCELLED') return 'SIGNATURE_FAILED';
  return 'PENDING';
}
