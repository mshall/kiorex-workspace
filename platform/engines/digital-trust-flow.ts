import { CircuitBreaker } from "./provider-breaker.ts";
import { hashKey, type IdempotencyStore } from "./provider-idempotency.ts";
import { ProviderCallError } from "./provider-types.ts";
import type { DigitalTrustProvider } from "./digital-trust-provider.ts";
import { assertProviderUsable } from "./digital-trust-lifecycle.ts";
import { authorize, beginSigning, failSigning, markOutcomeUnknown, markSigned, signingOutcome, type NonceLedger, type SigningOutcome, type SigningSession } from "./digital-trust-session.ts";
import { verifyEvidence, type VerificationReport, type VerifierPorts } from "./digital-trust-verifier.ts";
import { DigitalTrustError, type DigitalTrustErrorCode, type SignatureEvidence, type TrustPolicy } from "./digital-trust-types.ts";

/**
 * Orchestration over a provider (scenarios 19, 36): breaker + idempotency around every mutating call, and the full sign flow that can only end SIGNED after verified evidence.
 * A transport failure leaves the session PENDING (or OUTCOME_UNKNOWN when the request may have been processed); it is never recorded as signed.
 */
export interface GuardCtx { breaker: CircuitBreaker; idempotency: IdempotencyStore; tenantId: string; providerId: string; cache: Map<string, unknown> }
export const newGuard = (o: { tenantId: string; providerId: string; idempotency: IdempotencyStore; threshold?: number; cooldownMs?: number; now?: () => number }): GuardCtx =>
  ({ breaker: new CircuitBreaker(o.providerId, { threshold: o.threshold ?? 3, cooldownMs: o.cooldownMs ?? 30_000, now: o.now }), idempotency: o.idempotency, tenantId: o.tenantId, providerId: o.providerId, cache: new Map() });

const toProviderCode = (c: DigitalTrustErrorCode) => (c === 'TIMEOUT' ? 'TIMEOUT' : c === 'PROVIDER_UNAVAILABLE' ? 'PROVIDER_UNAVAILABLE' : c === 'CIRCUIT_OPEN' ? 'CIRCUIT_OPEN' : 'REJECTED') as ConstructorParameters<typeof ProviderCallError>[0];
const fromProviderCode = (c: string): DigitalTrustErrorCode => (c === 'TIMEOUT' || c === 'PROVIDER_UNAVAILABLE' || c === 'CIRCUIT_OPEN' ? c : 'INVALID_REQUEST');

/** Run a mutating provider call once per idempotency key: a repeat returns the stored result, a concurrent repeat is refused, a failure frees the key for a retry. Errors are DigitalTrustError. */
export async function guardedCall<T>(g: GuardCtx, idempotencyKey: string, fn: () => Promise<T>): Promise<T> {
  const k = { tenantId: g.tenantId, family: 'digital-trust', adapterId: g.providerId, keyHash: hashKey(g.tenantId, 'digital-trust', g.providerId, idempotencyKey) };
  const b = await g.idempotency.begin(k);
  if (!b.isNew) { if (b.record.state === 'DONE' && g.cache.has(k.keyHash)) return g.cache.get(k.keyHash) as T; throw new DigitalTrustError('INVALID_REQUEST'); }
  try {
    const r = await g.breaker.exec(async () => { try { return await fn(); } catch (e) { if (e instanceof DigitalTrustError) throw new ProviderCallError(toProviderCode(e.code), e.retryable); throw e; } });
    g.cache.set(k.keyHash, r); await g.idempotency.finish(k, 'DONE'); return r;
  } catch (e) {
    await g.idempotency.finish(k, 'FAILED');
    if (e instanceof ProviderCallError) throw new DigitalTrustError(fromProviderCode(e.code), e.retryable);
    throw e;
  }
}

export interface SignFlowInput {
  session: SigningSession; provider: DigitalTrustProvider; guard: GuardCtx; ledger: NonceLedger; policy: TrustPolicy; ports: VerifierPorts; now: string;
  /** What the doctor confirmed on screen: the hash of the exact content shown. */
  confirmedDocumentSha256: string; nonce: string; factor?: string; signerKind?: 'PERSON' | 'ORG'; reference?: string;
}
export interface SignFlowResult { session: SigningSession; outcome: SigningOutcome; evidence?: SignatureEvidence; report?: VerificationReport; error?: DigitalTrustErrorCode | string }

