import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { opsLogin, q, waitFor } from '../../src/clients.js';
import { recordDevGate, setFlag, waitPartnerFlags, lab, labStaff, pharmacy, pharmacyStaff } from '../../src/verticals.js';
import { execFileSync } from 'node:child_process';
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
/** run-unique synthetic values: F9 proves none of them appears in a log line or an event payload of the run */
const RUN = randomUUID().slice(0, 6);
const uniqPhone = () => `+20105${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
const SENSITIVE: string[] = [];
const dev = (method: string, path: string, body?: unknown) => fetch(`${KIOREX_API}/dev/messaging${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const attempts = (cid: string) => q('kiorex_platform', `select channel, status, "messageLogId" from "CommunicationAttempt" where "communicationId" = $1 order by "attemptNo"`, [cid]);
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
  it('F1 OTP: the WhatsApp attempt FAILS, the hub falls back to SMS, SMS is delivered, and exactly one CommunicationDelivered is produced', async (ctx) => {
    if (!HUB) return ctx.skip();
    const phone = uniqPhone(), code = String(100000 + Math.floor(Math.random() * 899999)); SENSITIVE.push(phone, code);
    const body = { idempotencyKey: `xp-otp-${randomUUID()}`, orgId: ORG_A, purpose: 'OTP', templateKey: 'clinic.otp', locale: 'en', recipient: { ref: `pat_xp_otp_${RUN}`, kind: 'PATIENT', phone }, variables: { code }, consent: { basis: 'SECURITY' } };
    const r = await signedReq(KEYS.clinic, 'POST', '/requests', body).send();
    expect([200, 201, 202], JSON.stringify(r.body)).toContain(r.status);
    const cid = r.body.communicationId;
    const wa = await waitFor('WhatsApp attempt', async () => (await attempts(cid)).find((a: any) => a.channel === 'WHATSAPP' && a.messageLogId), 30_000);
    const f = await dev('POST', '/webhook-simulate', { id: wa.messageLogId, state: 'FAILED' }); // signed provider status webhook through the real verified path
    expect(f.status, JSON.stringify(f.body)).toBe(200);
    const sms = await waitFor('SMS attempt after the failure (step-timeout fallback)', async () => (await attempts(cid)).find((a: any) => a.channel === 'SMS' && a.messageLogId), 120_000, 2000);
    expect((await dev('POST', '/webhook-simulate', { id: sms.messageLogId, state: 'DELIVERED' })).status).toBe(200);
    await waitFor('communication DELIVERED', async () => (await q('kiorex_platform', `select state from "Communication" where id = $1`, [cid]))[0]?.state === 'DELIVERED', 90_000, 2000);
    const delivered = await q('kiorex_platform', `select 1 from "OutboxEvent" where payload::text like $1 and payload::text like '%CommunicationDelivered%'`, [`%${cid}%`]);
    expect(delivered.length, 'exactly one CommunicationDelivered for the communication').toBe(1);
    expect((await attempts(cid)).filter((a: any) => a.channel === 'SMS')).toHaveLength(1);
  });
  async function hubDownSetup() {
    const ROOT = new URL('../../..', import.meta.url).pathname;
    const stack = (cmd: string) => execFileSync(`${ROOT}e2e/scripts/xp-stack.sh`, [cmd, 'kiorex'], { stdio: 'ignore', timeout: 240_000 });
    const ops = (await opsLogin()).accessToken;
    for (const f of ['lab.comms_via_hub', 'pharmacy.comms_via_hub']) { await recordDevGate(ops, f); await setFlag(ops, f, 'ON'); }
    await waitPartnerFlags().catch(() => undefined);
    const labOrg = (await q('kiorly_lab', `select id from "Tenant" where slug = 'demo-lab'`))[0].id;
    const phOrg = (await q('kiorly_pharmacy', `select id from "Tenant" order by "createdAt" limit 1`))[0].id;
    const ownerPhone = uniqPhone(); SENSITIVE.push(ownerPhone);
    await q('kiorly_lab', `insert into "ConfigEntry"(id, "orgId", key, value, level, scope, "updatedAt") values ($1,$2,'comms_hub.mode','"primary"'::jsonb,'org',$2, now()) on conflict do nothing`, [`xp_cfg_${RUN}`, labOrg]).catch(async () => q('kiorly_lab', `update "ConfigEntry" set value = '"primary"'::jsonb where "orgId" = $1 and key = 'comms_hub.mode'`, [labOrg]));
    await q('kiorly_pharmacy', `update "Tenant" set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('commsHub', jsonb_build_object('mode','primary'), 'ownerPhone', $2::text, 'shiftVarianceThreshold', '1.00') where id = $1`, [phOrg, ownerPhone]);
    for (const [product, org] of [['kiorly-lab', labOrg], ['kiorly-pharmacy', phOrg]]) await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ($1, array[$2], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$2]))`, [product, org]);
    const [owner, reception, tech, director] = await Promise.all((['owner', 'reception', 'tech', 'director'] as const).map(labStaff));
    const code = `XPC${randomUUID().slice(0, 6)}`.toUpperCase();
    expect((await lab(owner, 'POST', '/catalogue/tests', { code, nameEn: `XP Glucose ${code}`, specimenType: 'blood', price: 120, analyteCodes: ['GLU'] })).status).toBe(201);
    const bench = (await lab(tech, 'GET', '/instruments')).body.find((i: any) => i.kind === 'MANUAL_BENCH').id;
    // a synthetic on-call contact (the demo seed has none): who a critical value is announced to (ADR-083 fallback roster)
    const onCallPhone = uniqPhone(); SENSITIVE.push(onCallPhone);
    const oc = await lab(director, 'POST', '/critical/on-call', { name: 'XP On-call Synthetic', roleLabel: 'Duty pathologist', phone: onCallPhone, channels: ['SMS'], level: 0 });
    expect([200, 201], JSON.stringify(oc.body)).toContain(oc.status);
    const phOwner = await pharmacyStaff('owner');
    return { stack, labOrg, phOrg, owner, reception, tech, director, code, bench, phOwner };
  }
  it('F4 hub DOWN: the Pharmacy keeps working; a WhatsApp staff alert (shift variance) is outside the STAFF_ALERT hub chain, so the existing sender delivers it and nothing waits for or queues to the hub (kiorly-pharmacy 7e57730)', async (ctx) => {
    if (!HUB) return ctx.skip();
    const { stack, labOrg, phOrg, owner, reception, tech, director, code, bench, phOwner } = await hubDownSetup(); void owner; void labOrg; void phOrg; void code; void bench; void phOwner; void reception; void tech; void director;
    const before = Number((await q('kiorly_pharmacy', `select count(*)::int n from "CommsOutbox"`))[0].n);
    let queued: [string, string, string][] = [];
    stack('stop');
    try {
      // Pharmacy: a shift closed with a variance above the threshold
      const branchId = (await q('kiorly_pharmacy', `select id from "Branch" where "orgId" = $1 order by "createdAt" limit 1`, [phOrg]))[0].id;
      const cur = await pharmacy(phOwner, 'GET', `/pos/shifts/current?branchId=${branchId}`);
      if (cur.status === 200 && cur.body?.id) await pharmacy(phOwner, 'POST', `/pos/shifts/${cur.body.id}/close`, { countedCash: '0.00' });
      const sh = await pharmacy(phOwner, 'POST', '/pos/shifts/open', { openingFloat: '200.00', branchId }); expect(sh.status, JSON.stringify(sh.body)).toBe(201);
      const t1 = Date.now();
      const cl = await pharmacy(phOwner, 'POST', `/pos/shifts/${sh.body.id}/close`, { countedCash: '50.00' });
      expect(cl.status, JSON.stringify(cl.body)).toBeLessThan(300); expect(cl.body.varianceAlert).toBe(true);
      expect(Date.now() - t1).toBeLessThan(5000);
      await new Promise((r) => setTimeout(r, 4000));
      const n = (await q('kiorly_pharmacy', `select status, error from "Notification" where template = 'shift.variance' order by "createdAt" desc limit 1`))[0];
      expect(n?.status, JSON.stringify(n)).toBe('SENT');
      expect(Number((await q('kiorly_pharmacy', `select count(*)::int n from "CommsOutbox"`))[0].n), 'no hub row for a channel outside the purpose chain').toBe(before);
    } finally { stack('start'); }
    for (const [db, id, key] of queued) {
      await q(db, `update "CommsOutbox" set "nextAttemptAt" = (now() at time zone 'utc') where id = $1 and state = 'PENDING'`, [id]); // skip the remaining backoff of the hub-down attempts (time only, no state change)
      await waitFor(`${db} row delivered after the restart`, async () => (await q(db, `select state from "CommsOutbox" where id = $1`, [id]))[0]?.state === 'SENT', 120_000, 2000);
      expect(Number((await q('kiorex_platform', `select count(*)::int n from "Communication" where "idempotencyKey" = $1`, [key]))[0].n), `${key} delivered exactly once`).toBe(1);
    }
  });
  it('F4b OTP through the Clinic outbox (contracts 1.44.0, Clinic fa4265d0): with the hub UP a signup code goes once as a signed request (clinic.otp) and the final row keeps neither code nor phone; with the hub DOWN the row is closed FAILED at once, the legacy sender is used, and after the restart the code is never delivered late', async (ctx) => {
    if (!HUB || !CLINIC_HUB) return ctx.skip();
    const ROOT = new URL('../../..', import.meta.url).pathname;
    const stack = (cmd: string) => execFileSync(`${ROOT}e2e/scripts/xp-stack.sh`, [cmd, 'kiorex'], { stdio: 'ignore', timeout: 240_000 });
    // the Clinic names its OTP requests with the organisation KIOREX_COMMS_OTP_ORG_ID (default kiorly-clinic): bind it to the Clinic product key on this private hub
    await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ('kiorly-clinic', array['kiorly-clinic'], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array['kiorly-clinic']))`);
    const KIORLY = process.env.E2E_KIORLY_URL ?? 'http://localhost:4952';
    const signupOtp = (local: string) => fetch(`${KIORLY}/api/v1/public/signup/otp`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ phone: local, market: 'EG' }) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const local = () => `0106${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    const rowOf = async (l: string) => (await q('kiorly', `select o."idempotencyKey" k, o.state, o.request from "CommsOutbox" o where o."idempotencyKey" = 'otp_' || (select id from "OtpChallenge" where phone = $1 order by "createdAt" desc limit 1)`, [`20${l.slice(1)}`]))[0];
    // hub UP: the code leaves through the hub (the Clinic reads clinic.comms_via_hub from the control-plane snapshot; allow it to arrive)
    let up: { l: string; r: any } | undefined;
    await waitFor('Clinic signup OTP through the hub', async () => { const l = local(); SENSITIVE.push(`20${l.slice(1)}`); const r = await signupOtp(l); expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); if (r.body.channel === 'hub') { up = { l, r }; return true; } return false; }, 60_000, 3000);
    const rowUp = await rowOf(up!.l);
    expect(rowUp?.state, JSON.stringify(rowUp)).toBe('SENT');
    expect(JSON.stringify(rowUp.request)).not.toContain(up!.l.slice(1));
    const comm = (await q('kiorex_platform', `select purpose, "templateKey" from "Communication" where "idempotencyKey" = $1`, [rowUp.k]));
    expect(comm, 'one communication at the hub').toEqual([{ purpose: 'OTP', templateKey: 'clinic.otp' }]);
    // hub DOWN: the signup still answers at once, the row is closed FAILED (never queued), the legacy sender is used
    const l2 = local(); SENSITIVE.push(`20${l2.slice(1)}`);
    stack('stop');
    let rowDown: any;
    try {
      const t0 = Date.now(); const r = await signupOtp(l2);
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); expect(r.body.channel).not.toBe('hub'); expect(Date.now() - t0).toBeLessThan(15_000);
      rowDown = await rowOf(l2);
      expect(rowDown?.state, JSON.stringify(rowDown)).toBe('FAILED');
      expect(JSON.stringify(rowDown.request)).not.toContain(l2.slice(1));
    } finally { stack('start'); }
    await new Promise((r) => setTimeout(r, 8000)); // several Clinic outbox ticks after the restart
    expect((await rowOf(l2)).state, 'still FAILED after the hub is back').toBe('FAILED');
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "Communication" where "idempotencyKey" = $1`, [rowDown.k]))[0].n), 'a closed code is never delivered late').toBe(0);
  });
  it('F5 Lab critical value with the hub DOWN: the alert row and its escalation proceed and no request waits on the hub; the Lab queues the SAFETY_ALERT; after the restart it is delivered exactly once', async (ctx) => {
    if (!HUB) return ctx.skip();
    const { stack, labOrg, phOrg, owner, reception, tech, director, code, bench, phOwner } = await hubDownSetup(); void owner; void labOrg; void phOrg; void code; void bench; void phOwner; void reception; void tech; void director;
    const before = Number((await q('kiorly_lab', `select count(*)::int n from "CommsOutbox"`))[0].n);
    let queued: [string, string, string][] = [];
    stack('stop');
    try {
      // Lab: a walk-in order (no Kiorex needed) with a critical glucose
      const o = await lab(reception, 'POST', '/orders', { patient: { fullName: `XP HubDown ${RUN}`, dateOfBirth: '1990-01-01', sex: 'F', phone: uniqPhone() }, testCodes: [code], priority: 'ROUTINE' });
      expect(o.status, JSON.stringify(o.body)).toBeLessThan(300);
      const order = (await lab(reception, 'GET', `/orders/${o.body.id}`)).body;
      await lab(reception, 'POST', `/orders/${o.body.id}/verify-identity`, { identifiersChecked: ['dateOfBirth', 'phone'] });
      for (const sp of order.specimens as { id: string; barcode: string }[]) for (const [act, tok] of [['collect', reception], ['receive', tech], ['process', tech]] as const) { const r = await lab(tok, 'POST', `/specimens/${sp.id}/${act}`, { scannedBarcode: sp.barcode }); expect(r.status, `${act}: ${JSON.stringify(r.body)}`).toBe(201); }
      const glu = (await q('kiorly_lab', `select id from "Analyte" where code = 'GLU' and "orgId" = $1`, [labOrg]))[0].id;
      for (const m of ((await lab(tech, 'GET', '/qc/materials')).body as any[]).filter((x) => x.analyteId === glu)) await lab(tech, 'POST', '/qc/runs', { instrumentId: bench, materialId: m.id, value: Number(m.targetMean) });
      const item = (await lab(tech, 'GET', `/orders/${o.body.id}`)).body.items[0];
      const t0 = Date.now();
      const res = await lab(tech, 'POST', '/results', { orderItemId: item.id, analyteId: glu, instrumentId: bench, value: 650 });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(Date.now() - t0, 'the critical result is not held up by the stopped hub').toBeLessThan(5000);
      const alert = (await q('kiorly_lab', `select id, status from "CriticalAlert" where "resultId" = $1`, [res.body.id]))[0];
      expect(alert?.status, 'the dashboard alert exists while the hub is down').toBe('OPEN');
      expect((await lab(director, 'POST', `/critical-alerts/${alert.id}/escalate-now`)).status).toBeLessThan(300);
      expect(Number((await q('kiorly_lab', `select "escalationLevel" l from "CriticalAlert" where id = $1`, [alert.id]))[0].l), 'escalation proceeds without the hub').toBeGreaterThanOrEqual(1);
      await new Promise((r) => setTimeout(r, 4000));
      const rows = await q('kiorly_lab', `select id, "idempotencyKey", state from "CommsOutbox" order by "createdAt" desc limit $1`, [Math.max(0, Number((await q('kiorly_lab', `select count(*)::int n from "CommsOutbox"`))[0].n) - before)]);
      expect(rows.length, 'the Lab queued its critical notification for the hub').toBeGreaterThan(0);
      for (const r of rows) expect(r.state, 'nothing is lost or marked sent while the hub is down').toBe('PENDING');
      queued = rows.map((r: any) => ['kiorly_lab', r.id, r.idempotencyKey]);
    } finally { stack('start'); }
    for (const [db, id, key] of queued) {
      await q(db, `update "CommsOutbox" set "nextAttemptAt" = (now() at time zone 'utc') where id = $1 and state = 'PENDING'`, [id]); // skip the remaining backoff of the hub-down attempts (time only, no state change)
      await waitFor(`${db} row delivered after the restart`, async () => (await q(db, `select state from "CommsOutbox" where id = $1`, [id]))[0]?.state === 'SENT', 120_000, 2000);
      expect(Number((await q('kiorex_platform', `select count(*)::int n from "Communication" where "idempotencyKey" = $1`, [key]))[0].n), `${key} delivered exactly once`).toBe(1);
    }
  });
  it('F6 STOP on WhatsApp: the hub suppresses the number, CommunicationOptOutRecorded reaches the Clinic, the next REVIEW_INVITATION is SUPPRESSED, the next APPOINTMENT_REMINDER still goes', async (ctx) => {
    if (!HUB || !CLINIC_HUB) return ctx.skip();
    const phone = uniqPhone(); SENSITIVE.push(phone);
    const ops = (await opsLogin()).accessToken;
    await fetch(`${KIOREX_API}/admin/comms/products/kiorly-clinic`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${ops}` }, body: JSON.stringify({ callbackUrl: 'http://localhost:4952/api/v1/webhooks/kiorex/communications', callbackSecretRef: 'env:XP_COMMS_CALLBACK_SECRET' }) });
    const { tid, id, pid } = await clinicTenant('PRIMARY', phone); // the Clinic messages this number through the hub first (the fan-out reaches products that messaged it)
    await waitFor('Clinic reminder sent by the hub', async () => (await q('kiorly', `select state from "CommsOutbox" where "tenantId" = $1`, [tid]))[0]?.state === 'SENT', 90_000);
    const stop = await dev('POST', '/inbound', { channel: 'WHATSAPP', from: phone, text: 'STOP' });
    expect(stop.status, JSON.stringify(stop.body)).toBe(200);
    await waitFor('opt-out reaches the Clinic', async () => (await q('kiorly', `select 1 from "CommsInboundEvent" where "tenantId" = $1 and type = 'CommunicationOptOutRecorded'`, [tid])).length > 0, 90_000, 2000);
    // the Clinic serves no /replies endpoint (replyRouting OFF, kiorex-platform fe8ef6aa): the patient's inbound text stays with Kiorex's own handling, never queued to the Clinic (nothing to go DEAD)
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "OutboxEvent" where type = 'comms.status_callback' and target = 'PRODUCT:kiorly-clinic' and payload->>'type' = 'CommunicationReply' and "createdAt" > now() at time zone 'utc' - interval '10 minutes'`))[0].n), 'no reply forwarded to a product without a reply endpoint').toBe(0);
    const ask = (purpose: string, templateKey: string, variables: Record<string, string>, basis: string) => signedReq(KEYS.clinic, 'POST', '/requests', { idempotencyKey: `xp-f6-${randomUUID()}`, orgId: tid, purpose, templateKey, locale: 'en', recipient: { ref: pid, kind: 'PATIENT', phone }, variables, consent: { basis } }).send();
    const mk = await ask('REVIEW_INVITATION', 'clinic.review_invitation', { org: 'XP Synthetic Clinic' }, 'OPTED_IN');
    expect([200, 201, 202], JSON.stringify(mk.body)).toContain(mk.status);
    expect(JSON.stringify(mk.body)).toMatch(/SUPPRESSED/);
    const rm = await ask('APPOINTMENT_REMINDER', 'clinic.appointment_reminder', { org: 'XP Synthetic Clinic', date: '2026-12-20', time: '10:00' }, 'TRANSACTIONAL');
    expect([200, 201, 202], JSON.stringify(rm.body)).toContain(rm.status);
    expect(JSON.stringify(rm.body)).not.toMatch(/SUPPRESSED/);
    void id;
  });
  // F2/F3: the REAL Clinic worker (clinic.comms_via_hub ON and KIOREX_COMMS_* set on this private stack only) on a synthetic tenant of the private database
  async function clinicTenant(mode: 'SHADOW' | 'PRIMARY', phone = '+201055512345') {
    // a synthetic tenant with its own clinic, clinician, patient and a real appointment (a reminder's date and time come from the appointment)
    const base = (await q('kiorly', `select t."deploymentCell", t."marketId", u."passwordHash" from "Tenant" t join "User" u on u."tenantId" = t.id where u.email = 'kxdev.mona.fahmy@kiorly.dev'`))[0];
    const sfx = randomUUID().slice(0, 6), tid = `xp_comms_t_${mode.toLowerCase()}_${sfx}`, cid = `xp_comms_c_${sfx}`, uid = `xp_comms_u_${sfx}`, pid = `xp_comms_p_${sfx}`, aid = `xp_comms_a_${sfx}`;
    await q('kiorly', `insert into "Tenant"(id, name, "deploymentCell", "marketId", "commsHubMode", "updatedAt") values ($1, $2, $3, $4, $5, now())`, [tid, `XP comms ${mode}`, base.deploymentCell, base.marketId, mode]);
    await q('kiorly', `insert into "Clinic"(id, "tenantId", "nameEn", "nameAr", country, city, "addressEn", "addressAr", "locationUrl", phone, email, "licenseNumber", "updatedAt") values ($1,$2,'XP Synthetic Clinic','عيادة اختبار','EG','Cairo','1 Test St','١ شارع الاختبار','https://example.invalid/map','+201000000777','xp-clinic@example.invalid',$3, now())`, [cid, tid, `XP-LIC-${sfx}`]);
    await q('kiorly', `insert into "User"(id, "tenantId", email, "passwordHash", "displayName", role, "updatedAt") values ($1,$2,$3,$4,'Dr XP Synthetic','PHYSICIAN', now())`, [uid, tid, `xp.comms.${sfx}@example.invalid`, base.passwordHash]);
    await q('kiorly', `insert into "Patient"(id, "tenantId", mrn, "firstNameEn", "lastNameEn", gender, phone, "updatedAt") values ($1,$2,$3,'Hub','Synthetic','F',$4, now())`, [pid, tid, `XPC-${sfx}`, phone]);
    await q('kiorly', `insert into "Appointment"(id, "tenantId", "clinicId", "patientId", "clinicianId", "startsAt", "endsAt", status, "updatedAt") values ($1,$2,$3,$4,$5, now() + interval '2 days', now() + interval '2 days 30 minutes', 'CONFIRMED', now())`, [aid, tid, cid, pid, uid]);
    await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ('kiorly-clinic', array[$1], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$1]))`, [tid]);
    const id = `xp_om_${randomUUID().slice(0, 12)}`;
    await q('kiorly', `insert into "OutboundMessage"(id, "tenantId", "patientId", "appointmentId", channel, "templateKey", "toPhone", body, "variablesJson", status) values ($1,$2,$3,$4,'WHATSAPP','appointment_reminder_whatsapp',$5,'synthetic', '{}'::jsonb, 'QUEUED')`, [id, tid, pid, aid, phone]);
    return { tid, id, pid };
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
  it('F9 no PHI: no log line of any service and no Kiorex event, audit row or communication column of this run carries the run\'s phone numbers, OTP code or variable values', async (ctx) => {
    if (!HUB || !SENSITIVE.length) return ctx.skip();
    const { readFileSync, readdirSync } = await import('node:fs');
    const logDir = new URL('../../../.e2e/logs/', import.meta.url).pathname;
    const logs = readdirSync(logDir).filter((f) => /^xp-(clinic|kiorex|pharmacy|lab|radiology|passport)\.log$/.test(f)).map((f) => [f, readFileSync(logDir + f, 'utf8')] as const);
    expect(logs.length).toBeGreaterThan(0);
    const tables = [
      ['kiorex_platform', `select payload::text t from "OutboxEvent"`], ['kiorex_platform', `select metadata::text t from "AuditLog" where action like 'comms.%'`],
      ['kiorex_platform', `select concat_ws('|', "recipientRef", "templateKey", "failureCode") t from "Communication"`], ['kiorly', `select concat_ws('|', type, "eventId") t from "CommsInboundEvent"`],
    ] as const;
    const rows: string[] = []; for (const [db, sql] of tables) rows.push(...(await q(db, sql)).map((r: any) => String(r.t)));
    const hits: string[] = [];
    for (const v of SENSITIVE) { for (const [f, t] of logs) if (t.includes(v)) hits.push(`${f}: ${v.slice(0, 5)}…`); if (rows.some((r) => r.includes(v))) hits.push(`db: ${v.slice(0, 5)}…`); }
    expect(hits, 'PHI or secret values found').toEqual([]);
  });
});
