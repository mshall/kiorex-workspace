/**
 * Kiorly Digital Trust Engine: shared vocabulary (WP1, matrix DT-01, DT-02, DT-07, DT-08). Pure types and pure functions, no I/O, no clock, no randomness.
 * Consumed by WP2 (Rx state machines), WP4 (verification gateway), WP7 (country policy) and WP9 (events, audit).
 *
 * HONESTY RULES enforced here:
 *  - `SignatureAssurance` is a closed set. A stamp, a QR code or a platform hash can never map to QUALIFIED_PERSONAL (see `deriveAssurance`, the only producer).
 *  - Nothing in this engine claims legal validity: every evidence record carries `legalValidity: 'NOT_ASSESSED'`.
 *  - Mock or sandbox material is marked `nonProduction: true` and is refused by production policy.
 */

// ---------------------------------------------------------------- document classes
export const DOCUMENT_CLASSES = [
  'PRESCRIPTION_MEDICAL', 'PRESCRIPTION_DENTAL', 'LAB_REPORT', 'RADIOLOGY_REPORT', 'MEDICAL_CERTIFICATE', 'REFERRAL', 'DISCHARGE_SUMMARY',
  'TREATMENT_PLAN', 'CONSENT', 'PROVIDER_AGREEMENT', 'INSURANCE_DOCUMENT', 'NURSING_DOCUMENT', 'OTHER_ELIGIBLE',
] as const;
export type DocumentClass = typeof DOCUMENT_CLASSES[number];
export type SignerRole = 'DOCTOR' | 'DENTIST' | 'PHARMACIST' | 'LAB_DIRECTOR' | 'RADIOLOGIST' | 'NURSE' | 'PATIENT' | 'ORG_REPRESENTATIVE';
export interface DocumentClassInfo {
  /** Roles that may personally sign this class. Empty never means "anyone": an unknown class fails closed. */
  signerRoles: SignerRole[];
  /** Prescriptions: only a licensed prescriber starts the session, AI, jobs and admins are refused. */
  isPrescription: boolean;
  /** The class normally needs a personal signature (an org seal alone is not enough) unless policy says otherwise. */
  personalSignatureDefault: boolean;
}
export const DOCUMENT_CLASS_INFO: Readonly<Record<DocumentClass, DocumentClassInfo>> = {
  PRESCRIPTION_MEDICAL: { signerRoles: ['DOCTOR'], isPrescription: true, personalSignatureDefault: true },
  PRESCRIPTION_DENTAL: { signerRoles: ['DENTIST'], isPrescription: true, personalSignatureDefault: true },
  LAB_REPORT: { signerRoles: ['LAB_DIRECTOR', 'DOCTOR'], isPrescription: false, personalSignatureDefault: true },
  RADIOLOGY_REPORT: { signerRoles: ['RADIOLOGIST'], isPrescription: false, personalSignatureDefault: true },
  MEDICAL_CERTIFICATE: { signerRoles: ['DOCTOR', 'DENTIST'], isPrescription: false, personalSignatureDefault: true },
  REFERRAL: { signerRoles: ['DOCTOR', 'DENTIST'], isPrescription: false, personalSignatureDefault: true },
  DISCHARGE_SUMMARY: { signerRoles: ['DOCTOR'], isPrescription: false, personalSignatureDefault: true },
  TREATMENT_PLAN: { signerRoles: ['DOCTOR', 'DENTIST'], isPrescription: false, personalSignatureDefault: true },
  CONSENT: { signerRoles: ['PATIENT'], isPrescription: false, personalSignatureDefault: true },
  PROVIDER_AGREEMENT: { signerRoles: ['ORG_REPRESENTATIVE'], isPrescription: false, personalSignatureDefault: false },
  INSURANCE_DOCUMENT: { signerRoles: ['DOCTOR', 'ORG_REPRESENTATIVE'], isPrescription: false, personalSignatureDefault: false },
  NURSING_DOCUMENT: { signerRoles: ['NURSE'], isPrescription: false, personalSignatureDefault: true },
  OTHER_ELIGIBLE: { signerRoles: ['DOCTOR', 'ORG_REPRESENTATIVE'], isPrescription: false, personalSignatureDefault: false },
};
export const isDocumentClass = (v: unknown): v is DocumentClass => typeof v === 'string' && (DOCUMENT_CLASSES as readonly string[]).includes(v);

