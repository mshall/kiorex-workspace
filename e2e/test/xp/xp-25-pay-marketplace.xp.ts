import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { tokens, providerBySpecialty, book, kiorlyAppointmentFor, syncProviders, type Provider } from '../../src/fixtures.js';
import { kiorex, q, waitFor } from '../../src/clients.js';
import { pharmacy, pharmacyStaff, recordDevGate, releaseDevGate, setFlag, waitPartnerFlags, rnd } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { ACCT_A, ACCT_B, attemptsOf, ensureMerchants, intent, ledgerBalanced, payerPays, providerWebhook, refundsOf } from '../../src/xp-pay.js';

/**
 * Kiorly Pay x the Kiorex marketplace (model B, KX_PAY_MARKETPLACE_ORCHESTRATED on this private stack only): booking deposits and pharmacy orders of an organisation with a
 * Kiorex MARKETPLACE merchant are ORCHESTRATED (routed to a provider account, with an attempt) while their purpose and TODAY'S accounting are kept exactly: the deposit lands in
 * HELD:<clinic> and the Clinic records ONE held deposit; the order is handed to the Pharmacy as before. A late success after the booking hold EXPIRED is refunded in full, once,
 * at the payment's own provider account, and nothing is fulfilled. Test values (labelled): a deposit amount on the private database, removed afterwards (KX-12 is a founder decision).
 */
