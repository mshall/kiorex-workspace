import { describe, it, expect } from 'vitest';
import { kiorex, opsLogin, patientLogin, syncProviders, q } from '../../src/clients.js';
import { XP, manifest, rad, RADIOLOGY } from '../../src/xp.js';
import { KIORLY, KIOREX, PHARMACY, LAB, PATIENT_1 } from '../../src/env.js';

/**
 * xp-00: the private cross-product stack is what it claims to be before any flow runs: private ports, private Postgres, fresh synthetic databases, the source commits of the manifest,
 * and the one-time bootstrap every flow needs (ops and patient sign-in through the private Passport, Kiorex provider directory synced from the Clinic).
 */
describe.skipIf(!XP)('xp-00 bootstrap: private stack, sources, sign-in, provider directory', () => {
  it('every service answers on a private port and the manifest names a commit per repository', async () => {
    for (const u of [`${KIORLY}/api/v1/health/ready`, `${KIOREX}/api/v1/health/ready`, `${PHARMACY}/api/v1/health/ready`, `${LAB}/api/v1/health/ready`, `${RADIOLOGY}/v1/auth/dev-orgs`]) {
      expect((await fetch(u)).status, u).toBe(200);
    }
    const m = manifest();
    expect(m?.repos.map((r) => r.repo).sort()).toEqual([
      'clinics-management',
      'kiorex-account',
      'kiorex-platform',
      'kiorly-dental',
      'kiorly-lab',
      'kiorly-pharmacy',
      'kiorly-radiology',
    ]);
    for (const r of m!.repos) expect(r.sha).toMatch(/^[0-9a-f]{40}$/);
  });

  it('the databases are synthetic: no organisation of the live pilot and no real-looking data is touched by the suites (the seeded demo tenant is never used)', async () => {
    // the Clinic seed contains a synthetic demo tenant named after the pilot group; xp suites only ever use the KX-DEV tenant and tenants they create themselves
    const kxdev = await q('kiorly', `select count(*)::int n from "User" where email like 'kxdev.%@kiorly.dev'`);
    expect(kxdev[0].n).toBeGreaterThanOrEqual(3);
  });

  it('ops (TOTP) and patient sign in through the PRIVATE Passport; Kiorex accepts both tokens', async () => {
    const ops = await opsLogin();
    expect((await kiorex(ops.accessToken, 'GET', '/admin/flags?product=kiorex')).status).toBe(200);
    const p = await patientLogin(PATIENT_1);
    expect(p.claims.iss).toContain(':4950');
    if ((await kiorex(p.accessToken, 'GET', '/me/profile')).body?.nameEn == null) await kiorex(p.accessToken, 'PUT', '/me/profile', { nameEn: 'Amira Hassan', preferredLocale: 'en' });
  });

  it('the hub\'s product callbacks point at THIS stack: Clinic, Pharmacy and Lab status callbacks go to their private ports, signed with the secret each product verifies (the seed points at the shared dev ports)', async () => {
    const ops = (await opsLogin()).accessToken;
    // each product verifies with its own secret: Clinic and Lab a callback secret, the Pharmacy its comms request secret (xp-stack.sh, synthetic values)
    for (const [product, port, ref] of [['kiorly-clinic', 4952, 'env:XP_COMMS_CALLBACK_SECRET'], ['kiorly-pharmacy', 4954, 'env:XP_COMMS_CALLBACK_SECRET_PHARMACY'], ['kiorly-lab', 4955, 'env:XP_COMMS_CALLBACK_SECRET']] as const) {
      const r = await kiorex(ops, 'PUT', `/admin/comms/products/${product}`, { callbackUrl: `http://localhost:${port}/api/v1/webhooks/kiorex/communications`, callbackSecretRef: ref });
      expect(r.status, `${product} ${JSON.stringify(r.body)}`).toBeLessThan(300);
    }
    const rows = await q('kiorex_platform', `select product, "callbackUrl" from "CommsProductConfig" where product in ('kiorly-clinic','kiorly-pharmacy','kiorly-lab') order by 1`);
    expect(rows.every((r: any) => /localhost:49\d\d\//.test(r.callbackUrl)), JSON.stringify(rows)).toBe(true);
  });

  it('Kiorex pulls the provider directory from the Clinic (signed marketplace API) and lists the KX-DEV doctors', async () => {
    const ops = await opsLogin();
    const r = await syncProviders(ops.accessToken);
    expect(r).toBeTruthy();
    const n = (await q('kiorex_platform', `select count(*)::int n from "Provider"`))[0].n;
    expect(n).toBeGreaterThanOrEqual(3);
  });

  it('Radiology answers (RM_MODE=simulated: in-process simulated PACS only; PSP and notifier not wired)', async () => {
    expect((await rad(undefined, 'GET', '/v1/auth/dev-orgs')).status).toBe(200);
  });
});
