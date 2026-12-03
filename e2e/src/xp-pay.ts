import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { kiorex, waitFor, type Res } from './clients.js';
import { KIOREX_API } from './env.js';
import { q } from './db.js';
import { secondSuperAdmin } from './growth.js';

/**
 * Kiorly Pay cross-product suites (xp-20..xp-29): the REAL platform product payment API (kiorex-platform, KX_PAY_ORCHESTRATION and KX_PAY_MARKETPLACE_ORCHESTRATED on this
 * private stack only), the SIMULATED synthetic provider (the harness plays the provider and signs its webhooks with this stack's synthetic secret), and the platform's signed
 * product callbacks delivered to each product through the https loopback forwarder. No real provider, account, merchant or credential exists anywhere in this stack.
 */
export const SYNTH_SECRET = 'xp_synthetic_psp_secret_0123456789abcdef'; // xp-stack.sh PAY_KX (synthetic, private stack only)
export const PAYFWD = process.env.E2E_PAYFWD_URL ?? 'https://localhost:4958';
export const DENTAL = process.env.E2E_DENTAL_URL ?? 'http://localhost:4957';
export const CB_REF = 'env:KX_XP_PAY_CB_SECRET';
export const SAAS_ORG = 'xp_kiorly_saas';
/** The product flags of the Kiorly Pay phase (launch-locked; ON only on this private stack, with DEV-ONLY gate evidence, between xp-20 and xp-28). */
export const PAY_FLAGS = ['clinic.kiorly_pay_gateway', 'clinic.pay_collections', 'pharmacy.kiorly_pay', 'lab.kiorly_pay'];
export const ACCT_A = 'acct_xp_synth_a';
export const ACCT_B = 'acct_xp_synth_b';

const STACK = fileURLToPath(new URL('../scripts/xp-stack.sh', import.meta.url));
/** Restart Kiorex and the products with (on) or without (off) the Kiorly Pay settings of this private stack. */
export function payPhase(on: boolean) { if (process.env.XP_PAY_KEEP === '1') return; /* local iteration only: the stack is already in the wanted phase */ execFileSync('bash', [STACK, 'pay', on ? 'on' : 'off'], { stdio: 'inherit', timeout: 900_000 }); }
export const payPhaseOn = () => { try { return !!execFileSync('bash', ['-c', `test -f "$(dirname ${JSON.stringify(STACK)})/../../.e2e/xp-pay-phase" && echo on || true`]).toString().trim(); } catch { return false; } };

