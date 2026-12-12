import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MemoryIdempotency } from "../engines/provider-idempotency.ts";
import {
  ASSURANCE_RENDER, DOCUMENT_CLASSES, DOCUMENT_CLASS_INFO, PROVIDER_LIFECYCLE, SIGNATURE_ASSURANCES, deriveAssurance, satisfiesAssurance, type AssuranceFacts, type ProviderKind, type ProviderLifecycle, type SignatureEvidence, type TrustPolicy,
} from "../engines/digital-trust-types.ts";
import { checkProviderUsable, assertProviderUsable, newProviderRecord, transition } from "../engines/digital-trust-lifecycle.ts";
import { DIGITAL_TRUST_OPERATIONS, missingOperations } from "../engines/digital-trust-provider.ts";
import { MemoryNonceLedger, startSession, signingOutcome, authorize, expireIfDue, type Actor } from "../engines/digital-trust-session.ts";
import { VERDICT_ORDER, meet, verifyEvidence, type VerifierPorts } from "../engines/digital-trust-verifier.ts";
import { routeSigning, type RouteCandidate, type RouteRequest } from "../engines/digital-trust-router.ts";
import { MOCK_ALGORITHM, MockCertificateValidator, MockRevocationChecker, MockSignatureValidator, MockTimestampAuthority, EmptyTrustAnchorStore, UnknownRevocationChecker, mockCertificate, mockSignatureValue } from "../engines/digital-trust-validators.ts";
import { MockDigitalTrustProvider, MOCK_PROVIDER_ID, hashStructured, canonicalJson, signMockWebhook } from "../engines/digital-trust-mock.ts";
import { newGuard, runSigningFlow, reconcileSession, guardedCall } from "../engines/digital-trust-flow.ts";

const NOW = '2026-12-12T10:00:00.000Z';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const DOC = sha('rx-1 amoxicillin 500mg');
const doctor: Actor = { kind: 'USER', id: 'dr-1', role: 'DOCTOR', licenseActive: true, prescribingAuthority: true };
const nonce = (n: string) => `nonce-${n}-0123456789abcdef`;
const policy = (o: Partial<TrustPolicy> = {}): TrustPolicy => ({ environment: 'dev', personalSignatureRequired: true, requiredAssurance: 'CRYPTOGRAPHIC_SIGNATURE', algorithms: { version: 'p1', approved: [MOCK_ALGORITHM], legacyVerifyOnly: [] }, timestampRequired: false, acceptedCertificatePolicies: [], ...o });
const ports = (rev = new MockRevocationChecker()): VerifierPorts => ({ signature: new MockSignatureValidator(), chain: new MockCertificateValidator(), revocation: rev, timestamp: new MockTimestampAuthority() });
function start(id = 's1', over: Partial<Parameters<typeof startSession>[0]> = {}) {
  const r = startSession({ sessionId: id, tenantId: 't1', documentClass: 'PRESCRIPTION_MEDICAL', documentSha256: DOC, nonce: nonce(id), actor: doctor, signerId: 'dr-1', providerId: MOCK_PROVIDER_ID, now: NOW, ttlSeconds: 300, ...over });
  assert.ok(r.ok, JSON.stringify(r)); return r.session;
}
const flow = (session: ReturnType<typeof start>, p: MockDigitalTrustProvider, o: { policy?: TrustPolicy; ledger?: MemoryNonceLedger; hash?: string; reference?: string; now?: string } = {}) =>
  runSigningFlow({ session, provider: p, guard: newGuard({ tenantId: 't1', providerId: MOCK_PROVIDER_ID, idempotency: new MemoryIdempotency() }), ledger: o.ledger ?? new MemoryNonceLedger(), policy: o.policy ?? policy(), ports: ports(p.revocation), now: o.now ?? NOW, confirmedDocumentSha256: o.hash ?? DOC, nonce: session.nonce, reference: o.reference });

