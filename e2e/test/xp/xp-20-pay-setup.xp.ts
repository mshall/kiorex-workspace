import { describe, it, expect, beforeAll } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { opsLogin } from '../../src/clients.js';
import { KIOREX_API } from '../../src/env.js';
import { recordDevGate, setFlag, waitPartnerFlags } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';
import { ACCT_A, ACCT_B, PAY_FLAGS, SAAS_ORG, baseDoc, inForce, payPhase } from '../../src/xp-pay.js';
import { kiorex } from '../../src/clients.js';
import { secondSuperAdmin } from '../../src/growth.js';

/**
 * Kiorly Pay programme, final proof (mandate sections 36 and 37), step 0: the pay phase of this private stack. Kiorex and every product restart WITH their Kiorly Pay settings
 * (xp-stack.sh `pay on`): KX_PAY_ORCHESTRATION and KX_PAY_MARKETPLACE_ORCHESTRATED on Kiorex, each product's real Kiorly Pay client (product key HMAC) against the REAL platform
 * product payment API, product callbacks signed by Kiorly Pay and delivered over https. The product flags are switched ON at Kiorex with DEV-ONLY gate evidence on this private
 * database. The control plane is configured over HTTP by two different super admins (maker-checker with MFA step-up). SIMULATED: the synthetic provider only.
 * xp-29 switches everything back (`pay off`), so every other suite runs on its usual configuration.
 */
describe.skipIf(!XP)('xp-20 Kiorly Pay phase: real product API, control plane by maker-checker, product flags on (private stack only)', () => {
  let ops = '';
  beforeAll(async () => {
    payPhase(true);
    ops = (await opsLogin()).accessToken;
  });

  it('the product flags are catalogued at Kiorex and switched ON with DEV-ONLY gate evidence (launch-locked; this private database only)', async () => {
    const refused: string[] = [];
    for (const f of PAY_FLAGS) { try { await recordDevGate(ops, f); await setFlag(ops, f, 'ON'); } catch (e) { refused.push(`${f}: ${String((e as Error).message).slice(0, 160)}`); } }
    await waitPartnerFlags().catch(() => undefined);
    expect(refused, 'every WS5 product flag is catalogued at Kiorex and switchable').toEqual([]);
  });

  it('the product payment API needs the product-key signature: unsigned, unknown key and a bad signature are refused before anything is written', async () => {
    const path = '/api/v1/kiorly-pay/v1/payment-intents';
    const body = JSON.stringify({ merchantRef: { orgId: 'org_x' }, subject: { type: 'xp', id: 'x1' }, amount: { amountMinor: 100, currency: 'EGP' } });
    const post = (h: Record<string, string>) => fetch(`${KIOREX_API.replace('/api/v1', '')}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': `xp-${randomUUID()}`, ...h }, body }).then((r) => r.status);
    expect(await post({})).toBe(401);
    expect(await post({ 'x-kiorex-product-key': 'ff_unknown_product' })).toBe(401);
    const ts = String(Math.floor(Date.now() / 1000));
    expect(await post({ 'x-kiorex-product-key': 'ff_kiorly-pharmacy_dev', 'x-kiorly-timestamp': ts, 'x-kiorly-nonce': randomUUID(), 'x-kiorly-signature': createHmac('sha256', 'not-the-secret').update('x').digest('hex') })).toBe(401);
  });

  it('control plane: the maker cannot approve their own proposal; a second super admin approves; the version in force has both synthetic accounts and every product callback on https', async () => {
    const doc = baseDoc([{ id: 'm_xp_saas_clinic', tenantRef: SAAS_ORG, product: 'kiorly-clinic', operatingModel: 'SAAS' }, { id: 'm_xp_saas_lab', tenantRef: SAAS_ORG, product: 'kiorly-lab', operatingModel: 'SAAS' }, { id: 'm_xp_saas_pharmacy', tenantRef: SAAS_ORG, product: 'kiorly-pharmacy', operatingModel: 'SAAS' }]);
    const { loginWithPhone } = await import('../../src/passport.js');
    const maker = (await loginWithPhone('+201000000099', { clientId: 'kiorex-ops' })).accessToken;
    // a document with a plain http callback is refused before any version is written
    const bad = structuredClone(doc); (bad.productCallbacks[0] as any).url = 'http://localhost:4952/x';
    expect((await kiorex(maker, 'POST', '/admin/payments/control-plane/proposals', { doc: bad, reason: 'xp: an http callback must be refused' })).status).toBe(400);
    const p = await kiorex(maker, 'POST', '/admin/payments/control-plane/proposals', { doc, reason: 'xp private stack: Kiorly Pay SaaS merchants, synthetic accounts' });
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    expect((await kiorex(maker, 'POST', `/admin/payments/control-plane/proposals/${p.body.id}/approve`)).status, 'the maker cannot approve').toBeGreaterThanOrEqual(400);
    const checker = await secondSuperAdmin();
    const a = await kiorex(checker.token, 'POST', `/admin/payments/control-plane/proposals/${p.body.id}/approve`);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    const f = await inForce();
    expect(f.doc.providerAccounts.map((x: any) => [x.id, x.environment, x.lifecycle])).toEqual([[ACCT_A, 'SIMULATED', 'ACTIVE'], [ACCT_B, 'SIMULATED', 'ACTIVE']]);
    expect(f.doc.productCallbacks.every((c: any) => c.url.startsWith('https://') && c.secretRef.startsWith('env:'))).toBe(true);
    expect(JSON.stringify(f.doc), 'secret references only, never a value').not.toContain('xp_kiorly_pay_callback_secret');
  });
});
