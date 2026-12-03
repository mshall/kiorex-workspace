import { describe, it, expect, afterAll } from 'vitest';
import { opsLogin, q, waitFor } from '../../src/clients.js';
import { releaseDevGate, setFlag } from '../../src/verticals.js';
import { XP, kiorexPayInvariants } from '../../src/xp.js';
import { PAY_FLAGS, ledgerBalanced, payPhase } from '../../src/xp-pay.js';

/**
 * Mandate section 37 H across products, after every Kiorly Pay suite of this run (xp-20..xp-27): Kiorly Pay's ledger balances per currency and per transaction, every payment is
 * captured at most once, refunds never exceed captures and add up, every product event was delivered and accepted, and each product's own books mirror Kiorly Pay exactly
 * (Radiology and Dental PSP accounts = captured - refunded of their intents; the Pharmacy's mirror rows = Kiorly Pay's states). Then the pay phase ends: flags OFF, gate
 * evidence revoked, Kiorex and the products restarted WITHOUT the Kiorly Pay settings (xp-stack.sh `pay off`), so later suites run on their usual configuration.
 */
const mirror = async (db: string, product: string) => {
  const orgs = await q<{ org: string; net: string }>('kiorex_platform', `select "clinicId" org, sum(case when status in ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED') then "amountMinor" - "refundedMinor" else 0 end)::bigint net from "PaymentIntent" where product = $1 group by 1`, [product]);
  const out: string[] = [];
  for (const o of orgs) {
    const r = (await q(db, `select coalesce(sum(case when debit_account like 'PSP:%' then amount_minor else 0 end),0)::bigint d, coalesce(sum(case when credit_account like 'PSP:%' then amount_minor else 0 end),0)::bigint c from ledger_entries where org_id = $1`, [o.org]))[0];
    const net = Number(r.d) - Number(r.c);
    if (net !== Number(o.net)) out.push(`${product} ${o.org}: product PSP ${net} != Kiorly Pay ${o.net}`);
  }
  return { orgs: orgs.length, out };
};
describe.skipIf(!XP)('xp-28 Kiorly Pay ledger across everything: balanced, captured once, refunds bounded, every event delivered, product books mirror Kiorly Pay', () => {
  afterAll(async () => {
    const ops = (await opsLogin()).accessToken;
    for (const f of PAY_FLAGS) { await setFlag(ops, f, 'OFF').catch(() => undefined); await releaseDevGate(ops, f).catch(() => undefined); }
    payPhase(false);
  }, 900_000);

  it('Kiorly Pay ledger: every transaction and every currency balances; Gate D invariants D1-D7 hold over everything this run wrote', async () => {
    for (const row of await ledgerBalanced()) expect(row.d, `debits = credits in ${row.currency}`).toBe(row.c);
    expect(await kiorexPayInvariants()).toEqual([]);
  });

  it('no double charge: each orchestrated payment has at most one successful provider session or charge and at most one capture posting; no payment was failed over after an uncertain outcome', async () => {
    expect(await q('kiorex_platform', `select "paymentId", count(*)::int n from "PaymentAttempt" where state = 'SUCCEEDED' and operation in ('CREATE_SESSION','CHARGE','TOKEN_CHARGE','AUTHORIZE') group by 1 having count(*) > 1`)).toEqual([]);
    expect(await q('kiorex_platform', `select "paymentId", count(*)::int n from "LedgerTx" where kind = 'CAPTURE' and "paymentId" is not null group by 1 having count(*) > 1`)).toEqual([]);
    expect(await q('kiorex_platform', `select p.id from "PaymentIntent" p where exists (select 1 from "PaymentAttempt" a where a."paymentId" = p.id and a.state = 'UNKNOWN') and exists (select 1 from "PaymentAttempt" b where b."paymentId" = p.id and b."providerAccountId" <> p."providerAccountId")`), 'an UNKNOWN attempt is never followed by another account').toEqual([]);
    const n = Number((await q('kiorex_platform', `select count(*)::int n from "PaymentIntent" where product is not null`))[0].n);
    expect(n, 'the Kiorly Pay suites created orchestrated payments in every product').toBeGreaterThanOrEqual(15);
    const products = (await q('kiorex_platform', `select distinct product from "PaymentIntent" where product is not null order by 1`)).map((r: any) => r.product);
    expect(products).toEqual(expect.arrayContaining(['kiorex', 'kiorly-clinic', 'kiorly-dental', 'kiorly-lab', 'kiorly-pharmacy', 'kiorly-radiology']));
  });

  it('every Kiorly Pay product event reached its product and was accepted (signed, over https); none is pending or dead', async () => {
    await waitFor('the product-event outbox drained', async () => Number((await q('kiorex_platform', `select count(*)::int n from "OutboxEvent" where type = 'kiorly_pay.product_event' and status <> 'SENT'`))[0].n) === 0, 90_000, 1000);
    const sent = Number((await q('kiorex_platform', `select count(*)::int n from "OutboxEvent" where type = 'kiorly_pay.product_event' and status = 'SENT'`))[0].n);
    expect(sent).toBeGreaterThan(20);
  });

  it('product books mirror Kiorly Pay: Radiology and Dental PSP accounts equal captured - refunded per organisation; the Pharmacy\'s mirror rows carry Kiorly Pay\'s final states', async () => {
    const rad = await mirror('kiorly_radiology', 'kiorly-radiology');
    const den = await mirror('kiorly_dental', 'kiorly-dental');
    expect(rad.orgs + den.orgs).toBeGreaterThanOrEqual(2);
    expect([...rad.out, ...den.out]).toEqual([]);
    const ph = await q<{ id: string; status: string }>('kiorly_pharmacy', `select id, status from "KiorlyPayIntent"`);
    const kx = new Map((await q<{ id: string; status: string }>('kiorex_platform', `select id, status from "PaymentIntent" where product = 'kiorly-pharmacy'`)).map((r) => [r.id, r.status]));
    const map: Record<string, string[]> = { SUCCEEDED: ['CAPTURED'], PARTIALLY_REFUNDED: ['PARTIALLY_REFUNDED'], REFUNDED: ['REFUNDED'], FAILED: ['FAILED'], CANCELED: ['VOIDED', 'FAILED', 'CREATED'] };
    const off = ph.filter((r) => kx.has(r.id) && map[r.status] && !map[r.status].includes(kx.get(r.id)!)).map((r) => `${r.id}: pharmacy ${r.status} vs Kiorly Pay ${kx.get(r.id)}`);
    expect(off).toEqual([]);
  });
});
