import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { q, waitFor } from '../../src/clients.js';
import { lab, labStaff } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { ACCT_A, ACCT_B, attemptsOf, ensureMerchants, inForce, intent, payerPays, refundsOf, setLifecycle } from '../../src/xp-pay.js';

/**
 * Mandate section 37 C and I, across products: a provider account is DRAINED mid-run by an approved control-plane version (maker-checker over HTTP). New payments of a product
 * go to the other account without any product change or restart; a payment taken BEFORE the drain is still refunded at its ORIGINAL (draining) account, and the product books
 * the refund only from the signed callback. History keeps the original account. The account is made ACTIVE again by a further approved version. SIMULATED.
 */
describe.skipIf(!XP)('xp-27 Kiorly Pay provider drained mid-run: new payments move, the old payment\'s refund is still served at its own account', () => {
  let reception = '';
  let old = { pid: '', linkId: '', inv: '' };
  const invoice = async () => {
    const o = await lab(reception, 'POST', '/orders', { patient: { fullName: 'Drain Flow', dateOfBirth: '1991-01-01', sex: 'M', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` }, testCodes: ['GLU'], identifiersChecked: ['dateOfBirth', 'phone'], consentChannels: ['PRINTED'] });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    const inv = await lab(reception, 'POST', `/orders/${o.body.id}/invoice`); expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    return inv.body.id as string;
  };
  const link = async (inv: string, amount: number) => { const a = await lab(reception, 'POST', `/invoices/${inv}/pay-link`, { amount }); expect(a.status, JSON.stringify(a.body)).toBe(201); return { pid: a.body.link.providerRef as string, linkId: a.body.link.id as string }; };
  const paid = async (id: string) => Number((await lab(reception, 'GET', `/invoices/${id}`)).body.paidTotal);
  beforeAll(async () => {
    reception = await labStaff('reception');
    const org = (await q('kiorly_lab', `select id from "Tenant" where slug = 'demo-lab'`))[0].id;
    await ensureMerchants([{ id: 'm_xp_lab', tenantRef: org, product: 'kiorly-lab', operatingModel: 'STANDALONE' }], { lifecycleA: 'ACTIVE', lifecycleB: 'ACTIVE' });
  });
  afterAll(async () => { await setLifecycle({ lifecycleA: 'ACTIVE', lifecycleB: 'ACTIVE' }).catch(() => undefined); });

  it('before the drain: a Lab payment is taken at account A (priority routing) and paid by callback', async () => {
    const inv = await invoice();
    const l = await link(inv, 40);
    await payerPays(l.pid);
    await waitFor('paid by callback', async () => (await paid(inv)) === 40, 60_000);
    expect((await intent(l.pid)).providerAccountId).toBe(ACCT_A);
    old = { ...l, inv };
  });

  it('account A is DRAINED by a new approved version (two super admins): a new Lab payment goes to account B, with no product change or restart', async () => {
    const v = await setLifecycle({ lifecycleA: 'DRAINING' });
    const f = await inForce();
    expect(f.version).toBe(v);
    expect(f.doc.providerAccounts.find((a: any) => a.id === ACCT_A)?.lifecycle).toBe('DRAINING');
    const inv = await invoice();
    const l = await link(inv, 25);
    await payerPays(l.pid);
    await waitFor('paid by callback', async () => (await paid(inv)) === 25, 60_000);
    expect((await intent(l.pid)).providerAccountId, 'new payments avoid the draining account').toBe(ACCT_B);
  });

  it('the payment taken before the drain is refunded at its ORIGINAL account A (draining still serves refunds); the Lab books it only from the signed callback; history unchanged', async () => {
    const rf = await lab(reception, 'POST', `/pay-links/${old.linkId}/refund`, { amount: 15, reason: 'xp refund while draining' });
    expect(rf.status, JSON.stringify(rf.body)).toBe(201);
    await waitFor('refund booked by callback', async () => (await paid(old.inv)) === 25, 60_000);
    expect((await refundsOf(old.pid)).map((r) => [r.status, r.amountMinor])).toEqual([['SETTLED', 1500]]);
    const at = await attemptsOf(old.pid);
    expect(at.length).toBeGreaterThanOrEqual(1);
    expect(at.every((a) => a.providerAccountId === ACCT_A), `every attempt of the old payment stays with account A: ${JSON.stringify(at)}`).toBe(true);
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "PaymentIntent" where id = $1 and "providerAccountId" = $2`, [old.pid, ACCT_A]))[0].n), 'history keeps the original account').toBe(1);
  });

  it('account A is made ACTIVE again by a further approved version; routing returns to priority order', async () => {
    await setLifecycle({ lifecycleA: 'ACTIVE' });
    const inv = await invoice();
    const l = await link(inv, 10);
    await payerPays(l.pid);
    expect((await intent(l.pid)).providerAccountId).toBe(ACCT_A);
  });
});