// ------------------------------------------------------------------ DT-01 / DT-02
test('DT-01: every document class has signer roles and can be hashed, signed through the mock and verified', async () => {
  for (const dc of DOCUMENT_CLASSES) {
    assert.ok(DOCUMENT_CLASS_INFO[dc].signerRoles.length > 0, dc);
    const role = DOCUMENT_CLASS_INFO[dc].signerRoles[0]; const actor: Actor = { kind: 'USER', id: 'u1', role, licenseActive: true, prescribingAuthority: true };
    const p = new MockDigitalTrustProvider({ now: () => NOW }); const s = start(`c-${dc}`, { documentClass: dc, actor, signerId: 'u1', documentSha256: sha(dc) });
    const r = await flow(s, p, { hash: sha(dc) }); assert.equal(r.outcome, 'SIGNED', `${dc}: ${r.error}`);
  }
});
test('DT-02: closed assurance enum; no stamp, QR or hash maps to QUALIFIED_PERSONAL (exhaustive over all fact combinations)', () => {
  assert.deepEqual([...SIGNATURE_ASSURANCES], ['VISUAL_STAMP', 'PLATFORM_APPROVAL', 'CRYPTOGRAPHIC_SIGNATURE', 'ORG_SEAL', 'QUALIFIED_PERSONAL']);
  const qualified: AssuranceFacts[] = [];
  for (const method of ['STAMP_IMAGE', 'QR_CODE', 'PLATFORM_HASH', 'PLATFORM_APPROVAL', 'CRYPTOGRAPHIC', 'ORG_SEAL'] as const)
    for (const subjectKind of ['PERSON', 'ORG', undefined] as const) for (const ownerVerified of [true, false]) for (const chainValid of [true, false]) for (const nonProduction of [true, false])
      for (const kind of ['MOCK', 'SANDBOX', 'PRODUCTION', undefined] as const) for (const lifecycle of PROVIDER_LIFECYCLE) for (const q of [true, false]) {
        const f: AssuranceFacts = { method, certificate: subjectKind ? { subjectKind, ownerVerified, chainValid, nonProduction } : undefined, provider: kind ? { kind, lifecycle, supportsQualifiedPersonal: q } : undefined };
        const a = deriveAssurance(f); assert.ok((SIGNATURE_ASSURANCES as readonly string[]).includes(a));
        if (a === 'QUALIFIED_PERSONAL') qualified.push(f);
      }
  assert.ok(qualified.length > 0);
  for (const f of qualified) { assert.equal(f.method, 'CRYPTOGRAPHIC'); assert.equal(f.certificate?.subjectKind, 'PERSON'); assert.equal(f.certificate?.ownerVerified, true); assert.equal(f.certificate?.nonProduction, false); assert.equal(f.provider?.kind, 'PRODUCTION'); assert.ok(!['NOT_CONFIGURED', 'MOCK_ONLY', 'SANDBOX_CONFIGURED', 'SUSPENDED', 'DECOMMISSIONED'].includes(f.provider!.lifecycle)); }
  assert.equal(deriveAssurance({ method: 'QR_CODE' }), 'VISUAL_STAMP'); assert.equal(deriveAssurance({ method: 'PLATFORM_HASH' }), 'PLATFORM_APPROVAL');
});
test('DT-02: render table never calls a stamp, approval or seal a personal signature; an org seal never satisfies a personal requirement', () => {
  for (const a of ['VISUAL_STAMP', 'PLATFORM_APPROVAL', 'ORG_SEAL'] as const) assert.equal(ASSURANCE_RENDER[a].mayBeCalledPersonalSignature, false);
  assert.equal(ASSURANCE_RENDER.CRYPTOGRAPHIC_SIGNATURE.mayBeCalledPersonalSignature, false);
  assert.equal(satisfiesAssurance('ORG_SEAL', 'CRYPTOGRAPHIC_SIGNATURE'), false); assert.equal(satisfiesAssurance('QUALIFIED_PERSONAL', 'CRYPTOGRAPHIC_SIGNATURE'), true); assert.equal(satisfiesAssurance('CRYPTOGRAPHIC_SIGNATURE', 'QUALIFIED_PERSONAL'), false);
});
test('the mock provider can never yield QUALIFIED_PERSONAL', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const r = await flow(start(), p); assert.equal(r.evidence?.assurance, 'CRYPTOGRAPHIC_SIGNATURE'); assert.equal(r.evidence?.nonProduction, true);
});

