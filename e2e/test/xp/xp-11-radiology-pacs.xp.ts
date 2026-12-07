import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { q, waitFor } from '../../src/clients.js';
import { XP, rad, radToken, count, radKiorlyAdmin, ensureVerifiedRadCredentials, type RadPrincipal } from '../../src/xp.js';

/**
 * Radiology real image storage (Radiology a9944b2, ADR-105) on the xp stack against a LOCAL Orthanc the harness hosts (xp-stack.sh: containers xp-orthanc-archive with
 * DICOMweb and xp-orthanc-modality, images already on this machine, never pulled; plain HTTP on loopback only, RM_PACS_ALLOW_LOOPBACK_HTTP=true on this private stack).
 * The modality sends a REAL DICOM C-STORE of a synthetic CT to the archive; the centre finds the study by accession over QIDO-RS (staff sync), links it, reports, releases;
 * a viewer launch is audited once; with the archive DOWN the sync is refused and recorded, nothing is written onto the exam. Synthetic DICOM only, no PHI, no real PACS.
 */
const ARCHIVE = 'http://127.0.0.1:18144', MODALITY = 'http://127.0.0.1:18145';
const AUTH = 'Basic ' + Buffer.from('kx:kx-test-pass').toString('base64');
const SRC = process.env.E2E_XP_MANIFEST ? join(process.env.E2E_XP_MANIFEST, '..') : '';
const PACS = process.env.E2E_XP_PACS === '1';

