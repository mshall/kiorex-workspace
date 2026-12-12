import type { CertificateInfo, DocumentClass, ProviderKind, ProviderLifecycle, RevocationEvidence, SignatureAssurance, SignatureEvidence, SignatureFormat, TimestampToken } from "./digital-trust-types.ts";

/**
 * `DigitalTrustProvider`: the single port a clinical service sees (DT-08). No clinical service imports a vendor. Spec section 8 lists 16 operations; each has a capability flag so routing
 * never assumes every provider does everything. Adapters throw `DigitalTrustError` for transport problems (timeout, unavailable, bad webhook signature, replay) and RETURN a typed refusal for
 * business outcomes (revoked certificate, wrong hash), so a caller cannot confuse "provider said no" with "provider unreachable".
 */
export const DIGITAL_TRUST_OPERATIONS = [
  'createSigningSession', 'obtainSigningAuthorization', 'signDocument', 'signStructuredPayload', 'getSigningStatus', 'getSignedDocument', 'validateSignature', 'getCertificateDetails',
  'validateCertificateChain', 'checkCertificateRevocation', 'applyOrganizationSeal', 'requestTrustedTimestamp', 'getSigningEvidence', 'cancelSigningSession', 'processWebhook', 'checkAvailability',
] as const;
export type DigitalTrustOperation = typeof DIGITAL_TRUST_OPERATIONS[number];
export type CapabilityFlags = Record<DigitalTrustOperation, boolean>;
export interface ProviderCapabilities {
  operations: CapabilityFlags;
  /** Highest assurance the provider can produce (QUALIFIED_PERSONAL only for a provider that proves it). */
  maxAssurance: SignatureAssurance;
  supportsQualifiedPersonal: boolean;
  formats: SignatureFormat[];
  algorithms: string[];
  documentClasses: DocumentClass[];
  countries: string[];
  certificatePolicies: string[];
  interaction: 'SYNC' | 'ASYNC' | 'BOTH';
}
export interface ProviderDescriptor { providerId: string; label: string; kind: ProviderKind; lifecycle: ProviderLifecycle; /** Always true for a mock: production policy refuses it. */ nonProduction: boolean; capabilities: ProviderCapabilities }

export type SessionStatus = 'CREATED' | 'AUTHORIZED' | 'SIGNED' | 'FAILED' | 'EXPIRED' | 'CANCELLED';
export interface CreateSessionRequest { idempotencyKey: string; /** The engine's own session id (DigitalTrust signing session), echoed into evidence. */ sessionId: string; tenantId: string; documentClass: DocumentClass; documentSha256: string; signerRef: string; signerKind: 'PERSON' | 'ORG'; expiresAt: string; nonce: string; /** Free text; the mock reads `#scenario` suffixes here. */ reference?: string }
export interface CreatedSession { providerSessionId: string; status: 'CREATED'; expiresAt: string }
export interface AuthorizationRequest { providerSessionId: string; documentSha256: string; nonce: string; /** One-time code or MFA proof the provider verified out of band; opaque to the engine. */ factor?: string }
export type AuthorizationResult = { status: 'AUTHORIZED'; authorizationRef: string } | Refusal;
export interface SignRequest { idempotencyKey: string; providerSessionId: string; authorizationRef: string; documentSha256: string }
export interface SignStructuredRequest { idempotencyKey: string; providerSessionId: string; authorizationRef: string; payload: unknown }
export type RefusalCode = 'SESSION_EXPIRED' | 'HASH_MISMATCH' | 'NONCE_REUSED' | 'CERTIFICATE_REVOKED' | 'CERTIFICATE_EXPIRED' | 'NOT_AUTHORIZED' | 'NOT_FOUND' | 'ENROLMENT_REQUIRED' | 'UNSUPPORTED' | 'SESSION_CLOSED' | 'FACTOR_REJECTED';
export interface Refusal { status: 'REFUSED'; code: RefusalCode }
export type SignResult = { status: 'SIGNED'; evidence: SignatureEvidence } | Refusal;
export interface SigningStatus { providerSessionId: string; status: SessionStatus; evidenceId?: string; expiresAt: string }
export interface SignedDocument { providerSessionId: string; documentSha256: string; contentRef: string; evidenceId: string }
export interface SignatureValidation { integrity: 'INTACT' | 'TAMPERED' | 'UNSUPPORTED'; algorithm: string; nonProduction: boolean }
export interface ChainValidation { chain: 'TRUSTED' | 'UNTRUSTED' | 'EXPIRED' | 'NOT_YET_VALID'; anchorRef?: string; nonProduction: boolean }
export interface SealRequest { idempotencyKey: string; tenantId: string; documentClass: DocumentClass; documentSha256: string; orgRef: string; reference?: string }
export interface TimestampRequest { idempotencyKey: string; documentSha256: string; reference?: string }
export interface WebhookEvent { eventId: string; type: string; providerSessionId?: string; status?: SessionStatus }
export type WebhookResult = { accepted: true; event: WebhookEvent; duplicate: false } | { accepted: true; event: WebhookEvent; duplicate: true };
export type CertificateInfoResult = CertificateInfo | Refusal;
export interface Availability { available: boolean; code?: string; checkedAt: string }

export interface DigitalTrustProvider {
  readonly descriptor: ProviderDescriptor;
  createSigningSession(r: CreateSessionRequest): Promise<CreatedSession | Refusal>;
  obtainSigningAuthorization(r: AuthorizationRequest): Promise<AuthorizationResult>;
  signDocument(r: SignRequest): Promise<SignResult>;
  signStructuredPayload(r: SignStructuredRequest): Promise<SignResult>;
  getSigningStatus(providerSessionId: string): Promise<SigningStatus | Refusal>;
  getSignedDocument(providerSessionId: string): Promise<SignedDocument | Refusal>;
  validateSignature(e: SignatureEvidence, documentSha256: string): Promise<SignatureValidation>;
  getCertificateDetails(certificateRef: string): Promise<CertificateInfoResult>;
  validateCertificateChain(c: CertificateInfo, at: string): Promise<ChainValidation>;
  checkCertificateRevocation(c: CertificateInfo, at: string): Promise<RevocationEvidence>;
  applyOrganizationSeal(r: SealRequest): Promise<SignResult>;
  requestTrustedTimestamp(r: TimestampRequest): Promise<TimestampToken>;
  getSigningEvidence(providerSessionId: string): Promise<SignatureEvidence | Refusal>;
  cancelSigningSession(providerSessionId: string): Promise<{ status: 'CANCELLED' } | Refusal>;
  processWebhook(rawBody: string, headers: Record<string, unknown>): Promise<WebhookResult>;
  checkAvailability(): Promise<Availability>;
}

/** Every operation the provider claims (capability flag true) must exist as a function: used by contract tests and by adapter registration. */
export function missingOperations(p: DigitalTrustProvider): DigitalTrustOperation[] {
  return DIGITAL_TRUST_OPERATIONS.filter((op) => typeof (p as unknown as Record<string, unknown>)[op] !== 'function');
}
export const allCapabilities = (v: boolean): CapabilityFlags => Object.fromEntries(DIGITAL_TRUST_OPERATIONS.map((o) => [o, v])) as CapabilityFlags;