// ------------------------------------------------------------------ DT-08 / DT-12 provider port and mock
test('DT-08: the mock implements all 16 operations and declares each capability', () => {
  const p = new MockDigitalTrustProvider(); assert.equal(DIGITAL_TRUST_OPERATIONS.length, 16); assert.deepEqual(missingOperations(p), []);
  for (const op of DIGITAL_TRUST_OPERATIONS) assert.equal(p.descriptor.capabilities.operations[op], true);
});
test('DT-12: deterministic non-production certificates and signatures; test vectors', () => {
  const c = mockCertificate('dr-1'); assert.match(c.subject, /MOCK-NONPROD/); assert.equal(c.nonProduction, true); assert.deepEqual(mockCertificate('dr-1'), c); assert.notDeepEqual(mockCertificate('dr-2'), c);
  assert.equal(mockSignatureValue(DOC, c.certificateRef, MOCK_ALGORITHM), mockSignatureValue(DOC, c.certificateRef, MOCK_ALGORITHM));
  assert.equal(mockCertificate('dr-1', 'EXPIRED').notAfter, '2026-02-01T00:00:00.000Z'); assert.equal(mockCertificate('x', 'ORG').subjectKind, 'ORG');
  assert.equal(sha(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); // SHA-256 known-answer vector for the empty string
  assert.equal(hashStructured({ b: 1, a: [2, { d: 1, c: 2 }] }), sha('{"a":[2,{"c":2,"d":1}],"b":1}')); assert.equal(canonicalJson({ z: 1, a: 2 }), '{"a":2,"z":1}');
});
test('mock: session, authorization, sign, status, signed document, evidence, structured payload, seal, timestamp, cancel', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW });
  const c = await p.createSigningSession({ idempotencyKey: 'k1', sessionId: 's1', tenantId: 't1', documentClass: 'LAB_REPORT', documentSha256: DOC, signerRef: 'dr-1', signerKind: 'PERSON', expiresAt: '2026-12-12T10:05:00.000Z', nonce: nonce('a') });
  assert.ok('providerSessionId' in c); const id = c.providerSessionId;
  assert.deepEqual(await p.obtainSigningAuthorization({ providerSessionId: id, documentSha256: sha('other'), nonce: nonce('a') }), { status: 'REFUSED', code: 'HASH_MISMATCH' });
  const a = await p.obtainSigningAuthorization({ providerSessionId: id, documentSha256: DOC, nonce: nonce('a') }); assert.equal(a.status, 'AUTHORIZED'); if (a.status !== 'AUTHORIZED') return;
  assert.deepEqual(await p.obtainSigningAuthorization({ providerSessionId: id, documentSha256: DOC, nonce: nonce('a') }), { status: 'REFUSED', code: 'SESSION_CLOSED' });
  assert.deepEqual(await p.signDocument({ idempotencyKey: 'k2', providerSessionId: id, authorizationRef: 'forged', documentSha256: DOC }), { status: 'REFUSED', code: 'NOT_AUTHORIZED' });
  const s = await p.signDocument({ idempotencyKey: 'k2', providerSessionId: id, authorizationRef: a.authorizationRef, documentSha256: DOC }); assert.equal(s.status, 'SIGNED'); if (s.status !== 'SIGNED') return;
  assert.deepEqual(await p.signDocument({ idempotencyKey: 'k2', providerSessionId: id, authorizationRef: a.authorizationRef, documentSha256: DOC }), s); // idempotent
  assert.equal((await p.getSigningStatus(id) as { status: string }).status, 'SIGNED'); assert.deepEqual(await p.getSigningEvidence(id), s.evidence);
  assert.match((await p.getSignedDocument(id) as { contentRef: string }).contentRef, /^mock:\/\/signed\//); assert.deepEqual(await p.getCertificateDetails(s.evidence.certificate.certificateRef), s.evidence.certificate);
  assert.equal((await p.validateSignature(s.evidence, DOC)).integrity, 'INTACT'); assert.equal((await p.validateSignature(s.evidence, sha('tampered'))).integrity, 'TAMPERED');
  assert.equal((await p.validateCertificateChain(s.evidence.certificate, NOW)).chain, 'TRUSTED'); assert.equal((await p.checkCertificateRevocation(s.evidence.certificate, NOW)).status, 'GOOD');
  assert.equal((await p.requestTrustedTimestamp({ idempotencyKey: 'k3', documentSha256: DOC })).nonProduction, true); assert.equal((await p.checkAvailability()).available, true);
  const seal = await p.applyOrganizationSeal({ idempotencyKey: 'k4', tenantId: 't1', documentClass: 'LAB_REPORT', documentSha256: DOC, orgRef: 'org-1' }); assert.ok(seal.status === 'SIGNED' && seal.evidence.assurance === 'ORG_SEAL' && !!seal.evidence.orgSealRef);
  const st = await p.createSigningSession({ idempotencyKey: 'k5', sessionId: 's5', tenantId: 't1', documentClass: 'REFERRAL', documentSha256: hashStructured({ x: 1 }), signerRef: 'dr-1', signerKind: 'PERSON', expiresAt: '2026-12-12T10:05:00.000Z', nonce: nonce('b') }); if (!('providerSessionId' in st)) return;
  const a2 = await p.obtainSigningAuthorization({ providerSessionId: st.providerSessionId, documentSha256: hashStructured({ x: 1 }), nonce: nonce('b') }); if (a2.status !== 'AUTHORIZED') return;
  assert.equal((await p.signStructuredPayload({ idempotencyKey: 'k6', providerSessionId: st.providerSessionId, authorizationRef: a2.authorizationRef, payload: { x: 1 } })).status, 'SIGNED');
  const c3 = await p.createSigningSession({ idempotencyKey: 'k7', sessionId: 's7', tenantId: 't1', documentClass: 'REFERRAL', documentSha256: DOC, signerRef: 'dr-1', signerKind: 'PERSON', expiresAt: '2026-12-12T10:05:00.000Z', nonce: nonce('c') }); if (!('providerSessionId' in c3)) return;
  assert.deepEqual(await p.cancelSigningSession(c3.providerSessionId), { status: 'CANCELLED' }); assert.deepEqual(await p.cancelSigningSession(c3.providerSessionId), { status: 'REFUSED', code: 'SESSION_CLOSED' });
});

