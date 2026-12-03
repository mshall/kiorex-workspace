import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { q, waitFor } from '../../src/clients.js';
import { pharmacy, pharmacyStaff } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { delivered, ensureMerchants, intent, payerPays, productEvents, refundsOf } from '../../src/xp-pay.js';

/**
 * Kiorly Pay x Pharmacy (WS5, model A, channel pos): the till asks the REAL platform product API for a card payment and waits for a final state; the harness, as the payer at
 * the synthetic provider, completes it; the Pharmacy records the sale and is confirmed by Kiorly Pay's signed callback. A return is refunded through Kiorly Pay and settled only
 * by the signed refund callback. A customer-credit pay link is a Kiorly Pay payment link: paid only when the callback arrives, refunded by callback. SIMULATED.
 */
const key = () => `xp-${randomUUID()}`;
describe.skipIf(!XP)('xp-22 Kiorly Pay Pharmacy: till card payment, return refund, pay link (real product API, signed callbacks)', () => {
  let owner = '', cashier = '', org = '', branchId = '', drugId = '';
  beforeAll(async () => {
    owner = await pharmacyStaff('owner'); cashier = await pharmacyStaff('cashier');
    org = (await q('kiorly_pharmacy', `select id from "Tenant" order by "createdAt" limit 1`))[0].id;
    branchId = (await q('kiorly_pharmacy', `select id from "Branch" where "orgId" = $1 order by "createdAt" limit 1`, [org]))[0].id;
    await ensureMerchants([{ id: 'm_xp_pharmacy', tenantRef: org, product: 'kiorly-pharmacy', operatingModel: 'STANDALONE' }]);
    const tag = randomUUID().slice(0, 6);
    const d = await pharmacy(owner, 'POST', '/catalogue/drugs', { brandName: `XP Pay OTC ${tag}`, activeIngredient: `xp-pay-${tag}`, strength: '500 mg', dosageForm: 'tablet', packSize: '20', price: '40.00' });
    expect(d.status, JSON.stringify(d.body)).toBe(201); drugId = d.body.id;
    const rc = await pharmacy(owner, 'POST', '/inventory/receipts', { branchId, invoiceNo: `XP-${tag}`, lines: [{ drugId, lotNumber: `XPL-${tag}`, expiryDate: new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10), quantity: 20, unitCost: '25.00' }] });
    expect(rc.status, JSON.stringify(rc.body)).toBe(201);
    const sh = await pharmacy(cashier, 'POST', '/pos/shifts/open', { openingFloat: '100.00' });
    expect([201, 409], JSON.stringify(sh.body)).toContain(sh.status); // a shift may already be open from an earlier suite
  });

  it('till CARD: the till waits for Kiorly Pay; the payer completes at the provider; the sale is recorded once and confirmed by the signed SUCCEEDED callback', async () => {
    const before = (await q('kiorex_platform', `select coalesce(max("createdAt"), 'epoch')::text m from "PaymentIntent" where product = 'kiorly-pharmacy'`))[0].m;
    const sale = pharmacy(cashier, 'POST', '/pos/sales', { branchId, idempotencyKey: key(), lines: [{ drugId, quantity: 1 }], payments: [{ method: 'CARD', amount: '40.00' }] });
    // the payer at the provider: the till's intent appears at Kiorly Pay, the synthetic provider confirms the capture while the till waits
    const pid = await waitFor('the till payment at Kiorly Pay', async () => (await q('kiorex_platform', `select id from "PaymentIntent" where product = 'kiorly-pharmacy' and "createdAt" > $1::timestamp and "productRef" like 'pharmacy_sale:%' order by "createdAt" desc limit 1`, [before]))[0]?.id, 8_000, 200);
    await payerPays(pid);
    const s = await sale;
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    const card = s.body.sale.payments.find((p: any) => p.method === 'CARD');
    expect(card.reference).toBe(pid);
    expect((await intent(pid))).toMatchObject({ status: 'CAPTURED', product: 'kiorly-pharmacy', amountMinor: 4000 });
    await delivered(pid);
    const ev = await waitFor('the signed callback applied at the Pharmacy', async () => (await q('kiorly_pharmacy', `select status, sequence from "KiorlyPayEvent" where "intentId" = $1 and status = 'SUCCEEDED'`, [pid]))[0], 30_000);
    expect(ev.status).toBe('SUCCEEDED');
    expect(JSON.stringify((await productEvents(pid)).map((e) => e.payload)), 'nothing about the customer or the medicine reaches Kiorly Pay').not.toMatch(/XP Pay OTC|xp-pay-|\+20\d{9}/);
    (globalThis as any).__xpTill = { saleId: s.body.sale.id, pid };
  });

  it('a return is refunded through Kiorly Pay: REQUESTED at the Pharmacy until the signed refund callback settles it', async () => {
    const { saleId, pid } = (globalThis as any).__xpTill;
    const sale = (await pharmacy(owner, 'GET', `/pos/sales/${saleId}`)).body;
    const ret = await pharmacy(owner, 'POST', `/pos/sales/${saleId}/returns`, { lines: [{ saleLineId: sale.lines[0].id, quantity: 1 }], reason: 'xp return', refundMethod: 'CARD', idempotencyKey: key() });
    expect(ret.status, JSON.stringify(ret.body)).toBe(201);
    const local = await waitFor('the Pharmacy refund row', async () => (await q('kiorly_pharmacy', `select id, status from "KiorlyPayRefund" where "intentId" = $1`, [pid]))[0], 15_000);
    const settled = await waitFor('refund settled by the signed callback', async () => { const r = (await q('kiorly_pharmacy', `select status from "KiorlyPayRefund" where id = $1`, [local.id]))[0]; return r.status !== 'REQUESTED' ? r : undefined; }, 60_000, 750);
    expect(settled.status).toBe('SUCCEEDED');
    expect((await refundsOf(pid)).map((r) => [r.status, r.amountMinor])).toEqual([['SETTLED', 4000]]);
    expect((await intent(pid)).status).toBe('REFUNDED');
  });

  it('customer-credit pay link: a Kiorly Pay payment link; creating it pays nothing; paid only by the signed callback; a partial refund is booked by its callback', async () => {
    const p = (await q('kiorly_pharmacy', `insert into "PatientRef"(id, "orgId", "displayName", phone, "createdAt", "updatedAt") values (gen_random_uuid(), $1, 'XP Credit Customer', '+201000007771', now(), now()) returning id`, [org]))[0];
    const acc = (await q('kiorly_pharmacy', `insert into "CustomerAccount"(id, "orgId", "patientId", "creditLimit", balance, "createdAt") values (gen_random_uuid(), $1, $2, 1000, 100, now()) returning id`, [org, p.id]))[0];
    const bal = async () => Number((await q('kiorly_pharmacy', `select balance from "CustomerAccount" where id = $1`, [acc.id]))[0].balance);
    const a = await pharmacy(owner, 'POST', `/pos/customers/${acc.id}/pay-link`, { amount: '70.00' });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.link.route).toBe('KIORLY_PAY');
    expect(await bal(), 'creating the link pays nothing').toBe(100);
    const token = new URL(a.body.link.payUrl).pathname.split('/').pop()!;
    const co = await fetch(`${process.env.E2E_KIOREX_URL ?? 'http://localhost:4953'}/api/v1/pay/l/${token}/checkout`, { method: 'POST' });
    const cb: any = await co.json();
    expect(co.ok, JSON.stringify(cb)).toBe(true);
    const pid = cb.paymentId ?? cb.id;
    expect(await bal(), 'opening the checkout pays nothing').toBe(100);
    await payerPays(pid);
    await waitFor('balance paid by the signed callback', async () => (await bal()) === 30, 60_000);
    const rf = await pharmacy(owner, 'POST', `/pos/pay-links/${a.body.link.id}/refund`, { amount: '20.00', reason: 'xp partial refund' });
    expect([rf.status, rf.body.pending], JSON.stringify(rf.body)).toEqual([201, true]);
    await waitFor('refund booked by the signed callback', async () => (await bal()) === 50, 60_000);
    expect((await intent(pid))).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedMinor: 2000 });
  });
});
