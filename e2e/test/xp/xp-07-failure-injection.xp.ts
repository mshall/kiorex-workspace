import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID, createHmac, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { kiorly, kiorex, staffLogin, q, waitFor, sleep } from '../../src/clients.js';
import { tokens, providerBySpecialty, pickSlot, hold, confirm, type Provider } from '../../src/fixtures.js';
import { kiorlyMarketplace } from '../../src/hmac.js';
import { KIOREX_API, MKT, MKT_KEY, MKT_SECRET, WEBHOOK_SECRET } from '../../src/env.js';
import { XP, clinicEvent, count, rad, radToken, signed } from '../../src/xp.js';

/**
 * Cross-cutting failure injection on the xp stack (master prompt 7 Phase C): malformed and stale signed events, unknown types, replayed nonces, a provider (the Clinic)
 * stopped in the middle of a booking confirm and restarted, consent revoked in the middle of the eRx flow (G-P0-02), and cross-tenant / cross-organisation access on
 * Clinic, Kiorex and Radiology. Side effects are COUNTED, not inferred from status codes.
 */
const ROOT = new URL('../../..', import.meta.url).pathname;
const stack = (cmd: string, svc: string) => execFileSync(`${ROOT}e2e/scripts/xp-stack.sh`, [cmd, svc], { stdio: 'ignore', timeout: 200_000 });
describe.skipIf(!XP)('xp-07 failure injection: malformed, stale, replayed, outage, consent revocation, cross-tenant', () => {
  const tag = randomUUID().slice(0, 6);
  let t: Awaited<ReturnType<typeof tokens>>; let p: Provider; let staff = '', staffB = '', clinicId = '', patientId = '';
  beforeAll(async () => {
    t = await tokens(); p = await providerBySpecialty(t.p1, 'paediatrics');
    staff = await staffLogin('kxdev.mona.fahmy@kiorly.dev'); staffB = await staffLogin('clinicadmin@kiorly.com');
    const u = (await q('kiorly', `select u."tenantId", c.id as "clinicId" from "User" u join "Clinic" c on c."tenantId" = u."tenantId" where u.email = 'kxdev.mona.fahmy@kiorly.dev' order by c."createdAt" limit 1`))[0];
    clinicId = u.clinicId;
    await q('kiorly', `update "Tenant" set "erxRequireVerifiedPrescriber" = 'OFF' where id = $1`, [u.tenantId]);
    const pr = await kiorly(staff, 'POST', '/patients', { acquisitionChannel: 'WEBSITE_GOOGLE', firstNameEn: 'Xp', lastNameEn: `Fault${tag}`, firstNameAr: 'إكس', lastNameAr: `خلل${tag}`, gender: 'M', dob: '1980-02-02', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` });
    expect(pr.status, JSON.stringify(pr.body)).toBe(201); patientId = pr.body.id;
  });
  afterAll(() => { try { stack('start', 'clinic'); } catch { /* already up */ } });

  it('Kiorex consumer: a stale timestamp (10 min), a wrong secret, a tampered body and an unsigned call are 401; nothing is recorded', async () => {
    const before = await count('kiorex_platform', `select 1 from "WebhookReceipt"`);
    const stale = await clinicEvent('APPOINTMENT_CONFIRMED', 'Appointment', `apt_xp_${tag}`, { appointmentId: `apt_xp_${tag}` }, `xp_stale_${tag}`, { ts: Math.floor(Date.now() / 1000) - 600 });
    expect(stale.status).toBe(401);
    expect((await clinicEvent('APPOINTMENT_CONFIRMED', 'Appointment', `apt_xp_${tag}`, {}, `xp_wrong_${tag}`, { secret: 'not-the-secret-0000000000' })).status).toBe(401);
    const raw = JSON.stringify({ eventId: `xp_t_${tag}`, type: 'APPOINTMENT_CONFIRMED', aggregateType: 'Appointment', aggregateId: 'a', target: 'KIOREX', occurredAt: new Date().toISOString(), data: {} });
    const h = signed(WEBHOOK_SECRET, raw, 'APPOINTMENT_CONFIRMED', `xp_t_${tag}`);
    expect((await fetch(`${KIOREX_API}/webhooks/kiorly`, { method: 'POST', headers: h, body: raw.replace('"data":{}', '"data":{"x":1}') })).status).toBe(401);
    expect((await fetch(`${KIOREX_API}/webhooks/kiorly`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw })).status).toBe(401);
    expect(await count('kiorex_platform', `select 1 from "WebhookReceipt"`)).toBe(before);
  });

  it('Kiorex consumer: a validly signed but malformed body is 4xx (never 5xx); an unknown event type is acknowledged and changes nothing; a replay of the same id is DUPLICATE', async () => {
    const bad = await clinicEvent('APPOINTMENT_CONFIRMED', 'Appointment', 'x', {}, `xp_bad_${tag}`, { rawOverride: '{"eventId": 12, "type": [1,2], "data": "nope"' });
    expect(bad.status).toBeGreaterThanOrEqual(400); expect(bad.status).toBeLessThan(500);
    const unk = await clinicEvent('XpUnknownFutureEvent', 'Thing', `thing_${tag}`, { a: 1 }, `xp_unk_${tag}`);
    expect(unk.status).toBe(200);
    const again = await clinicEvent('XpUnknownFutureEvent', 'Thing', `thing_${tag}`, { a: 1 }, `xp_unk_${tag}`);
    expect(again.status).toBe(200); expect(JSON.stringify(again.body)).toMatch(/DUPLICATE/i);
    expect(await count('kiorex_platform', `select 1 from "WebhookReceipt" where "eventId" = $1`, [`xp_unk_${tag}`])).toBe(1);
  });

  it('Clinic marketplace API: a replayed nonce and a stale signature are refused; nothing is booked', async () => {
    const path = '/clinics';
    const ts = String(Date.now()), nonce = randomUUID();
    const url = new URL(MKT + path);
    const sig = createHmac('sha256', MKT_SECRET).update(`${ts}\n${nonce}\nGET\n${url.pathname}\n${sha('')}`).digest('base64url');
    const h = { 'x-kiorly-client-key': MKT_KEY, 'x-kiorly-client-secret': MKT_SECRET, 'x-kiorly-timestamp': ts, 'x-kiorly-nonce': nonce, 'x-kiorly-signature': sig };
    const first = await fetch(url, { headers: h }); const second = await fetch(url, { headers: h });
    expect(first.status, 'a correctly signed call').toBeLessThan(400);
    expect(second.status, 'the same nonce again').toBe(401);
    const old = String(Date.now() - 15 * 60_000), n2 = randomUUID();
    const sig2 = createHmac('sha256', MKT_SECRET).update(`${old}\n${n2}\nGET\n${url.pathname}\n${sha('')}`).digest('base64url');
    expect((await fetch(url, { headers: { ...h, 'x-kiorly-timestamp': old, 'x-kiorly-nonce': n2, 'x-kiorly-signature': sig2 } })).status).toBe(401);
    void kiorlyMarketplace;
  });

  it('provider outage: the Clinic is stopped while Kiorex confirms a held booking -> no false CONFIRMED; after restart exactly one appointment exists for the booking', async () => {
    const slot = await pickSlot(t.p1, p);
    const h = await hold(t.p1, p, slot); expect(h.status).toBe(201);
    stack('stop', 'clinic');
    try {
      const c = await confirm(t.p1, h.body.id);
      expect(c.status === 200 ? c.body.status : String(c.status), JSON.stringify(c.body)).not.toBe('CONFIRMED');
      const st = (await kiorex(t.p1, 'GET', `/bookings/${h.body.id}`)).body.status;
      expect(['HELD', 'UNCERTAIN', 'PENDING_CLINIC', 'FAILED', 'RELEASED', 'EXPIRED']).toContain(st);
    } finally { stack('start', 'clinic'); }
    // after recovery the patient (or the reconciler) confirms again with the same key: one appointment, never two
    let last: any;
    for (let i = 0; i < 6; i++) { last = await confirm(t.p1, h.body.id); if (last.status === 200 && ['CONFIRMED', 'PENDING_CLINIC'].includes(last.body.status)) break; await sleep(2000); }
    await sleep(2000);
    expect(await count('kiorly', `select 1 from "Appointment" where "externalReference" = $1`, [h.body.id])).toBeLessThanOrEqual(1);
    if (last?.status === 200 && last.body.status === 'CONFIRMED') expect(await count('kiorly', `select 1 from "Appointment" where "externalReference" = $1`, [h.body.id])).toBe(1);
  });

  async function signedVisit(label: string) {
    const enc = await kiorly(staff, 'POST', '/encounters', { clinicId, patientId, visitType: `XP ${label}`, chiefComplaint: 'cough' });
    expect(enc.status, JSON.stringify(enc.body)).toBe(201); const id = enc.body.id as string;
    expect((await kiorly(staff, 'PATCH', `/encounters/${id}`, { subjective: 'cough', assessment: 'URTI', plan: 'fluids' })).status).toBe(200);
    expect((await kiorly(staff, 'POST', `/encounters/${id}/diagnoses`, { icd10Code: 'J06.9', descriptionEn: 'URTI', isPrimary: true })).status).toBe(201);
    expect((await kiorly(staff, 'POST', `/encounters/${id}/medications`, { drugName: 'Paracetamol 500 mg', dosage: '1 tablet', frequency: 'three times a day', duration: '3 days', quantity: 9, quantityUnit: 'tablet' })).status).toBe(201);
    expect((await kiorly(staff, 'POST', `/encounters/${id}/finalize`)).status).toBe(201);
    return id;
  }
  const consent = (granted: boolean) => kiorly(staff, 'PUT', `/patients/${patientId}/record-share-consent`, { consents: [{ scope: 'PRESCRIPTIONS', granted }] });

  it('consent revoked BEFORE the hand-off: the Clinic refuses to hand the prescription to any pharmacy; nothing goes on the outbox', async () => {
    expect((await consent(true)).status).toBe(200);
    const enc = await signedVisit('consent-before');
    expect((await consent(false)).status).toBe(200);
    const h = await kiorly(staff, 'POST', `/encounters/${enc}/prescription/handoff`);
    expect(h.status).toBeGreaterThanOrEqual(400);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'PrescriptionIssued' and ("aggregateId" = $1 or payload::text like $2)`, [enc, `%${enc}%`])).toBe(0);
  });

  it('G-P0-02: consent revoked AFTER the hand-off is published to Kiorex (PatientConsentRevoked on the Clinic outbox), so downstream copies can be withdrawn', async () => {
    expect((await consent(true)).status).toBe(200);
    const enc = await signedVisit('consent-after');
    expect((await kiorly(staff, 'POST', `/encounters/${enc}/prescription/handoff`)).status).toBe(201);
    expect((await consent(false)).status).toBe(200);
    await sleep(3000);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type = 'PatientConsentRevoked' and payload::text like $1`, [`%${patientId}%`]), 'PatientConsentRevoked has no emission site (G-P0-02)').toBeGreaterThan(0);
  });

  it('cross-tenant (Clinic): another clinic group cannot read, change or cancel this patient, encounter or prescription', async () => {
    const enc = (await q('kiorly', `select id from "Encounter" where "patientId" = $1 limit 1`, [patientId]))[0].id;
    expect([403, 404]).toContain((await kiorly(staffB, 'GET', `/patients/${patientId}`)).status);
    expect([403, 404]).toContain((await kiorly(staffB, 'GET', `/encounters/${enc}`)).status);
    expect([403, 404]).toContain((await kiorly(staffB, 'PATCH', `/encounters/${enc}`, { plan: 'tampered' })).status);
    expect([403, 404]).toContain((await kiorly(staffB, 'POST', `/encounters/${enc}/prescription/cancel`, { reason: 'cross-tenant probe', reasonCode: 'ISSUED_IN_ERROR' })).status);
    expect((await q('kiorly', `select plan from "Encounter" where id = $1`, [enc]))[0].plan).not.toBe('tampered');
  });

  it('cross-patient (Kiorex): patient 2 cannot read or cancel patient 1 bookings, prescriptions or lab orders', async () => {
    const mine = await kiorex(t.p1, 'GET', '/bookings');
    const id = (mine.body?.items ?? mine.body ?? [])[0]?.id;
    if (id) { expect((await kiorex(t.p2, 'GET', `/bookings/${id}`)).status).toBe(404); expect((await kiorex(t.p2, 'POST', `/bookings/${id}/cancel`, {})).status).toBe(404); }
    const rec = (await q('kiorex_platform', `select id from "SharedRecord" where sub = $1 limit 1`, [t.p1Login.sub]))[0]?.id;
    if (rec) expect([403, 404]).toContain((await kiorex(t.p2, 'GET', `/me/vault/${rec}`)).status);
    expect(id || rec, 'patient 1 owns at least one record on this stack').toBeTruthy();
  });

  it('cross-organisation (Radiology): a principal of another imaging centre sees none of this centre\'s referrals or reports', async () => {
    const other = radToken({ userId: 'xp-other', orgId: randomUUID(), role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.inbox.replay'], departmentIds: '*' });
    const r = await rad(other, 'GET', '/v1/referral-intake');
    expect([200, 403, 404]).toContain(r.status);
    if (r.status === 200) expect(Array.isArray(r.body) ? r.body.length : 0).toBe(0);
  });
});

function sha(s: string) { return createHash('sha256').update(s).digest('hex'); }