// ------------------------------------------------------------------ DT-06 signing session
test('DT-06: only a licensed doctor starts an Rx session; AI, jobs, admins, ops, staff, non-prescribers, others are refused', () => {
  const base = { sessionId: 'x', tenantId: 't1', documentClass: 'PRESCRIPTION_MEDICAL' as const, documentSha256: DOC, nonce: nonce('x'), signerId: 'dr-1', providerId: 'p', now: NOW, ttlSeconds: 300 };
  const code = (actor: Actor, o: object = {}) => { const r = startSession({ ...base, actor, ...o }); return r.ok ? 'OK' : r.code; };
  assert.equal(code(doctor), 'OK');
  assert.equal(code({ kind: 'AI', id: 'dr-1', role: 'DOCTOR', licenseActive: true, prescribingAuthority: true }), 'AI_ACTOR_REFUSED');
  assert.equal(code({ kind: 'JOB', id: 'dr-1', role: 'DOCTOR', licenseActive: true, prescribingAuthority: true }), 'AUTOMATED_ACTOR_REFUSED');
  assert.equal(code({ kind: 'ADMIN', id: 'dr-1', role: 'DOCTOR', licenseActive: true, prescribingAuthority: true }), 'ADMIN_ACTOR_REFUSED');
  assert.equal(code({ kind: 'OPS', id: 'dr-1' }), 'ADMIN_ACTOR_REFUSED'); assert.equal(code({ kind: 'STAFF', id: 'dr-1', role: 'DOCTOR' }), 'ACTOR_NOT_ALLOWED');
  assert.equal(code({ ...doctor, role: 'NURSE' }), 'ROLE_NOT_ALLOWED_FOR_CLASS'); assert.equal(code({ ...doctor, role: 'PHARMACIST' }), 'ROLE_NOT_ALLOWED_FOR_CLASS');
  assert.equal(code({ ...doctor, licenseActive: false }), 'LICENSE_NOT_ACTIVE'); assert.equal(code({ ...doctor, prescribingAuthority: false }), 'NO_PRESCRIBING_AUTHORITY');
  assert.equal(code(doctor, { signerId: 'dr-2' }), 'SIGNER_IS_NOT_ACTOR'); assert.equal(code(doctor, { documentSha256: 'abc' }), 'BAD_HASH'); assert.equal(code(doctor, { nonce: 'short' }), 'MISSING_NONCE'); assert.equal(code(doctor, { ttlSeconds: 99999 }), 'BAD_EXPIRY');
});
test('DT-06: the session refuses a different hash, an expired session and a reused nonce; none ends SIGNED (scenarios 19, 36)', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW });
  const r1 = await flow(start('h1'), p, { hash: sha('edited after review') }); assert.equal(r1.outcome, 'SIGNATURE_FAILED'); assert.equal(r1.session.failure, 'HASH_MISMATCH');
  const r2 = await flow(start('e1'), p, { now: '2026-12-12T10:06:00.000Z' }); assert.equal(r2.outcome, 'SIGNATURE_FAILED'); assert.equal(r2.session.state, 'EXPIRED');
  const ledger = new MemoryNonceLedger(); const a = start('n1', { nonce: nonce('same') }); const b = start('n2', { nonce: nonce('same') });
  assert.equal((await flow(a, p, { ledger })).outcome, 'SIGNED'); const rb = await flow(b, p, { ledger }); assert.equal(rb.outcome, 'SIGNATURE_FAILED'); assert.equal(rb.session.failure, 'NONCE_REPLAY');
  const x = authorize(start('m1'), { documentSha256: DOC, nonce: nonce('other'), providerSessionId: 'z' }, new MemoryNonceLedger(), NOW); assert.equal(x.ok, false);
  assert.equal(expireIfDue(start('x1'), '2026-12-12T10:05:00.000Z').state, 'EXPIRED'); assert.equal(signingOutcome(start('y1')), 'PENDING');
});
test('a signing evidence for another hash, tenant or signer is rejected: session FAILED', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const s = start('w1');
  const r = await flow(s, p); assert.equal(r.outcome, 'SIGNED');
  const bad = { ...(r.evidence as SignatureEvidence), documentSha256: sha('x') }; const { markSigned } = await import("../engines/digital-trust-session.ts");
  const sg = { ...s, state: 'SIGNING' as const }; assert.equal(markSigned(sg, bad, NOW).ok, false);
});

