import { describe, it, expect, beforeAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { kiorly, q, staffLogin, waitFor } from '../../src/clients.js';
import { XP } from '../../src/xp.js';
import { SAAS_ORG, delivered, ensureMerchants, intent, payerPays, productEvents, refundsOf, renewalReadiness } from '../../src/xp-pay.js';

/**
 * Kiorly Pay x Clinic (+ Nurse) (WS5, flag clinic.kiorly_pay_gateway ON with DEV-ONLY gate evidence on this private stack):
 *  - model C, Kiorly SaaS invoice: hosted checkout is an intent of the Kiorly SaaS merchant at the REAL product API; the payment row is PENDING until the signed SUCCEEDED
 *    callback, the invoice is paid once; a refund goes through Kiorly Pay and is settled only by the signed refund callback;
 *  - model C renewal: MIT charge of the billed organisation's Kiorly Pay saved method (needs the dev enrolment and a renewal trigger; BLOCKED until their owners push);
 *  - model A, clinic invoice pay link: an intent of the clinic's own merchant; the signed callback records exactly ONE clinic payment.
 * Fixtures (labelled, private database only): one ISSUED Kiorly SaaS invoice and one clinic invoice, as the Clinic's own joint test creates them (no HTTP route creates either).
 */
describe.skipIf(!XP)('xp-21 Kiorly Pay Clinic: SaaS checkout and refund (model C), renewal (MIT), clinic invoice pay link (model A)', () => {
  let admin = '', finance = '', tenantId = '', clinicId = '', patientId = '';
  const tag = randomUUID().slice(0, 6);
  const saasInvoice = async (what: string) => {
    const id = `xp_kinv_${what}_${tag}`;
    await q('kiorly', `insert into "KiorlyInvoice"(id, "tenantId", number, "periodKey", "periodStart", "periodEnd", status, currency, subtotal, tax, total, "updatedAt") values ($1, $2, $3, $4, now() - interval '30 days', now(), 'ISSUED', 'EGP', 500, 0, 500, now())`, [id, tenantId, `XP-KINV-${what}-${tag}`, `xp-${what}-${tag}`]);
    return id;
  };
  beforeAll(async () => {
    admin = await staffLogin('clinicadmin@kiorly.com'); finance = await staffLogin('finance@kiorly.com');
    const t = (await q('kiorly', `select u."tenantId", c.id "clinicId" from "User" u join "Clinic" c on c."tenantId" = u."tenantId" where u.email = 'finance@kiorly.com' order by c."createdAt" limit 1`))[0];
    tenantId = t.tenantId; clinicId = t.clinicId;
    patientId = (await q('kiorly', `select id from "Patient" where "tenantId" = $1 order by "createdAt" limit 1`, [tenantId]))[0].id;
    await ensureMerchants([{ id: 'm_xp_clinic', tenantRef: tenantId, product: 'kiorly-clinic', operatingModel: 'STANDALONE' }]);
  });

  it('SaaS invoice (model C): hosted checkout is an intent of the Kiorly SaaS merchant; PENDING until the signed SUCCEEDED callback; the invoice is paid once', async () => {
    const inv = await saasInvoice('checkout');
    const r = await kiorly(admin, 'POST', `/billing/invoices/${inv}/pay`, { method: 'paymob' });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(r.body.provider).toBe('kiorly_pay'); expect(r.body.providerRef).toMatch(/^pay_/);
    const pid = r.body.providerRef as string;
    expect(await intent(pid)).toMatchObject({ product: 'kiorly-clinic', clinicId: SAAS_ORG, amountMinor: 50000 });
    const row = async () => (await q('kiorly', `select id, status from "KiorlyPayment" where "providerRef" = $1`, [pid]))[0];
    expect((await row()).status, 'nothing is paid before the callback').toBe('PENDING');
    await payerPays(pid);
    await waitFor('the SUCCEEDED callback applied', async () => (await row()).status === 'SUCCEEDED', 60_000);
    expect(Number((await q('kiorly', `select "amountPaid" from "KiorlyInvoice" where id = $1`, [inv]))[0].amountPaid)).toBe(500);
    await delivered(pid);
    expect(Number((await q('kiorly', `select count(*)::int n from "KiorlyPayment" where "invoiceId" = $1`, [inv]))[0].n), 'one payment row').toBe(1);
    (globalThis as any).__xpClinicSaas = { inv, pid, paymentId: (await row()).id };
  });

  it('SaaS refund: asked of Kiorly Pay (Clinic dev route: no staff route serves SaaS refunds yet), settled only by the signed refund callback; amountPaid back to 0', async () => {
    const { inv, pid, paymentId } = (globalThis as any).__xpClinicSaas;
    const r = await kiorly(undefined, 'POST', '/dev/inbox/psp/refund', { paymentId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    await waitFor('the refund callback applied', async () => (await q('kiorly', `select status from "KiorlyPayment" where id = $1`, [paymentId]))[0].status === 'REFUNDED', 60_000);
    expect(Number((await q('kiorly', `select "amountPaid" from "KiorlyInvoice" where id = $1`, [inv]))[0].amountPaid)).toBe(0);
    expect((await refundsOf(pid)).map((x) => [x.status, x.amountMinor])).toEqual([['SETTLED', 50000]]);
  });

  it('SaaS renewal (model C, MIT): the billed organisation\'s Kiorly Pay saved method is charged for the Kiorly SaaS merchant; PENDING until the callback; charged once', async (ctx) => {
    const ready = await renewalReadiness('clinic');
    if (ready.blocked) { ctx.annotate?.(ready.blocked); expect.soft(ready.blocked, 'BLOCKED_EXTERNAL').toBe(''); return; }
    await ready.enrol(tenantId);
    const inv = await saasInvoice('renewal');
    await q('kiorly', `update "KiorlyInvoice" set "nextAutoChargeAt" = now() - interval '1 minute', "autoChargeAttempts" = 0 where id = $1`, [inv]);
    await ready.trigger({ invoiceId: inv });
    const row = await waitFor('the renewal charge', async () => (await q('kiorly', `select "providerRef", status from "KiorlyPayment" where "invoiceId" = $1 and provider = 'kiorly_pay'`, [inv]))[0], 60_000);
    expect(await intent(row.providerRef)).toMatchObject({ product: 'kiorly-clinic', clinicId: SAAS_ORG });
    await waitFor('the renewal callback', async () => (await q('kiorly', `select status from "KiorlyPayment" where "providerRef" = $1`, [row.providerRef]))[0].status === 'SUCCEEDED', 60_000);
    await ready.trigger({ invoiceId: inv });
    expect(Number((await q('kiorly', `select count(*)::int n from "KiorlyPayment" where "invoiceId" = $1`, [inv]))[0].n), 'paid: nothing more is charged').toBe(1);
  });

  it('clinic invoice pay link (model A): an intent of the clinic\'s own merchant; the signed callback records exactly ONE clinic payment; a repeated delivery adds nothing', async () => {
    const invId = `xp_cinv_${tag}`;
    await q('kiorly', `insert into "Invoice"(id, "tenantId", "clinicId", "patientId", "invoiceNumber", currency, "backgroundColor", "sectionsSnapshot", "patientName", "clinicNameEn", "clinicNameAr", "clinicAddressEn", "clinicAddressAr", "clinicPhone", "clinicEmail", "clinicLicenseNumber", "updatedAt") values ($1,$2,$3,$4,$5,'EGP','#fff','{}'::jsonb,'XP Payer','XP Branch','فرع','a','ع','1','xp@example.test','L', now())`, [invId, tenantId, clinicId, patientId, `XP-CINV-${tag}`]);
    await q('kiorly', `insert into "InvoiceLine"(id, "invoiceId", purpose, "amountPaid") values ($1, $2, 'Consultation (xp)', 250)`, [`xp_cl_${tag}`, invId]);
    const l = await kiorly(finance, 'POST', '/billing/pay/links', { context: 'CLINIC_INVOICE', subjectId: invId, invoiceId: invId, clinicId });
    expect(l.status, JSON.stringify(l.body)).toBe(200);
    expect(l.body.checkoutUrl, 'the public page offers "Pay online" through Kiorly Pay').toBeTruthy();
    const pid = (await q('kiorly', `select "kiorlyPayIntentId" from "ClinicPayLink" where id = $1`, [l.body.id]))[0].kiorlyPayIntentId as string;
    expect(await intent(pid)).toMatchObject({ product: 'kiorly-clinic', clinicId: tenantId });
    expect(Number((await q('kiorly', `select count(*)::int n from "BillingPayment" where "invoiceId" = $1`, [invId]))[0].n)).toBe(0);
    await payerPays(pid);
    await waitFor('one clinic payment', async () => Number((await q('kiorly', `select count(*)::int n from "BillingPayment" where "invoiceId" = $1`, [invId]))[0].n) === 1, 60_000);
    await delivered(pid);
    // the outbox may deliver again (retry); the claim KPAY:<intentId> keeps one payment
    await new Promise((r) => setTimeout(r, 2500));
    expect(Number((await q('kiorly', `select count(*)::int n from "BillingPayment" where "invoiceId" = $1`, [invId]))[0].n)).toBe(1);
    expect((await q('kiorly', `select "usedAt" from "ClinicPayLink" where id = $1`, [l.body.id]))[0].usedAt).toBeTruthy();
    expect(JSON.stringify((await productEvents(pid)).map((e) => e.payload)), 'no patient or clinical text reaches Kiorly Pay').not.toMatch(/XP Payer|Consultation/);
  });
});