// ───────────── control plane (maker-checker over HTTP, two super admins with fresh MFA step-up) ─────────────
export const ALL_LAYERS = { implemented: true, documented: true, countryAvailable: true, merchantEnabled: true, contractApproved: true, sandboxVerified: true, productionApproved: false, operational: true };
const caps = (methods: string[]) => [
  { capability: 'HOSTED_CHECKOUT', methods, layers: ALL_LAYERS },
  { capability: 'TOKEN_CHARGE', methods: ['card'], layers: ALL_LAYERS },
];
const account = (id: string, providerId: string, priority: number, lifecycle = 'ACTIVE') => ({
  id, providerId, legalEntityId: 'le_xp_eg', environment: 'SIMULATED', lifecycle, countries: ['EG'], currencies: ['EGP'], operatingModels: ['MARKETPLACE', 'STANDALONE', 'SAAS'], ownership: 'PLATFORM',
  secretRefs: { apiKey: `secret:/kiorex/xp/${id.replace(/_/g, '-')}-api-key` }, capabilities: caps(['card', 'wallet', 'cash_reference', 'bank_transfer', 'qr']), priority,
});
export interface XpMerchant { id: string; tenantRef: string; product: string; operatingModel: 'STANDALONE' | 'MARKETPLACE' | 'SAAS' }
const CB = (product: string, svc: string, path: string) => ({ product, url: `${PAYFWD}/${svc}${path}`, secretRef: CB_REF });
export function baseDoc(merchants: XpMerchant[], o: { lifecycleA?: string; lifecycleB?: string } = {}) {
  return {
    schemaVersion: 1,
    legalEntities: [{ id: 'le_xp_eg', name: 'Synthetic Egypt entity (xp private stack)', country: 'EG' }],
    providers: [{ id: 'xpsynth', adapter: 'synthetic', adapterVersion: '1.0.0', displayName: 'Synthetic A' }, { id: 'xpsynthb', adapter: 'synthetic', adapterVersion: '1.0.0', displayName: 'Synthetic B' }],
    providerAccounts: [account(ACCT_A, 'xpsynth', 1, o.lifecycleA), account(ACCT_B, 'xpsynthb', 2, o.lifecycleB)],
    merchants: merchants.map((m) => ({ ...m, country: 'EG', status: 'ACTIVE', kybStatus: 'PROVIDER_MANAGED_PENDING', accounts: [{ providerAccountId: ACCT_A, status: 'ACTIVE' }, { providerAccountId: ACCT_B, status: 'ACTIVE' }] })),
    countryProfiles: [{ country: 'EG', currencies: ['EGP'], defaultCurrency: 'EGP', settlementCurrencies: ['EGP'], methods: ['card', 'wallet', 'cash_reference', 'bank_transfer', 'qr'], timeZone: 'Africa/Cairo', legalEntityIds: ['le_xp_eg'], refundWindowDays: 180 }],
    routing: { label: 'xp-eg', defaultStrategy: 'PRIORITY', rules: [{ id: 'xp_all', match: {}, order: [ACCT_A, ACCT_B] }] },
    overrides: [], restrictions: [],
    productCallbacks: [
      CB('kiorly-clinic', 'clinic', '/api/v1/webhooks/payments/kiorly-pay/events'),
      CB('kiorly-pharmacy', 'pharmacy', '/api/v1/integration/v1/kiorly-pay/events'),
      CB('kiorly-lab', 'lab', '/api/v1/integration/v1/kiorly-pay/events'),
      CB('kiorly-radiology', 'radiology', '/v1/pay/callbacks'),
      CB('kiorly-dental', 'dental', '/v1/pay/callbacks'),
    ],
  };
}