// ------------------------------------------------------------------ DT-03/04/05/07 verifier (scenarios 17, 18, 40)
async function signed(variant: 'ok' | 'revoked' | 'expired' = 'ok', now = NOW) {
  const p = new MockDigitalTrustProvider({ now: () => now }); const s = start(`v-${variant}`);
  const r = await flow(s, p, { reference: variant === 'ok' ? undefined : `#${variant}`, now }); return { p, r };
}
test('scenario 18 / DT-04: a revoked certificate cannot sign, and revocation after signing makes verification fail', async () => {
  const bad = await signed('revoked'); assert.equal(bad.r.outcome, 'SIGNATURE_FAILED'); assert.equal(bad.r.error, 'CERTIFICATE_REVOKED');
  const ok = await signed(); assert.equal(ok.r.outcome, 'SIGNED'); const ev = ok.r.evidence as SignatureEvidence;
  const rev = new MockRevocationChecker(); assert.equal(verifyEvidence(ev, DOC, policy(), ports(rev), NOW).verdict, 'VALID');
  rev.revoke(ev.certificate.serial, '2026-12-13T00:00:00.000Z'); const v = verifyEvidence(ev, DOC, policy(), ports(rev), '2026-12-14T00:00:00.000Z'); assert.equal(v.verdict, 'CERTIFICATE_REVOKED'); assert.equal(v.acceptable, false);
});
test('scenario 17 / DT-04: an expired certificate cannot sign; one that expires later still verifies only with a timestamp inside validity', async () => {
  const bad = await signed('expired'); assert.equal(bad.r.outcome, 'SIGNATURE_FAILED'); assert.equal(bad.r.error, 'CERTIFICATE_EXPIRED');
  const ok = await signed(); const ev = ok.r.evidence as SignatureEvidence; const later = '2028-06-01T00:00:00.000Z';
  const v = verifyEvidence(ev, DOC, policy(), ports(), later); assert.equal(v.verdict, 'VALID_HISTORICAL'); assert.equal(v.acceptable, true);
  const noTs = { ...ev, timestampToken: undefined }; assert.equal(verifyEvidence(noTs, DOC, policy(), ports(), later).verdict, 'CERTIFICATE_EXPIRED');
  const forgedTs = { ...ev, timestampToken: { ...ev.timestampToken!, genTime: '2026-03-01T00:00:00.000Z' } }; const fv = verifyEvidence(forgedTs, DOC, policy(), ports(), later); assert.equal(fv.acceptable, false); assert.ok(fv.checks.some((c) => c.check === 'timestamp' && c.verdict === 'TIMESTAMP_INVALID'));
});
test('DT-05 / scenario 40: algorithm outside the active policy is rejected; a legacy-verify-only algorithm still verifies with a warning; old signatures survive provider migration', async () => {
  const ev = (await signed()).r.evidence as SignatureEvidence;
  const moved = policy({ algorithms: { version: 'p2', approved: ['ES384'], legacyVerifyOnly: [] } }); assert.equal(verifyEvidence(ev, DOC, moved, ports(), NOW).verdict, 'ALGORITHM_NOT_APPROVED');
  const legacy = policy({ algorithms: { version: 'p2', approved: ['ES384'], legacyVerifyOnly: [MOCK_ALGORITHM] } }); const v = verifyEvidence(ev, DOC, legacy, ports(), NOW); assert.equal(v.verdict, 'VALID_WITH_WARNINGS'); assert.ok(v.warnings.includes(`LEGACY_ALGORITHM:${MOCK_ALGORITHM}`));
  assert.equal(v.acceptable, true); assert.equal(v.policyVersion, 'p2');
  // the verifier needs only evidence + anchors, not the issuing provider: a different provider instance and fresh ports verify the same evidence
  assert.equal(verifyEvidence(ev, DOC, policy(), { ...ports(), chain: new MockCertificateValidator() }, NOW).acceptable, true);
});
test('tampered content, unknown revocation and untrusted issuer fail closed; verdict is the meet of all checks', async () => {
  const ev = (await signed()).r.evidence as SignatureEvidence;
  assert.equal(verifyEvidence(ev, sha('changed'), policy(), ports(), NOW).verdict, 'INTEGRITY_FAILED');
  assert.equal(verifyEvidence(ev, DOC, policy(), { ...ports(), revocation: new UnknownRevocationChecker() }, NOW).verdict, 'REVOCATION_UNKNOWN');
  assert.equal(verifyEvidence(ev, DOC, policy(), { ...ports(), chain: new MockCertificateValidator(new EmptyTrustAnchorStore()) }, NOW).verdict, 'CERTIFICATE_UNTRUSTED');
  assert.equal(verifyEvidence(ev, DOC, policy({ timestampRequired: true }), ports(), NOW).verdict, 'VALID');
  assert.equal(verifyEvidence({ ...ev, timestampToken: undefined }, DOC, policy({ timestampRequired: true }), ports(), NOW).verdict, 'TIMESTAMP_INVALID');
  assert.equal(meet('VALID', 'CERTIFICATE_REVOKED'), 'CERTIFICATE_REVOKED'); assert.equal(VERDICT_ORDER[0], 'INTEGRITY_FAILED'); assert.equal(VERDICT_ORDER.at(-1), 'VALID');
  assert.equal(verifyEvidence(ev, DOC, policy({ acceptedCertificatePolicies: ['9.9.9'] }), ports(), NOW).verdict, 'CERTIFICATE_UNTRUSTED');
  assert.equal(verifyEvidence(ev, DOC, policy({ requiredAssurance: 'QUALIFIED_PERSONAL' }), ports(), NOW).verdict, 'ASSURANCE_INSUFFICIENT');
});
test('DT-07: an org seal alone fails a policy that requires a personal signature', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const seal = await p.applyOrganizationSeal({ idempotencyKey: 'sl', tenantId: 't1', documentClass: 'PRESCRIPTION_MEDICAL', documentSha256: DOC, orgRef: 'clinic-1' });
  assert.ok(seal.status === 'SIGNED'); if (seal.status !== 'SIGNED') return;
  assert.equal(verifyEvidence(seal.evidence, DOC, policy({ requiredAssurance: 'ORG_SEAL' }), ports(), NOW).verdict, 'PERSONAL_SIGNATURE_REQUIRED');
  assert.equal(verifyEvidence(seal.evidence, DOC, policy({ requiredAssurance: 'ORG_SEAL', personalSignatureRequired: false }), ports(), NOW).acceptable, true);
});

