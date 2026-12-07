import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { kiorly, kiorex, staffLogin, patientLogin, opsLogin, q, waitFor } from '../../src/clients.js';
import { KIOREX_API, PATIENT_1 } from '../../src/env.js';
import { XP, rad, radToken, signed, count, radKiorlyAdmin, ensureVerifiedRadCredentials, type RadPrincipal } from '../../src/xp.js';
import { recordDevGate, releaseDevGate, setFlag } from '../../src/verticals.js';
import { secondSuperAdmin } from '../../src/growth.js';

/**
 * F5 Radiology referral -> Kiorex -> centre -> report -> patient view (master prompt 5.5) on the xp stack, with NO harness bridge (G-XP-01 closed by founder decisions
 * 2a-A / 2b-A / 2c-A, 3 Dec 2026: platform d8a52363, Passport 37bf269, contracts 1.36.0, Radiology 4668884).
 * Every hop is the products' own transport: Clinic referral -> signed Clinic webhook -> Kiorex ImagingReferral (linked patient) -> Kiorex HttpImagingAdapter with a Passport
 * client-credentials token (kiorex-platform-service, synthetic secret of this private stack) -> Radiology partner API (/partner/v1: facilities, services, slots, inbound referral
 * relay, booking) -> RIS -> Radiology's own signed dispatcher -> Kiorex radiology webhook (booking found by the per-centre pseudonym) -> /me/imaging/reports read through the
 * partner API. Switches ON on this private stack only: Kiorex KX_IMAGING_HTTP_ENABLED (env), kiorex.radiology_bookings (DEV-ONLY gate evidence), Radiology radiology.partner_api
 * and radiology.inbound_inbox per organisation. Fixture (labelled): the Kiorex-Clinic patient link row (that link is made by a booking, proven in xp-02). The centre's licence
 * evidence travels in the partner Facility (contracts 1.39.0; G-XP-06 closed by Radiology a1ba3e6, platform 2042f832/af18fd8c); the pseudonym is keyed by the partner registration.
 */
