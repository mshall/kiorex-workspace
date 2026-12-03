import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { kiorex, opsLogin, q, waitFor } from '../../src/clients.js';
import { pharmacy, pharmacyStaff } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { ACCT_A, ACCT_B, attemptsOf, ensureMerchants, intent, payerOpensLink, providerWebhook } from '../../src/xp-pay.js';

/**
 * Mandate section 37 F across products: the provider times out while a Pharmacy customer pays a Kiorly Pay payment link. The outcome is UNKNOWN: Kiorly Pay never fails it over to the other
 * account and never sends it again under another key; the payer retrying sends nothing to any provider; ops asks the ORIGINAL provider (resolve-unknown), which first still
 * cannot tell, then reports the session it did create (PROCESSING, pending, until the provider's webhook); the payer completes it; the Pharmacy books the payment exactly once. The synthetic provider is driven through the platform's
 * DEV-ONLY synthetic control routes (404 in production; asked of pay-core 4 Dec). Without them this suite reports BLOCKED_EXTERNAL and is never faked. SIMULATED.
 */
const SCRIPT = process.env.XP_SYNTH_SCRIPT_PATH ?? '/dev/payments/synthetic/script';
const STATE = process.env.XP_SYNTH_STATE_PATH ?? '/dev/payments/synthetic/state';
const CALLS = process.env.XP_SYNTH_CALLS_PATH ?? '/dev/payments/synthetic/calls';
describe.skipIf(!XP)('xp-26 Kiorly Pay provider outage: unknown outcome, never failed over, resolved by the original provider, no double charge', () => {
  let owner = '', org = '', acc = '', blocked = '';
  const bal = async () => Number((await q('kiorly_pharmacy', `select balance from "CustomerAccount" where id = $1`, [acc]))[0].balance);
  const calls = async (paymentId: string) => { const all: { account: string; op: string; paymentId?: string }[] = []; for (const acct of [ACCT_A, ACCT_B]) { const r = await kiorex(undefined, 'GET', `${CALLS}?providerAccountId=${acct}`); all.push(...((r.body?.calls ?? []) as typeof all)); } return all.filter((c) => c.paymentId === paymentId); };
  beforeAll(async () => {
    owner = await pharmacyStaff('owner');
    org = (await q('kiorly_pharmacy', `select id from "Tenant" order by "createdAt" limit 1`))[0].id;
    await ensureMerchants([{ id: 'm_xp_pharmacy', tenantRef: org, product: 'kiorly-pharmacy', operatingModel: 'STANDALONE' }], { lifecycleA: 'ACTIVE', lifecycleB: 'ACTIVE' });
    const p = (await q('kiorly_pharmacy', `insert into "PatientRef"(id, "orgId", "displayName", phone, "createdAt", "updatedAt") values (gen_random_uuid(), $1, 'XP Outage Customer', '+201000007772', now(), now()) returning id`, [org]))[0];
    acc = (await q('kiorly_pharmacy', `insert into "CustomerAccount"(id, "orgId", "patientId", "creditLimit", balance, "createdAt") values (gen_random_uuid(), $1, $2, 1000, 100, now()) returning id`, [org, p.id]))[0].id;
    const probe = await kiorex(undefined, 'POST', SCRIPT, { providerAccountId: ACCT_A, outcomes: [] });
    if (probe.status === 404) blocked = `BLOCKED_EXTERNAL: the platform's DEV-ONLY synthetic provider control (${SCRIPT}, ${STATE}, ${CALLS}) is not served (pay-core)`;
  });
  afterAll(async () => { if (!blocked) await kiorex(undefined, 'POST', SCRIPT, { providerAccountId: ACCT_A, outcomes: [] }).catch(() => undefined); });

  it('the provider times out on the payer\'s checkout: UNKNOWN, one attempt at account A, never failed over to account B; the payer retrying sends nothing anywhere; the Pharmacy books nothing', async (ctx) => {
    if (blocked) { ctx.annotate?.(blocked); expect.soft(blocked, 'BLOCKED_EXTERNAL').toBe(''); return; }
    const a = await pharmacy(owner, 'POST', `/pos/customers/${acc}/pay-link`, { amount: '33.00' });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect((await kiorex(undefined, 'POST', SCRIPT, { providerAccountId: ACCT_A, outcomes: ['timeout'] })).status).toBeLessThan(300);
    const pid = await payerOpensLink(a.body.link.payUrl).catch(async () => (await q('kiorex_platform', `select id from "PaymentIntent" where product = 'kiorly-pharmacy' and "productRef" = $1 order by "createdAt" desc limit 1`, [`pharmacy_paylink:${a.body.link.id}`]))[0]?.id as string); // the checkout answers pending or an error: either way the outcome is not known
    expect(pid, 'the link\'s own payment').toBeTruthy();
    await waitFor('UNKNOWN', async () => (await intent(pid)).status === 'UNKNOWN', 30_000);
    const at = await attemptsOf(pid);
    expect(at.map((x) => [x.providerAccountId, x.state, x.failureClass])).toEqual([[ACCT_A, 'UNKNOWN', 'UNKNOWN']]);
    await payerOpensLink(a.body.link.payUrl).catch(() => undefined); // the payer tries again
    expect((await attemptsOf(pid)).length, 'a retry sends nothing to any provider').toBe(1);
    expect((await calls(pid)).filter((c) => c.op === 'checkout').map((c) => c.account)).toEqual([ACCT_A]);
    expect(await bal(), 'the Pharmacy books nothing').toBe(100);
    (globalThis as any).__xpOutage = { pid };
  });

  it('ops asks the ORIGINAL provider: first it still cannot tell (stays UNKNOWN); then it reports the session it created; the payer completes; the Pharmacy books 33 ONCE; one capture, no charge at account B', async (ctx) => {
    if (blocked) { ctx.annotate?.(blocked); expect.soft(blocked, 'BLOCKED_EXTERNAL').toBe(''); return; }
    const { pid } = (globalThis as any).__xpOutage;
    const ops = (await opsLogin()).accessToken;
    const r1 = await kiorex(ops, 'POST', '/admin/payments/control-plane/resolve-unknown');
    expect(r1.status, JSON.stringify(r1.body)).toBe(200);
    expect((await intent(pid)).status, 'the provider cannot tell yet').toBe('UNKNOWN');
    expect((await kiorex(undefined, 'POST', STATE, { paymentId: pid, state: 'PENDING', pspRef: `syn_${ACCT_A}_${pid}` })).status).toBeLessThan(300);
    const r2 = await kiorex(ops, 'POST', '/admin/payments/control-plane/resolve-unknown');
    expect(r2.status, JSON.stringify(r2.body)).toBe(200);
    await waitFor('resolved through account A', async () => { const p = await intent(pid); return p.status !== 'UNKNOWN' && p.pspRef ? p : undefined; }, 30_000);
    expect((await calls(pid)).filter((c) => c.op === 'status').every((c) => c.account === ACCT_A), 'only the original provider is asked').toBe(true);
    expect((await providerWebhook('payment.captured', pid)).status).toBe(200);
    expect((await providerWebhook('payment.captured', pid)).status).toBe(200); // a duplicate notice
    await waitFor('paid once by callback', async () => (await bal()) === 67, 60_000);
    await new Promise((res) => setTimeout(res, 2500));
    expect(await bal(), 'booked once').toBe(67);
    expect(Number((await q('kiorex_platform', `select count(*)::int n from "LedgerTx" where kind = 'CAPTURE' and "paymentId" = $1`, [pid]))[0].n), 'one capture').toBe(1);
    expect((await calls(pid)).filter((c) => c.account === ACCT_B), 'nothing ever reached account B').toEqual([]);
  });
});