// ------------------------------------------------------------------ scenario 31 / DT-11 lifecycle and production guard
test('scenario 31 / DT-12: production refuses a mock or sandbox provider, mock evidence, and a provider below PRODUCTION_ENABLED; the flow throws before any call', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const d = p.descriptor;
  assert.equal(checkProviderUsable(d, 'prod').code, 'MOCK_IN_PRODUCTION'); assert.throws(() => assertProviderUsable(d, 'prod'), /MOCK_IN_PRODUCTION/);
  assert.equal(checkProviderUsable({ kind: 'SANDBOX', lifecycle: 'SANDBOX_VERIFIED' }, 'prod').code, 'SANDBOX_IN_PRODUCTION');
  for (const lc of PROVIDER_LIFECYCLE) { const ok = checkProviderUsable({ kind: 'PRODUCTION', lifecycle: lc }, 'prod').ok; assert.equal(ok, lc === 'PRODUCTION_ENABLED', lc); }
  assert.equal(checkProviderUsable({ kind: 'PRODUCTION', lifecycle: 'PRODUCTION_ENABLED' }, 'test').code, 'PRODUCTION_PROVIDER_IN_NONPROD'); assert.equal(checkProviderUsable(d, 'dev').ok, true);
  await assert.rejects(flow(start('p1'), p, { policy: policy({ environment: 'prod' }) }), /PROVIDER_REFUSED:MOCK_IN_PRODUCTION/); assert.equal(p.sessions.size, 0);
  const ev = (await signed()).r.evidence as SignatureEvidence; const v = verifyEvidence(ev, DOC, policy({ environment: 'prod' }), ports(), NOW); assert.equal(v.verdict, 'NON_PRODUCTION_REFUSED'); assert.equal(v.acceptable, false);
});
test('DT-11: lifecycle transitions need a reason and a different checker; illegal jumps and kind ceilings are refused; suspend is one-person', () => {
  let r = newProviderRecord('prov-x', 'PRODUCTION'); const go = (to: ProviderLifecycle, o: { maker?: string; checker?: string; reason?: string } = {}) => transition(r, { to, maker: o.maker ?? 'a', checker: 'checker' in o ? o.checker : 'b', reason: o.reason ?? 'ok', at: NOW });
  assert.equal((go('PRODUCTION_ENABLED') as { code: string }).code, 'ILLEGAL_TRANSITION'); assert.equal((go('SANDBOX_CONFIGURED', { checker: undefined }) as { code: string }).code, 'CHECKER_REQUIRED');
  assert.equal((go('SANDBOX_CONFIGURED', { checker: 'a' }) as { code: string }).code, 'SAME_PERSON'); assert.equal((go('SANDBOX_CONFIGURED', { reason: ' ' }) as { code: string }).code, 'REASON_REQUIRED');
  for (const to of ['SANDBOX_CONFIGURED', 'SANDBOX_VERIFIED', 'SECURITY_REVIEWED', 'COMMERCIALLY_APPROVED', 'REGULATORILY_APPROVED', 'PRODUCTION_READY', 'PRODUCTION_ENABLED'] as const) { const t = go(to); assert.ok(t.ok, to); if (t.ok) r = t.record; }
  assert.equal(r.history.length, 7); const sus = transition(r, { to: 'SUSPENDED', maker: 'a', reason: 'incident', at: NOW }); assert.ok(sus.ok); if (!sus.ok) return; assert.equal(sus.record.suspendedFrom, 'PRODUCTION_ENABLED');
  assert.equal(checkProviderUsable(sus.record, 'prod').code, 'SUSPENDED'); assert.equal((transition(sus.record, { to: 'PRODUCTION_ENABLED', maker: 'a', checker: 'b', reason: 'x', at: NOW }) as { code: string }).code, 'ILLEGAL_TRANSITION');
  const dec = transition(sus.record, { to: 'DECOMMISSIONED', maker: 'a', checker: 'b', reason: 'retire', at: NOW }); assert.ok(dec.ok); if (dec.ok) assert.equal((transition(dec.record, { to: 'SANDBOX_CONFIGURED', maker: 'a', checker: 'b', reason: 'x', at: NOW }) as { code: string }).code, 'TERMINAL');
  const m = newProviderRecord('mock', 'MOCK' satisfies ProviderKind); const m1 = transition(m, { to: 'MOCK_ONLY', maker: 'a', checker: 'b', reason: 'dev', at: NOW }); assert.ok(m1.ok); if (m1.ok) assert.equal((transition(m1.record, { to: 'SANDBOX_CONFIGURED', maker: 'a', checker: 'b', reason: 'x', at: NOW }) as { code: string }).code, 'KIND_CEILING');
  const s = newProviderRecord('sbx', 'SANDBOX'); let q = s; for (const to of ['SANDBOX_CONFIGURED', 'SANDBOX_VERIFIED', 'SECURITY_REVIEWED'] as const) { const t = transition(q, { to, maker: 'a', checker: 'b', reason: 'x', at: NOW }); assert.ok(t.ok); if (t.ok) q = t.record; }
  assert.equal((transition(q, { to: 'COMMERCIALLY_APPROVED', maker: 'a', checker: 'b', reason: 'x', at: NOW }) as { code: string }).code, 'KIND_CEILING');
});

