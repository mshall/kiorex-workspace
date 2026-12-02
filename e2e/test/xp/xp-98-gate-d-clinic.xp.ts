import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { kiorly, staffLogin, q } from '../../src/clients.js';
import { XP, clinicLedgerInvariants, clinicMoneyInvariants, count } from '../../src/xp.js';

/**
 * Gate D, Kiorly Clinic ledgers (2 Dec 2026), on the xp stack: an idempotent replay of a real desk payment (split payment for a service, two methods) through the API,
 * then the Clinic ledger invariants over everything on the private database (the products' synthetic demo seed plus every suite of the run). The Kiorex Pay ledger has its
 * own suite (kiorex-platform 8619b3c2) and the run-wide xp-99 sweep; Pharmacy and Lab ledgers are their sessions' suites.
 */
describe.skipIf(!XP)('xp-98 Gate D: Clinic ledgers', () => {
  let desk = '', clinicId = '', patientId = '';
  const tag = randomUUID().slice(0, 8);
  beforeAll(async () => {
    // the KX-DEV group is on a launched market (the seeded demo group is not, and the desk refuses payments there); a synthetic CLINIC_ADMIN of that group works the desk
    const mona = (await q('kiorly', `select "tenantId", "passwordHash" from "User" where email = 'kxdev.mona.fahmy@kiorly.dev'`))[0];
    await q('kiorly', `insert into "User"(id, "tenantId", email, "passwordHash", "displayName", role, "updatedAt") select $1,$2,$3,$4,'XP Desk Admin','CLINIC_ADMIN', now() where not exists (select 1 from "User" where id = $1)`, ['xp_gd_desk', mona.tenantId, 'xp.gd.desk@kiorly.dev', mona.passwordHash]);
    desk = await staffLogin('xp.gd.desk@kiorly.dev');
    clinicId = (await q('kiorly', `select id from "Clinic" where "tenantId" = $1 order by "createdAt" limit 1`, [mona.tenantId]))[0].id;
    const pr = await kiorly(desk, 'POST', '/patients', { acquisitionChannel: 'WEBSITE_GOOGLE', firstNameEn: 'Xp', lastNameEn: `Ledger${tag}`, firstNameAr: 'إكس', lastNameAr: `دفتر${tag}`, gender: 'F', dob: '1985-06-06', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` });
    expect(pr.status, JSON.stringify(pr.body)).toBe(201); patientId = pr.body.id;
  });

  it('a desk payment replayed with the same Idempotency-Key (twice in parallel, then again) posts ONE payment and one revenue row per method; the same key with another body is refused', async () => {
    const body = { clinicId, patientId, target: { kind: 'SERVICE', description: `XP Gate D ${tag}` }, allocations: [{ method: 'CASH', amount: 30 }, { method: 'CARD', amount: 20, reference: `xp-${tag}` }] };
    const key = `xp-gd-${tag}`;
    const [a, b] = await Promise.all([1, 2].map(() => kiorly(desk, 'POST', '/billing/split-payments', body, { 'idempotency-key': key })));
    expect([a.status, b.status].filter((s) => s < 300).length, `${a.status} ${JSON.stringify(a.body)} | ${b.status} ${JSON.stringify(b.body)}`).toBeGreaterThanOrEqual(1);
    const c = await kiorly(desk, 'POST', '/billing/split-payments', body, { 'idempotency-key': key });
    expect(c.status, JSON.stringify(c.body)).toBeLessThan(300);
    expect(await count('kiorly', `select 1 from "RevenueEntry" where description like $1`, [`%${tag}%`])).toBe(2);
    expect(await count('kiorly', `select 1 from "BillingPayment" p join "BillingPaymentAllocation" a on a."paymentId" = p.id join "RevenueEntry" r on r.id = a."revenueEntryId" where r.description like $1`, [`%${tag}%`])).toBeLessThanOrEqual(2);
    const other = await kiorly(desk, 'POST', '/billing/split-payments', { ...body, allocations: [{ method: 'CASH', amount: 99 }] }, { 'idempotency-key': key });
    expect(other.status, JSON.stringify(other.body)).toBeGreaterThanOrEqual(400);
    expect(await count('kiorly', `select 1 from "RevenueEntry" where description like $1`, [`%${tag}%`])).toBe(2);
  });

  it('Clinic ledger invariants hold over the whole private database (CL1-CL9 credit wallets, lots, reservations, usage units, allocations, refunds, idempotency; C1-C2 deposits)', async () => {
    const v = [...(await clinicLedgerInvariants()), ...(await clinicMoneyInvariants())];
    expect(v, JSON.stringify(v, null, 1)).toEqual([]);
    const volume = await q('kiorly', `select (select count(*)::int from "CreditLedgerEntry") credit, (select count(*)::int from "BillingPayment") payments, (select count(*)::int from "RevenueEntry") revenue`);
    expect(volume[0].payments + volume[0].credit, `not vacuous: ${JSON.stringify(volume[0])}`).toBeGreaterThan(0);
  });
});
