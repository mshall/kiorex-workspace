import { createHash } from 'node:crypto';
import { MemoryReplay, type ReplayStore } from "./provider-idempotency.ts";
import { assertSignedWebhook, computeSignature, eventHash } from "./provider-webhook.ts";
import { ProviderCallError } from "./provider-types.ts";
import {
  allCapabilities, type AuthorizationRequest, type AuthorizationResult, type Availability, type CertificateInfoResult, type ChainValidation, type CreateSessionRequest, type CreatedSession, type DigitalTrustProvider, type ProviderDescriptor,
  type Refusal, type SealRequest, type SessionStatus, type SignRequest, type SignResult, type SignStructuredRequest, type SignatureValidation, type SignedDocument, type SigningStatus, type TimestampRequest, type WebhookEvent, type WebhookResult,
} from "./digital-trust-provider.ts";
import {
  MOCK_ALGORITHM, MockCertificateValidator, MockRevocationChecker, MockSignatureValidator, MockTimestampAuthority, mockCertificate, mockSignatureValue, type CertificateValidator, type MockCertificateVariant, type RevocationChecker, type SignatureValidator, type TimestampAuthority,
} from "./digital-trust-validators.ts";
import { DOCUMENT_CLASSES, DigitalTrustError, deriveAssurance, type CertificateInfo, type RevocationEvidence, type SignatureEvidence, type TimestampToken } from "./digital-trust-types.ts";

/**
 * Full mock signing provider (DT-12). Deterministic, in memory, every artefact marked `nonProduction: true` and `MOCK-NONPROD`. Implements all 16 operations. It can only ever be `kind: 'MOCK'`
 * with lifecycle MOCK_ONLY, so the production gate refuses it (scenario 31) and the verifier refuses its evidence in production mode.
 * Scenario switches, written as a `#suffix` in the request `reference`: #timeout (create times out), #down (unavailable), #revoked, #expired, #untrusted, #lostresponse (the provider signs but the answer never arrives), #unverified (owner not verified).
 */
