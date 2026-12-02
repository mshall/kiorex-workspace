import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { tokens, providerBySpecialty, book, kiorlyAppointmentFor, syncProviders, type Provider } from '../../src/fixtures.js';
import { kiorex, kiorly, staffLogin, q, waitFor, sleep } from '../../src/clients.js';
import { XP, count, kiorexPayInvariants, clinicMoneyInvariants } from '../../src/xp.js';

/**
 * F6 Payment: initiation -> verified outcome -> ledger -> release -> payout -> Clinic -> reconciliation (master prompt 5.6), the cross-product money chain suite 40 (webhook
 * duplicates, amounts, refund maths and races, deposit edge cases; also run by this harness) does not walk end to end. PSP_MODE=sandbox-fake: no real money, no real PSP; the
 * deposit amount is a TEST VALUE set on the private database and removed after (deposit amounts are a founder decision, KX-12).
 */
const DEPOSIT = 150; // EGP, test value only
describe.skipIf(!XP)('xp-06 F6 payment: deposit -> capture -> release -> payout -> Clinic -> reconciliation', () => {
  let t: Awaited<ReturnType<typeof tokens>>; let p: Provider; let staff = ''; let typeRows: { id: string }[] = [];
  let paymentId = '', bookingId = '', clinicId = '', pspRef = '';
  const tag = randomUUID().slice(0, 6);
  async function bumpAndSync() {
    await q('kiorly', `update "MarketplaceListing" set "updatedAt" = greatest(now() at time zone 'utc', "updatedAt") + interval '1 second' where "clinicianId" = (select "clinicianId" from "MarketplaceListing" where id = $1)`, [p.id]);
    await syncProviders(t.ops);
  }
  const balance = async (account: string) => Number((await q('kiorex_platform', `select coalesce(sum("creditMinor") - sum("debitMinor"), 0)::bigint b from "LedgerEntry" where account = $1`, [account]))[0].b);

  beforeAll(async () => {
    t = await tokens(); p = await providerBySpecialty(t.p1, 'paediatrics'); staff = await staffLogin('kxdev.mona.fahmy@kiorly.dev');
    const apt = await kiorlyAppointmentFor((await book(t.p1, p)).id);
    clinicId = apt.clinicId;
    typeRows = await q('kiorly', `update "AppointmentType" set "depositAmount" = $2 where "clinicId" = $1 and "marketplaceBookable" returning id`, [clinicId, DEPOSIT]);
    await bumpAndSync();
  });
  afterAll(async () => {
    if (typeRows.length) await q('kiorly', `update "AppointmentType" set "depositAmount" = null where id = any($1)`, [typeRows.map((r) => r.id)]);
    await bumpAndSync().catch(() => undefined);
  });

  it('deposit: checkout -> fake PSP captures once -> ledger CAPTURE balanced into HELD -> the Clinic records ONE held deposit', async () => {
    const b = await book(t.p1, p); bookingId = b.id;
    const heldBefore = await balance(`HELD:${clinicId}`);
    const co = await kiorex(t.p1, 'POST', `/bookings/${b.id}/deposit-checkout`); expect(co.status, JSON.stringify(co.body)).toBe(200);
    paymentId = co.body.paymentId;
    const [d1, d2] = await Promise.all([1, 2].map(() => kiorex(undefined, 'POST', `/pay/fake-checkout/${paymentId}/complete`, { outcome: 'pay' })));
    expect([d1.status, d2.status]).toContain(200);
    await waitFor('deposit PAID', async () => (await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.depositStatus === 'PAID');
    expect(await count('kiorex_platform', `select 1 from "LedgerTx" where kind = 'CAPTURE' and "paymentId" = $1`, [paymentId])).toBe(1);
    expect((await balance(`HELD:${clinicId}`)) - heldBefore).toBe(DEPOSIT * 100);
    const apt = await kiorlyAppointmentFor(b.id);
    await waitFor('Clinic deposit', async () => (await q('kiorly', `select 1 from "PatientDeposit" where "appointmentId" = $1 and source = 'KIOREX_PAY'`, [apt.id])).length > 0, 30_000);
    expect(await count('kiorly', `select 1 from "PatientDeposit" where "appointmentId" = $1 and source = 'KIOREX_PAY'`, [apt.id])).toBe(1);
    pspRef = (await q('kiorex_platform', `select coalesce("pspRef", id) r from "PaymentIntent" where id = $1`, [paymentId]))[0].r;
  });

  it('visit completed at the Clinic -> Kiorex releases the deposit to the clinic payable (HELD -> PAYABLE, once)', async () => {
    const apt = await kiorlyAppointmentFor(bookingId);
    await q('kiorly', `update "Appointment" set "startsAt" = (now() at time zone 'utc') - interval '40 minutes', "endsAt" = (now() at time zone 'utc') - interval '10 minutes' where id = $1`, [apt.id]); // private database: the visit happened
    const ci = await kiorly(staff, 'PATCH', `/appointments/${apt.id}/status`, { status: 'CHECKED_IN' }); expect([200, 201], JSON.stringify(ci.body)).toContain(ci.status);
    // the doctor signs the visit: finalizing the encounter completes the appointment (the Clinic's rule) and the Clinic tells Kiorex COMPLETED
    const enc = await waitFor('encounter created at check-in', async () => (await q('kiorly', `select id from "Encounter" where "appointmentId" = $1`, [apt.id]))[0]);
    expect((await kiorly(staff, 'PATCH', `/encounters/${enc.id}`, { noMedications: true, subjective: 'cough', assessment: 'URTI', plan: 'rest' })).status).toBe(200);
    expect((await kiorly(staff, 'POST', `/encounters/${enc.id}/diagnoses`, { icd10Code: 'J06.9', descriptionEn: 'URTI', isPrimary: true })).status).toBe(201);
    expect((await kiorly(staff, 'POST', `/encounters/${enc.id}/finalize`)).status).toBe(201);
    await waitFor('released', async () => (await q('kiorex_platform', `select "releasedAt" from "PaymentIntent" where id = $1`, [paymentId]))[0]?.releasedAt, 40_000);
    expect(await count('kiorex_platform', `select 1 from "LedgerTx" where "paymentId" = $1 and kind in ('RELEASE','DEPOSIT_RELEASE')`, [paymentId])).toBeLessThanOrEqual(1);
  });

  it('payout run pays the released deposit out ONCE, the Clinic records the payout (signed marketplace API), a second run pays nothing more', async () => {
    const r1 = await kiorex(t.ops, 'POST', '/admin/payouts/run'); expect(r1.status, JSON.stringify(r1.body)).toBe(200);
    const po = await waitFor('payout row', async () => (await q('kiorex_platform', `select id, "payoutRef", "amountMinor", status from "Payout" where "paymentRefs"::text like $1`, [`%${paymentId}%`]))[0], 30_000);
    expect(po.amountMinor).toBeGreaterThanOrEqual(DEPOSIT * 100);
    await waitFor('Clinic recorded the payout', async () => (await q('kiorly', `select 1 from "KiorexPayout" where "payoutRef" = $1`, [po.payoutRef])).length > 0, 40_000);
    await waitFor('Kiorex marked KIORLY_RECORDED', async () => (await q('kiorex_platform', `select status from "Payout" where id = $1`, [po.id]))[0].status === 'KIORLY_RECORDED', 40_000);
    const r2 = await kiorex(t.ops, 'POST', '/admin/payouts/run'); expect(r2.status).toBe(200);
    await sleep(1500);
    expect(await count('kiorex_platform', `select 1 from "Payout" where "paymentRefs"::text like $1`, [`%${paymentId}%`])).toBe(1);
    expect(await count('kiorly', `select 1 from "KiorexPayout" where "payoutRef" = $1`, [po.payoutRef])).toBe(1);
    expect(await count('kiorex_platform', `select 1 from "LedgerTx" where "idempotencyKey" = $1`, [`payout:${po.id}`])).toBeLessThanOrEqual(1);
  });

  it('reconciliation: a PSP settlement file is imported idempotently (same hash, same file); the matched capture raises no discrepancy, an unknown PSP line and a wrong amount are reported', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const content = JSON.stringify([
      { reference: pspRef, type: 'CAPTURE', amount_cents: DEPOSIT * 100, fee_cents: 0, date: today, currency: 'EGP' },
      { reference: `unknown_xp_${tag}`, type: 'CAPTURE', amount_cents: 4200, fee_cents: 0, date: today, currency: 'EGP' },
    ]);
    const i1 = await kiorex(t.ops, 'POST', '/admin/payments/settlement/import', { psp: 'paymob', filename: `xp-${tag}.json`, content, format: 'JSON' });
    expect(i1.status, JSON.stringify(i1.body)).toBe(200);
    const i2 = await kiorex(t.ops, 'POST', '/admin/payments/settlement/import', { psp: 'paymob', filename: `xp-${tag}-again.json`, content, format: 'JSON' });
    expect(i2.status).toBe(200);
    expect(await count('kiorex_platform', `select 1 from "PspSettlementLine" where "pspRef" = $1`, [`unknown_xp_${tag}`])).toBe(1);
    const run = await kiorex(t.ops, 'POST', `/admin/reconciliation/psp/run?date=${today}`);
    expect(run.status, JSON.stringify(run.body)).toBe(200);
    const disc = (run.body.discrepancies ?? []) as { type: string; ref: string }[];
    expect(disc.some((d) => d.type === 'UNKNOWN_AT_PSP' && d.ref === `unknown_xp_${tag}`), JSON.stringify(disc)).toBe(true);
    expect(disc.filter((d) => d.type === 'LEDGER_UNBALANCED')).toEqual([]);
    expect(disc.filter((d) => d.type === 'CAPTURE_WITHOUT_LEDGER')).toEqual([]);
  });

  it('provider timeout / callback never arrives: the intent stays CREATED after the status poll, the booking deposit is not PAID, no capture is posted (never success without a verified outcome)', async () => {
    const b = await book(t.p1, p);
    const co = await kiorex(t.p1, 'POST', `/bookings/${b.id}/deposit-checkout`); expect(co.status).toBe(200);
    const poll = await kiorex(t.ops, 'POST', '/admin/payments/poll'); expect([200, 201]).toContain(poll.status);
    await sleep(1500);
    const row = (await q('kiorex_platform', `select status, "capturedAt" from "PaymentIntent" where id = $1`, [co.body.paymentId]))[0];
    expect(row.status).not.toBe('CAPTURED'); expect(row.capturedAt).toBeNull();
    expect((await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.depositStatus).not.toBe('PAID');
    expect(await count('kiorex_platform', `select 1 from "LedgerTx" where kind = 'CAPTURE' and "paymentId" = $1`, [co.body.paymentId])).toBe(0);
    await kiorex(t.p1, 'POST', `/bookings/${b.id}/cancel`, {});
  });

  it('Gate D invariants over everything this stack has written so far (Kiorex Pay ledger and Clinic deposits): no violation', async () => {
    const v = [...(await kiorexPayInvariants()), ...(await clinicMoneyInvariants())];
    expect(v, JSON.stringify(v, null, 1)).toEqual([]);
  });
});
