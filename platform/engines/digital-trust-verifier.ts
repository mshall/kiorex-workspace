import type { CertificateValidator, RevocationChecker, SignatureValidator, TimestampAuthority } from "./digital-trust-validators.ts";
import { isPersonalAssurance, satisfiesAssurance, type SignatureEvidence, type TrustPolicy } from "./digital-trust-types.ts";

/**
 * Verifier lattice (DT-04, DT-05, DT-07, spec scenarios 17, 18, 40). Each check yields a verdict; the overall verdict is the MEET (worst) of all checks, so one failing check can never be outvoted.
 * Ordered worst to best:
 */
export const VERDICT_ORDER = [
  'INTEGRITY_FAILED', 'ALGORITHM_NOT_APPROVED', 'CERTIFICATE_REVOKED', 'CERTIFICATE_EXPIRED', 'CERTIFICATE_UNTRUSTED', 'NON_PRODUCTION_REFUSED', 'PERSONAL_SIGNATURE_REQUIRED', 'ASSURANCE_INSUFFICIENT',
  'REVOCATION_UNKNOWN', 'TIMESTAMP_INVALID', 'VALID_WITH_WARNINGS', 'VALID_HISTORICAL', 'VALID',
] as const;
export type VerifierVerdict = typeof VERDICT_ORDER[number];
const rank = (v: VerifierVerdict) => VERDICT_ORDER.indexOf(v);
export const meet = (a: VerifierVerdict, b: VerifierVerdict): VerifierVerdict => (rank(a) <= rank(b) ? a : b);
/** Only these verdicts mean "the signature checks out"; every other verdict fails closed. */
export const isAcceptable = (v: VerifierVerdict) => v === 'VALID' || v === 'VALID_HISTORICAL' || v === 'VALID_WITH_WARNINGS';
export interface VerifierPorts { signature: SignatureValidator; chain: CertificateValidator; revocation: RevocationChecker; timestamp: TimestampAuthority }
export interface VerificationReport { verdict: VerifierVerdict; acceptable: boolean; checks: Array<{ check: string; verdict: VerifierVerdict; note?: string }>; warnings: string[]; policyVersion: string; evaluatedAt: string; legalValidity: 'NOT_ASSESSED' }

/** Verify evidence against the CURRENT document hash and the ACTIVE policy at `now`.
 *  - integrity: signature over the current hash must be intact (a tampered document fails);
 *  - algorithm: must be in policy.approved; a `legacyVerifyOnly` algorithm still verifies, with a warning (old signatures survive algorithm migration, scenario 40);
 *  - certificate: chain to a trust anchor. Expired TODAY is fine only if a valid timestamp proves signing inside the validity window (VALID_HISTORICAL); otherwise CERTIFICATE_EXPIRED;
 *  - revocation: REVOKED always fails (conservative: no "revoked later is fine" shortcut); UNKNOWN fails closed; evidence present at signing is not enough, revocation is re-checked now;
 *  - production: any nonProduction material is refused when policy.environment is prod;
 *  - assurance: must satisfy the policy, and a personal-signature policy is never met by an org seal or lower. */
export function verifyEvidence(e: SignatureEvidence, currentDocumentSha256: string, policy: TrustPolicy, ports: VerifierPorts, now: string): VerificationReport {
  const checks: VerificationReport['checks'] = []; const warnings: string[] = [];
  const add = (check: string, verdict: VerifierVerdict, note?: string) => { checks.push({ check, verdict, note }); };

  // production refusal first: mock evidence is never production evidence
  const nonProd = e.nonProduction || e.certificate.nonProduction || e.providerKind !== 'PRODUCTION' || !!e.timestampToken?.nonProduction || !!e.revocationEvidence?.nonProduction;
  if (policy.environment === 'prod' && nonProd) add('production', 'NON_PRODUCTION_REFUSED', 'mock or sandbox material');
  else add('production', 'VALID');

  // integrity
  const sig = ports.signature.validate(e, currentDocumentSha256);
  add('integrity', sig.integrity === 'INTACT' ? 'VALID' : 'INTEGRITY_FAILED', sig.integrity);

  // algorithm
  if (policy.algorithms.approved.includes(e.signatureAlgorithm)) add('algorithm', 'VALID');
  else if (policy.algorithms.legacyVerifyOnly.includes(e.signatureAlgorithm)) { add('algorithm', 'VALID_WITH_WARNINGS', 'legacy algorithm, verify only'); warnings.push(`LEGACY_ALGORITHM:${e.signatureAlgorithm}`); }
  else add('algorithm', 'ALGORITHM_NOT_APPROVED', e.signatureAlgorithm);

  // timestamp
  let signedWithinValidity = false;
  if (e.timestampToken) {
    const ok = ports.timestamp.verify(e.timestampToken, e.documentSha256);
    if (!ok) add('timestamp', 'TIMESTAMP_INVALID');
    else { add('timestamp', 'VALID'); signedWithinValidity = e.timestampToken.genTime >= e.certificate.notBefore && e.timestampToken.genTime <= e.certificate.notAfter; }
  } else if (policy.timestampRequired) add('timestamp', 'TIMESTAMP_INVALID', 'timestamp required by policy');
  else { add('timestamp', 'VALID_WITH_WARNINGS', 'no trusted timestamp'); warnings.push('NO_TIMESTAMP'); }

  // certificate chain
  const nowChain = ports.chain.validateChain(e.certificate, now);
  if (nowChain.chain === 'TRUSTED') add('certificate', 'VALID');
  else if (nowChain.chain === 'EXPIRED') {
    if (signedWithinValidity && ports.chain.validateChain(e.certificate, e.timestampToken!.genTime).chain === 'TRUSTED') add('certificate', 'VALID_HISTORICAL', 'certificate expired after signing; timestamp proves signing inside validity');
    else add('certificate', 'CERTIFICATE_EXPIRED');
  } else if (nowChain.chain === 'NOT_YET_VALID') add('certificate', 'CERTIFICATE_EXPIRED', 'not yet valid');
  else add('certificate', 'CERTIFICATE_UNTRUSTED');
  if (policy.acceptedCertificatePolicies.length && !(e.certificate.policyOid && policy.acceptedCertificatePolicies.includes(e.certificate.policyOid))) add('certificate-policy', 'CERTIFICATE_UNTRUSTED', 'certificate policy not accepted');

  // revocation: re-checked now
  const rev = ports.revocation.check(e.certificate, now);
  add('revocation', rev.status === 'GOOD' ? 'VALID' : rev.status === 'REVOKED' ? 'CERTIFICATE_REVOKED' : 'REVOCATION_UNKNOWN', rev.status);

  // assurance and personal-signature rule
  if (policy.personalSignatureRequired && e.signer.kind !== 'PERSON') add('personal-signature', 'PERSONAL_SIGNATURE_REQUIRED', 'organisation seal does not replace a personal signature');
  else if (policy.personalSignatureRequired && !isPersonalAssurance(e.assurance)) add('personal-signature', 'PERSONAL_SIGNATURE_REQUIRED', 'assurance is not personal')
  else add('personal-signature', 'VALID');
  add('assurance', satisfiesAssurance(e.assurance, policy.requiredAssurance) ? 'VALID' : 'ASSURANCE_INSUFFICIENT', `${e.assurance} vs ${policy.requiredAssurance}`);

  const verdict = checks.reduce<VerifierVerdict>((acc, c) => meet(acc, c.verdict), 'VALID');
  return { verdict, acceptable: isAcceptable(verdict), checks, warnings, policyVersion: policy.algorithms.version, evaluatedAt: now, legalValidity: 'NOT_ASSESSED' };
}