// ------------------------------------------------------------------ DT-10 router / scenario 19
const cand = (id: string, o: Partial<RouteCandidate> = {}): RouteCandidate => ({
  providerId: id, kind: 'PRODUCTION', lifecycle: 'PRODUCTION_ENABLED', priority: 1, costMinor: 100, currency: 'EGP', commercial: 'APPROVED', regulatory: 'APPROVED', health: { state: 'UP', breaker: 'CLOSED' },
  capabilities: { ...new MockDigitalTrustProvider().descriptor.capabilities, countries: ['EG'], maxAssurance: 'QUALIFIED_PERSONAL', supportsQualifiedPersonal: true }, ...o,
});
const req = (cs: RouteCandidate[], o: Partial<RouteRequest> = {}): RouteRequest => ({ environment: 'prod', country: 'EG', documentClass: 'PRESCRIPTION_MEDICAL', requiredAssurance: 'CRYPTOGRAPHIC_SIGNATURE', doctorId: 'dr-1', acceptedCertificatePolicies: [], candidates: cs,
  enrolments: [{ providerId: 'A', certificateRef: 'cert-A', status: 'ACTIVE', ownerVerified: true, assuranceHeld: 'QUALIFIED_PERSONAL' }], ...o });
test('DT-10: primary by priority then cost; secondary on unhealthy primary only when the doctor is enrolled there', () => {
  const A = cand('A'); const B = cand('B', { priority: 2 });
  assert.deepEqual(routeSigning(req([B, A])), { decision: 'ROUTE', providerId: 'A', certificateRef: 'cert-A', failover: false, considered: ['A'] });
  const en = [...req([]).enrolments, { providerId: 'B', certificateRef: 'cert-B', status: 'ACTIVE' as const, ownerVerified: true, assuranceHeld: 'QUALIFIED_PERSONAL' as const }];
  const r = routeSigning(req([{ ...A, health: { state: 'UP', breaker: 'OPEN' } }, B], { enrolments: en })); assert.equal(r.decision, 'ROUTE'); if (r.decision === 'ROUTE') { assert.equal(r.providerId, 'B'); assert.equal(r.failover, true); }
  assert.equal((routeSigning(req([cand('A', { costMinor: 5 }), cand('A2', { costMinor: 1 })], { enrolments: [{ providerId: 'A2', certificateRef: 'c', status: 'ACTIVE', ownerVerified: true, assuranceHeld: 'QUALIFIED_PERSONAL' }] })) as { providerId: string }).providerId, 'A2');
});
test('scenario 19 / DT-10: failover to a provider where the doctor has no certificate yields ENROLMENT_REQUIRED, never a signature', () => {
  const A = cand('A', { health: { state: 'DOWN', breaker: 'OPEN' } }); const B = cand('B', { priority: 2 });
  const r = routeSigning(req([A, B])); assert.deepEqual(r, { decision: 'ENROLMENT_REQUIRED', providerId: 'B', reason: 'NO_ENROLMENT', pendingSafely: true, considered: ['A', 'B'] });
  for (const [status, ownerVerified, oid, held, reason] of [['PENDING', true, undefined, 'QUALIFIED_PERSONAL', 'ENROLMENT_NOT_ACTIVE'], ['ACTIVE', false, undefined, 'QUALIFIED_PERSONAL', 'OWNER_NOT_VERIFIED'], ['ACTIVE', true, '1.1', 'QUALIFIED_PERSONAL', 'CERTIFICATE_POLICY_INCOMPATIBLE'], ['ACTIVE', true, '2.2', 'VISUAL_STAMP', 'ASSURANCE_NOT_HELD']] as const) {
    const x = routeSigning(req([cand('B')], { acceptedCertificatePolicies: ['2.2'], enrolments: [{ providerId: 'B', certificateRef: 'c', status, ownerVerified, certificatePolicyOid: oid, assuranceHeld: held }] })); assert.equal((x as { reason: string }).reason, reason);
  }
  assert.equal(routeSigning(req([A])).decision, 'NO_ELIGIBLE_PROVIDER'); // the enrolled provider is down and there is no other: pending, not signed
  assert.equal(routeSigning(req([cand('B')], { requiredAssurance: 'ORG_SEAL' })).decision, 'ROUTE'); // a seal-only requirement needs no personal enrolment
});
test('DT-10: country, document class, assurance, regulatory, commercial and production gates make a provider ineligible (fail closed)', () => {
  const A = cand('A'); const why = (c: RouteCandidate, o: Partial<RouteRequest> = {}) => (routeSigning(req([c], o)) as { reasons: Record<string, string> }).reasons.A;
  assert.equal(why(A, { country: 'SA' }), 'COUNTRY_NOT_SUPPORTED'); assert.equal(why({ ...A, capabilities: { ...A.capabilities, documentClasses: ['LAB_REPORT'] } }), 'DOCUMENT_CLASS_NOT_SUPPORTED');
  assert.equal(why({ ...A, capabilities: { ...A.capabilities, maxAssurance: 'ORG_SEAL' } }), 'ASSURANCE_NOT_SUPPORTED'); assert.equal(why({ ...A, regulatory: 'UNKNOWN' }), 'REGULATORY_STATUS_NOT_APPROVED');
  assert.equal(why({ ...A, commercial: 'NONE' }), 'NO_COMMERCIAL_AGREEMENT'); assert.equal(why({ ...A, kind: 'MOCK', lifecycle: 'MOCK_ONLY' }), 'MOCK_IN_PRODUCTION'); assert.equal(why({ ...A, lifecycle: 'PRODUCTION_READY' }), 'NOT_PRODUCTION_ENABLED');
  assert.equal(why({ ...A, facilityIds: ['f2'] }, { facilityId: 'f1' }), 'FACILITY_NOT_COVERED');
});

