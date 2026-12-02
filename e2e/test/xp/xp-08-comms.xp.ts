import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { opsLogin, q, waitFor } from '../../src/clients.js';
import { recordDevGate, setFlag } from '../../src/verticals.js';
import { FLAGS_SECRET } from '../../src/env.js';
import { KIOREX_API } from '../../src/env.js';
import { XP } from '../../src/xp.js';

/**
 * ADR-101 part F: the single communication layer across products (planned with the comms-architecture session, 2 Dec 2026). Contract @kiorex/contracts 1.28.0
 * (`/comms/v1/requests`, opt-outs, purposes, usage), client @kiorex/engines 0.9.0 commsClient. Simulated providers only; every comms flag stays OFF outside this private stack.
 * Until the hub ingress (ADR-101 part A) answers on the private Kiorex, every scenario is reported as SKIPPED (never as a pass): the probe below decides.
 * F7 and F8 run against the real hub ingress (kiorex-platform dc6fe692+, flag ON only on this private stack); F1-F6 and F9 stay SKIPPED until their parts are built.
 */

const ORG_A = 'xp_comms_org_a', ORG_B = 'xp_comms_org_b';
const KEYS = { clinic: 'ff_kiorly-clinic_dev', pharmacy: 'ff_kiorly-pharmacy_dev' }; // dev product keys of this private stack (flags product registrations)
/** the product-key HMAC of the control plane (kiorex-contracts signControlPlaneRequest): ts.nonce.METHOD.path.sha256(body), base64url */
function signedReq(key: string, method: string, path: string, body?: unknown, fixed?: { ts: string; nonce: string }) {
  const raw = body === undefined ? '' : JSON.stringify(body); const url = new URL(`${KIOREX_API}/comms/v1${path}`);
  const ts = fixed?.ts ?? String(Date.now()), nonce = fixed?.nonce ?? randomUUID();
  const sig = createHmac('sha256', FLAGS_SECRET).update(`${ts}\n${nonce}\n${method}\n${url.pathname}\n${createHash('sha256').update(raw).digest('hex')}`).digest('base64url');
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-kiorex-product-key': key, 'x-kiorly-timestamp': ts, 'x-kiorly-nonce': nonce, 'x-kiorly-signature': sig };
  if (body && typeof body === 'object' && 'idempotencyKey' in (body as any)) headers['idempotency-key'] = (body as any).idempotencyKey;
  return { send: () => fetch(url, { method, headers, body: raw || undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) })), ts, nonce };
}
const reminder = (org: string, key = `xp-${randomUUID()}`, product = 'clinic') => ({ idempotencyKey: key, orgId: org, purpose: 'APPOINTMENT_REMINDER', templateKey: `${product}.appointment_reminder`, locale: 'en',
  recipient: { ref: `pat_xp_${key.slice(-6)}`, kind: 'PATIENT', phone: '+201000000555' }, variables: { org: 'XP Synthetic Clinic', date: '2026-12-20', time: '10:00' }, consent: { basis: 'TRANSACTIONAL' }, dryRun: true });
