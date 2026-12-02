import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { kiorly, kiorex, staffLogin, patientLogin, opsLogin, q, waitFor, sleep } from '../../src/clients.js';
import { KIOREX_API, PATIENT_1 } from '../../src/env.js';
import { XP, rad, radToken, signed, count, type RadPrincipal } from '../../src/xp.js';

/**
 * F5 Radiology referral -> report -> patient view (master prompt 5.5) on the xp stack.
 * REAL legs: Clinic issues a versioned referral (prescriber gate, consent, immutable digest) -> Clinic outbox -> signed webhook -> Kiorex consumer; Radiology's own inbox
 * (dedupe, version and tombstone rules), RIS exam, report sign and release, Radiology's transactional outbox row; Kiorex's signed radiology webhook route.
 * HARNESS-BRIDGED legs (labelled in every assertion message, never counted as product evidence): Kiorex has NO HTTP adapter to the Radiology product (imaging.port has only a
 * mock adapter) and Radiology has NO running outbox dispatcher (dispatchOutbox is only called by tests). The harness carries those two envelopes itself, with the same
 * service identity and signature scheme the products define, so the rest of the chain can be exercised; the two gaps are asserted as findings, not hidden.
 */
const BRIDGED = 'HARNESS_BRIDGED (no product transport exists for this hop)';
describe.skipIf(!XP)('xp-05 F5 radiology: referral -> intake -> exam -> report -> Kiorex -> patient', () => {
  const tag = randomUUID().slice(0, 6);
  const orgId = randomUUID(); // organisation ids are uuids in the Radiology schema
  let doc = '', tenantId = '', clinicId = '', patientId = '', doctorId = '', referralId = '', issuedVersion = 1, digest = '';
  const admin: RadPrincipal = { userId: 'xp-admin', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.equipment.manage', 'radiology.finance.view', 'radiology.register', 'radiology.inbox.replay'], departmentIds: '*' };
  const recep: RadPrincipal = { userId: 'xp-reception', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RECEPTIONIST' };
  const tech: RadPrincipal = { userId: 'xp-tech', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.acquire', 'radiology.images.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RADIOGRAPHER', credentialStatus: 'VERIFIED', qualifications: [] };
  const radiologist: RadPrincipal = { userId: 'xp-radiologist', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.screen', 'radiology.report', 'radiology.sign', 'radiology.release', 'radiology.images.view', 'radiology.acquire'], departmentIds: '*', clinicalRole: 'RADIOLOGIST', credentialStatus: 'VERIFIED', licenceExpiresAt: '2099-01-01T00:00:00.000Z' };
  const service: RadPrincipal = { userId: 'kiorex-platform', orgId, role: 'SERVICE', permissions: ['radiology.inbox.deliver'], departmentIds: '*' };
  const T = (p: RadPrincipal) => radToken(p);
  let usSvc = '', usEq = '', patientKey = '', reportId = '', localReferral = '';
  const RAD_KEY = 'kx_rad_xp_dev', RAD_SECRET = 'xp_rad_webhook_secret_0123456789abcdef'; // synthetic, this private stack only (xp-stack.sh RAD_ENV)

  beforeAll(async () => {
    // Clinic side: KX-DEV doctor with a verified-prescriber record (private database only), a synthetic patient with the radiology-referral share consent
    doc = await staffLogin('kxdev.mona.fahmy@kiorly.dev');
    const u = (await q('kiorly', `select u.id, u."tenantId", c.id as "clinicId" from "User" u join "Clinic" c on c."tenantId" = u."tenantId" where u.email = 'kxdev.mona.fahmy@kiorly.dev' order by c."createdAt" limit 1`))[0];
    doctorId = u.id; tenantId = u.tenantId; clinicId = u.clinicId;
    await q('kiorly', `delete from "ClinicianVerification" where "userId" = $1`, [doctorId]);
    await q('kiorly', `insert into "ClinicianVerification" (id, "userId", "tenantId", status, "verifiedProfession", "syndicateNumber", "nextReverifyAt", "verifiedAt", "updatedAt") values ($1,$2,$3,'VERIFIED','PHYSICIAN',$4, now() + interval '90 days', now(), now())`, [`xp_cv_${tag}`, doctorId, tenantId, `SYN-XP-${tag}`]);
    await q('kiorly', `update "User" set profession = 'PHYSICIAN' where id = $1`, [doctorId]);
    const pr = await kiorly(doc, 'POST', '/patients', { acquisitionChannel: 'WEBSITE_GOOGLE', firstNameEn: 'Xp', lastNameEn: `Imaging${tag}`, firstNameAr: 'إكس', lastNameAr: `أشعة${tag}`, gender: 'F', dob: '1987-05-05', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` });
    expect(pr.status, JSON.stringify(pr.body)).toBe(201); patientId = pr.body.id;
    expect((await kiorly(doc, 'PUT', `/patients/${patientId}/record-share-consent`, { consents: [{ scope: 'RADIOLOGY_REFERRALS', granted: true }] })).status).toBe(200);
    // Radiology side: a synthetic imaging centre onboarded through the product API, connected to Kiorex, radiology + inbound inbox enabled with DEV-ONLY gate evidence (private database)
    const ob = await rad(T({ userId: 'kiorly-admin', orgId, role: 'KIORLY_ADMIN', permissions: [], departmentIds: '*' }), 'POST', '/v1/admin/onboard', { id: orgId, name: `XP Imaging ${tag}`, orgCode: `X${tag.slice(0, 5).toUpperCase()}`, structure: 'INDEPENDENT_ORGANIZATION', kiorex: 'CONNECTED', modalities: ['XRAY', 'US', 'CT'], equipmentAe: { CT: 'XP_CT', XRAY: 'XP_DX', US: 'XP_US' }, releasePolicy: { releaseRequiresPayment: false, peerReviewRequired: false, notifyPatient: true, patientImages: false } });
    expect([200, 201], JSON.stringify(ob.body)).toContain(ob.status);
    usSvc = ob.body.services.find((s: string) => s.endsWith('_us')); usEq = ob.body.equipment.find((s: string) => s.endsWith('_us'));
    const f = await rad(T(admin), 'PUT', '/v1/config/flags', { value: { enabled: ['radiology.enabled', 'radiology.inbound_inbox'], gateEvidence: { 'radiology.enabled': 'DEV-ONLY-NOT-A-REAL-GATE', 'radiology.inbound_inbox': 'DEV-ONLY-NOT-A-REAL-GATE' } }, reason: 'xp private stack' });
    expect([200, 201], JSON.stringify(f.body)).toContain(f.status);
    // Kiorex side: the RADIOLOGY partner registration (no env default exists; ops registers it). Idempotent across reruns on the same database.
    const ops = (await opsLogin()).accessToken;
    const list = await kiorex(ops, 'GET', '/admin/partners');
    if (!(list.body ?? []).some((x: any) => x.clientKey === RAD_KEY)) { const reg = await kiorex(ops, 'POST', '/admin/partners/radiology', { name: 'XP Imaging (synthetic)', baseUrl: 'http://localhost:4956', clientKey: RAD_KEY, clientSecret: RAD_SECRET, webhookSecret: RAD_SECRET, active: true }); expect(reg.status, JSON.stringify(reg.body)).toBe(201); }
  });

  it('Clinic: the verified doctor issues an electronic referral (immutable digest, version 1); RadiologyReferralIssued leaves the Clinic signed and Kiorex records it', async () => {
    const d = await kiorly(doc, 'POST', '/clinical/radiology-referrals', { clinicId, patientId, modality: 'US', priority: 'ROUTINE', clinicalInfo: 'Right upper quadrant pain (synthetic)', exams: [{ nameEn: 'Ultrasound abdomen', bodyRegion: 'abdomen' }] });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300); referralId = d.body.id;
    const i = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/issue`, {});
    expect(i.status, JSON.stringify(i.body)).toBe(200);
    digest = i.body.digestSha256 ?? i.body.version?.digestSha256 ?? ''; issuedVersion = i.body.version?.version ?? i.body.version ?? 1;
    const again = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/issue`, {}); // idempotent
    expect(again.status).toBe(200);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId])).toBe(1);
    const ob = await waitFor('outbox SENT', async () => (await q('kiorly', `select id, status, payload from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId])).find((r: any) => r.status === 'SENT'), 30_000);
    const rc = await waitFor('Kiorex receipt', async () => (await q('kiorex_platform', `select status, payload from "WebhookReceipt" where "eventId" = $1`, [ob.id]))[0], 30_000);
    expect(rc).toBeTruthy();
    expect(JSON.stringify(ob.payload)).not.toMatch(new RegExp(`Imaging${tag}|Right upper quadrant`)); // no patient name or clinical text on the wire
  });

  it(`Kiorex -> Radiology: no product transport exists (Kiorex imaging port is mock-only). ${BRIDGED}: the envelope is delivered to Radiology's inbox with the platform service identity; duplicate and out-of-order deliveries converge`, async () => {
    const ob = (await q('kiorly', `select id, type, payload, "createdAt" from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId]))[0];
    const env = { eventId: `${ob.id}:xp`, type: 'RadiologyReferralIssued', aggregateType: 'RadiologyReferral', aggregateId: referralId, target: 'RADIOLOGY', occurredAt: new Date(ob.createdAt).toISOString(), data: { ...ob.payload, referralId } };
    const r1 = await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: env });
    expect(r1.status, `${BRIDGED} ${JSON.stringify(r1.body)}`).toBe(200); expect(r1.body.outcome).toBe('APPLIED');
    const r2 = await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: env });
    expect(r2.body.outcome, 'a duplicate delivery is acknowledged, not re-applied').not.toBe('APPLIED');
    const intake = await rad(T(admin), 'GET', '/v1/referral-intake');
    const row = (intake.body ?? []).find((x: any) => x.referral_id === referralId);
    expect(row, JSON.stringify(intake.body)).toMatchObject({ status: 'RECEIVED', modality: 'US' });
    expect(await count('kiorly_radiology', `select 1 from referral_intake where org_id = $1 and referral_id = $2`, [orgId, referralId])).toBe(1);
    // out of order: a cancellation of ANOTHER referral arrives before its issue -> the late issue never revives it (tombstone)
    const ghost = `rref_xp_${tag}`;
    const cancel = { eventId: `xp_c_${tag}`, type: 'RadiologyReferralCancelled', aggregateType: 'RadiologyReferral', aggregateId: ghost, target: 'RADIOLOGY', occurredAt: new Date().toISOString(), data: { referralId: ghost, version: 1, reasonCode: 'ISSUED_IN_ERROR', cancelledAt: new Date().toISOString() } };
    const lateIssue = { ...env, eventId: `xp_i_${tag}`, aggregateId: ghost, data: { ...env.data, referralId: ghost, version: 1 } };
    expect((await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: cancel })).status).toBe(200);
    expect((await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: lateIssue })).status).toBe(200);
    const g = (await rad(T(admin), 'GET', '/v1/referral-intake')).body.find((x: any) => x.referral_id === ghost);
    expect(g?.status).toBe('CANCELLED');
    // a staff token (not the platform service identity) cannot inject inbound events
    expect((await rad(T(admin), 'POST', '/v1/inbound/events', { source: 'kiorex', event: { ...env, eventId: `xp_forged_${tag}` } })).status).toBe(403);
  });

  it('Radiology accepts the announced Clinic referral only with the consent token the Clinic sent (a wrong token is refused), then books the exam against it', async () => {
    const ob = (await q('kiorly', `select payload from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId]))[0];
    const reg = await rad(T(recep), 'POST', '/v1/patients', { fullName: `Xp Imaging ${tag}`, dob: '1987-05-05', phone: `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}` });
    expect([200, 201], JSON.stringify(reg.body)).toContain(reg.status); patientKey = reg.body.patientKey;
    const body = { source: 'kiorex', referralId, patientKey, procedureCode: 'US-ABD', bodyRegion: 'ABDOMEN' };
    const bad = await rad(T(recep), 'POST', '/v1/referral-intake/accept', { ...body, consentToken: 'not-the-token' });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(ob.payload.consentToken, 'the Clinic event carries the consent token the centre must present').toBeTruthy();
    const acc = await rad(T(recep), 'POST', '/v1/referral-intake/accept', { ...body, consentToken: ob.payload.consentToken });
    expect([200, 201], JSON.stringify(acc.body)).toContain(acc.status);
    localReferral = acc.body.localReferralId ?? acc.body.referralId ?? acc.body.id;
    expect(localReferral).toBeTruthy();
    const again = await rad(T(recep), 'POST', '/v1/referral-intake/accept', { ...body, consentToken: ob.payload.consentToken });
    expect([200, 201], 'accepting twice is the same referral').toContain(again.status);
    expect(await count('kiorly_radiology', `select 1 from referral_intake_links where org_id = $1 and referral_id = $2`, [orgId, referralId])).toBe(1);
  });

  it('Health Passport at the centre: the patient issues a QR at Kiorex, Radiology redeems it through the real signed partner route, the patient approves, staff LINK it to the centre\'s patient (the per-centre Kiorex reference a release needs)', async () => {
    const pt = await patientLogin(PATIENT_1);
    const iss = await kiorex(pt.accessToken, 'POST', '/me/passport/tokens', { purpose: 'IDENTITY_SHARE' });
    expect(iss.status, JSON.stringify(iss.body)).toBe(201);
    let r = await rad(T(recep), 'POST', '/v1/patients/identity/passport/redeem', { token: iss.body.token });
    expect([200, 201, 202], JSON.stringify(r.body)).toContain(r.status);
    if (String(JSON.stringify(r.body)).includes('PENDING')) {
      const approvalId = r.body.approvalId ?? r.body.approvalRef ?? r.body.id;
      const pend = await waitFor('pending approval at Kiorex', async () => { const x = await kiorex(pt.accessToken, 'GET', '/me/passport/pending-approvals'); return (x.body?.items ?? x.body ?? [])[0]; }, 20_000);
      expect((await kiorex(pt.accessToken, 'POST', `/me/passport/approvals/${pend.id}`, { decision: 'approve' })).status).toBe(200);
      r = await waitFor('granted at the centre', async () => { const x = await rad(T(recep), 'GET', `/v1/patients/identity/passport/approvals/${encodeURIComponent(approvalId)}`); return String(JSON.stringify(x.body)).includes('GRANTED') ? x : undefined; }, 30_000);
    }
    const ref = r.body.kiorexPatientRef;
    expect(ref, JSON.stringify(r.body)).toMatch(/^kxpr_/);
    const link = await rad(T(recep), 'POST', '/v1/patients/identity/passport/confirm', { action: 'LINK', kiorexPatientRef: ref, patientKey });
    expect([200, 201], JSON.stringify(link.body)).toContain(link.status);
    expect((await q('kiorly_radiology', `select kiorex_passport_ref r from patients where patient_key = $1`, [patientKey]))[0].r).toBe(ref);
    const again = await rad(T(recep), 'POST', '/v1/patients/identity/passport/redeem', { token: iss.body.token });
    expect(again.status, 'a used QR is refused').toBeGreaterThanOrEqual(400);
  });

  it('Radiology RIS end to end on the referral: booking, check-in, ID sighted, screening, acquisition, DICOM upload into the in-process SIMULATED PACS (RM_MODE=simulated; no real PACS), QC, report drafted, signed, released', async () => {
    const start = new Date(Date.now() + 2 * 3600_000); start.setUTCMinutes(0, 0, 0);
    const bk = await rad(T(recep), 'POST', '/v1/bookings', { serviceId: usSvc, patientKey, equipmentId: usEq, start: start.toISOString(), end: new Date(start.getTime() + 30 * 60_000).toISOString(), referralId: localReferral, referralItemId: 'i1' });
    expect([200, 201], JSON.stringify(bk.body)).toContain(bk.status);
    const bookingId = bk.body.bookingId;
    for (const ev of ['confirm', 'check-in']) { const r = await rad(T(recep), 'POST', `/v1/bookings/${bookingId}/${ev}`); expect([200, 201], `${ev} ${JSON.stringify(r.body)}`).toContain(r.status); }
    const ex = await rad(T(recep), 'POST', '/v1/exams', { bookingId }); expect([200, 201], JSON.stringify(ex.body)).toContain(ex.status);
    const examId = ex.body.examId;
    const idc = await rad(T(recep), 'POST', `/v1/exams/${examId}/identity`, { proof: { method: 'ID_SIGHTED', checkedBy: recep.userId } });
    expect(idc.body?.confirmed, JSON.stringify(idc.body)).toBe(true);
    const steps: [RadPrincipal, string, string, unknown][] = [
      [radiologist, 'POST', `/v1/exams/${examId}/screen`, { answers: {}, decision: { decision: 'CLEARED', reason: 'xp: no contraindication for ultrasound' } }],
      [tech, 'POST', `/v1/exams/${examId}/schedule`, { equipmentId: usEq }],
      [tech, 'POST', `/v1/exams/${examId}/start`, undefined],
      [tech, 'POST', `/v1/exams/${examId}/acquisition`, { outcome: 'COMPLETE' }],
    ];
    for (const [p, m, path, body] of steps) { const r = await rad(T(p), m, path, body); expect([200, 201], `${path} ${JSON.stringify(r.body)}`).toContain(r.status); }
    const bytes = Buffer.alloc(140); bytes.write('DICM', 128); bytes.write('XPTEST', 132);
    const up = await rad(T(tech), 'POST', `/v1/exams/${examId}/upload`, { base64: bytes.toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex') });
    expect([200, 201], `upload (simulated PACS): ${JSON.stringify(up.body)}`).toContain(up.status);
    const qc = await rad(T(tech), 'POST', `/v1/exams/${examId}/qc`, { pass: true }); expect([200, 201], JSON.stringify(qc.body)).toContain(qc.status);
    const as = await rad(T(radiologist), 'POST', `/v1/exams/${examId}/report`, { radiologistId: radiologist.userId }); expect([200, 201], JSON.stringify(as.body)).toContain(as.status);
    reportId = as.body.reportId;
    const dr = await rad(T(radiologist), 'PUT', `/v1/reports/${reportId}/draft`, { content: { language: 'en', technique: 'Grayscale ultrasound of the abdomen (synthetic).', findings: 'Normal study (synthetic).', impression: 'No abnormality (synthetic).' } });
    expect([200, 201], JSON.stringify(dr.body)).toContain(dr.status);
    for (const a of ['sign', 'release']) { const r = await rad(T(radiologist), 'POST', `/v1/reports/${reportId}/${a}`); expect([200, 201], `${a} ${JSON.stringify(r.body)}`).toContain(r.status); }
    expect([200, 201, 409]).toContain((await rad(T(radiologist), 'POST', `/v1/reports/${reportId}/release`)).status);
    expect(await count('kiorly_radiology', `select 1 from outbox where org_id = $1 and event->>'name' = 'RadiologyReportReleased'`, [orgId])).toBe(1);
  });

  it('the patient sees the released report at the centre (scoped to their own patient key; another key sees nothing)', async () => {
    const me: RadPrincipal = { userId: `pat-${tag}`, orgId, role: 'PATIENT', permissions: [], departmentIds: [], patientKey };
    const list = await rad(T(me), 'GET', '/v1/me/reports/list');
    expect(list.status, JSON.stringify(list.body)).toBe(200); expect(JSON.stringify(list.body)).toContain(reportId);
    expect([403, 404]).toContain((await rad(T({ ...me, userId: 'someone-else', patientKey: `pk_${tag}_other` }), 'GET', `/v1/me/reports/${reportId}`)).status);
  });

  it('Radiology -> Kiorex: the centre\'s own signed dispatcher delivers RadiologyReportReleased (contract envelope) to the Kiorex radiology webhook once; only report and critical events leave the centre', async () => {
    const row = await waitFor('outbox delivered', async () => (await q('kiorly_radiology', `select status, attempts, last_error, event from outbox where org_id = $1 and event->>'name' = 'RadiologyReportReleased'`, [orgId])).find((r: any) => r.status !== 'PENDING'), 30_000);
    expect(row, JSON.stringify(row)).toMatchObject({ status: 'SENT' });
    expect(row.last_error).not.toBe('LOCAL_ONLY');
    const eventId = row.event.eventId;
    expect(await count('kiorex_platform', `select 1 from "WebhookReceipt" where "eventId" = $1`, [eventId])).toBe(1);
    const other = await q('kiorly_radiology', `select status, last_error from outbox where org_id = $1 and event->>'name' not in ('RadiologyReportReleased','RadiologyCriticalFindingEscalated')`, [orgId]);
    for (const r of other) expect(r).toMatchObject({ status: 'SENT', last_error: 'LOCAL_ONLY' }); // domain events stay local by design
    expect(await count('kiorly_radiology', `select 1 from outbox where org_id = $1 and status = 'DEAD'`, [orgId])).toBe(0);
  });

  it('Kiorex radiology consumer refuses a forged signature (401), a non-report type from the radiology key (403), and answers a replay as DUPLICATE', async () => {
    const env = { eventId: `xp_rr_${tag}`, type: 'RadiologyCriticalFindingEscalated', aggregateType: 'RadiologyReport', aggregateId: `rep_xp_${tag}`, target: 'KIOREX', occurredAt: new Date().toISOString(), data: { findingId: `f_${tag}`, reportId: `rep_xp_${tag}`, organizationId: orgId, toLevel: 1 } };
    const raw = JSON.stringify(env);
    const send = (body: string, sec = RAD_SECRET, type = env.type, id = env.eventId) => fetch(`${KIOREX_API}/webhooks/radiology`, { method: 'POST', headers: signed(sec, body, type, id, { 'x-kiorly-client-key': RAD_KEY }), body }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    expect((await send(raw, 'wrong-secret-wrong-secret-0000')).status).toBe(401);
    const a = await send(raw); expect(a.status, JSON.stringify(a.body)).toBe(200);
    const b = await send(raw); expect(b.status).toBe(200); expect(JSON.stringify(b.body)).toMatch(/DUPLICATE/i);
    const other = JSON.stringify({ ...env, eventId: `xp_rx_${tag}`, type: 'PrescriptionIssued' });
    expect((await send(other, RAD_SECRET, 'PrescriptionIssued', `xp_rx_${tag}`)).status).toBe(403);
  });

  it('FINDING: the patient view at Kiorex (/me/imaging/reports) reads through the MOCK imaging port: no real centre data can appear there', async () => {
    const p = await patientLogin(PATIENT_1);
    const r = await kiorex(p.accessToken, 'GET', '/me/imaging/reports');
    expect([200, 403]).toContain(r.status); // capability launch-locked (403 FEATURE_DISABLED) or the mock adapter's data
    expect(JSON.stringify(r.body)).not.toContain(orgId);
    void reportId; void waitFor;
  });

  it('Clinic cancels the referral: the referral reference is revoked at the Clinic and RadiologyReferralCancelled is emitted once (idempotent)', async () => {
    const c1 = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/cancel`, { reasonCode: 'ISSUED_IN_ERROR', reason: 'xp synthetic cancellation' });
    expect(c1.status, JSON.stringify(c1.body)).toBe(200);
    const c2 = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/cancel`, { reasonCode: 'ISSUED_IN_ERROR', reason: 'xp synthetic cancellation' });
    expect(c2.status).toBe(200);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'RadiologyReferralCancelled' and "aggregateId" = $1`, [referralId])).toBe(1);
    void issuedVersion; void digest;
  });
});
