import { describe, it, expect, beforeAll } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { q, waitFor } from '../../src/clients.js';
import { XP, rad, radToken, type RadPrincipal } from '../../src/xp.js';
import { DENTAL, delivered, ensureMerchants, intent, payerOpensLink, payerPays, productEvents, refundsOf } from '../../src/xp-pay.js';

/**
 * Kiorly Pay x Radiology and Dental (WS5, G5): thin clients of the REAL platform product API (pay-contract client, product-key HMAC). Every payment is a Kiorly Pay payment link
 * of the organisation's model A (STANDALONE) merchant, set only by a Kiorly administrator; money is posted in each product's append-only ledger only from Kiorly Pay's signed
 * callbacks (capture deltas, a refund's own SUCCEEDED event). Radiology: a booking deposit, then a partial refund. Dental: an issued treatment-plan invoice paid in two
 * instalments (each its own intent), then a refund. Flags radiology.kiorly_pay and dental.kiorly_pay ON with DEV-ONLY gate evidence, this private stack only. SIMULATED.
 */
const KD_SECRET = 'xp_kd_token_secret_0123456789abcdef0123'; // xp-stack.sh dental (synthetic, private stack only)
const kdToken = (p: Record<string, unknown>, ttl = 3600) => { const body = Buffer.from(JSON.stringify({ ...p, exp: Math.floor(Date.now() / 1000) + ttl })).toString('base64url'); return `${body}.${createHmac('sha256', KD_SECRET).update(body).digest('base64url')}`; };
async function dental(p: Record<string, unknown>, method: string, path: string, body?: unknown) {
  const r = await fetch(`${DENTAL}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${kdToken(p)}`, ...(method !== 'GET' ? { 'idempotency-key': randomUUID() } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: r.status, body: await r.json().catch(() => null) as any };
}
const ledgerPsp = async (db: string, org: string, model: string) => { const r = (await q(db, `select coalesce(sum(case when debit_account=$2 then amount_minor else 0 end),0)::bigint d, coalesce(sum(case when credit_account=$2 then amount_minor else 0 end),0)::bigint c from ledger_entries where org_id=$1`, [org, `PSP:${model}`]))[0]; return Number(r.d) - Number(r.c); };

describe.skipIf(!XP)('xp-24 Kiorly Pay Radiology and Dental: deposit and refund; instalments and refund (real product API, signed callbacks)', () => {
  const tag = randomUUID().slice(0, 6);
  // ───────────── Radiology ─────────────
  const rOrg = randomUUID();
  const rAdmin: RadPrincipal = { userId: 'xp-admin', orgId: rOrg, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.equipment.manage', 'radiology.register', 'radiology.finance.view'], departmentIds: '*' };
  const recep: RadPrincipal = { userId: 'xp-reception', orgId: rOrg, role: 'STAFF', permissions: ['radiology.view', 'radiology.register'], departmentIds: '*', clinicalRole: 'RECEPTIONIST' };
  const finance: RadPrincipal = { ...rAdmin, userId: 'xp-finance', permissions: ['radiology.view', 'radiology.finance.view'] };
  const T = (p: RadPrincipal) => radToken(p);
  let bookingId = '', bookingAmount = 0;
  // ───────────── Dental ─────────────
  const dOrg = `xpkd_${tag}`;
  const K = { userId: 'kiorly-admin', orgId: dOrg, role: 'KIORLY_ADMIN', permissions: [] };
  const dAdmin = { userId: 'admin-1', orgId: dOrg, role: 'STAFF', permissions: ['dental.view', 'dental.admin', 'dental.billing.view'] };
  const dr = { userId: 'dr-1', orgId: dOrg, role: 'STAFF', permissions: ['dental.view', 'dental.chart', 'dental.sign', 'dental.plan', 'dental.treat', 'dental.billing.view'], credentialStatus: 'VERIFIED' };
  const bill = { userId: 'billing-1', orgId: dOrg, role: 'STAFF', permissions: ['dental.view', 'dental.billing.view', 'dental.billing.manage'] };
  const counsel = { userId: 'counsel-1', orgId: dOrg, role: 'STAFF', permissions: ['dental.view', 'dental.consent.manage'] };

  beforeAll(async () => {
    await ensureMerchants([{ id: 'm_xp_rad', tenantRef: rOrg, product: 'kiorly-radiology', operatingModel: 'STANDALONE' }, { id: 'm_xp_dental', tenantRef: dOrg, product: 'kiorly-dental', operatingModel: 'STANDALONE' }]);
    // Radiology: a synthetic centre onboarded through the product API; flags with DEV-ONLY gate evidence; the merchant set by a Kiorly administrator
    const ob = await rad(T({ userId: 'kiorly-admin', orgId: rOrg, role: 'KIORLY_ADMIN', permissions: [], departmentIds: '*' }), 'POST', '/v1/admin/onboard', { id: rOrg, name: `XP Pay Imaging ${tag}`, orgCode: `Y${tag.slice(0, 5).toUpperCase()}`, structure: 'INDEPENDENT_ORGANIZATION', kiorex: 'DISCONNECTED', modalities: ['CT'], equipmentAe: { CT: 'XP_PAY_CT' }, releasePolicy: { releaseRequiresPayment: false, peerReviewRequired: false, notifyPatient: false, patientImages: false } });
    expect([200, 201], JSON.stringify(ob.body)).toContain(ob.status);
    const svc = ob.body.services.find((s: string) => s.endsWith('_ct')), eq = ob.body.equipment.find((s: string) => s.endsWith('_ct'));
    const ev = 'DEV-ONLY-NOT-A-REAL-GATE';
    const f = await rad(T(rAdmin), 'PUT', '/v1/config/flags', { value: { enabled: ['radiology.enabled', 'radiology.kiorly_pay'], gateEvidence: { 'radiology.enabled': ev, 'radiology.kiorly_pay': ev } }, reason: 'xp private stack: Kiorly Pay' });
    expect([200, 201], JSON.stringify(f.body)).toContain(f.status);
    expect((await rad(T(rAdmin), 'PUT', '/v1/config/kiorly_pay', { value: { standaloneMerchantId: 'm_self' }, reason: 'the centre cannot set its own merchant' })).status).toBeGreaterThanOrEqual(400);
    const m = await rad(T({ userId: 'kiorly-admin', orgId: rOrg, role: 'KIORLY_ADMIN', permissions: [], departmentIds: '*' }), 'PUT', '/v1/config/kiorly_pay', { value: { standaloneMerchantId: 'm_xp_rad', marketplaceMerchantId: 'm_xp_rad_b', currency: 'EGP', country: 'EG' }, reason: 'xp private stack: onboarded with Kiorly Pay' });
    expect([200, 201], JSON.stringify(m.body)).toContain(m.status);
    const reg = await rad(T(recep), 'POST', '/v1/patients', { fullName: `Xp Paypatient ${tag}`, dob: '1984-04-04', phone: `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}` });
    expect([200, 201], JSON.stringify(reg.body)).toContain(reg.status);
    const refId = `xp_payref_${tag}`;
    expect([200, 201]).toContain((await rad(T(recep), 'POST', '/v1/referrals/paper', { referralId: refId, patientKey: reg.body.patientKey, items: [{ itemId: 'i1', modality: 'CT', procedureCode: 'CT-HEAD', bodyRegion: 'HEAD' }], clinicalIndication: 'synthetic', priority: 'ROUTINE', expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString() })).status);
    expect([200, 201]).toContain((await rad(T(recep), 'POST', `/v1/referrals/${refId}/confirm`, { method: 'PHONE_CALL_TO_REFERRER' })).status);
    const start = new Date(Date.now() + 26 * 3600_000); start.setUTCMinutes(0, 0, 0);
    const bk = await rad(T(recep), 'POST', '/v1/bookings', { serviceId: svc, patientKey: reg.body.patientKey, equipmentId: eq, start: start.toISOString(), end: new Date(start.getTime() + 30 * 60_000).toISOString(), referralId: refId, referralItemId: 'i1' });
    expect([200, 201], JSON.stringify(bk.body)).toContain(bk.status);
    bookingId = bk.body.bookingId;
    bookingAmount = Number((await q('kiorly_radiology', `select amount_minor from payments where booking_id = $1`, [bookingId]))[0]?.amount_minor ?? 0);
    // Dental: a practice onboarded through the API by a Kiorly administrator; dental.kiorly_pay ON with DEV-ONLY gate evidence; merchants by the Kiorly administrator only
    const ok = (r: { status: number; body: any }, what: string) => { expect([200, 201], `${what} ${JSON.stringify(r.body)}`).toContain(r.status); return r.body; };
    ok(await dental(K, 'POST', '/v1/admin/organizations', { id: dOrg, name: `XP Pay Dental ${tag}`, structure: 'INDEPENDENT_ORGANIZATION', kiorex: 'DISCONNECTED', hostVerticals: [] }), 'organisation');
    ok(await dental(K, 'PUT', `/v1/admin/organizations/${dOrg}/entitlements`, { keys: ['dental.access'] }), 'entitlements');
    const flags = ['dental.enabled', 'dental.kiorly_pay'];
    ok(await dental(K, 'PUT', `/v1/admin/organizations/${dOrg}/flags`, { flags: Object.fromEntries(flags.map((x) => [x, true])), gateEvidence: Object.fromEntries(flags.map((x) => [x, ev])) }), 'flags');
    ok(await dental(dAdmin, 'PUT', '/v1/config/dental/ORGANIZATION', { value: { chairTurnoverMinutes: 15, sterilization: { approvedBy: 'officer-1', programs: { P134: { minTemperatureC: 134, minHoldMinutes: 4 } }, requireChemicalIndicator: true, requireBiPassBeforeRelease: false, packShelfLifeDays: 30 } }, reason: 'xp setup' }), 'config');
    ok(await dental(dAdmin, 'PUT', '/v1/config/fee-schedule', { currency: 'EGP', pricesMinor: { 'KD-EXAM': 30000, 'KD-FILL-COMP': 80000 } }), 'fees');
    ok(await dental({ ...dr, permissions: ['dental.view', 'dental.front_desk', ...dr.permissions] }, 'POST', '/v1/patients', { patientRef: 'p-xp', dob: '1988-04-04', profile: { fullName: 'Synthetic Dental Payer', phone: '+201000000909', locale: 'en', messagingOptIn: false, allergies: [], conditions: [], medications: [] } }), 'patient');
    expect((await dental(dAdmin, 'PUT', `/v1/platform/orgs/${dOrg}/kiorly-pay`, { standaloneMerchantId: 'm_self' })).status, 'the practice cannot set its own merchant').toBe(403);
    ok(await dental(K, 'PUT', `/v1/platform/orgs/${dOrg}/kiorly-pay`, { standaloneMerchantId: 'm_xp_dental', marketplaceMerchantId: 'm_xp_dental_b', currency: 'EGP', country: 'EG', reason: 'xp private stack: onboarded with Kiorly Pay' }), 'merchants');
    await dental(counsel, 'POST', '/v1/consent-templates/seed', {});
    const t = (await dental(counsel, 'GET', '/v1/consent-templates')).body.templates.find((x: any) => x.template.kind === 'GENERAL_TREATMENT');
    if (t.template.status === 'DRAFT') ok(await dental(counsel, 'POST', `/v1/consent-templates/${t.id}/approve`, { legalReviewRef: 'XP-NOT-A-LEGAL-REVIEW' }), 'consent template');
    (globalThis as any).__xpKdTemplate = t.id;
  }, 180_000);

  it('Radiology: a booking deposit is a Kiorly Pay payment link of the centre\'s model A merchant; nothing is posted until the signed capture; then once, to PSP:STANDALONE', async () => {
    expect(bookingAmount, 'the booking carries a price').toBeGreaterThan(0);
    const st = await rad(T(recep), 'POST', `/v1/bookings/${bookingId}/online-payments`, { purpose: 'DEPOSIT' });
    expect([200, 201], JSON.stringify(st.body)).toContain(st.status);
    expect(st.body).toMatchObject({ purpose: 'DEPOSIT', model: 'STANDALONE', amountMinor: Math.floor(bookingAmount / 2) });
    const pid = st.body.intentId as string;
    expect(await intent(pid)).toMatchObject({ product: 'kiorly-radiology', clinicId: rOrg, amountMinor: Math.floor(bookingAmount / 2) });
    const before = await ledgerPsp('kiorly_radiology', rOrg, 'STANDALONE');
    expect(Number((await q('kiorly_radiology', `select paid_minor from payments where booking_id = $1`, [bookingId]))[0].paid_minor), 'a started payment is not a payment').toBe(0);
    expect(await payerOpensLink(st.body.payUrl ?? st.body.checkoutUrl), 'the link pays its own intent').toBe(pid);
    await payerPays(pid);
    await waitFor('deposit posted by the signed callback', async () => Number((await q('kiorly_radiology', `select paid_minor from payments where booking_id = $1`, [bookingId]))[0].paid_minor) === Math.floor(bookingAmount / 2), 60_000);
    expect((await ledgerPsp('kiorly_radiology', rOrg, 'STANDALONE')) - before, 'posted once to the model A account').toBe(Math.floor(bookingAmount / 2));
    await delivered(pid, 2);
    expect(JSON.stringify((await productEvents(pid)).map((e) => e.payload)), 'nothing clinical or personal reaches Kiorly Pay').not.toMatch(/Paypatient|CT-HEAD|HEAD|synthetic/);
    (globalThis as any).__xpRadPid = pid;
  });

  it('Radiology: a partial refund is requested of Kiorly Pay; nothing moves until the refund\'s own signed SUCCEEDED event; PSP mirrors captured minus refunded', async () => {
    const pid = (globalThis as any).__xpRadPid as string;
    const dep = Math.floor(bookingAmount / 2), part = Math.floor(dep / 3);
    const before = await ledgerPsp('kiorly_radiology', rOrg, 'STANDALONE');
    const rf = await rad(T(finance), 'POST', `/v1/bookings/${bookingId}/online-payments/${pid}/refunds`, { amountMinor: part, reason: 'xp partial refund' });
    expect([200, 201], JSON.stringify(rf.body)).toContain(rf.status); expect(rf.body.status).toBe('REQUESTED');
    expect(await ledgerPsp('kiorly_radiology', rOrg, 'STANDALONE'), 'a requested refund posts nothing').toBe(before);
    await waitFor('refund posted by its signed SUCCEEDED callback', async () => (await q('kiorly_radiology', `select status from online_refunds where intent_id = $1`, [pid]))[0]?.status === 'SUCCEEDED', 60_000);
    expect(await ledgerPsp('kiorly_radiology', rOrg, 'STANDALONE')).toBe(before - part);
    expect((await refundsOf(pid)).map((r) => [r.status, r.amountMinor])).toEqual([['SETTLED', part]]);
    expect(await intent(pid)).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedMinor: part });
    const over = await rad(T(finance), 'POST', `/v1/bookings/${bookingId}/online-payments/${pid}/refunds`, { amountMinor: dep, reason: 'more than was paid' });
    expect(String(over.body?.error ?? over.body?.code), 'never more than was captured').toMatch(/REFUND_EXCEEDS_PAID/);
  });

  it('Dental: an issued treatment-plan invoice paid in two instalments, each its own Kiorly Pay intent of the model A merchant; the invoice closes when the last is captured', async () => {
    const ok = (r: { status: number; body: any }, what: string) => { expect([200, 201], `${what} ${JSON.stringify(r.body)}`).toContain(r.status); return r.body; };
    ok(await dental(dr, 'POST', '/v1/plans', { planId: `pl-xp-${tag}`, patientRef: 'p-xp', items: [{ id: 'i1', procedureCode: 'KD-EXAM', phase: 1 }, { id: 'i2', procedureCode: 'KD-FILL-COMP', phase: 2, tooth: 16, surfaces: ['O'], dependsOn: ['i1'] }] }), 'plan');
    ok(await dental(dr, 'POST', `/v1/plans/pl-xp-${tag}/present`, {}), 'present');
    ok(await dental(dr, 'POST', '/v1/consents', { consentId: `c-xp-${tag}`, patientRef: 'p-xp', templateId: (globalThis as any).__xpKdTemplate, by: 'PATIENT', signerName: 'Synthetic Signer', method: 'TYPED', signature: 'Synthetic Signer', locale: 'en' }), 'consent');
    ok(await dental(dr, 'POST', `/v1/plans/pl-xp-${tag}/accept`, { by: 'PATIENT', consentRef: `c-xp-${tag}` }), 'accept');
    ok(await dental(bill, 'POST', '/v1/invoices', { invoiceId: `inv-xp-${tag}`, patientRef: 'p-xp', planId: `pl-xp-${tag}`, itemIds: ['i1', 'i2'] }), 'invoice');
    const total = ok(await dental(bill, 'POST', `/v1/invoices/inv-xp-${tag}/issue`, {}), 'issue').totalMinor as number;
    expect(total).toBe(110000);
    const first = ok(await dental(bill, 'POST', `/v1/invoices/inv-xp-${tag}/online-payments`, { amountMinor: 40000 }), 'instalment 1');
    expect(first).toMatchObject({ purpose: 'PARTIAL', model: 'STANDALONE', amountMinor: 40000 });
    expect((await dental(bill, 'POST', `/v1/invoices/inv-xp-${tag}/online-payments`, { amountMinor: total })).body.code, 'the open instalment counts').toBe('OVERPAYMENT');
    const second = ok(await dental(bill, 'POST', `/v1/invoices/inv-xp-${tag}/online-payments`, {}), 'instalment 2');
    expect(second.amountMinor).toBe(total - 40000);
    expect(first.intentId).not.toBe(second.intentId);
    const bal = async () => (await dental(bill, 'GET', `/v1/invoices/inv-xp-${tag}`)).body.balanceMinor as number;
    expect(await bal(), 'started instalments are not payments').toBe(total);
    expect(await payerOpensLink(first.payUrl ?? first.checkoutUrl)).toBe(first.intentId);
    await payerPays(first.intentId);
    await waitFor('first instalment posted by callback', async () => (await bal()) === total - 40000, 60_000);
    expect(await payerOpensLink(second.payUrl ?? second.checkoutUrl)).toBe(second.intentId);
    await payerPays(second.intentId);
    await waitFor('invoice closed by the second callback', async () => (await bal()) === 0, 60_000);
    expect((await dental(bill, 'POST', `/v1/invoices/inv-xp-${tag}/online-payments`, {})).body.code).toBe('NOTHING_DUE');
    expect(await ledgerPsp('kiorly_dental', dOrg, 'STANDALONE')).toBe(total);
    for (const id of [first.intentId, second.intentId]) expect(JSON.stringify((await productEvents(id)).map((e) => e.payload)), 'no patient, tooth or procedure reaches Kiorly Pay').not.toMatch(/Synthetic Dental|p-xp|KD-|tooth|surfaces/);
    (globalThis as any).__xpKd = { inv: `inv-xp-${tag}`, second: second.intentId, total };
  });

  it('Dental: a refund of the second instalment is requested here and posted only on the refund\'s own signed SUCCEEDED event; PSP = captured - refunded', async () => {
    const { inv, second, total } = (globalThis as any).__xpKd;
    const r = await dental(bill, 'POST', `/v1/invoices/${inv}/online-payments/${second}/refunds`, { amountMinor: 30000, reason: 'xp item not done' });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
    expect(await ledgerPsp('kiorly_dental', dOrg, 'STANDALONE'), 'a requested refund moves nothing').toBe(total);
    await waitFor('refund posted by its callback', async () => (await ledgerPsp('kiorly_dental', dOrg, 'STANDALONE')) === total - 30000, 60_000);
    expect((await refundsOf(second)).map((x) => [x.status, x.amountMinor])).toEqual([['SETTLED', 30000]]);
  });
});
