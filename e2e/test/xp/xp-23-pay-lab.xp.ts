import { describe, it, expect, beforeAll } from 'vitest';
import { q, waitFor } from '../../src/clients.js';
import { lab, labStaff } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { delivered, ensureMerchants, intent, payerPays, productEvents, providerWebhook, refundsOf, renewalReadiness } from '../../src/xp-pay.js';

/**
 * Kiorly Pay x Lab (WS5): model A pay links are payments of the lab's OWN merchant at the REAL platform product API, booked into the Lab's invoice only by the signed
 * PaymentIntentStatusChanged callback; a partial refund only by its signed PaymentRefundStatusChanged; a payment the provider fails closes the link and books nothing.
 * Model C (Kiorly SaaS renewal, MIT charge of the lab's saved method for the Kiorly SaaS merchant) never touches the lab's own payments or ledger. SIMULATED.
 */
describe.skipIf(!XP)('xp-23 Kiorly Pay Lab: pay link paid and refunded by callback, failed payment books nothing, SaaS renewal (MIT)', () => {
  let reception = '', owner = '', org = '';
  const invoice = async () => {
    const o = await lab(reception, 'POST', '/orders', { patient: { fullName: 'Pay Flow', dateOfBirth: '1990-05-10', sex: 'F', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` }, testCodes: ['CBC', 'GLU'], identifiersChecked: ['dateOfBirth', 'phone'], consentChannels: ['PRINTED'] });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    const inv = await lab(reception, 'POST', `/orders/${o.body.id}/invoice`);
    expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    return inv.body as { id: string };
  };
  const paid = async (id: string) => Number((await lab(reception, 'GET', `/invoices/${id}`)).body.paidTotal);
  beforeAll(async () => {
    reception = await labStaff('reception'); owner = await labStaff('owner');
    org = (await q('kiorly_lab', `select id from "Tenant" where slug = 'demo-lab'`))[0].id;
    await ensureMerchants([{ id: 'm_xp_lab', tenantRef: org, product: 'kiorly-lab', operatingModel: 'STANDALONE' }]);
  });

  it('pay link: an intent of the lab\'s own merchant; nothing is booked until the signed callback; paid 70 by callback; a partial refund of 20 booked only by its callback', async () => {
    const inv = await invoice();
    const a = await lab(reception, 'POST', `/invoices/${inv.id}/pay-link`, { amount: 70 });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.link.route).toBe('KIORLY_PAY'); expect(a.body.link.providerRef).toMatch(/^pay_/);
    const pid = a.body.link.providerRef as string;
    expect(await intent(pid)).toMatchObject({ product: 'kiorly-lab', clinicId: org, amountMinor: 7000 });
    expect(await paid(inv.id), 'a link pays nothing by itself').toBe(0);
    await payerPays(pid);
    await waitFor('paid by the signed callback', async () => (await paid(inv.id)) === 70, 60_000);
    const rf = await lab(reception, 'POST', `/pay-links/${a.body.link.id}/refund`, { amount: 20, reason: 'xp partial refund' });
    expect(rf.status, JSON.stringify(rf.body)).toBe(201); expect(rf.body.pending).toBe(true);
    expect(await paid(inv.id), 'a requested refund books nothing yet').toBe(70);
    await waitFor('refund booked by the signed callback', async () => (await paid(inv.id)) === 50, 60_000);
    expect((await refundsOf(pid)).map((r) => [r.status, r.amountMinor])).toEqual([['SETTLED', 2000]]);
    await delivered(pid, 3);
    expect(JSON.stringify((await productEvents(pid)).map((e) => e.payload)), 'no patient or test data reaches Kiorly Pay').not.toMatch(/Pay Flow|CBC|GLU|\+2010\d{8}/);
  });

  it('the provider fails the payment: Kiorly Pay tells the Lab by signed callback, the link is FAILED, nothing is booked', async () => {
    const inv = await invoice();
    const a = await lab(reception, 'POST', `/invoices/${inv.id}/pay-link`, { amount: 10 });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    const pid = a.body.link.providerRef as string;
    await waitFor('provider session', async () => (await intent(pid)).pspRef, 30_000);
    expect((await providerWebhook('payment.failed', pid)).status).toBe(200);
    await waitFor('link failed by callback', async () => (await q('kiorly_lab', `select status from "PayLink" where id = $1`, [a.body.link.id]))[0].status === 'FAILED', 60_000);
    expect(await paid(inv.id)).toBe(0);
  });

  it('SaaS renewal (model C): the lab\'s saved method is charged MIT for the Kiorly SaaS merchant, the subscription invoice is paid by the callback, the lab\'s own books are untouched', async (ctx) => {
    const ready = await renewalReadiness('lab');
    if (ready.blocked) { ctx.annotate?.(ready.blocked); expect.soft(ready.blocked, 'BLOCKED_EXTERNAL').toBe(''); return; }
    const token = await ready.enrol(org);
    expect((await lab(owner, 'PUT', '/subscription/payment-method', { tokenRef: token, brand: 'Visa', last4: '4242', expMonth: 12, expYear: 2030 })).status).toBe(200);
    if (!(Number((await q('kiorly_lab', `select count(*)::int n from "PlanPrice" where edition = 'PRO' and "marketCode" = 'EG' and interval = 'MONTHLY'`))[0].n))) await q('kiorly_lab', `insert into "PlanPrice"(id, edition, "marketCode", interval, currency, amount) values (gen_random_uuid(), 'PRO', 'EG', 'MONTHLY', 'EGP', 100.00)`);
    await q('kiorly_lab', `update "OrgSubscription" set "currentPeriodEnd" = now() - interval '1 day', "currentPeriodStart" = now() - interval '31 days' where "orgId" = $1`, [org]);
    const books = async () => [Number((await q('kiorly_lab', `select count(*)::int n from "Payment" where "orgId" = $1`, [org]))[0].n), Number((await q('kiorly_lab', `select count(*)::int n from "LedgerEntry" where "orgId" = $1`, [org]))[0].n)];
    const before = await books();
    await ready.trigger({ token: owner });
    const inv = await waitFor('renewal paid by the signed callback', async () => (await q('kiorly_lab', `select status, "providerRef" from "SubscriptionInvoice" where "orgId" = $1 order by "periodStart" desc limit 1`, [org]))[0]?.status === 'PAID' ? (await q('kiorly_lab', `select "providerRef" from "SubscriptionInvoice" where "orgId" = $1 order by "periodStart" desc limit 1`, [org]))[0] : undefined, 90_000, 1000);
    expect(inv.providerRef).toMatch(/^pay_/);
    expect(await intent(inv.providerRef)).toMatchObject({ product: 'kiorly-lab', clinicId: 'xp_kiorly_saas', status: 'CAPTURED' });
    expect(await books(), 'model C never touches the lab\'s own payments or ledger').toEqual(before);
  });
});