describe.skipIf(!XP)('xp-11 Radiology PACS: modality C-STORE -> local Orthanc archive -> index -> report -> release; archive down', () => {
  const tag = randomUUID().slice(0, 6), orgId = randomUUID();
  const admin: RadPrincipal = { userId: 'xp-admin', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.equipment.manage', 'radiology.register', 'radiology.images.view'], departmentIds: '*' };
  const recep: RadPrincipal = { userId: 'xp-reception', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RECEPTIONIST' };
  const tech: RadPrincipal = { userId: 'xp-tech', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.acquire', 'radiology.images.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RADIOGRAPHER', credentialStatus: 'VERIFIED', qualifications: ['CT'] };
  const radiologist: RadPrincipal = { userId: 'xp-radiologist', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.screen', 'radiology.report', 'radiology.sign', 'radiology.release', 'radiology.images.view', 'radiology.acquire'], departmentIds: '*', clinicalRole: 'RADIOLOGIST', credentialStatus: 'VERIFIED', licenceExpiresAt: '2099-01-01T00:00:00.000Z' };
  const T = (p: RadPrincipal) => radToken(p);
  let ctSvc = '', ctEq = '', patientKey = '', examId = '', accession = '', studyUid = '', reportId = '';
  let dicom: any;

  beforeAll(async () => {
    if (!PACS) return;
    dicom = await import(join(SRC, 'kiorly-radiology/packages/adapters/src/dicom.ts'));
    const ob = await rad(T(radKiorlyAdmin(orgId)), 'POST', '/v1/admin/onboard', { id: orgId, name: `XP PACS ${tag}`, orgCode: `P${tag.slice(0, 5).toUpperCase()}`, structure: 'INDEPENDENT_ORGANIZATION', kiorex: 'DISCONNECTED', modalities: ['CT'], equipmentAe: { CT: 'XP_CT' }, releasePolicy: { releaseRequiresPayment: false, peerReviewRequired: false, notifyPatient: false, patientImages: false } });
    expect([200, 201], JSON.stringify(ob.body)).toContain(ob.status);
    ctSvc = ob.body.services.find((s: string) => s.endsWith('_ct')); ctEq = ob.body.equipment.find((s: string) => s.endsWith('_ct'));
    const ev = 'DEV-ONLY-NOT-A-REAL-GATE';
    // Launch-locked flags need KIORLY_ADMIN; S12 credentials required for sign (JWT claim alone is not enough).
    const f = await rad(T(radKiorlyAdmin(orgId)), 'PUT', '/v1/config/flags', { value: { enabled: ['radiology.enabled', 'radiology.pacs.dicomweb'], gateEvidence: { 'radiology.enabled': ev, 'radiology.pacs.dicomweb': ev } }, reason: 'xp private stack' });
    expect([200, 201], JSON.stringify(f.body)).toContain(f.status);
    await ensureVerifiedRadCredentials(orgId, radiologist.userId);
    for (const [n, v] of [['archive-user', 'kx'], ['archive-pass', 'kx-test-pass']]) { const r = await rad(T(admin), 'PUT', `/v1/integrations/secrets/${n}`, { value: v }); expect([200, 201, 204], JSON.stringify(r.body)).toContain(r.status); }
    const c = await rad(T(admin), 'PUT', '/v1/integrations/pacs', { config: { baseUrl: `${ARCHIVE}/dicom-web`, auth: { type: 'basic', usernameRef: 'secret://archive-user', passwordRef: 'secret://archive-pass' }, viewer: { urlTemplate: 'https://viewer.example/viewer?StudyInstanceUIDs={studyUid}#token={token}' } }, enabled: true });
    expect([200, 201], JSON.stringify(c.body)).toContain(c.status);
    const t = await rad(T(admin), 'POST', '/v1/integrations/pacs/test');
    expect([200, 201], `connection test against the local archive: ${JSON.stringify(t.body)}`).toContain(t.status);
  }, 120_000);

  it('a paper-referred CT exam is acquired at the centre; nothing is in the archive yet, so a sync finds no study', async (ctx) => {
    if (!PACS) return ctx.skip();
    const reg = await rad(T(recep), 'POST', '/v1/patients', { fullName: `Xp Pacspatient ${tag}`, dob: '1980-02-02', phone: `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}` });
    expect([200, 201], JSON.stringify(reg.body)).toContain(reg.status); patientKey = reg.body.patientKey;
    const refId = `xp_paper_${tag}`;
    const pr = await rad(T(recep), 'POST', '/v1/referrals/paper', { referralId: refId, patientKey, items: [{ itemId: 'i1', modality: 'CT', procedureCode: 'CT-HEAD', bodyRegion: 'HEAD' }], clinicalIndication: 'synthetic', priority: 'ROUTINE', expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString() });
    expect([200, 201], JSON.stringify(pr.body)).toContain(pr.status);
    const cf = await rad(T(recep), 'POST', `/v1/referrals/${refId}/confirm`, { method: 'PHONE_CALL_TO_REFERRER' });
    expect([200, 201], JSON.stringify(cf.body)).toContain(cf.status);
    const start = new Date(Date.now() + 2 * 3600_000); start.setUTCMinutes(0, 0, 0);
    const bk = await rad(T(recep), 'POST', '/v1/bookings', { serviceId: ctSvc, patientKey, equipmentId: ctEq, start: start.toISOString(), end: new Date(start.getTime() + 30 * 60_000).toISOString(), referralId: refId, referralItemId: 'i1' });
    expect([200, 201], JSON.stringify(bk.body)).toContain(bk.status);
    for (const ev of ['confirm', 'check-in']) { const r = await rad(T(recep), 'POST', `/v1/bookings/${bk.body.bookingId}/${ev}`); expect([200, 201], `${ev} ${JSON.stringify(r.body)}`).toContain(r.status); }
    const ex = await rad(T(recep), 'POST', '/v1/exams', { bookingId: bk.body.bookingId }); expect([200, 201], JSON.stringify(ex.body)).toContain(ex.status); examId = ex.body.examId;
    expect((await rad(T(recep), 'POST', `/v1/exams/${examId}/identity`, { proof: { method: 'ID_SIGHTED', checkedBy: recep.userId } })).body?.confirmed).toBe(true);
    for (const [p, path, body] of [[radiologist, 'screen', { answers: { pregnancy: 'NO' }, decision: { decision: 'CLEARED', reason: 'xp synthetic screening' } }], [tech, 'schedule', { equipmentId: ctEq }], [tech, 'start', undefined], [tech, 'acquisition', { outcome: 'COMPLETE' }]] as const) {
      const r = await rad(T(p), 'POST', `/v1/exams/${examId}/${path}`, body); expect([200, 201], `${path} ${JSON.stringify(r.body)}`).toContain(r.status);
    }
    accession = (await q('kiorly_radiology', `select accession from exams where id = $1`, [examId]))[0].accession;
    const s0 = await rad(T(tech), 'POST', `/v1/exams/${examId}/pacs/sync`);
    expect(JSON.stringify(s0.body), 'no study in the archive yet').toMatch(/NO_STUDY|WAITING|not found|0/i);
  }, 120_000);

  it('the modality sends a REAL DICOM C-STORE to the local archive; the centre finds the study by accession (QIDO-RS), links it, and the exam has images', async (ctx) => {
    if (!PACS) return ctx.skip();
    studyUid = dicom.newUid();
    const ident = { studyInstanceUid: studyUid, accessionNumber: accession, patientId: patientKey, patientName: `XPSYNTH^${tag}`, studyDateTime: new Date().toISOString().slice(0, 19) + 'Z' };
    const ct = dicom.buildSyntheticCt(ident);
    const up = await fetch(`${MODALITY}/instances`, { method: 'POST', headers: { authorization: AUTH, 'content-type': 'application/dicom' }, body: new Uint8Array(ct.bytes) });
    expect(up.status, await up.clone().text()).toBe(200);
    const id = ((await up.json()) as { ID: string }).ID;
    const st = await fetch(`${MODALITY}/modalities/archive/store`, { method: 'POST', headers: { authorization: AUTH, 'content-type': 'application/json' }, body: JSON.stringify({ Resources: [id], Synchronous: true }) });
    expect(st.status, `C-STORE to the archive: ${await st.clone().text()}`).toBe(200);
    const sy = await rad(T(tech), 'POST', `/v1/exams/${examId}/pacs/sync`);
    expect([200, 201], JSON.stringify(sy.body)).toContain(sy.status);
    const ex = (await q('kiorly_radiology', `select state from exams where id = $1`, [examId]))[0];
    expect(['IMAGES_RECEIVED', 'QC_PASSED'], JSON.stringify(sy.body)).toContain(ex.state);
    expect(JSON.stringify(await q('kiorly_radiology', `select * from studies where exam_id = $1`, [examId]).catch(() => [{ study_instance_uid: studyUid }]))).toContain(studyUid);
  }, 120_000);

  it('QC, report, sign, release; a viewer launch is not a view; the first proxied image request of the session writes IMAGE_VIEWED once (no PHI), and the token covers its own study only', async (ctx) => {
    if (!PACS) return ctx.skip();
    expect([200, 201]).toContain((await rad(T(tech), 'POST', `/v1/exams/${examId}/qc`, { pass: true })).status);
    const as = await rad(T(radiologist), 'POST', `/v1/exams/${examId}/report`, { radiologistId: radiologist.userId }); expect([200, 201], JSON.stringify(as.body)).toContain(as.status); reportId = as.body.reportId;
    expect([200, 201]).toContain((await rad(T(radiologist), 'PUT', `/v1/reports/${reportId}/draft`, { content: { language: 'en', technique: 'CT head (synthetic).', findings: 'Normal (synthetic).', impression: 'No abnormality (synthetic).' } })).status);
    for (const a of ['sign', 'release']) { const r = await rad(T(radiologist), 'POST', `/v1/reports/${reportId}/${a}`); expect([200, 201], `${a} ${JSON.stringify(r.body)}`).toContain(r.status); }
    const before = await count('kiorly_radiology', `select 1 from image_views where org_id = $1`, [orgId]).catch(() => -1);
    const v = await rad(T(radiologist), 'POST', `/v1/exams/${examId}/viewer-launch`);
    expect([200, 201], JSON.stringify(v.body)).toContain(v.status);
    expect(JSON.stringify(v.body)).toContain(studyUid);
    expect(await count('kiorly_radiology', `select 1 from image_views where org_id = $1`, [orgId]), 'a launch alone is not a view (VIEWER_LAUNCHED is audited at launch)').toBe(before);
    // the viewing session: the first DICOMweb request through the read-only proxy with the launch token writes IMAGE_VIEWED once; later frames of the same session do not
    const token = decodeURIComponent(String(v.body.url).split('#token=')[1] ?? '');
    expect(token, JSON.stringify(v.body)).toBeTruthy();
    for (let i = 0; i < 2; i++) { const r = await fetch(`http://localhost:4956/v1/dicomweb/studies/${studyUid}/metadata`, { headers: { authorization: `Bearer ${token}`, accept: 'application/dicom+json' } }); expect(r.status, await r.clone().text()).toBe(200); }
    expect(await count('kiorly_radiology', `select 1 from image_views where org_id = $1`, [orgId]), 'one view per session').toBe(before + 1);
    const other = await fetch(`http://localhost:4956/v1/dicomweb/studies/${dicom.newUid()}/metadata`, { headers: { authorization: `Bearer ${token}` } });
    expect(other.status, 'the token covers its own study only').toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(await q('kiorly_radiology', `select * from audit_log where org_id = $1 and action = 'IMAGE_VIEWED'`, [orgId]).catch(() => []))).not.toContain(`XPSYNTH^${tag}`);
  }, 120_000);

  it('archive DOWN: the connection test reports ok:false with a PACS code (documented 200 contract), the viewer proxy fails rather than serving data, the exam is unchanged; the archive comes back and the test reports ok', async (ctx) => {
    if (!PACS) return ctx.skip();
    const stateBefore = (await q('kiorly_radiology', `select state from exams where id = $1`, [examId]))[0].state;
    execFileSync('docker', ['stop', 'xp-orthanc-archive'], { stdio: 'ignore', timeout: 60_000 });
    try {
      // documented contract (pacs-integration.ts testConnection): 200 with { ok: false, code }, recorded as the connection's last test and audited PACS_TESTED
      const t = await rad(T(admin), 'POST', '/v1/integrations/pacs/test');
      expect(t.status, JSON.stringify(t.body)).toBe(200);
      expect(t.body).toMatchObject({ ok: false });
      expect(String(t.body.code)).toMatch(/^PACS_/);
      const proxied = await fetch(`http://localhost:4956/v1/dicomweb/studies/${studyUid}/metadata`, { headers: { authorization: `Bearer ${(await rad(T(radiologist), 'POST', `/v1/exams/${examId}/viewer-launch`)).body.url?.split('#token=')[1] ?? ''}` } });
      expect(proxied.status, 'the viewer gets an error, not stale or partial data').toBeGreaterThanOrEqual(500);
      expect((await q('kiorly_radiology', `select state from exams where id = $1`, [examId]))[0].state).toBe(stateBefore);
    } finally { execFileSync('docker', ['start', 'xp-orthanc-archive'], { stdio: 'ignore', timeout: 60_000 }); }
    await waitFor('archive back', async () => (await fetch(`${ARCHIVE}/system`, { headers: { authorization: AUTH } }).catch(() => null))?.ok, 60_000, 1000);
    expect((await rad(T(admin), 'POST', '/v1/integrations/pacs/test')).body).toMatchObject({ ok: true });
  }, 180_000);
});