const DEPOSIT = 120; // EGP, test value only
describe.skipIf(!XP)('xp-25 Kiorly Pay marketplace: bound booking deposit and pharmacy order keep purpose and accounting; late success after expiry refunded once', () => {
  let t: Awaited<ReturnType<typeof tokens>>; let p: Provider; let clinicId = ''; let typeRows: { id: string }[] = [];
  let branchId = '', owner = '', ops = '';
  const balance = async (account: string) => Number((await q('kiorex_platform', `select coalesce(sum("creditMinor") - sum("debitMinor"), 0)::bigint b from "LedgerEntry" where account = $1`, [account]))[0].b);
  const bumpAndSync = async () => { await q('kiorly', `update "MarketplaceListing" set "updatedAt" = greatest(now() at time zone 'utc', "updatedAt") + interval '1 second' where "clinicianId" = (select "clinicianId" from "MarketplaceListing" where id = $1)`, [p.id]); await syncProviders(t.ops); };

  beforeAll(async () => {
    t = await tokens(); ops = t.ops; p = await providerBySpecialty(t.p1, 'paediatrics');
    const apt = await kiorlyAppointmentFor((await book(t.p1, p)).id);
    clinicId = apt.clinicId;
    typeRows = await q('kiorly', `update "AppointmentType" set "depositAmount" = $2 where "clinicId" = $1 and "marketplaceBookable" returning id`, [clinicId, DEPOSIT]);
    await bumpAndSync();
    owner = await pharmacyStaff('owner');
    branchId = (await pharmacy(owner, 'GET', '/kiorex-orders/settings')).body.find((x: any) => x.optedIn)?.branchId;
    await recordDevGate(ops, 'kiorex.pharmacy_orders'); await setFlag(ops, 'kiorex.pharmacy_orders', 'ON').catch(() => undefined); await waitPartnerFlags().catch(() => undefined);
    await ensureMerchants([{ id: 'm_xp_kx_clinic', tenantRef: clinicId, product: 'kiorex', operatingModel: 'MARKETPLACE' }, { id: 'm_xp_kx_pharmacy', tenantRef: `ph:${branchId}`, product: 'kiorex', operatingModel: 'MARKETPLACE' }]);
  });
  afterAll(async () => {
    if (typeRows.length) await q('kiorly', `update "AppointmentType" set "depositAmount" = null where id = any($1)`, [typeRows.map((r) => r.id)]);
    await bumpAndSync().catch(() => undefined);
    await releaseDevGate(ops, 'kiorex.pharmacy_orders').catch(() => undefined);
  });

  it('booking deposit, orchestrated: routed to a synthetic account with an attempt, purpose DEPOSIT kept; captured into HELD:<clinic> as today; the Clinic records ONE held deposit', async () => {
    const b = await book(t.p1, p);
    const heldBefore = await balance(`HELD:${clinicId}`);
    const co = await kiorex(t.p1, 'POST', `/bookings/${b.id}/deposit-checkout`);
    expect(co.status, JSON.stringify(co.body)).toBe(200);
    const pid = co.body.paymentId ?? co.body.id;
    const pi = await intent(pid);
    expect(pi, 'bound to the marketplace merchant, purpose and booking kept').toMatchObject({ purpose: 'DEPOSIT', product: 'kiorex', clinicId, amountMinor: DEPOSIT * 100 });
    expect([ACCT_A, ACCT_B]).toContain(pi.providerAccountId);
    expect((await attemptsOf(pid)).length, 'one routed attempt').toBe(1);
    await payerPays(pid);
    await waitFor('deposit PAID', async () => (await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.depositStatus === 'PAID', 30_000);
    expect((await balance(`HELD:${clinicId}`)) - heldBefore, "today's marketplace book: the deposit is HELD for the clinic").toBe(DEPOSIT * 100);
    const apt = await kiorlyAppointmentFor(b.id);
    await waitFor('Clinic held deposit', async () => (await q('kiorly', `select 1 from "PatientDeposit" where "appointmentId" = $1 and source = 'KIOREX_PAY'`, [apt.id])).length > 0, 30_000);
    expect(Number((await q('kiorly', `select count(*)::int n from "PatientDeposit" where "appointmentId" = $1`, [apt.id]))[0].n)).toBe(1);
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "OutboxEvent" where type = 'kiorly.deposit_paid' and "aggregateId" = $1`, [pid]))[0].n), 'legacy fulfilment kept, once').toBe(1);
  });

  it('pharmacy order, orchestrated: purpose PHARMACY and the order reference kept; paid at the synthetic provider; handed to the Pharmacy as today', async () => {
    const tag = rnd();
    const d = await pharmacy(owner, 'POST', '/catalogue/drugs', { brandName: `XP-Mkt-${tag}`, activeIngredient: `xp-mkt-${tag}`, strength: '500 mg', dosageForm: 'tablet', packSize: '20', price: '60.00' });
    expect(d.status, JSON.stringify(d.body)).toBe(201);
    expect((await pharmacy(owner, 'POST', '/inventory/receipts', { branchId, invoiceNo: `XPM-${tag}`, lines: [{ drugId: d.body.id, lotNumber: `L-${tag}`, expiryDate: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10), quantity: 5, unitCost: '30.00' }] })).status).toBe(201);
    expect((await kiorex(t.p1, 'PUT', '/pharmacy/cart', { pharmacyId: branchId, items: [{ sku: d.body.id, qty: 1 }] })).status).toBe(200);
    expect((await kiorex(t.p1, 'PUT', '/pharmacy/cart/delivery', { method: 'PICKUP' })).status).toBe(200);
    const o = await kiorex(t.p1, 'POST', '/pharmacy/orders', {});
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    const pid = o.body.payment.paymentId;
    expect(await intent(pid)).toMatchObject({ purpose: 'PHARMACY', product: 'kiorex', clinicId: `ph:${branchId}`, amountMinor: o.body.totalMinor });
    await payerPays(pid);
    await waitFor('order handed to the Pharmacy', async () => (await kiorex(t.p1, 'GET', `/pharmacy/orders/${o.body.id}`)).body.status !== 'PENDING_PAYMENT', 30_000);
    const pharm = await pharmacyStaff('pharmacist');
    await waitFor('pharmacy inbox order', async () => (await pharmacy(pharm, 'GET', '/kiorex-orders')).body.find?.((x: any) => x.externalOrderId === o.body.id), 30_000, 500);
    expect((await refundsOf(pid)).length).toBe(0);
    // no stray order: the patient cancels; the paid order is refunded in full at its own provider account
    const c = await kiorex(t.p1, 'POST', `/pharmacy/orders/${o.body.id}/cancel`);
    expect([200, 201, 409]).toContain(c.status);
  });

  it('late success after expiry: the booking waits for the clinic, the patient starts the deposit, the clinic\'s confirmation window EXPIRES (Clinic sweep -> Kiorex EXPIRED); the provider charges after all; Kiorly Pay refunds in full ONCE at the same account; nothing is fulfilled', async () => {
    // labelled test setting (private database, restored below): this clinic confirms marketplace bookings by hand, so a booking waits as PENDING_CLINIC
    const auto = (await q('kiorly', `select "marketplaceBookingAutoConfirm" a from "Clinic" where id = $1`, [clinicId]))[0].a;
    await q('kiorly', `update "Clinic" set "marketplaceBookingAutoConfirm" = false where id = $1`, [clinicId]);
    try {
      const b = await book(t.p1, p);
      await waitFor('booking PENDING_CLINIC', async () => (await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.status === 'PENDING_CLINIC', 30_000);
      const co = await kiorex(t.p1, 'POST', `/bookings/${b.id}/deposit-checkout`);
      expect(co.status, JSON.stringify(co.body)).toBe(200);
      const pid = co.body.paymentId ?? co.body.id;
      await waitFor('provider session', async () => (await intent(pid)).pspRef, 30_000);
      const account = (await intent(pid)).providerAccountId;
      // time passes (labelled: the clinic's confirmation deadline is moved into the past on this private database); the Clinic's own sweep (every 60 s) expires the
      // appointment and tells Kiorex (MARKETPLACE_BOOKING_CONFIRM_TIMEOUT), which ends the booking and closes the open payment
      const apt = await waitFor('Clinic appointment', async () => kiorlyAppointmentFor(b.id), 30_000);
      await q('kiorly', `update "Appointment" set "marketplaceConfirmationDueAt" = now() - interval '1 minute' where id = $1`, [apt.id]);
      await waitFor('booking EXPIRED through the Clinic confirmation timeout', async () => (await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.status === 'EXPIRED', 150_000, 2000);
      await waitFor('the open payment is closed', async () => (await intent(pid)).status === 'FAILED', 30_000);
      const heldBefore = await balance(`HELD:${clinicId}`);
      const r = await providerWebhook('payment.captured', pid);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      await waitFor('late success refunded', async () => (await refundsOf(pid)).length === 1, 60_000);
      await providerWebhook('payment.captured', pid); // the provider repeats its notice
      await new Promise((res) => setTimeout(res, 2500));
      expect((await refundsOf(pid)).map((x) => x.amountMinor), 'refunded in full, once').toEqual([DEPOSIT * 100]);
      await waitFor('refund settled', async () => (await refundsOf(pid))[0].status === 'SETTLED', 60_000);
      expect((await attemptsOf(pid)).filter((a) => a.operation === 'REFUND').every((a) => a.providerAccountId === account), "at the payment's own provider account").toBe(true);
      expect((await kiorex(t.p1, 'GET', `/bookings/${b.id}`)).body.status, 'nothing is fulfilled').toBe('EXPIRED');
      expect((await balance(`HELD:${clinicId}`)) - heldBefore, 'nothing stays HELD for the clinic').toBe(0);
      // XP-PAY-O1 (fixed by close-platform, 4 Dec): a booking that ended BEFORE the capture gets no kiorly.deposit_paid; one audit row says why; the Clinic records no deposit
      expect(Number((await q('kiorex_platform', `select count(*)::int n from "OutboxEvent" where type = 'kiorly.deposit_paid' and "aggregateId" = $1`, [pid]))[0].n), 'no deposit_paid for a dead booking').toBe(0);
      expect(Number((await q('kiorex_platform', `select count(*)::int n from "AuditLog" where action = 'pay.deposit_paid_not_sent_inactive_booking' and ("resourceId" = $1 or "resourceId" = $2)`, [pid, b.id]))[0].n), 'audited once').toBe(1);
      expect(Number((await q('kiorly', `select count(*)::int n from "PatientDeposit" where "appointmentId" = $1`, [apt.id]))[0].n), 'the Clinic records no deposit').toBe(0);
      for (const row of await ledgerBalanced()) expect(row.d, `ledger balanced in ${row.currency}`).toBe(row.c);
    } finally { await q('kiorly', `update "Clinic" set "marketplaceBookingAutoConfirm" = $2 where id = $1`, [clinicId, auto]); }
  });
});