/** A FRESH super-admin login (step-up needs auth_time within 5 minutes; Passport accepts each TOTP time step once, so a refused login waits for the next step). */
async function freshMaker(): Promise<string> {
  const { loginWithPhone } = await import('./passport.js');
  const { resetOtpLimits } = await import('./db.js');
  for (let i = 0; i < 3; i++) {
    try { await resetOtpLimits(); return (await loginWithPhone('+201000000099', { clientId: 'kiorex-ops' })).accessToken; } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 31_000)); }
  }
  throw new Error('unreachable');
}
/** Maker (the dev super admin, fresh MFA login) proposes, a SECOND super admin (fresh MFA login) approves. Returns the version in force. */
export async function activate(doc: unknown, reason: string): Promise<number> {
  const maker = await freshMaker();
  const p = await kiorex(maker, 'POST', '/admin/payments/control-plane/proposals', { doc, reason });
  if (p.status !== 201) throw new Error(`control-plane proposal refused ${p.status} ${JSON.stringify(p.body)}`);
  const checker = await secondSuperAdmin();
  const a = await kiorex(checker.token, 'POST', `/admin/payments/control-plane/proposals/${p.body.id}/approve`);
  if (a.status !== 200) throw new Error(`control-plane approval refused ${a.status} ${JSON.stringify(a.body)}`);
  return (await inForce()).version;
}
export async function inForce(): Promise<{ version: number; doc: ReturnType<typeof baseDoc> & Record<string, any> }> {
  const { opsLogin } = await import('./clients.js');
  const r = await kiorex((await opsLogin()).accessToken, 'GET', '/admin/payments/control-plane');
  if (r.status !== 200) throw new Error(`control plane ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
/** Add merchants to the configuration in force (one new approved version); merchants already there are kept. */
export async function ensureMerchants(add: XpMerchant[], o: { lifecycleA?: string; lifecycleB?: string } = {}): Promise<number> {
  const cur = await inForce().catch(() => null);
  const have: XpMerchant[] = ((cur?.doc?.merchants ?? []) as any[]).filter((m) => String(m.id).startsWith('m_xp_')).map((m) => ({ id: m.id, tenantRef: m.tenantRef, product: m.product, operatingModel: m.operatingModel }));
  const merged = [...have.filter((h) => !add.some((a) => a.id === h.id)), ...add];
  const accts = ((cur?.doc?.providerAccounts ?? []) as any[]);
  const lc = (id: string) => accts.find((a) => a.id === id)?.lifecycle;
  return activate(baseDoc(merged, { lifecycleA: o.lifecycleA ?? lc(ACCT_A), lifecycleB: o.lifecycleB ?? lc(ACCT_B) }), `xp private stack: Kiorly Pay merchants ${add.map((m) => m.id).join(', ')}`);
}
export async function setLifecycle(o: { lifecycleA?: string; lifecycleB?: string }) { return ensureMerchants([], o); }

// ───────────── the synthetic provider, played by the harness ─────────────
export interface Intent { id: string; status: string; amountMinor: number; refundedMinor: number; currency: string; pspRef: string | null; psp: string; product: string | null; productRef: string | null; providerAccountId: string | null; clinicId: string; purpose: string | null }
export const intent = async (id: string): Promise<Intent> => (await q('kiorex_platform', `select id, status, "amountMinor", "refundedMinor", currency, "pspRef", psp, product, "productRef", "providerAccountId", "clinicId", purpose from "PaymentIntent" where id = $1`, [id]))[0];
/** The provider tells Kiorly Pay what happened, with its own signature (exactly the path a real provider webhook takes). */
export async function providerWebhook(type: 'payment.captured' | 'payment.failed' | 'refund.settled', paymentId: string, o: { amountMinor?: number; eventId?: string; pspRef?: string } = {}): Promise<Res> {
  const p = await intent(paymentId);
  if (!p) throw new Error(`no payment ${paymentId}`);
  const ev = JSON.stringify({ eventId: o.eventId ?? `${type}_${paymentId}_${randomUUID().slice(0, 8)}`, type, pspRef: o.pspRef ?? p.pspRef, paymentId, amountMinor: o.amountMinor ?? p.amountMinor, currency: p.currency, occurredAt: new Date().toISOString() });
  const res = await fetch(`${KIOREX_API}/pay/webhooks/${p.psp}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-synthetic-signature': createHmac('sha256', SYNTH_SECRET).update(ev).digest('hex') }, body: ev });
  const text = await res.text(); let body: any; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, headers: res.headers };
}
/** The payer pays at the provider: the provider confirms the capture (signed webhook). Waits until Kiorly Pay recorded it. */
export async function payerPays(paymentId: string) {
  await waitFor(`provider session for ${paymentId}`, async () => (await intent(paymentId))?.pspRef ?? undefined, 30_000);
  const r = await providerWebhook('payment.captured', paymentId);
  if (r.status !== 200) throw new Error(`synthetic capture webhook ${r.status} ${JSON.stringify(r.body)}`);
  return waitFor(`capture of ${paymentId}`, async () => { const p = await intent(paymentId); return ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status) ? p : undefined; }, 30_000);
}
/** Kiorly Pay product events for one payment (outbox rows): what was sent to the product and whether it was delivered. */
export const productEvents = async (paymentId: string) => q<{ status: string; attempts: number; payload: any }>('kiorex_platform', `select status, attempts, payload from "OutboxEvent" where type = 'kiorly_pay.product_event' and (payload::text like $1) order by "createdAt"`, [`%${paymentId}%`]);
export async function delivered(paymentId: string, n = 1) {
  return waitFor(`${n} delivered product event(s) for ${paymentId}`, async () => { const ev = await productEvents(paymentId); return ev.filter((e) => e.status === 'SENT').length >= n ? ev : undefined; }, 60_000, 750);
}
/** Ledger: per currency, the sum of debits equals the sum of credits (every Kiorly Pay posting is double entry). */
export async function ledgerBalanced() {
  return q<{ currency: string; d: string; c: string }>('kiorex_platform', `select currency, sum("debitMinor")::bigint d, sum("creditMinor")::bigint c from "LedgerEntry" group by currency`);
}
export const refundsOf = (paymentId: string) => q<{ id: string; status: string; amountMinor: number }>('kiorex_platform', `select id, status, "amountMinor" from "Refund" where "paymentId" = $1 order by "createdAt"`, [paymentId]);
export const attemptsOf = (paymentId: string) => q<{ seq: number; operation: string; state: string; providerAccountId: string; failureClass: string | null }>('kiorex_platform', `select seq, operation, state, "providerAccountId", "failureClass" from "PaymentAttempt" where "paymentId" = $1 order by seq`, [paymentId]);
/** The latest payment Kiorly Pay created for a product subject (subject type:id as the product sent it). */
export const paymentForSubject = async (product: string, subjectLike: string) => (await q<{ id: string }>('kiorex_platform', `select id from "PaymentIntent" where product = $1 and "productRef" like $2 order by "createdAt" desc limit 1`, [product, subjectLike]))[0]?.id;

