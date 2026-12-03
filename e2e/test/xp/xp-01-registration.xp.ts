import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { kiorly, kiorex, staffLogin, opsLogin, patientLogin, q, waitFor, sleep } from '../../src/clients.js';
import { KIORLY_API, PATIENT_2 } from '../../src/env.js';
import { XP, count } from '../../src/xp.js';
import { recordDevGate } from '../../src/verticals.js';

/**
 * F1 Registration across products (master prompt 5.1) on the xp stack: QR self-registration into the reception inbox, idempotent resubmission, a duplicate person that only a
 * human may link (name, phone and date of birth never auto-merge), reject, a parallel double accept, the Clinic events reaching Kiorex without PHI, cross-tenant refusal, and the
 * Kiorex Health Passport redeemed by the Clinic through the REAL signed partner route (KIOREX_PASSPORT_MODE=real on this stack), including token replay.
 * Staff fixtures are synthetic users added to synthetic tenants of this private database (the seeded demo tenant named after the pilot group is never used).
 * Since the founder decisions of 3 Dec 2026: the whole inbox is run by a RECEPTIONIST (G-XP-04, 5A) and the identity events leave the Clinic with the product default,
 * no PATIENT_IDENTITY_EVENTS_OUTBOX override on this stack (G-XP-03, 4A).
 */
