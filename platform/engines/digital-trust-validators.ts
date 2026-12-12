import { createHash, createHmac } from 'node:crypto';
import type { ChainValidation, SignatureValidation } from "./digital-trust-provider.ts";
import type { CertificateInfo, RevocationEvidence, SignatureEvidence, TimestampToken } from "./digital-trust-types.ts";

/**
 * Validator ports (DT-03, DT-04): provider-independent interfaces for certificate chain validation, signature validation, trusted timestamps, revocation and trust anchors, with MOCK implementations.
 * NO CUSTOM CRYPTO: a real implementation wraps a vetted library (decision open, see _docs/erx/digital-trust/trust-engine/ADR-library-decision.md). The mocks use a public, fixed, clearly named key
 * with HMAC-SHA256 from node:crypto purely to give deterministic, tamper-detecting test fixtures. They prove nothing about any real certificate and are refused in production.
 */
export interface TrustAnchor { anchorRef: string; subject: string; fingerprintSha256: string; notBefore: string; notAfter: string; nonProduction: boolean }
export interface TrustAnchorStore { list(): TrustAnchor[]; findByIssuer(issuer: string): TrustAnchor | undefined }
export interface CertificateValidator { validateChain(c: CertificateInfo, at: string): ChainValidation }
export interface SignatureValidator { validate(e: SignatureEvidence, documentSha256: string): SignatureValidation }
export interface TimestampAuthority { stamp(documentSha256: string, at: string): TimestampToken; verify(t: TimestampToken, documentSha256: string): boolean }
export interface RevocationChecker { check(c: CertificateInfo, at: string): RevocationEvidence }

// ---------------------------------------------------------------- mock material
export const MOCK_NONPROD_KEY = 'MOCK-NONPROD-PUBLIC-TEST-KEY-NOT-A-SECRET';
export const MOCK_ISSUER = 'CN=MOCK-NONPROD Root CA';
export const MOCK_ALGORITHM = 'MOCK-HMAC-SHA256';
export const MOCK_TSA_REF = 'MOCK-NONPROD-TSA';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const mac = (s: string) => createHmac('sha256', MOCK_NONPROD_KEY).update(s).digest('hex');

export type MockCertificateVariant = 'OK' | 'EXPIRED' | 'REVOKED' | 'ORG' | 'UNVERIFIED_OWNER' | 'UNTRUSTED_ISSUER';
/** Deterministic non-production certificate: the same signerRef and variant always give the same certificate. Subject always contains MOCK-NONPROD; production policy rejects it. */
export function mockCertificate(signerRef: string, variant: MockCertificateVariant = 'OK'): CertificateInfo {
  const subject = `CN=MOCK-NONPROD ${variant === 'ORG' ? 'ORG ' : ''}${signerRef}`;
  const serial = `${variant === 'REVOKED' ? 'REVOKED-' : ''}${sha(`${signerRef}|${variant}`).slice(0, 16).toUpperCase()}`;
  const issuer = variant === 'UNTRUSTED_ISSUER' ? 'CN=MOCK-NONPROD Unknown CA' : MOCK_ISSUER;
  return {
    certificateRef: `mockcert_${sha(`${signerRef}|${variant}`).slice(0, 12)}`, subject, issuer, serial, notBefore: '2026-01-01T00:00:00.000Z', notAfter: variant === 'EXPIRED' ? '2026-02-01T00:00:00.000Z' : '2028-01-01T00:00:00.000Z',
    fingerprintSha256: sha(`${subject}|${issuer}|${serial}`), subjectKind: variant === 'ORG' ? 'ORG' : 'PERSON', ownerVerified: variant !== 'UNVERIFIED_OWNER', policyOid: '2.999.1.1', nonProduction: true,
  };
}
export const mockSignatureValue = (documentSha256: string, certificateRef: string, algorithm: string) => mac(`sig|${documentSha256}|${certificateRef}|${algorithm}`);