// ───────────── SaaS renewals (model C): what the harness needs from outside the processes ─────────────
/**
 * A renewal charges a saved method that the billed organisation enrolled WITH the Kiorly SaaS merchant (MIT consent recorded at Kiorly Pay), and is started by the product's
 * own renewal pass. Across processes the harness needs (1) a DEV-ONLY enrolment of a synthetic saved method at Kiorly Pay (kiorex-platform e1f00ff2) and (2) a DEV-ONLY
 * trigger of the product's renewal pass (Lab 8ccbffb, Clinic ce21e4ca). Without them the renewal case is reported BLOCKED, never faked.
 */
export async function renewalReadiness(product: 'lab' | 'clinic'): Promise<{ blocked?: string; enrol: (orgRef: string) => Promise<string>; trigger: (o: { token?: string; invoiceId?: string }) => Promise<void> }> {
  const enrolPath = process.env.XP_PAY_ENROL_PATH ?? '/dev/payments/saved-methods';
  const probe = await kiorex(undefined, 'POST', enrolPath, {});
  const missing: string[] = [];
  if (probe.status === 404 && /Cannot POST|NOT_FOUND/.test(JSON.stringify(probe.body))) missing.push(`Kiorly Pay dev saved-method enrolment (${enrolPath}) is not served (pay-core)`);
  const { LAB_API, KIORLY_API } = await import('./env.js');
  const base = product === 'lab' ? LAB_API : KIORLY_API;
  const trig = product === 'lab' ? (process.env.XP_LAB_RENEWAL_TRIGGER ?? '/dev/subscription/run-daily') : (process.env.XP_CLINIC_RENEWAL_TRIGGER ?? '/dev/inbox/billing/auto-charge');
  if (trig) { const r = await fetch(`${base}${trig}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}) }); if (r.status === 404) missing.push(`${product === 'lab' ? 'Lab' : 'Clinic'} renewal pass trigger (${trig}) is not served (${product === 'lab' ? 'close-lab' : 'close-clinic'})`); }
  return {
    ...(missing.length ? { blocked: `BLOCKED_EXTERNAL: ${missing.join('; ')}` } : {}),
    enrol: async (orgRef: string) => {
      const merchantId = product === 'lab' ? 'm_xp_saas_lab' : 'm_xp_saas_clinic';
      const r = await kiorex(undefined, 'POST', enrolPath, { ownerRef: orgRef, merchantId, providerAccountId: ACCT_A, providerTokenRef: `syn_tok_${orgRef}_${Date.now()}`, brand: 'VISA', last4: '4242', mitConsentRef: `consent:${orgRef}:xp` });
      if (r.status !== 201 && r.status !== 200) throw new Error(`saved-method enrolment ${r.status} ${JSON.stringify(r.body)}`);
      return r.body.id;
    },
    // Lab (8ccbffb): the caller's own organisation, owner token, empty body. Clinic (ce21e4ca): {invoiceId} runs that invoice's auto-charge (the hourly scheduler's path).
    trigger: async (o: { token?: string; invoiceId?: string }) => {
      if (!trig) return;
      const r = await fetch(`${base}${trig}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) }, body: JSON.stringify(o.invoiceId ? { invoiceId: o.invoiceId } : {}) });
      if (!r.ok) throw new Error(`renewal trigger ${r.status} ${await r.text()}`);
    },
  };
}
/** The payer opens a Kiorly Pay payment link (the URL the product handed out): the platform redeems the token and starts the link's own payment at the provider. */
export async function payerOpensLink(url: string): Promise<string> {
  const token = new URL(url).pathname.split('/').filter(Boolean).pop()!;
  const r = await fetch(`${KIOREX_API}/pay/l/${token}/checkout`, { method: 'POST' });
  const b: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`link checkout ${r.status} ${JSON.stringify(b)}`);
  return b.paymentId ?? b.id;
}