describe.skipIf(!XP)('xp-05 F5 radiology: referral -> Kiorex -> centre (partner API) -> exam -> report -> Kiorex -> patient', () => {
  const tag = randomUUID().slice(0, 6);
  const orgId = randomUUID(); // organisation ids are uuids in the Radiology schema
  let doc = '', tenantId = '', clinicId = '', patientId = '', doctorId = '', referralId = '', issuedVersion = 1, digest = '';
  const admin: RadPrincipal = { userId: 'xp-admin', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.equipment.manage', 'radiology.finance.view', 'radiology.register', 'radiology.inbox.replay'], departmentIds: '*' };
  const recep: RadPrincipal = { userId: 'xp-reception', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RECEPTIONIST' };
  const tech: RadPrincipal = { userId: 'xp-tech', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.acquire', 'radiology.images.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RADIOGRAPHER', credentialStatus: 'VERIFIED', qualifications: [] };
  const radiologist: RadPrincipal = { userId: 'xp-radiologist', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.screen', 'radiology.report', 'radiology.sign', 'radiology.release', 'radiology.images.view', 'radiology.acquire'], departmentIds: '*', clinicalRole: 'RADIOLOGIST', credentialStatus: 'VERIFIED', licenceExpiresAt: '2099-01-01T00:00:00.000Z' };
  const service: RadPrincipal = { userId: 'kiorex-platform', orgId, role: 'SERVICE', permissions: ['radiology.inbox.deliver'], departmentIds: '*' };
  const T = (p: RadPrincipal) => radToken(p);
  let usSvc = '', usEq = '', licenceBefore: unknown = 'unset', patientKey = '', reportId = '', facilityId = '', registrationId = '', kxBookingId = '', centreBookingId = '', sub = '', pt = '', ops = '';
  let checker: { token: string; drop: () => Promise<void> } | null = null;
  const centrePhone = `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`; // the centre's own patient record (never sent to Kiorex)
  const RAD_KEY = 'kx_rad_xp_dev', RAD_SECRET = 'xp_rad_webhook_secret_0123456789abcdef'; // synthetic, this private stack only (xp-stack.sh RAD_ENV)
  const FLAG = 'kiorex.radiology_bookings';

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
    // Kiorex side: the patient (PATIENT_1) and the Clinic patient are the same person. FIXTURE (labelled): the LINKED KiorlyPatientLink row a Kiorex booking at this Clinic creates (xp-02 proves that path)
    const p = await patientLogin(PATIENT_1); pt = p.accessToken; sub = p.sub;
    await q('kiorex_platform', `delete from "KiorlyPatientLink" where "kiorlyPatientId" = $1`, [patientId]);
    await q('kiorex_platform', `insert into "KiorlyPatientLink" (id, sub, "clinicId", "kiorlyPatientId", evidence, status) values ($1,$2,$3,$4,'PHONE','LINKED')`, [`xp05_lk_${tag}`, sub, clinicId, patientId]);
    ops = (await opsLogin()).accessToken;
    await recordDevGate(ops, FLAG); await setFlag(ops, FLAG, 'ON'); // launch-locked; DEV-ONLY gate evidence on this private database
    // Radiology side: a synthetic imaging centre onboarded through the product API, connected to Kiorex; radiology, inbound inbox and the partner API on with DEV-ONLY gate evidence
    const ob = await rad(T(radKiorlyAdmin(orgId)), 'POST', '/v1/admin/onboard', { id: orgId, name: `XP Imaging ${tag}`, orgCode: `X${tag.slice(0, 5).toUpperCase()}`, structure: 'INDEPENDENT_ORGANIZATION', kiorex: 'CONNECTED', modalities: ['XRAY', 'US', 'CT'], equipmentAe: { CT: 'XP_CT', XRAY: 'XP_DX', US: 'XP_US' }, releasePolicy: { releaseRequiresPayment: false, peerReviewRequired: false, notifyPatient: true, patientImages: false } });
    expect([200, 201], JSON.stringify(ob.body)).toContain(ob.status);
    usSvc = ob.body.services.find((s: string) => s.endsWith('_us')); usEq = ob.body.equipment.find((s: string) => s.endsWith('_us'));
    const ev = 'DEV-ONLY-NOT-A-REAL-GATE';
    // Launch-locked flags (partner_api, marketplace, …) require KIORLY_ADMIN — centre STAFF cannot switch them ON.
    const f = await rad(T(radKiorlyAdmin(orgId)), 'PUT', '/v1/config/flags', { value: { enabled: ['radiology.enabled', 'radiology.inbound_inbox', 'radiology.partner_api', 'radiology.marketplace'], gateEvidence: { 'radiology.enabled': ev, 'radiology.inbound_inbox': ev, 'radiology.partner_api': ev, 'radiology.marketplace': ev } }, reason: 'xp private stack' });
    expect([200, 201], JSON.stringify(f.body)).toContain(f.status);
    // S12: signing reads the credential register, not the JWT claim.
    await ensureVerifiedRadCredentials(orgId, radiologist.userId);
    // the centre opens itself to the marketplace with its own four switches (all off after onboarding), through its admin API
    const usDept = (await q('kiorly_radiology', `select s.department_id d, dp.branch_id b from services s join departments dp on dp.id = s.department_id where s.id = $1`, [usSvc]))[0];
    for (const [level, id] of [['organization', orgId], ['branch', usDept.b], ['department', usDept.d], ['service', usSvc]] as const) {
      const sw = await rad(T(admin), 'PUT', `/v1/marketplace/${level}/${id}`, { enabled: true, reason: 'xp private stack: open to Kiorex' });
      expect([200, 201], `${level} ${JSON.stringify(sw.body)}`).toContain(sw.status);
    }
    // the centre records its own facility licence (contracts 1.39.0, Radiology a1ba3e6); the partner Facility carries it to Kiorex (G-XP-06)
    const lic = await rad(T(admin), 'PUT', `/v1/branches/${usDept.b}/licences`, { licenceNo: `XP-LIC-${tag}`, licenceValidUntil: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10), reason: 'xp synthetic licence (not a real licence)' });
    expect([200, 201], JSON.stringify(lic.body)).toContain(lic.status);
    // Kiorex side: the RADIOLOGY partner registration (ops registers it; idempotent across reruns on the same database)
    const list = await kiorex(ops, 'GET', '/admin/partners');
    if (!(list.body ?? []).some((x: any) => x.clientKey === RAD_KEY)) { const reg = await kiorex(ops, 'POST', '/admin/partners/radiology', { name: 'XP Imaging (synthetic)', baseUrl: 'http://localhost:4956', clientKey: RAD_KEY, clientSecret: RAD_SECRET, webhookSecret: RAD_SECRET, active: true }); expect(reg.status, JSON.stringify(reg.body)).toBe(201); }
    registrationId = (await kiorex(ops, 'GET', '/admin/imaging/radiology-registrations')).body.find((r: any) => r.baseUrl?.includes(':4956'))?.id;
    expect(registrationId, 'the RADIOLOGY registration is listed for linking').toBeTruthy();
  });
  afterAll(async () => { await releaseDevGate(ops, FLAG).catch(() => undefined); await checker?.drop().catch(() => undefined); });

  it('Clinic: the verified doctor issues an electronic referral (immutable digest, version 1); RadiologyReferralIssued leaves the Clinic signed and Kiorex stores it for the linked patient', async () => {
    const d = await kiorly(doc, 'POST', '/clinical/radiology-referrals', { clinicId, patientId, modality: 'US', priority: 'ROUTINE', clinicalInfo: 'Right upper quadrant pain (synthetic)', exams: [{ nameEn: 'Ultrasound abdomen', bodyRegion: 'abdomen' }] });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300); referralId = d.body.id;
    const i = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/issue`, {});
    expect(i.status, JSON.stringify(i.body)).toBe(200);
    digest = i.body.digestSha256 ?? i.body.version?.digestSha256 ?? ''; issuedVersion = i.body.version?.version ?? i.body.version ?? 1;
    expect((await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/issue`, {})).status).toBe(200); // idempotent
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId])).toBe(1);
    const ob = await waitFor('outbox SENT', async () => (await q('kiorly', `select id, status, payload from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId])).find((r: any) => r.status === 'SENT'), 30_000);
    expect(JSON.stringify(ob.payload)).not.toMatch(new RegExp(`Imaging${tag}|Right upper quadrant`)); // no patient name or clinical text on the wire
    const rows = await waitFor('Kiorex ImagingReferral', async () => { const r = await q('kiorex_platform', `select status, sub, "issuedEnvelopeEnc" is not null as env from "ImagingReferral" where "referralId" = $1`, [referralId.replace(/:v\d+$/, '')]); return r.length ? r : undefined; }, 30_000);
    expect(rows, 'stored once, for the linked Kiorex patient, with the envelope kept (encrypted) for the centre').toEqual([{ status: 'ISSUED', sub, env: true }]);
    const mine = await kiorex(pt, 'GET', '/me/imaging/referrals');
    expect(JSON.stringify(mine.body)).toContain(referralId.replace(/:v\d+$/, ''));
  });

  it('Kiorex ops (2c-A): Kiorex reads the centre over the partner API with its Passport service identity, a super admin links the facility once (a silent re-link is refused), sync records it, a second person verifies it', async () => {
    const cand = await kiorex(ops, 'GET', `/admin/imaging/radiology-registrations/${registrationId}/facilities`);
    expect(cand.status, `partner API /facilities with the client-credentials token: ${JSON.stringify(cand.body)}`).toBe(200);
    const fac = (cand.body ?? []).find((x: any) => x.orgId === orgId);
    expect(fac, JSON.stringify(cand.body)).toBeTruthy(); expect(fac.modalities).toContain('US');
    facilityId = fac.facilityId;
    const link = await kiorex(ops, 'PUT', `/admin/imaging/facilities/${facilityId}/radiology-link`, { registrationId, radiologyOrgId: orgId, note: 'xp private stack onboarding' });
    expect(link.status, JSON.stringify(link.body)).toBe(200);
    expect((await kiorex(ops, 'PUT', `/admin/imaging/facilities/${facilityId}/radiology-link`, { registrationId, radiologyOrgId: orgId })).body.unchanged).toBe(true);
    expect((await kiorex(ops, 'PUT', `/admin/imaging/facilities/${facilityId}/radiology-link`, { registrationId, radiologyOrgId: randomUUID() })).status, 'a re-link needs relink=true and a note').toBe(409);
    expect(await count('kiorex_platform', `select 1 from "AuditLog" where action = 'imaging.facility_linked' and "resourceId" = $1`, [facilityId])).toBeGreaterThanOrEqual(1);
    const sy = await kiorex(ops, 'POST', '/admin/imaging/facilities/sync'); expect(sy.status, JSON.stringify(sy.body)).toBe(200);
    const rec = (await q('kiorex_platform', `select "licenceNo", "licenceValidUntil" from "ImagingFacilityRecord" where "facilityId" = $1`, [facilityId]))[0];
    expect(rec, 'the linked facility is recorded at Kiorex by the sync').toBeTruthy(); licenceBefore = rec;
    const prop = await kiorex(ops, 'POST', `/admin/imaging/facility-review/${facilityId}/proposals`, { action: 'APPROVE', note: 'xp synthetic centre' });
    expect(prop.status, JSON.stringify(prop.body)).toBe(201);
    expect((await kiorex(ops, 'POST', `/admin/imaging/facility-review/proposals/${prop.body.id}/confirm`)).status, 'the proposer cannot confirm').toBe(403);
    checker = await secondSuperAdmin();
    const conf = await kiorex(checker.token, 'POST', `/admin/imaging/facility-review/proposals/${prop.body.id}/confirm`);
    expect(conf.body, JSON.stringify(conf.body)).toMatchObject({ status: 'APPLIED', outcome: 'VERIFIED' });
  });

  it('G-XP-06: the licence the centre recorded reaches Kiorex through the partner Facility (no fixture); the ops licence-evidence route is closed to a patient', async () => {
    expect(licenceBefore).toMatchObject({ licenceNo: `XP-LIC-${tag}` });
    expect(new Date((licenceBefore as any).licenceValidUntil).getTime()).toBeGreaterThan(Date.now());
    const anon = await kiorex(pt, 'PUT', `/admin/imaging/facility-review/${facilityId}/licence-evidence`, { licenceNo: 'X', issuer: 'X', licenceValidUntil: '2099-01-01', documentRef: 'x' });
    expect([401, 403], 'a patient cannot record licence evidence').toContain(anon.status);
  });

  it('the patient finds the verified centre, its ultrasound service and free slots at Kiorex; every answer comes from the centre over the partner API', async () => {
    const fl = await kiorex(pt, 'GET', '/imaging/facilities?modality=US');
    expect(fl.status, JSON.stringify(fl.body)).toBe(200);
    expect((fl.body.items ?? []).map((x: any) => x.facilityId)).toContain(facilityId);
    const sv = await kiorex(pt, 'GET', `/imaging/facilities/${facilityId}/services`);
    expect(sv.status, JSON.stringify(sv.body)).toBe(200);
    expect((sv.body.items ?? []).find((x: any) => x.serviceId === usSvc), JSON.stringify(sv.body)).toMatchObject({ modality: 'US' });
    const sl = await kiorex(pt, 'GET', `/imaging/facilities/${facilityId}/services/${usSvc}/slots?from=${encodeURIComponent(new Date(Date.now() + 3600_000).toISOString())}&to=${encodeURIComponent(new Date(Date.now() + 3 * 86400_000).toISOString())}`);
    expect(sl.status, JSON.stringify(sl.body)).toBe(200); expect(sl.body.slots.length).toBeGreaterThan(0);
    // the partner API refuses a caller without a Passport client-credentials token
    const anon = await fetch(`http://localhost:4956/partner/v1/facilities`); expect([401, 403]).toContain(anon.status);
    const staff = await fetch(`http://localhost:4956/partner/v1/facilities`, { headers: { authorization: `Bearer ${T(admin)}` } }); expect([401, 403], 'a centre staff token is not a Kiorex service token').toContain(staff.status);
    const person = await fetch(`http://localhost:4956/partner/v1/facilities`, { headers: { authorization: `Bearer ${pt}` } }); expect([401, 403], 'a patient Passport token is not a client-credentials token').toContain(person.status);
  });

  it('Radiology inbox rules (its own service principal, not the Kiorex hop): an out-of-order cancellation tombstones a late issue; a staff token cannot inject events', async () => {
    const ob = (await q('kiorly', `select id, payload, "createdAt" from "OutboxEvent" where type = 'RadiologyReferralIssued' and "aggregateId" = $1`, [referralId]))[0];
    const ghost = `rref_xp_${tag}`;
    const base = { aggregateType: 'RadiologyReferral', aggregateId: ghost, target: 'RADIOLOGY', occurredAt: new Date().toISOString() };
    const cancel = { ...base, eventId: `xp_c_${tag}`, type: 'RadiologyReferralCancelled', data: { referralId: ghost, version: 1, reasonCode: 'ISSUED_IN_ERROR', cancelledAt: new Date().toISOString() } };
    const lateIssue = { ...base, eventId: `xp_i_${tag}`, type: 'RadiologyReferralIssued', data: { ...ob.payload, referralId: ghost, version: 1 } };
    expect((await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: cancel })).status).toBe(200);
    expect((await rad(T(service), 'POST', '/v1/inbound/events', { source: 'kiorex', event: lateIssue })).status).toBe(200);
    expect((await rad(T(admin), 'GET', '/v1/referral-intake')).body.find((x: any) => x.referral_id === ghost)?.status).toBe('CANCELLED');
    expect((await rad(T(admin), 'POST', '/v1/inbound/events', { source: 'kiorex', event: { ...lateIssue, eventId: `xp_forged_${tag}` } })).status).toBe(403);
  });

  it('Health Passport at the centre: the patient issues a QR at Kiorex, Radiology redeems it through the real signed partner route, the patient approves, staff LINK it to the centre\'s patient (the per-centre Kiorex reference a Kiorex booking needs)', async () => {
    const reg = await rad(T(recep), 'POST', '/v1/patients', { fullName: `Xp Scanpatient ${tag}`, dob: '1987-05-05', phone: centrePhone });
    expect([200, 201], JSON.stringify(reg.body)).toContain(reg.status); patientKey = reg.body.patientKey;
    const iss = await kiorex(pt, 'POST', '/me/passport/tokens', { purpose: 'IDENTITY_SHARE' });
    expect(iss.status, JSON.stringify(iss.body)).toBe(201);
    let r = await rad(T(recep), 'POST', '/v1/patients/identity/passport/redeem', { token: iss.body.token });
    expect([200, 201, 202], JSON.stringify(r.body)).toContain(r.status);
    if (String(JSON.stringify(r.body)).includes('PENDING')) {
      const approvalId = r.body.approvalId ?? r.body.approvalRef ?? r.body.id;
      const pend = await waitFor('pending approval at Kiorex', async () => { const x = await kiorex(pt, 'GET', '/me/passport/pending-approvals'); return (x.body?.items ?? x.body ?? [])[0]; }, 20_000);
      expect((await kiorex(pt, 'POST', `/me/passport/approvals/${pend.id}`, { decision: 'approve' })).status).toBe(200);
      r = await waitFor('granted at the centre', async () => { const x = await rad(T(recep), 'GET', `/v1/patients/identity/passport/approvals/${encodeURIComponent(approvalId)}`); return String(JSON.stringify(x.body)).includes('GRANTED') ? x : undefined; }, 30_000);
    }
    const ref = r.body.kiorexPatientRef;
    expect(ref, JSON.stringify(r.body)).toMatch(/^kxpr_/);
    const link = await rad(T(recep), 'POST', '/v1/patients/identity/passport/confirm', { action: 'LINK', kiorexPatientRef: ref, patientKey });
    expect([200, 201], JSON.stringify(link.body)).toContain(link.status);
    expect((await q('kiorly_radiology', `select kiorex_passport_ref r from patients where patient_key = $1`, [patientKey]))[0].r).toBe(ref);
    expect((await rad(T(recep), 'POST', '/v1/patients/identity/passport/redeem', { token: iss.body.token })).status, 'a used QR is refused').toBeGreaterThanOrEqual(400);
  });

  it('Kiorex -> Radiology (no bridge): the patient books at Kiorex against the referral; Kiorex relays the referral into the centre\'s inbox and books over the partner API with the consent token and the per-centre pseudonym; the centre holds one confirmed KIOREX booking', async () => {
    const from = new Date(Date.now() + 2 * 3600_000).toISOString(), to = new Date(Date.now() + 2 * 86400_000).toISOString();
    const sl = await kiorex(pt, 'GET', `/imaging/facilities/${facilityId}/services/${usSvc}/slots?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    const slot = sl.body.slots[0]; expect(slot, JSON.stringify(sl.body)).toBeTruthy();
    const bk = await kiorex(pt, 'POST', '/imaging/bookings', { facilityId, serviceId: usSvc, slotStartsAt: slot.startsAt, referralId: referralId.replace(/:v\d+$/, '') });
    expect(bk.status, JSON.stringify(bk.body)).toBe(201);
    kxBookingId = bk.body.id ?? bk.body.bookingId;
    const kx = (await q('kiorex_platform', `select status, "partnerRef" from "ImagingBooking" where id = $1`, [kxBookingId]))[0];
    expect(kx, JSON.stringify(bk.body)).toMatchObject({ status: 'CONFIRMED' }); centreBookingId = kx.partnerRef;
    expect(await count('kiorly_radiology', `select 1 from referral_intake where org_id = $1 and referral_id = $2`, [orgId, referralId.replace(/:v\d+$/, '')]), 'the referral reached the centre through the partner inbox, once').toBe(1);
    const cb = (await q('kiorly_radiology', `select id, state, patient_key, kiorex_source_ref from bookings where org_id = $1 and kiorex_source_ref = $2`, [orgId, kxBookingId]));
    expect(cb, 'one booking at the centre, for the linked patient').toEqual([{ id: centreBookingId, state: 'CONFIRMED', patient_key: patientKey, kiorex_source_ref: kxBookingId }]);
    const again = await kiorex(pt, 'POST', '/imaging/bookings', { facilityId, serviceId: usSvc, slotStartsAt: sl.body.slots[1]?.startsAt ?? slot.startsAt, referralId: referralId.replace(/:v\d+$/, '') });
    expect(again.status, 'one booking per referral version').toBe(409);
    expect(await count('kiorly_radiology', `select 1 from bookings where org_id = $1 and kiorex_source_ref is not null`, [orgId])).toBe(1);
  });

  it('Radiology RIS end to end on the Kiorex booking: check-in, ID sighted, screening, acquisition, DICOM upload into the in-process SIMULATED PACS (RM_MODE=simulated; no real PACS), QC, report drafted, signed, released', async () => {
    const bookingId = centreBookingId;
    const ci = await rad(T(recep), 'POST', `/v1/bookings/${bookingId}/check-in`); expect([200, 201], `check-in ${JSON.stringify(ci.body)}`).toContain(ci.status);
    const ex = await rad(T(recep), 'POST', '/v1/exams', { bookingId }); expect([200, 201], JSON.stringify(ex.body)).toContain(ex.status);
    const examId = ex.body.examId;
    const idc = await rad(T(recep), 'POST', `/v1/exams/${examId}/identity`, { proof: { method: 'ID_SIGHTED', checkedBy: recep.userId } });
    expect(idc.body?.confirmed, JSON.stringify(idc.body)).toBe(true);
    const eq = (await q('kiorly_radiology', `select equipment_id e from bookings where id = $1`, [bookingId]).catch(() => []))[0]?.e ?? usEq;
    const steps: [RadPrincipal, string, string, unknown][] = [
      [radiologist, 'POST', `/v1/exams/${examId}/screen`, { answers: {}, decision: { decision: 'CLEARED', reason: 'xp: no contraindication for ultrasound' } }],
      [tech, 'POST', `/v1/exams/${examId}/schedule`, { equipmentId: eq }],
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

  it('Radiology -> Kiorex: the centre\'s own signed dispatcher delivers RadiologyReportReleased once; Kiorex finds the booking by the per-centre pseudonym and marks it REPORT_RELEASED', async () => {
    const row = await waitFor('outbox delivered', async () => (await q('kiorly_radiology', `select status, attempts, last_error, event from outbox where org_id = $1 and event->>'name' = 'RadiologyReportReleased'`, [orgId])).find((r: any) => r.status !== 'PENDING'), 30_000);
    expect(row, JSON.stringify(row)).toMatchObject({ status: 'SENT' });
    expect(row.last_error).not.toBe('LOCAL_ONLY');
    expect(await count('kiorex_platform', `select 1 from "WebhookReceipt" where "eventId" = $1`, [row.event.eventId])).toBe(1);
    const kx = await waitFor('Kiorex booking REPORT_RELEASED', async () => (await q('kiorex_platform', `select status, "reportId" from "ImagingBooking" where id = $1`, [kxBookingId])).find((b: any) => b.status === 'REPORT_RELEASED'), 30_000);
    expect(kx.reportId).toBe(reportId);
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

  it('the patient reads the released report at Kiorex (/me/imaging/reports) through the partner API: the sealed document, no name, date of birth or contact; images are not offered over HTTP', async () => {
    const list = await kiorex(pt, 'GET', '/me/imaging/reports');
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    expect(list.body.unavailable ?? []).not.toContain(facilityId);
    const item = (list.body.items ?? []).find((x: any) => x.reportId === reportId);
    expect(item, JSON.stringify(list.body)).toMatchObject({ facilityId });
    const one = await kiorex(pt, 'GET', `/me/imaging/reports/${facilityId}/${reportId}`);
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    expect(JSON.stringify(one.body.document)).toContain('No abnormality');
    const doc = JSON.stringify(one.body);
    for (const pii of [`Scanpatient ${tag}`, '1987-05-05', centrePhone]) expect(doc, `no ${pii === centrePhone ? 'phone' : pii} in the document Kiorex shows`).not.toContain(pii);
    expect(one.body.imagesAvailable).toBe(false);
    expect((await kiorex(pt, 'POST', `/me/imaging/reports/${facilityId}/${reportId}/images`)).status).toBe(409);
  });

  it('Clinic cancels the referral: RadiologyReferralCancelled is emitted once (idempotent) and Kiorex marks its referral CANCELLED; the reported booking stays as it is', async () => {
    const c1 = await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/cancel`, { reasonCode: 'ISSUED_IN_ERROR', reason: 'xp synthetic cancellation' });
    expect(c1.status, JSON.stringify(c1.body)).toBe(200);
    expect((await kiorly(doc, 'POST', `/clinical/radiology-referrals/${referralId}/cancel`, { reasonCode: 'ISSUED_IN_ERROR', reason: 'xp synthetic cancellation' })).status).toBe(200);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'RadiologyReferralCancelled' and "aggregateId" = $1`, [referralId])).toBe(1);
    await waitFor('Kiorex referral CANCELLED', async () => (await q('kiorex_platform', `select status from "ImagingReferral" where "referralId" = $1`, [referralId.replace(/:v\d+$/, '')])).find((r: any) => r.status === 'CANCELLED'), 30_000);
    expect((await q('kiorex_platform', `select status from "ImagingBooking" where id = $1`, [kxBookingId]))[0].status).toBe('REPORT_RELEASED');
    void issuedVersion; void digest;
  });
});