let HUB = false; let CLINIC_HUB = false;
describe.skipIf(!XP)('xp-08 ADR-101 single communication layer (brief F)', () => {
  beforeAll(async () => {
    const r = await fetch(`${KIOREX_API}/comms/v1/purposes`).catch(() => null);
    HUB = !!r && r.status !== 404;
    if (!HUB) return;
    CLINIC_HUB = true;
    // private database only: the launch-locked ingress flag ON with DEV-ONLY gate evidence, and the two product keys bound to one organisation each
    const ops = (await opsLogin()).accessToken;
    await recordDevGate(ops, 'kiorex.comms_ingress'); await setFlag(ops, 'kiorex.comms_ingress', 'ON');
    // the Clinic flag (launch-locked, parent kiorex.comms_ingress): private stack only; reaches the Clinic through the control-plane snapshot
    try { await recordDevGate(ops, 'clinic.comms_via_hub'); await setFlag(ops, 'clinic.comms_via_hub', 'ON'); } catch { CLINIC_HUB = false; }
    for (const [product, org] of [['kiorly-clinic', ORG_A], ['kiorly-pharmacy', ORG_B]]) await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ($1, array[$2], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$2]))`, [product, org]);
  });
  it('probe: is the hub ingress (/comms/v1) built on this Kiorex tip?', () => { expect(typeof HUB).toBe('boolean'); });
  // pending on ADR-101 part A remainder or product adoption (comms-architecture, 2 Dec 2026): reported as SKIPPED, never as a pass
const pending = (title: string) => it.skip(`${title} [PENDING: part A step-timeout fallback, OptOutRecorded fan-out, async path or product adoption not built]`, () => undefined);
  pending('F1 OTP via Passport: WhatsApp fails, SMS delivers, exactly one CommunicationDelivered');
  pending('F4 hub down 10 minutes: Lab and Pharmacy keep working, rows queue, each is delivered once after recovery, OTP rows expire unsent');
  pending('F5 Lab critical value with the hub down: the local dashboard alert and escalation proceed (local-first safety rule)');
  pending('F6 STOP reply on WhatsApp: suppressed in the hub, CommunicationOptOutRecorded reaches the Clinic, next marketing SUPPRESSED, next reminder still sent');
  // F2/F3: the REAL Clinic worker (clinic.comms_via_hub ON and KIOREX_COMMS_* set on this private stack only) on a synthetic tenant of the private database
  async function clinicTenant(mode: 'SHADOW' | 'PRIMARY') {
    // a synthetic tenant with its own clinic, clinician, patient and a real appointment (a reminder's date and time come from the appointment)
    const base = (await q('kiorly', `select t."deploymentCell", t."marketId", u."passwordHash" from "Tenant" t join "User" u on u."tenantId" = t.id where u.email = 'kxdev.mona.fahmy@kiorly.dev'`))[0];
    const sfx = randomUUID().slice(0, 6), tid = `xp_comms_t_${mode.toLowerCase()}_${sfx}`, cid = `xp_comms_c_${sfx}`, uid = `xp_comms_u_${sfx}`, pid = `xp_comms_p_${sfx}`, aid = `xp_comms_a_${sfx}`;
    await q('kiorly', `insert into "Tenant"(id, name, "deploymentCell", "marketId", "commsHubMode", "updatedAt") values ($1, $2, $3, $4, $5, now())`, [tid, `XP comms ${mode}`, base.deploymentCell, base.marketId, mode]);
    await q('kiorly', `insert into "Clinic"(id, "tenantId", "nameEn", "nameAr", country, city, "addressEn", "addressAr", "locationUrl", phone, email, "licenseNumber", "updatedAt") values ($1,$2,'XP Synthetic Clinic','عيادة اختبار','EG','Cairo','1 Test St','١ شارع الاختبار','https://example.invalid/map','+201000000777','xp-clinic@example.invalid',$3, now())`, [cid, tid, `XP-LIC-${sfx}`]);
    await q('kiorly', `insert into "User"(id, "tenantId", email, "passwordHash", "displayName", role, "updatedAt") values ($1,$2,$3,$4,'Dr XP Synthetic','PHYSICIAN', now())`, [uid, tid, `xp.comms.${sfx}@example.invalid`, base.passwordHash]);
    await q('kiorly', `insert into "Patient"(id, "tenantId", mrn, "firstNameEn", "lastNameEn", gender, phone, "updatedAt") values ($1,$2,$3,'Hub','Synthetic','F','+201055512345', now())`, [pid, tid, `XPC-${sfx}`]);
    await q('kiorly', `insert into "Appointment"(id, "tenantId", "clinicId", "patientId", "clinicianId", "startsAt", "endsAt", status, "updatedAt") values ($1,$2,$3,$4,$5, now() + interval '2 days', now() + interval '2 days 30 minutes', 'CONFIRMED', now())`, [aid, tid, cid, pid, uid]);
    await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ('kiorly-clinic', array[$1], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$1]))`, [tid]);
    const id = `xp_om_${randomUUID().slice(0, 12)}`;
    await q('kiorly', `insert into "OutboundMessage"(id, "tenantId", "patientId", "appointmentId", channel, "templateKey", "toPhone", body, "variablesJson", status) values ($1,$2,$3,$4,'WHATSAPP','appointment_reminder_whatsapp','+201055512345','synthetic', '{}'::jsonb, 'QUEUED')`, [id, tid, pid, aid]);
    return { tid, id };
  }
  const hubRows = (key: string) => q('kiorex_platform', `select id, "dryRun", state from "Communication" where "idempotencyKey" = $1`, [key]);
  it('F2 Clinic reminder in SHADOW mode: one legacy send, the hub gets one dry run (nothing sent by the hub), the comparison is kept on the Clinic row, nothing queued', async (ctx) => {
    if (!HUB || !CLINIC_HUB) return ctx.skip();
    const { tid, id } = await clinicTenant('SHADOW');
    const row = await waitFor('Clinic sent it (legacy)', async () => { const r = (await q('kiorly', `select status, metadata from "OutboundMessage" where id = $1`, [id]))[0]; return r?.status === 'SENT' ? r : undefined; }, 60_000);
    expect(row.metadata?.commsShadow?.match, JSON.stringify(row.metadata)).toBe(true);
    const h = await waitFor('hub dry run', async () => { const r = await hubRows(`clinic.om.${id}.shadow`); return r.length ? r : undefined; }, 30_000); // the shadow request carries its own key, so it can never collide with a later PRIMARY send
    expect(h).toHaveLength(1); expect(h[0].dryRun).toBe(true);
    expect(Number((await q('kiorly', `select count(*)::int n from "CommsOutbox" where "tenantId" = $1`, [tid]))[0].n)).toBe(0);
  });
  it('F3 Clinic reminder in PRIMARY mode: the legacy sender is not called, the Clinic outbox hands it to the hub once, the hub accepts it with the Clinic key and its signed status callback reaches the Clinic', async (ctx) => {
    if (!HUB || !CLINIC_HUB) return ctx.skip();
    const ops = (await opsLogin()).accessToken;
    const cb = await fetch(`${KIOREX_API}/admin/comms/products/kiorly-clinic`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${ops}` }, body: JSON.stringify({ callbackUrl: 'http://localhost:4952/api/v1/webhooks/kiorex/communications', callbackSecretRef: 'env:XP_COMMS_CALLBACK_SECRET' }) });
    expect(cb.status, await cb.clone().text()).toBeLessThan(300);
    const { tid, id } = await clinicTenant('PRIMARY');
    const om = await waitFor('handed off', async () => { const r = (await q('kiorly', `select status from "OutboundMessage" where id = $1`, [id]))[0]; return r?.status === 'HANDED_OFF' ? r : undefined; }, 60_000);
    expect(om.status).toBe('HANDED_OFF');
    const ob = await waitFor('Clinic outbox SENT', async () => { const r = (await q('kiorly', `select state, "communicationId", "idempotencyKey" from "CommsOutbox" where "tenantId" = $1`, [tid]))[0]; return r?.state === 'SENT' ? r : undefined; }, 90_000);
    expect(ob.idempotencyKey).toBe(`clinic.om.${id}`);
    const h = await hubRows(`clinic.om.${id}`);
    expect(h).toHaveLength(1); expect(h[0].dryRun).toBe(false); expect(h[0].id).toBe(ob.communicationId);
    // the hub's signed status callback reaches the Clinic (ops route GET/PUT /admin/comms/products/:product, kiorex-platform 6c50851b)
    await waitFor('status callback at the Clinic', async () => Number((await q('kiorly', `select count(*)::int n from "CommsInboundEvent" where "tenantId" = $1`, [tid]))[0].n) > 0, 60_000);
  });
  it('F7 tenant isolation: a product key cannot read or cancel another product\'s communication, cannot send for an unbound organisation, and cannot use another product\'s template', async (ctx) => {
    if (!HUB) return ctx.skip();
    const a = await signedReq(KEYS.clinic, 'POST', '/requests', reminder(ORG_A)).send();
    expect([200, 201, 202], JSON.stringify(a.body)).toContain(a.status);
    const id = a.body.communicationId;
    expect((await signedReq(KEYS.pharmacy, 'GET', `/requests/${id}`).send()).status).toBe(404);
    expect((await signedReq(KEYS.pharmacy, 'POST', `/requests/${id}/cancel`).send()).status).toBe(404);
    const unbound = await signedReq(KEYS.clinic, 'POST', '/requests', reminder(ORG_B)).send();
    expect(unbound.status).toBe(403); expect(unbound.body.code).toBe('ORG_NOT_ALLOWED');
    const fk = `xp-${randomUUID()}`;
    const foreignTpl = await signedReq(KEYS.pharmacy, 'POST', '/requests', reminder(ORG_B, fk, 'clinic')).send();
    expect([403, 404], JSON.stringify(foreignTpl.body)).toContain(foreignTpl.status); expect(['TEMPLATE_UNKNOWN', 'PURPOSE_NOT_ALLOWED']).toContain(foreignTpl.body.code); // refused at the purpose or the template check
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "Communication" where "idempotencyKey" = $1`, [fk]))[0].n)).toBe(0);
    expect((await signedReq(KEYS.clinic, 'GET', `/requests/${id}`).send()).status).toBe(200);
  });
  it('F8 replay: the same signed request twice = NONCE_REUSED; the same idempotency key re-signed = DUPLICATE; the same key with another body = IDEMPOTENCY_KEY_REUSED; one communication row', async (ctx) => {
    if (!HUB) return ctx.skip();
    const body = reminder(ORG_A); const r = signedReq(KEYS.clinic, 'POST', '/requests', body);
    const first = await r.send(); expect([200, 201, 202], JSON.stringify(first.body)).toContain(first.status);
    const replay = await signedReq(KEYS.clinic, 'POST', '/requests', body, { ts: r.ts, nonce: r.nonce }).send();
    expect(replay.status).toBe(401); expect(replay.body.code).toBe('NONCE_REUSED');
    const again = await signedReq(KEYS.clinic, 'POST', '/requests', body).send();
    expect(again.status).toBe(200); expect(again.body.status).toBe('DUPLICATE'); expect(again.body.communicationId).toBe(first.body.communicationId);
    const other = await signedReq(KEYS.clinic, 'POST', '/requests', { ...body, variables: { ...body.variables, time: '11:00' } }).send();
    expect(other.status).toBe(409); expect(other.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "Communication" where "idempotencyKey" = $1`, [body.idempotencyKey]))[0].n)).toBe(1);
    const stale = await signedReq(KEYS.clinic, 'POST', '/requests', reminder(ORG_A), { ts: String(Date.now() - 10 * 60_000), nonce: randomUUID() }).send();
    expect(stale.status).toBe(401);
  });
  pending('F9 no PHI: logs and events of the run carry no phone number, e-mail address, token or variable value');
});