export const MOCK_WEBHOOK_SECRET = 'mock-nonprod-webhook-secret-not-a-secret';
export const MOCK_PROVIDER_ID = 'mock-trust';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const SCENARIOS = ['timeout', 'down', 'revoked', 'expired', 'untrusted', 'lostresponse', 'unverified'] as const;
export type MockScenario = typeof SCENARIOS[number];
export const mockScenarioOf = (ref?: string): MockScenario | undefined => { const m = /#(timeout|down|revoked|expired|untrusted|lostresponse|unverified)\b/.exec(ref ?? ''); return m?.[1] as MockScenario | undefined; };

/** Stable JSON for structured payloads: keys sorted, no whitespace; the hash of this is what a structured signature binds. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>; return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
export const hashStructured = (payload: unknown) => sha(canonicalJson(payload));

interface MockSession { req: CreateSessionRequest; providerSessionId: string; status: SessionStatus; scenario?: MockScenario; authorizationRef?: string; evidence?: SignatureEvidence; nonceUsed: boolean }
export interface MockOptions { now?: () => string; ports?: { chain?: CertificateValidator; signature?: SignatureValidator; timestamp?: TimestampAuthority; revocation?: RevocationChecker }; replay?: ReplayStore }

export class MockDigitalTrustProvider implements DigitalTrustProvider {
  readonly descriptor: ProviderDescriptor = {
    providerId: MOCK_PROVIDER_ID, label: 'Kiorly mock signing provider (NON-PRODUCTION)', kind: 'MOCK', lifecycle: 'MOCK_ONLY', nonProduction: true,
    capabilities: { operations: allCapabilities(true), maxAssurance: 'CRYPTOGRAPHIC_SIGNATURE', supportsQualifiedPersonal: false, formats: ['MOCK_NONPROD'], algorithms: [MOCK_ALGORITHM], documentClasses: [...DOCUMENT_CLASSES], countries: ['EG', 'XX'], certificatePolicies: ['2.999.1.1'], interaction: 'BOTH' },
  };
  readonly sessions = new Map<string, MockSession>(); readonly signedByKey = new Map<string, SignatureEvidence>(); readonly revocation: MockRevocationChecker;
  private readonly now: () => string; private readonly chain: CertificateValidator; private readonly sigV: SignatureValidator; private readonly tsa: TimestampAuthority; private readonly rev: RevocationChecker; private readonly replay: ReplayStore;
  constructor(o: MockOptions = {}) {
    this.now = o.now ?? (() => '2026-12-12T10:00:00.000Z'); this.revocation = new MockRevocationChecker();
    this.chain = o.ports?.chain ?? new MockCertificateValidator(); this.sigV = o.ports?.signature ?? new MockSignatureValidator(); this.tsa = o.ports?.timestamp ?? new MockTimestampAuthority(); this.rev = o.ports?.revocation ?? this.revocation; this.replay = o.replay ?? new MemoryReplay();
  }

  private get(id: string): MockSession | undefined { return this.sessions.get(id); }
  private variant(s: MockSession | undefined): MockCertificateVariant { const sc = s?.scenario; return sc === 'revoked' ? 'REVOKED' : sc === 'expired' ? 'EXPIRED' : sc === 'untrusted' ? 'UNTRUSTED_ISSUER' : sc === 'unverified' ? 'UNVERIFIED_OWNER' : 'OK'; }
  private expired(s: MockSession) { return Date.parse(this.now()) >= Date.parse(s.req.expiresAt); }

  async createSigningSession(r: CreateSessionRequest): Promise<CreatedSession | Refusal> {
    const sc = mockScenarioOf(r.reference);
    if (sc === 'timeout') throw new DigitalTrustError('TIMEOUT', true);
    if (sc === 'down') throw new DigitalTrustError('PROVIDER_UNAVAILABLE', true);
    const providerSessionId = `mocksess_${sha(r.idempotencyKey).slice(0, 16)}`;
    const existing = this.get(providerSessionId); if (existing) return { providerSessionId, status: 'CREATED', expiresAt: existing.req.expiresAt };
    this.sessions.set(providerSessionId, { req: r, providerSessionId, status: 'CREATED', scenario: sc, nonceUsed: false });
    return { providerSessionId, status: 'CREATED', expiresAt: r.expiresAt };
  }
  async obtainSigningAuthorization(r: AuthorizationRequest): Promise<AuthorizationResult> {
    const s = this.get(r.providerSessionId); if (!s) return { status: 'REFUSED', code: 'NOT_FOUND' };
    if (s.status !== 'CREATED') return { status: 'REFUSED', code: 'SESSION_CLOSED' };
    if (this.expired(s)) { s.status = 'EXPIRED'; return { status: 'REFUSED', code: 'SESSION_EXPIRED' }; }
    if (r.documentSha256 !== s.req.documentSha256) return { status: 'REFUSED', code: 'HASH_MISMATCH' };
    if (r.nonce !== s.req.nonce || s.nonceUsed) return { status: 'REFUSED', code: 'NONCE_REUSED' };
    if (r.factor !== undefined && r.factor !== 'MOCK-OTP-000000') return { status: 'REFUSED', code: 'FACTOR_REJECTED' };
    s.nonceUsed = true; s.status = 'AUTHORIZED'; s.authorizationRef = `MOCK-SAD-${sha(`${s.providerSessionId}|${s.req.documentSha256}|${r.nonce}`).slice(0, 20)}`;
    return { status: 'AUTHORIZED', authorizationRef: s.authorizationRef };
  }
  private buildEvidence(s: MockSession, hash: string): SignResult {
    const cert = mockCertificate(s.req.signerRef, this.variant(s)); const at = this.now();
    if (at > cert.notAfter) return { status: 'REFUSED', code: 'CERTIFICATE_EXPIRED' };
    const rev = this.rev.check(cert, at); if (rev.status === 'REVOKED') return { status: 'REFUSED', code: 'CERTIFICATE_REVOKED' };
    const chain = this.chain.validateChain(cert, at);
    const evidence: SignatureEvidence = {
      evidenceId: `ev_${sha(`${s.providerSessionId}|${hash}`).slice(0, 16)}`, sessionId: s.req.sessionId, tenantId: s.req.tenantId, documentClass: s.req.documentClass, documentSha256: hash, hashAlgorithm: 'SHA-256',
      signatureAlgorithm: MOCK_ALGORITHM, format: 'MOCK_NONPROD', signatureValue: mockSignatureValue(hash, cert.certificateRef, MOCK_ALGORITHM), signer: { kind: s.req.signerKind, signerRef: s.req.signerRef }, certificate: cert,
      timestampToken: this.tsa.stamp(hash, at), revocationEvidence: rev, providerId: MOCK_PROVIDER_ID, providerLifecycleAtSigning: 'MOCK_ONLY', providerKind: 'MOCK',
      assurance: deriveAssurance({ method: 'CRYPTOGRAPHIC', certificate: { subjectKind: cert.subjectKind, ownerVerified: cert.ownerVerified, chainValid: chain.chain === 'TRUSTED', nonProduction: true }, provider: { lifecycle: 'MOCK_ONLY', kind: 'MOCK', supportsQualifiedPersonal: false } }),
      nonProduction: true, legalValidity: 'NOT_ASSESSED', createdAt: at,
    };
    return { status: 'SIGNED', evidence };
  }
  private signFor(r: { idempotencyKey: string; providerSessionId: string; authorizationRef: string }, hash: string): SignResult {
    const done = this.signedByKey.get(r.idempotencyKey); if (done) return { status: 'SIGNED', evidence: done };
    const s = this.get(r.providerSessionId); if (!s) return { status: 'REFUSED', code: 'NOT_FOUND' };
    if (this.expired(s)) { s.status = 'EXPIRED'; return { status: 'REFUSED', code: 'SESSION_EXPIRED' }; }
    if (s.status !== 'AUTHORIZED' || !s.authorizationRef || s.authorizationRef !== r.authorizationRef) return { status: 'REFUSED', code: 'NOT_AUTHORIZED' };
    if (hash !== s.req.documentSha256) return { status: 'REFUSED', code: 'HASH_MISMATCH' };
    const res = this.buildEvidence(s, hash); if (res.status === 'REFUSED') { s.status = 'FAILED'; return res; }
    s.status = 'SIGNED'; s.evidence = res.evidence; this.signedByKey.set(r.idempotencyKey, res.evidence);
    if (s.scenario === 'lostresponse') throw new DigitalTrustError('TIMEOUT', true); // the provider committed, the caller never hears
    return res;
  }
  async signDocument(r: SignRequest): Promise<SignResult> { return this.signFor(r, r.documentSha256); }
  async signStructuredPayload(r: SignStructuredRequest): Promise<SignResult> { return this.signFor(r, hashStructured(r.payload)); }
  async getSigningStatus(id: string): Promise<SigningStatus | Refusal> { const s = this.get(id); if (!s) return { status: 'REFUSED', code: 'NOT_FOUND' }; if (s.status !== 'SIGNED' && this.expired(s)) s.status = 'EXPIRED'; return { providerSessionId: id, status: s.status, evidenceId: s.evidence?.evidenceId, expiresAt: s.req.expiresAt }; }
  async getSignedDocument(id: string): Promise<SignedDocument | Refusal> { const s = this.get(id); if (!s?.evidence) return { status: 'REFUSED', code: 'NOT_FOUND' }; return { providerSessionId: id, documentSha256: s.evidence.documentSha256, contentRef: `mock://signed/${s.evidence.evidenceId}`, evidenceId: s.evidence.evidenceId }; }
  async validateSignature(e: SignatureEvidence, documentSha256: string): Promise<SignatureValidation> { return this.sigV.validate(e, documentSha256); }
  async getCertificateDetails(ref: string): Promise<CertificateInfoResult> {
    for (const s of this.sessions.values()) if (s.evidence?.certificate.certificateRef === ref) return s.evidence.certificate;
    return { status: 'REFUSED', code: 'NOT_FOUND' };
  }
  async validateCertificateChain(c: CertificateInfo, at: string): Promise<ChainValidation> { return this.chain.validateChain(c, at); }
  async checkCertificateRevocation(c: CertificateInfo, at: string): Promise<RevocationEvidence> { return this.rev.check(c, at); }
  async applyOrganizationSeal(r: SealRequest): Promise<SignResult> {
    const done = this.signedByKey.get(r.idempotencyKey); if (done) return { status: 'SIGNED', evidence: done };
    const cert = mockCertificate(r.orgRef, 'ORG'); const at = this.now(); const hash = r.documentSha256;
    const evidence: SignatureEvidence = {
      evidenceId: `ev_${sha(`seal|${r.orgRef}|${hash}`).slice(0, 16)}`, sessionId: `seal_${sha(r.idempotencyKey).slice(0, 12)}`, tenantId: r.tenantId, documentClass: r.documentClass, documentSha256: hash, hashAlgorithm: 'SHA-256',
      signatureAlgorithm: MOCK_ALGORITHM, format: 'MOCK_NONPROD', signatureValue: mockSignatureValue(hash, cert.certificateRef, MOCK_ALGORITHM), signer: { kind: 'ORG', signerRef: r.orgRef }, certificate: cert,
      timestampToken: this.tsa.stamp(hash, at), revocationEvidence: this.rev.check(cert, at), orgSealRef: `mockseal_${sha(`${r.orgRef}|${hash}`).slice(0, 12)}`, providerId: MOCK_PROVIDER_ID, providerLifecycleAtSigning: 'MOCK_ONLY', providerKind: 'MOCK',
      assurance: deriveAssurance({ method: 'ORG_SEAL' }), nonProduction: true, legalValidity: 'NOT_ASSESSED', createdAt: at,
    };
    this.signedByKey.set(r.idempotencyKey, evidence); return { status: 'SIGNED', evidence };
  }
  async requestTrustedTimestamp(r: TimestampRequest): Promise<TimestampToken> { if (mockScenarioOf(r.reference) === 'timeout') throw new DigitalTrustError('TIMEOUT', true); return this.tsa.stamp(r.documentSha256, this.now()); }
  async getSigningEvidence(id: string): Promise<SignatureEvidence | Refusal> { const s = this.get(id); return s?.evidence ?? { status: 'REFUSED', code: 'NOT_FOUND' }; }
  async cancelSigningSession(id: string): Promise<{ status: 'CANCELLED' } | Refusal> {
    const s = this.get(id); if (!s) return { status: 'REFUSED', code: 'NOT_FOUND' };
    if (s.status !== 'CREATED' && s.status !== 'AUTHORIZED') return { status: 'REFUSED', code: 'SESSION_CLOSED' };
    s.status = 'CANCELLED'; return { status: 'CANCELLED' };
  }
  async processWebhook(rawBody: string, headers: Record<string, unknown>): Promise<WebhookResult> {
    try { assertSignedWebhook({ scheme: 'hmac-sha256-hex', secret: MOCK_WEBHOOK_SECRET, rawBody, headers, signatureHeader: 'x-kiorly-mock-signature', timestampHeader: 'x-kiorly-mock-timestamp', toleranceSec: 300, signedPrefixFromTimestamp: true, nowSec: Math.floor(Date.parse(this.now()) / 1000) }); }
    catch (e) { if (e instanceof ProviderCallError) throw new DigitalTrustError('BAD_SIGNATURE'); throw e; }
    let j: Partial<WebhookEvent> & { eventId?: string }; try { j = JSON.parse(rawBody); } catch { throw new DigitalTrustError('INVALID_REQUEST'); }
    if (typeof j.eventId !== 'string' || typeof j.type !== 'string') throw new DigitalTrustError('INVALID_REQUEST');
    const event: WebhookEvent = { eventId: j.eventId, type: j.type, providerSessionId: j.providerSessionId, status: j.status };
    const first = await this.replay.firstSeen({ family: 'digital-trust', adapterId: MOCK_PROVIDER_ID, eventHash: eventHash(event.eventId) });
    return first ? { accepted: true, event, duplicate: false } : { accepted: true, event, duplicate: true };
  }
  async checkAvailability(): Promise<Availability> { return { available: true, checkedAt: this.now() }; }
}

/** Build a correctly signed mock webhook request (tests, local development). */
export function signMockWebhook(event: WebhookEvent, nowSec: number): { rawBody: string; headers: Record<string, string> } {
  const rawBody = JSON.stringify(event); const ts = String(nowSec);
  return { rawBody, headers: { 'x-kiorly-mock-timestamp': ts, 'x-kiorly-mock-signature': computeSignature('hmac-sha256-hex', MOCK_WEBHOOK_SECRET, `${ts}.${rawBody}`) } };
}
