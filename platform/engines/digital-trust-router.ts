import type { BreakerState } from "./provider-breaker.ts";
import { checkProviderUsable } from "./digital-trust-lifecycle.ts";
import type { ProviderCapabilities } from "./digital-trust-provider.ts";
import { isPersonalAssurance, satisfiesAssurance, type DocumentClass, type ProviderKind, type ProviderLifecycle, type SignatureAssurance, type TrustEnvironment } from "./digital-trust-types.ts";

/**
 * SigningRouter (DT-10, spec section 9, scenario 19). A pure function from facts to a decision; callers supply health from the breaker and monitoring. Failover NEVER changes the doctor's signing
 * identity: when the only healthy providers are ones where the doctor holds no active, owner-verified, policy-compatible certificate, the answer is ENROLMENT_REQUIRED, never a signature.
 */
export interface RouteCandidate {
  providerId: string; kind: ProviderKind; lifecycle: ProviderLifecycle; capabilities: ProviderCapabilities;
  health: { state: 'UP' | 'DEGRADED' | 'DOWN'; breaker: BreakerState; rateLimited?: boolean };
  /** Lower first. Primary = lowest priority number. */
  priority: number; costMinor: number; currency: string;
  commercial: 'APPROVED' | 'NONE'; regulatory: 'APPROVED' | 'PENDING' | 'UNKNOWN' | 'NOT_REQUIRED';
  facilityIds?: string[];
}
export interface DoctorEnrolment { providerId: string; certificateRef: string; status: 'ACTIVE' | 'PENDING' | 'EXPIRED' | 'REVOKED'; ownerVerified: boolean; certificatePolicyOid?: string; assuranceHeld: SignatureAssurance }
export interface RouteRequest {
  environment: TrustEnvironment; country: string; jurisdiction?: string; documentClass: DocumentClass; facilityId?: string;
  requiredAssurance: SignatureAssurance; doctorId: string; enrolments: DoctorEnrolment[]; acceptedCertificatePolicies: string[];
  candidates: RouteCandidate[];
}
export type RouteDecision =
  | { decision: 'ROUTE'; providerId: string; certificateRef?: string; failover: boolean; considered: string[] }
  | { decision: 'ENROLMENT_REQUIRED'; providerId: string; reason: 'NO_ENROLMENT' | 'ENROLMENT_NOT_ACTIVE' | 'OWNER_NOT_VERIFIED' | 'CERTIFICATE_POLICY_INCOMPATIBLE' | 'ASSURANCE_NOT_HELD'; pendingSafely: true; considered: string[] }
  | { decision: 'NO_ELIGIBLE_PROVIDER'; reasons: Record<string, string>; pendingSafely: true };

const needsPersonal = (a: SignatureAssurance) => isPersonalAssurance(a);
const isHealthy = (c: RouteCandidate) => c.health.state !== 'DOWN' && c.health.breaker !== 'OPEN' && !c.health.rateLimited;

/** Eligibility: lifecycle/production gate, country, document class, capability for the required assurance, facility scope, commercial and regulatory status. Unknown = not eligible (fail closed). */
function eligibility(c: RouteCandidate, r: RouteRequest): string | undefined {
  const use = checkProviderUsable({ kind: c.kind, lifecycle: c.lifecycle }, r.environment); if (!use.ok) return use.code ?? 'NOT_USABLE';
  if (!c.capabilities.countries.includes(r.country)) return 'COUNTRY_NOT_SUPPORTED';
  if (!c.capabilities.documentClasses.includes(r.documentClass)) return 'DOCUMENT_CLASS_NOT_SUPPORTED';
  if (!satisfiesAssurance(c.capabilities.maxAssurance, r.requiredAssurance)) return 'ASSURANCE_NOT_SUPPORTED';
  if (r.requiredAssurance === 'QUALIFIED_PERSONAL' && !c.capabilities.supportsQualifiedPersonal) return 'QUALIFIED_NOT_SUPPORTED';
  if (c.facilityIds && r.facilityId && !c.facilityIds.includes(r.facilityId)) return 'FACILITY_NOT_COVERED';
  if (r.environment === 'prod') {
    if (c.commercial !== 'APPROVED') return 'NO_COMMERCIAL_AGREEMENT';
    if (c.regulatory !== 'APPROVED' && c.regulatory !== 'NOT_REQUIRED') return 'REGULATORY_STATUS_NOT_APPROVED';
  }
  return undefined;
}
type EnrolCheck = { ok: true; certificateRef?: string } | { ok: false; reason: Extract<RouteDecision, { decision: 'ENROLMENT_REQUIRED' }>['reason'] };
function enrolment(c: RouteCandidate, r: RouteRequest): EnrolCheck {
  if (!needsPersonal(r.requiredAssurance)) return { ok: true };
  const e = r.enrolments.find((x) => x.providerId === c.providerId && x.status === 'ACTIVE') ?? r.enrolments.find((x) => x.providerId === c.providerId);
  if (!e) return { ok: false, reason: 'NO_ENROLMENT' };
  if (e.status !== 'ACTIVE') return { ok: false, reason: 'ENROLMENT_NOT_ACTIVE' };
  if (!e.ownerVerified) return { ok: false, reason: 'OWNER_NOT_VERIFIED' };
  if (r.acceptedCertificatePolicies.length && !(e.certificatePolicyOid && r.acceptedCertificatePolicies.includes(e.certificatePolicyOid))) return { ok: false, reason: 'CERTIFICATE_POLICY_INCOMPATIBLE' };
  if (!satisfiesAssurance(e.assuranceHeld, r.requiredAssurance)) return { ok: false, reason: 'ASSURANCE_NOT_HELD' };
  return { ok: true, certificateRef: e.certificateRef };
}

export function routeSigning(r: RouteRequest): RouteDecision {
  const reasons: Record<string, string> = {}; const eligible: RouteCandidate[] = [];
  for (const c of r.candidates) { const why = eligibility(c, r); if (why) reasons[c.providerId] = why; else eligible.push(c); }
  if (!eligible.length) return { decision: 'NO_ELIGIBLE_PROVIDER', reasons, pendingSafely: true };
  const order = [...eligible].sort((a, b) => a.priority - b.priority || a.costMinor - b.costMinor || a.providerId.localeCompare(b.providerId));
  const primary = order[0]; const considered: string[] = [];
  let firstGap: { providerId: string; reason: Extract<RouteDecision, { decision: 'ENROLMENT_REQUIRED' }>['reason'] } | undefined;
  for (const c of order) {
    considered.push(c.providerId);
    if (!isHealthy(c)) { reasons[c.providerId] = 'UNHEALTHY'; continue; }
    const en = enrolment(c, r);
    if (en.ok) return { decision: 'ROUTE', providerId: c.providerId, certificateRef: en.certificateRef, failover: c.providerId !== primary.providerId, considered };
    firstGap ??= { providerId: c.providerId, reason: en.reason };
  }
  // A healthy provider exists but the doctor has no usable identity there: enrolment, never a silent identity switch.
  if (firstGap) return { decision: 'ENROLMENT_REQUIRED', providerId: firstGap.providerId, reason: firstGap.reason, pendingSafely: true, considered };
  return { decision: 'NO_ELIGIBLE_PROVIDER', reasons, pendingSafely: true };
}