// ---------------------------------------------------------------- signature assurance (closed)
export const SIGNATURE_ASSURANCES = ['VISUAL_STAMP', 'PLATFORM_APPROVAL', 'CRYPTOGRAPHIC_SIGNATURE', 'ORG_SEAL', 'QUALIFIED_PERSONAL'] as const;
export type SignatureAssurance = typeof SIGNATURE_ASSURANCES[number];
/** Strength for "at least" comparisons. ORG_SEAL sits below CRYPTOGRAPHIC_SIGNATURE for personal-signature purposes (see `satisfiesAssurance`): a seal never replaces a person. */
const RANK: Record<SignatureAssurance, number> = { VISUAL_STAMP: 0, PLATFORM_APPROVAL: 1, ORG_SEAL: 2, CRYPTOGRAPHIC_SIGNATURE: 3, QUALIFIED_PERSONAL: 4 };
const PERSONAL: ReadonlySet<SignatureAssurance> = new Set(['CRYPTOGRAPHIC_SIGNATURE', 'QUALIFIED_PERSONAL']);
export const isPersonalAssurance = (a: SignatureAssurance) => PERSONAL.has(a);
/** Does `held` meet `required`? An ORG_SEAL never satisfies a requirement that is itself personal (CRYPTOGRAPHIC_SIGNATURE or QUALIFIED_PERSONAL). */
export function satisfiesAssurance(held: SignatureAssurance, required: SignatureAssurance): boolean {
  if (PERSONAL.has(required) && !PERSONAL.has(held)) return false;
  return RANK[held] >= RANK[required];
}

/** How the signed-off artefact was produced, BEFORE any assurance is claimed. */
export type SignatureMethod = 'STAMP_IMAGE' | 'QR_CODE' | 'PLATFORM_HASH' | 'PLATFORM_APPROVAL' | 'CRYPTOGRAPHIC' | 'ORG_SEAL';
export interface AssuranceFacts {
  method: SignatureMethod;
  /** Present for CRYPTOGRAPHIC and ORG_SEAL. */
  certificate?: { subjectKind: 'PERSON' | 'ORG'; ownerVerified: boolean; chainValid: boolean; nonProduction: boolean };
  provider?: { lifecycle: ProviderLifecycle; kind: ProviderKind; supportsQualifiedPersonal: boolean };
}
/** The ONLY function that can return QUALIFIED_PERSONAL. It needs a cryptographic method, a PERSON certificate with verified ownership and a valid chain, and a real (non-mock, non-sandbox-kind) provider
 *  that declares the capability and has reached at least SANDBOX_VERIFIED. This is an engine classification, never a legal conclusion. */