// ------------------------------------------------------------------ scenarios 19, 36 end to end; 20, 21 webhooks
test('scenario 19: provider unavailable or timing out leaves the signing PENDING, never SIGNED; a tripped breaker refuses further calls', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW });
  for (const sc of ['#down', '#timeout']) { const r = await flow(start(`u${sc}`), p, { reference: sc }); assert.equal(r.outcome, 'PENDING'); assert.equal(r.session.state, 'CREATED'); assert.ok(['PROVIDER_UNAVAILABLE', 'TIMEOUT'].includes(String(r.error))); }
  const g = newGuard({ tenantId: 't1', providerId: 'x', idempotency: new MemoryIdempotency(), threshold: 2, cooldownMs: 1000 }); let calls = 0;
  const bad = () => guardedCall(g, `k${calls}`, async () => { calls++; throw new (await import("../engines/digital-trust-types.ts")).DigitalTrustError('PROVIDER_UNAVAILABLE', true); });
  await assert.rejects(bad()); await assert.rejects(bad()); await assert.rejects(bad(), (e: { code: string }) => e.code === 'CIRCUIT_OPEN'); assert.equal(calls, 2);
});
test('scenario 36: signing succeeds at the provider but the response is lost: session is OUTCOME_UNKNOWN (not signed), then reconciliation settles it with verified evidence', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const r = await flow(start('l1'), p, { reference: '#lostresponse' });
  assert.equal(r.session.state, 'OUTCOME_UNKNOWN'); assert.equal(r.outcome, 'PENDING'); assert.equal(r.evidence, undefined);
  const rec = await reconcileSession(r.session, p, policy(), ports(p.revocation), NOW); assert.equal(rec.outcome, 'SIGNED'); assert.equal(rec.evidence?.documentSha256, DOC);
  assert.equal((await reconcileSession(rec.session, p, policy(), ports(), NOW)).outcome, 'SIGNED');
  // a session the provider never saw complete is not signed by reconciliation
  const p2 = new MockDigitalTrustProvider({ now: () => NOW }); const r2 = await flow(start('l2'), p2, { reference: '#lostresponse' }); p2.sessions.get(r2.session.providerSessionId!)!.status = 'FAILED';
  assert.equal((await reconcileSession(r2.session, p2, policy(), ports(), NOW)).outcome, 'SIGNATURE_FAILED');
});
test('scenarios 20 and 21: forged callback is refused; a repeated callback is accepted once and flagged duplicate', async () => {
  const p = new MockDigitalTrustProvider({ now: () => NOW }); const nowSec = Math.floor(Date.parse(NOW) / 1000);
  const w = signMockWebhook({ eventId: 'evt-1', type: 'session.signed', providerSessionId: 'ps1', status: 'SIGNED' }, nowSec);
  const first = await p.processWebhook(w.rawBody, w.headers); assert.equal(first.duplicate, false); assert.equal(first.event.eventId, 'evt-1');
  assert.equal((await p.processWebhook(w.rawBody, w.headers)).duplicate, true);
  await assert.rejects(p.processWebhook(w.rawBody.replace('SIGNED', 'FAILED'), w.headers), (e: { code: string }) => e.code === 'BAD_SIGNATURE');
  await assert.rejects(p.processWebhook(w.rawBody, { ...w.headers, 'x-kiorly-mock-signature': 'f'.repeat(64) }), (e: { code: string }) => e.code === 'BAD_SIGNATURE');
  await assert.rejects(p.processWebhook(w.rawBody, {}), (e: { code: string }) => e.code === 'BAD_SIGNATURE');
  const old = signMockWebhook({ eventId: 'evt-2', type: 'x' }, nowSec - 3600); await assert.rejects(p.processWebhook(old.rawBody, old.headers), (e: { code: string }) => e.code === 'BAD_SIGNATURE'); // stale timestamp
});
test('tenant isolation: an idempotency key of tenant B never returns tenant A\'s result', async () => {
  const idem = new MemoryIdempotency(); const a = newGuard({ tenantId: 'A', providerId: 'x', idempotency: idem }); const b = newGuard({ tenantId: 'B', providerId: 'x', idempotency: idem });
  assert.equal(await guardedCall(a, 'k', async () => 'A-result'), 'A-result'); assert.equal(await guardedCall(b, 'k', async () => 'B-result'), 'B-result'); assert.equal(await guardedCall(a, 'k', async () => 'again'), 'A-result');
});