export class MockTrustAnchorStore implements TrustAnchorStore {
  list(): TrustAnchor[] { return [{ anchorRef: 'mock-root-1', subject: MOCK_ISSUER, fingerprintSha256: sha(MOCK_ISSUER), notBefore: '2025-01-01T00:00:00.000Z', notAfter: '2035-01-01T00:00:00.000Z', nonProduction: true }]; }
  findByIssuer(issuer: string) { return this.list().find((a) => a.subject === issuer); }
}
/** A store that holds no mock anchor: what production wiring uses until a real anchor set is loaded. Empty by design, so every chain is UNTRUSTED (fail closed). */
export class EmptyTrustAnchorStore implements TrustAnchorStore { list(): TrustAnchor[] { return []; } findByIssuer() { return undefined; } }

export class MockCertificateValidator implements CertificateValidator {
  private readonly anchors: TrustAnchorStore;
  constructor(anchors: TrustAnchorStore = new MockTrustAnchorStore()) { this.anchors = anchors; }
  validateChain(c: CertificateInfo, at: string): ChainValidation {
    const a = this.anchors.findByIssuer(c.issuer);
    if (!a) return { chain: 'UNTRUSTED', nonProduction: c.nonProduction };
    if (at < c.notBefore) return { chain: 'NOT_YET_VALID', anchorRef: a.anchorRef, nonProduction: c.nonProduction };
    if (at > c.notAfter) return { chain: 'EXPIRED', anchorRef: a.anchorRef, nonProduction: c.nonProduction };
    return { chain: 'TRUSTED', anchorRef: a.anchorRef, nonProduction: c.nonProduction || a.nonProduction };
  }
}
export class MockSignatureValidator implements SignatureValidator {
  validate(e: SignatureEvidence, documentSha256: string): SignatureValidation {
    if (e.signatureAlgorithm !== MOCK_ALGORITHM) return { integrity: 'UNSUPPORTED', algorithm: e.signatureAlgorithm, nonProduction: e.nonProduction };
    const intact = e.documentSha256 === documentSha256 && e.signatureValue === mockSignatureValue(documentSha256, e.certificate.certificateRef, e.signatureAlgorithm);
    return { integrity: intact ? 'INTACT' : 'TAMPERED', algorithm: e.signatureAlgorithm, nonProduction: true };
  }
}
export class MockTimestampAuthority implements TimestampAuthority {
  stamp(documentSha256: string, at: string): TimestampToken { return { tsaRef: MOCK_TSA_REF, genTime: at, messageImprintSha256: documentSha256, token: `MOCK-TST.${mac(`tst|${documentSha256}|${at}`)}`, nonProduction: true }; }
  verify(t: TimestampToken, documentSha256: string) { return t.tsaRef === MOCK_TSA_REF && t.messageImprintSha256 === documentSha256 && t.token === `MOCK-TST.${mac(`tst|${documentSha256}|${t.genTime}`)}`; }
}
export class MockRevocationChecker implements RevocationChecker {
  /** Serials revoked after the fact (scenario 18 "certificate is revoked later"). */
  readonly revokedSerials = new Map<string, string>();
  revoke(serial: string, at: string) { this.revokedSerials.set(serial, at); }
  check(c: CertificateInfo, at: string): RevocationEvidence {
    const revokedAt = this.revokedSerials.get(c.serial) ?? (c.serial.startsWith('REVOKED-') ? c.notBefore : undefined);
    if (revokedAt !== undefined) return { method: 'MOCK', status: 'REVOKED', checkedAt: at, responderRef: 'MOCK-NONPROD-OCSP', revokedAt, nonProduction: true };
    return { method: 'MOCK', status: 'GOOD', checkedAt: at, responderRef: 'MOCK-NONPROD-OCSP', nextUpdate: at, nonProduction: true };
  }
}
/** A revocation checker that never has an answer: use to prove UNKNOWN revocation is not treated as GOOD. */
export class UnknownRevocationChecker implements RevocationChecker {
  check(_c: CertificateInfo, at: string): RevocationEvidence { return { method: 'MOCK', status: 'UNKNOWN', checkedAt: at, responderRef: 'MOCK-NONPROD-OCSP', nonProduction: true }; }
}