export function deriveAssurance(f: AssuranceFacts): SignatureAssurance {
  switch (f.method) {
    case 'STAMP_IMAGE': case 'QR_CODE': return 'VISUAL_STAMP';
    case 'PLATFORM_HASH': case 'PLATFORM_APPROVAL': return 'PLATFORM_APPROVAL';
    case 'ORG_SEAL': return 'ORG_SEAL';
    case 'CRYPTOGRAPHIC': {
      const c = f.certificate; const p = f.provider;
      if (!c || c.subjectKind !== 'PERSON') return c?.subjectKind === 'ORG' ? 'ORG_SEAL' : 'PLATFORM_APPROVAL';
      const qualified = c.ownerVerified && c.chainValid && !c.nonProduction && !!p && p.kind === 'PRODUCTION' && p.supportsQualifiedPersonal && lifecycleAtLeast(p.lifecycle, 'SANDBOX_VERIFIED') && p.lifecycle !== 'SUSPENDED' && p.lifecycle !== 'DECOMMISSIONED';
      return qualified ? 'QUALIFIED_PERSONAL' : 'CRYPTOGRAPHIC_SIGNATURE';
    }
    default: return 'VISUAL_STAMP';
  }
}
export interface AssuranceRender { labelEn: string; labelAr: string; mayBeCalledSignature: boolean; mayBeCalledPersonalSignature: boolean; disclaimerEn: string }
/** UI wording rule table (DT-02). A renderer must use these labels; none of the lower levels may use the word "signed by Dr ..." as a personal signature. */
export const ASSURANCE_RENDER: Readonly<Record<SignatureAssurance, AssuranceRender>> = {
  VISUAL_STAMP: { labelEn: 'Visual mark (not a signature)', labelAr: 'علامة مرئية (ليست توقيعًا)', mayBeCalledSignature: false, mayBeCalledPersonalSignature: false, disclaimerEn: 'A stamp or QR code is not a digital signature.' },
  PLATFORM_APPROVAL: { labelEn: 'Approved in Kiorly (platform approval)', labelAr: 'اعتماد داخل كيورلي', mayBeCalledSignature: false, mayBeCalledPersonalSignature: false, disclaimerEn: 'A platform approval is not a certified personal signature.' },
  ORG_SEAL: { labelEn: 'Organisation electronic seal', labelAr: 'ختم إلكتروني للمنشأة', mayBeCalledSignature: false, mayBeCalledPersonalSignature: false, disclaimerEn: 'An organisation seal does not replace the doctor\'s personal signature.' },
  CRYPTOGRAPHIC_SIGNATURE: { labelEn: 'Digital signature (certificate based)', labelAr: 'توقيع رقمي (قائم على شهادة)', mayBeCalledSignature: true, mayBeCalledPersonalSignature: false, disclaimerEn: 'Cryptographic integrity only. Legal recognition depends on jurisdiction and provider status.' },
  QUALIFIED_PERSONAL: { labelEn: 'Personal digital signature (provider verified)', labelAr: 'توقيع رقمي شخصي (موثق من المزوّد)', mayBeCalledSignature: true, mayBeCalledPersonalSignature: true, disclaimerEn: 'Engine classification. Legal recognition is decided outside this software.' },
};

// ---------------------------------------------------------------- provider lifecycle (DT-11)
export const PROVIDER_LIFECYCLE = [
  'NOT_CONFIGURED', 'MOCK_ONLY', 'SANDBOX_CONFIGURED', 'SANDBOX_VERIFIED', 'SECURITY_REVIEWED', 'COMMERCIALLY_APPROVED', 'REGULATORILY_APPROVED', 'PRODUCTION_READY', 'PRODUCTION_ENABLED', 'SUSPENDED', 'DECOMMISSIONED',
] as const;
export type ProviderLifecycle = typeof PROVIDER_LIFECYCLE[number];
/** What the adapter IS (never inferred from lifecycle): a mock never reaches a vendor, a sandbox adapter talks to a vendor test system, a production adapter is the real integration. */
export type ProviderKind = 'MOCK' | 'SANDBOX' | 'PRODUCTION';
const LINEAR: ProviderLifecycle[] = ['NOT_CONFIGURED', 'MOCK_ONLY', 'SANDBOX_CONFIGURED', 'SANDBOX_VERIFIED', 'SECURITY_REVIEWED', 'COMMERCIALLY_APPROVED', 'REGULATORILY_APPROVED', 'PRODUCTION_READY', 'PRODUCTION_ENABLED'];
/** True when `a` is at or beyond `min` on the linear path. SUSPENDED and DECOMMISSIONED are never "at least" anything. */
export function lifecycleAtLeast(a: ProviderLifecycle, min: ProviderLifecycle): boolean {
  const i = LINEAR.indexOf(a); const j = LINEAR.indexOf(min); return i >= 0 && j >= 0 && i >= j;
}