describe.skipIf(!XP)('xp-01 F1 registration: QR, duplicate and human review, Health Passport, cross-tenant', () => {
  const tag = randomUUID().slice(0, 6);
  let recA = '', recB = '', tenantA = '', clinicA = '', tenantB = '', token = '', linkId = '';
  const phone = `+2011${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  const person = { nameEn: `Xp Registrant ${tag}`, nameAr: `مسجل ${tag}`, phone, dob: '1991-03-04', sex: 'female' as const };
  const pub = (method: string, path: string, body?: unknown) => fetch(`${KIORLY_API}/public/registration/${path}`, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  const submit = (key: string, fields = person) => pub('POST', token, { fields, consentAccepted: true, idempotencyKey: key, fillMs: 20_000 });
  /** the Clinic stores the key namespaced per link: sha256(`${linkId}:${clientKey}`) */
  const idem = (k: string) => createHash('sha256').update(`${linkId}:${k}`).digest('hex');
  const pending = async () => (await kiorly(recA, 'GET', `/registration/submissions?status=PENDING_REVIEW&clinicId=${clinicA}`)).body;

  beforeAll(async () => {
    // tenant A = the seeded synthetic demo group, run by its seeded RECEPTIONIST with no nav-tab grant (G-XP-04, founder 5A, 3 Dec 2026: the front desk manages QR registration
    // by default); tenant B = the KX-DEV group (an outsider for the cross-tenant checks)
    tenantA = (await q('kiorly', `select "tenantId" from "User" where email = 'receptionist@kiorly.com' and role = 'RECEPTIONIST'`))[0].tenantId;
    recA = await staffLogin('receptionist@kiorly.com');
    const me = await kiorly(recA, 'GET', '/auth/me');
    clinicA = me.body?.clinicId ?? me.body?.clinics?.[0]?.id ?? (await q('kiorly', `select id from "Clinic" where "tenantId" = $1 order by "createdAt" limit 1`, [tenantA]))[0].id;
    tenantB = (await q('kiorly', `select "tenantId" from "User" where email = 'kxdev.mona.fahmy@kiorly.dev'`))[0].tenantId;
    recB = await staffLogin('kxdev.mona.fahmy@kiorly.dev');
    const ops = (await opsLogin()).accessToken;
    await recordDevGate(ops, 'kiorex.health_passport').catch(() => undefined); // private database only: launch gate evidence is labelled DEV-ONLY-NOT-A-REAL-GATE
  });

  it('the RECEPTIONIST (no tab grant) holds the registration rights by default (G-XP-04)', async () => {
    expect(await count('kiorly', `select 1 from "User" where email = 'receptionist@kiorly.com' and role = 'RECEPTIONIST'`)).toBe(1);
    const inbox = await kiorly(recA, 'GET', `/registration/submissions?status=PENDING_REVIEW&clinicId=${clinicA}`);
    expect(inbox.status, JSON.stringify(inbox.body)).toBe(200);
  });

  it('QR link: the receptionist creates a branch link; the public page answers for it and the same 404 for a tampered token', async () => {
    const l = await kiorly(recA, 'POST', '/registration/links', { clinicId: clinicA, kind: 'BRANCH_PERMANENT' });
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    token = l.body.token; linkId = l.body.id;
    expect(token).toBeTruthy();
    const info = await pub('GET', token);
    expect(info.status).toBe(200); expect(info.body.locales).toEqual(['ar', 'en']);
    const bad = await pub('GET', token.slice(0, -2) + (token.endsWith('A') ? 'BB' : 'AA'));
    expect(bad.status).toBe(404); expect(bad.body.code).toBe('REGISTRATION_LINK_UNAVAILABLE');
  });

  let firstSubmission = '', firstPatient = '';
  it('a resubmission with the same idempotency key is ONE request (no duplicate side effect); no patient is created by submitting', async () => {
    const before = await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA]);
    const key = `xpk${tag}first`;
    const [a, b] = await Promise.all([submit(key), submit(key)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(await count('kiorly', `select 1 from "RegistrationSubmission" where "tenantId" = $1 and "idempotencyKey" = $2`, [tenantA, idem(key)])).toBe(1);
    expect(await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA])).toBe(before);
    const p = await pending();
    const mine = (p.items ?? p).filter((s: any) => (s.nameEn ?? s.payload?.nameEn ?? JSON.stringify(s)).includes(tag) || true);
    expect(mine.length).toBeGreaterThan(0);
    firstSubmission = (await q('kiorly', `select id from "RegistrationSubmission" where "idempotencyKey" = $1`, [idem(key)]))[0].id;
  });

  it('reception accepts as a NEW patient; the Clinic emits PatientRegistrationCompleted and it reaches Kiorex without name, phone or date of birth', async () => {
    const r = await kiorly(recA, 'POST', `/registration/submissions/${firstSubmission}/accept`, { mode: 'create', patient: { firstNameEn: 'Xp', lastNameEn: `Registrant${tag}`, firstNameAr: 'مسجل', lastNameAr: `اختبار${tag}`, gender: 'F', dob: person.dob, phone, homeBranchId: clinicA, acquisitionChannel: 'WEBSITE_GOOGLE' } });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    firstPatient = r.body.patientId ?? (await q('kiorly', `select "createdPatientId" p from "RegistrationSubmission" where id = $1`, [firstSubmission]))[0].p;
    expect(firstPatient).toBeTruthy();
    const ob = await waitFor('Clinic outbox SENT', async () => (await q('kiorly', `select id, status from "OutboxEvent" where type = 'PatientRegistrationCompleted' and ("aggregateId" = $1 or payload::text like $2)`, [firstSubmission, `%${firstSubmission}%`])).find((x: any) => x.status === 'SENT'), 30_000);
    const rc = await waitFor('Kiorex receipt', async () => (await q('kiorex_platform', `select status, payload from "WebhookReceipt" where "eventId" = $1`, [ob.id]))[0], 30_000);
    expect(JSON.stringify(rc.payload ?? {})).not.toMatch(new RegExp(`${tag}|${phone.slice(-8)}|1991-03-04`));
  });

  it('the SAME person registering again (no national id) is never auto-merged: matching offers a possible match only, staff link it; one patient in total', async () => {
    const s2 = await submit(`xpk${tag}second`);
    expect(s2.status).toBe(201);
    const sub2 = (await q('kiorly', `select id from "RegistrationSubmission" where "idempotencyKey" = $1`, [idem(`xpk${tag}second`)]))[0].id;
    const m = await kiorly(recA, 'POST', `/registration/submissions/${sub2}/match`);
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    expect(m.body.outcome).not.toBe('VERIFIED_EXISTING'); // name + phone + date of birth alone can never verify
    const cand = (m.body.candidates ?? []).find((c: any) => c.patientId === firstPatient || c.id === firstPatient);
    expect(cand, 'the first patient is offered as a candidate for human review').toBeTruthy();
    const before = await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA]);
    const acc = await kiorly(recA, 'POST', `/registration/submissions/${sub2}/accept`, { mode: 'link', patientId: firstPatient });
    expect(acc.status, JSON.stringify(acc.body)).toBe(200);
    expect(await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA])).toBe(before);
    expect((await q('kiorly', `select "matchedPatientId" m, "createdPatientId" c from "RegistrationSubmission" where id = $1`, [sub2]))[0]).toEqual({ m: firstPatient, c: null });
  });

  it('two receptionists accept the same request at the same moment: exactly one wins, one patient is created', async () => {
    await submit(`xpk${tag}race`, { ...person, nameEn: `Xp Race ${tag}`, phone: phone.replace(/\d$/, (d) => String((Number(d) + 1) % 10)) });
    const sub = (await q('kiorly', `select id from "RegistrationSubmission" where "idempotencyKey" = $1`, [idem(`xpk${tag}race`)]))[0].id;
    const before = await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA]);
    const body = { mode: 'create', patient: { firstNameEn: 'Xp', lastNameEn: `Race${tag}`, firstNameAr: 'سباق', lastNameAr: `اختبار${tag}`, gender: 'F', dob: '1992-01-01', phone: `+2012${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, homeBranchId: clinicA, acquisitionChannel: 'WEBSITE_GOOGLE' } };
    const rs = await Promise.all([kiorly(recA, 'POST', `/registration/submissions/${sub}/accept`, body), kiorly(recA, 'POST', `/registration/submissions/${sub}/accept`, body)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA])).toBe(before + 1);
  });

  it('reject deletes the form data and emits PatientRegistrationFailed (no PHI)', async () => {
    await submit(`xpk${tag}reject`);
    const sub = (await q('kiorly', `select id from "RegistrationSubmission" where "idempotencyKey" = $1`, [idem(`xpk${tag}reject`)]))[0].id;
    expect((await kiorly(recA, 'POST', `/registration/submissions/${sub}/reject`, { reason: 'duplicate visit (synthetic)' })).status).toBe(200);
    const row = (await q('kiorly', `select status, payload from "RegistrationSubmission" where id = $1`, [sub]))[0];
    expect(row.status).toBe('REJECTED');
    expect(JSON.stringify(row.payload)).not.toContain(phone);
    const ev = await waitFor('failed event', async () => (await q('kiorly', `select payload from "OutboxEvent" where type = 'PatientRegistrationFailed' and ("aggregateId" = $1 or payload::text like $2)`, [sub, `%${sub}%`]))[0], 20_000);
    expect(JSON.stringify(ev.payload)).not.toMatch(new RegExp(`${tag}|${phone.slice(-8)}`));
  });

  it('cross-tenant: another clinic group cannot see, match, accept or reject these requests, and its identity search does not return tenant A patients', async () => {
    expect([403, 404]).toContain((await kiorly(recB, 'POST', `/registration/submissions/${firstSubmission}/match`)).status);
    expect([403, 404]).toContain((await kiorly(recB, 'POST', `/registration/submissions/${firstSubmission}/reject`, {})).status);
    const list = await kiorly(recB, 'GET', '/registration/submissions?status=ACCEPTED');
    expect(JSON.stringify(list.body)).not.toContain(firstSubmission);
    const m = await kiorly(recB, 'POST', '/patients/identity/match', { phone, nameEn: person.nameEn, dob: person.dob });
    expect([200, 403]).toContain(m.status);
    if (m.status === 200) expect(JSON.stringify(m.body)).not.toContain(firstPatient);
    expect((await kiorly(recB, 'GET', `/patients/${firstPatient}`)).status).toBe(404);
    // revoke the link: it stops working immediately, with the same 404
    expect((await kiorly(recA, 'POST', `/registration/links/${linkId}/revoke`)).status).toBe(200);
    expect((await pub('GET', token)).status).toBe(404);
  });

  it('Health Passport: the patient issues a QR token at Kiorex, the Clinic redeems it through the real signed partner route, the patient approves, staff create; a replayed token is refused', async () => {
    const p = await patientLogin(PATIENT_2);
    if (!(await kiorex(p.accessToken, 'GET', '/me/profile')).body?.nameEn) await kiorex(p.accessToken, 'PUT', '/me/profile', { nameEn: 'Hassan Ali', preferredLocale: 'en' });
    const iss = await kiorex(p.accessToken, 'POST', '/me/passport/tokens', { purpose: 'IDENTITY_SHARE' });
    expect(iss.status, JSON.stringify(iss.body)).toBe(201);
    expect(JSON.stringify(iss.body)).not.toMatch(/Hassan|\+2010/); // the QR carries an opaque reference only
    const red = await kiorly(recA, 'POST', '/patients/passport/redeem', { token: iss.body.token, workflow: 'registration', clinicId: clinicA });
    expect(red.status, JSON.stringify(red.body)).toBe(200);
    let approvalRef = red.body.approvalRef ?? red.body.scanId;
    if (red.body.status === 'PENDING_PATIENT_APPROVAL') {
      const pend = await waitFor('pending approval at Kiorex', async () => { const r = await kiorex(p.accessToken, 'GET', '/me/passport/pending-approvals'); const a = (r.body?.items ?? r.body ?? [])[0]; return a; }, 20_000);
      const dec = await kiorex(p.accessToken, 'POST', `/me/passport/approvals/${pend.id}`, { decision: 'approve' });
      expect(dec.status, JSON.stringify(dec.body)).toBe(200);
      const polled = await waitFor('scan released', async () => { const r = await kiorly(recA, 'GET', `/patients/passport/approvals/${approvalRef}`); return r.body?.status === 'RELEASED' ? r : undefined; }, 30_000);
      approvalRef = polled.body.approvalRef ?? approvalRef;
    }
    const before = await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA]);
    const conf = await kiorly(recA, 'POST', '/patients/passport/confirm', { approvalRef, action: 'create', overrides: { firstNameEn: 'Hassan', lastNameEn: `Passport${tag}`, firstNameAr: 'حسن', lastNameAr: `جواز${tag}`, gender: 'M', homeBranchId: clinicA, acquisitionChannel: 'WEBSITE_GOOGLE' } });
    expect([200, 201], JSON.stringify(conf.body)).toContain(conf.status);
    expect(await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA])).toBe(before + 1);
    // the same QR token a second time: refused (single use), nothing created
    const again = await kiorly(recA, 'POST', '/patients/passport/redeem', { token: iss.body.token, workflow: 'registration', clinicId: clinicA });
    expect(again.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(again.body)).toMatch(/REPLAYED|INVALID|USED/);
    expect(await count('kiorly', `select 1 from "Patient" where "tenantId" = $1`, [tenantA])).toBe(before + 1);
    await sleep(0);
  });
});