export async function runSigningFlow(i: SignFlowInput): Promise<SignFlowResult> {
  assertProviderUsable({ providerId: i.provider.descriptor.providerId, kind: i.provider.descriptor.kind, lifecycle: i.provider.descriptor.lifecycle }, i.policy.environment); // scenario 31: refuses a mock or sandbox in prod
  let s = i.session; const fail = (code: Parameters<typeof failSigning>[1], error?: string): SignFlowResult => { s = failSigning(s, code, i.now); return { session: s, outcome: signingOutcome(s), error }; };
  let created;
  try {
    created = await guardedCall(i.guard, `${s.sessionId}:create`, () => i.provider.createSigningSession({ idempotencyKey: `${s.sessionId}:create`, sessionId: s.sessionId, tenantId: s.tenantId, documentClass: s.documentClass, documentSha256: s.documentSha256, signerRef: s.signerId, signerKind: i.signerKind ?? 'PERSON', expiresAt: s.expiresAt, nonce: s.nonce, reference: i.reference }));
  } catch (e) { return { session: s, outcome: signingOutcome(s), error: e instanceof DigitalTrustError ? e.code : 'UNKNOWN' }; } // nothing was sent or the answer is lost before any signing: stays PENDING
  if ('status' in created && created.status === 'REFUSED') return fail('PROVIDER_REFUSED', created.code);
  const providerSessionId = (created as { providerSessionId: string }).providerSessionId;
  const a = authorize(s, { documentSha256: i.confirmedDocumentSha256, nonce: i.nonce, providerSessionId }, i.ledger, i.now); s = a.session; if (!a.ok) return { session: s, outcome: signingOutcome(s), error: a.code };
  const auth = await i.provider.obtainSigningAuthorization({ providerSessionId, documentSha256: i.confirmedDocumentSha256, nonce: i.nonce, factor: i.factor });
  if (auth.status === 'REFUSED') return fail('PROVIDER_REFUSED', auth.code);
  const b = beginSigning(s, i.now); s = b.session; if (!b.ok) return { session: s, outcome: signingOutcome(s), error: b.code };
  let res;
  try { res = await guardedCall(i.guard, `${s.sessionId}:sign`, () => i.provider.signDocument({ idempotencyKey: `${s.sessionId}:sign`, providerSessionId, authorizationRef: auth.authorizationRef, documentSha256: i.confirmedDocumentSha256 })); }
  catch (e) { s = markOutcomeUnknown(s, i.now); return { session: s, outcome: signingOutcome(s), error: e instanceof DigitalTrustError ? e.code : 'UNKNOWN' }; } // request may have been processed: UNKNOWN, never SIGNED
  if (res.status === 'REFUSED') return fail('PROVIDER_REFUSED', res.code);
  return acceptEvidence(s, res.evidence, i);
}

function acceptEvidence(s: SigningSession, evidence: SignatureEvidence, i: Pick<SignFlowInput, 'policy' | 'ports' | 'now'>): SignFlowResult {
  const report = verifyEvidence(evidence, s.documentSha256, i.policy, i.ports, i.now);
  if (!report.acceptable) { const f = failSigning(s, 'EVIDENCE_REJECTED', i.now); return { session: f, outcome: signingOutcome(f), report, error: report.verdict }; }
  const m = markSigned(s, evidence, i.now); return { session: m.session, outcome: signingOutcome(m.session), evidence: m.ok ? evidence : undefined, report, error: m.ok ? undefined : m.code };
}

/** Reconciliation job for scenario 36: ask the provider what happened to a session whose answer was lost, and settle it. Re-runnable; an unsettled session stays OUTCOME_UNKNOWN. */
export async function reconcileSession(s: SigningSession, provider: DigitalTrustProvider, policy: TrustPolicy, ports: VerifierPorts, now: string): Promise<SignFlowResult> {
  if ((s.state !== 'OUTCOME_UNKNOWN' && s.state !== 'SIGNING') || !s.providerSessionId) return { session: s, outcome: signingOutcome(s) };
  let st; try { st = await provider.getSigningStatus(s.providerSessionId); } catch (e) { return { session: s, outcome: signingOutcome(s), error: e instanceof DigitalTrustError ? e.code : 'UNKNOWN' }; }
  if ('code' in st) return { session: s, outcome: signingOutcome(s), error: st.code };
  if (st.status === 'SIGNED') {
    const ev = await provider.getSigningEvidence(s.providerSessionId); if ('code' in ev) return { session: s, outcome: signingOutcome(s), error: ev.code };
    return acceptEvidence(s, ev, { policy, ports, now });
  }
  if (st.status === 'FAILED' || st.status === 'EXPIRED' || st.status === 'CANCELLED') { const f = failSigning(s, 'RECONCILED_NOT_SIGNED', now); return { session: f, outcome: signingOutcome(f) }; }
  return { session: s, outcome: signingOutcome(s) };
}