// ---------------------------------------------------------------- algorithms, formats, evidence
export type SignatureFormat = 'MOCK_NONPROD' | 'JWS' | 'CMS' | 'CADES' | 'PADES_B_B' | 'PADES_B_T' | 'PADES_B_LT' | 'PADES_B_LTA';
export interface CertificateInfo {
  certificateRef: string; subject: string; issuer: string; serial: string; notBefore: string; notAfter: string; fingerprintSha256: string;
  subjectKind: 'PERSON' | 'ORG'; /** Set only by the provider after identity proofing of the certificate holder. */ ownerVerified: boolean; policyOid?: string; nonProduction: boolean;
}
export interface TimestampToken { tsaRef: string; genTime: string; messageImprintSha256: string; token: string; nonProduction: boolean }
export type RevocationStatus = 'GOOD' | 'REVOKED' | 'UNKNOWN';
export interface RevocationEvidence { method: 'OCSP' | 'CRL' | 'MOCK'; status: RevocationStatus; checkedAt: string; responderRef: string; revokedAt?: string; nextUpdate?: string; nonProduction: boolean }
export interface SignatureEvidence {
  evidenceId: string; sessionId: string; tenantId: string; documentClass: DocumentClass; documentSha256: string; hashAlgorithm: 'SHA-256';
  /** Algorithm identifiers, never hard-coded in verification paths: the policy decides which are accepted (DT-05). */
  signatureAlgorithm: string; format: SignatureFormat; signatureValue: string;
  signer: { kind: 'PERSON' | 'ORG'; signerRef: string };
  certificate: CertificateInfo; timestampToken?: TimestampToken; revocationEvidence?: RevocationEvidence;
  /** Reference to an organisation seal applied separately; it never replaces `signer`. */
  orgSealRef?: string;
  providerId: string; providerLifecycleAtSigning: ProviderLifecycle; providerKind: ProviderKind;
  assurance: SignatureAssurance; nonProduction: boolean; legalValidity: 'NOT_ASSESSED'; createdAt: string;
}

// ---------------------------------------------------------------- environments and policy
export type TrustEnvironment = 'dev' | 'test' | 'staging' | 'prod';
export interface AlgorithmPolicy {
  version: string;
  /** Accepted for NEW signatures and verification. */
  approved: string[];
  /** Accepted for verifying OLD signatures only (cryptographic agility, scenario 40); reported as a warning. */
  legacyVerifyOnly: string[];
}
export interface TrustPolicy {
  environment: TrustEnvironment;
  /** The document policy demands a personal signature (PERSONAL_SIGNATURE_REQUIRED, DT-07). */
  personalSignatureRequired: boolean;
  requiredAssurance: SignatureAssurance;
  algorithms: AlgorithmPolicy;
  /** If true a timestamp token is mandatory for VALID (otherwise its absence is a warning). */
  timestampRequired: boolean;
  /** Accepted certificate policy OIDs; empty = any. */
  acceptedCertificatePolicies: string[];
}

export type DigitalTrustErrorCode = 'TIMEOUT' | 'PROVIDER_UNAVAILABLE' | 'BAD_SIGNATURE' | 'REPLAY' | 'NOT_CONFIGURED' | 'UNSUPPORTED' | 'NOT_FOUND' | 'INVALID_REQUEST' | 'CIRCUIT_OPEN';
export class DigitalTrustError extends Error {
  readonly code: DigitalTrustErrorCode; readonly retryable: boolean;
  constructor(code: DigitalTrustErrorCode, retryable = false) { super(`DIGITAL_TRUST_${code}`); this.name = 'DigitalTrustError'; this.code = code; this.retryable = retryable; }
}
