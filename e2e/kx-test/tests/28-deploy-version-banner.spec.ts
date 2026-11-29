import { expect, request as pwRequest, test, type Page } from '@playwright/test';
import { URLS } from '../lib/hosts';
import { ensureSession, openAs, type PersonaName } from '../lib/session';

/**
 * "New version available" banner (29 Nov 2026 release: platform 0f53b27, Pharmacy 0e49bd7, Lab 22f3738, patient web 581788e).
 *  1. Serve check, HTTP only: `/build-id.json` on the five web hosts answers 200 JSON `{ buildId, builtAt }` with `Cache-Control: no-cache, no-store, must-revalidate`, and the SPA entry document is never cached long.
 *  2. Browser: the page's own `/build-id.json` request is intercepted and answers a NEWER id; the floating card appears (EN or AR), Later hides it and it stays hidden for the same id, a still newer id brings it back,
 *     Reload (not clicked here: it reloads the page) is present; the REAL id raises no banner (no false positive); a non-JSON answer (SPA fallback HTML) raises none.
 * Ops console and Kiorly admin mount the banner only after sign-in (Passport redirect first): they reuse the saved sessions of ops and the Kiorly ops role (a phone code only when no fresh session exists).
 * Read-only: nothing is written anywhere; the interception happens inside the browser.
 */
const FIVE: Array<{ name: string; base: string; persona?: PersonaName }> = [
  { name: 'patient web', base: URLS.patientWeb },
  { name: 'Ops console', base: URLS.ops, persona: 'ops' },
  { name: 'Kiorly admin', base: URLS.opsKiorly, persona: 'roleKiorlyOps' },
  { name: 'Pharmacy web', base: URLS.pharmacy },
  { name: 'Lab web', base: URLS.lab },
];
const BANNER = '[data-testid="deploy-version-banner"]';
const manifest = (id: string) => JSON.stringify({ buildId: id, builtAt: new Date().toISOString() });

test.describe('serve check: /build-id.json is never cached', () => {
  for (const h of FIVE) {
    test(`${h.name}: 200 JSON with a build id, no-cache + no-store + must-revalidate; index.html is not cached long`, async () => {
      const c = await pwRequest.newContext();
      try {
        const r = await c.get(`${h.base}/build-id.json`, { maxRedirects: 0 }); expect(r.status()).toBe(200);
        expect(r.headers()['content-type']).toContain('application/json');
        const cc = (r.headers()['cache-control'] ?? '').toLowerCase(); expect(cc).toContain('no-cache'); expect(cc).toContain('no-store'); expect(cc).toContain('must-revalidate'); expect(cc).not.toMatch(/max-age=[1-9]/);
        const b = await r.json(); expect(typeof b.buildId).toBe('string'); expect(b.buildId).toMatch(/^[0-9a-f]{7,40}$/); expect(Date.parse(b.builtAt)).toBeGreaterThan(Date.parse('2026-11-29T00:00:00Z'));
        // the same answer twice: the CDN never serves a stale marker
        const r2 = await c.get(`${h.base}/build-id.json?_=${Date.now()}`); expect((await r2.json()).buildId).toBe(b.buildId);
        const idx = await c.get(`${h.base}/`, { maxRedirects: 0 }); const icc = (idx.headers()['cache-control'] ?? '').toLowerCase();
        expect(icc, 'index.html must be revalidated').toMatch(/no-cache|no-store|max-age=0/);
        expect(icc).not.toMatch(/max-age=[1-9]\d{2,}/);
      } finally { await c.dispose(); }
    });
  }
  test('Clinic web (own build id, Clinic 3890f89a): 200 JSON with the build id of the deployed commit', async () => {
    const c = await pwRequest.newContext();
    try {
      const r = await c.get(`${URLS.clinic}/build-id.json`); expect(r.status()).toBe(200); const b = await r.json(); expect(b.buildId).toMatch(/^[0-9a-f]{7,40}$/);
      // NOTE (report): the Clinic marker carries no Cache-Control header from S3 (the CloudFront behaviour disables caching); the five Kiorex hosts send the explicit header.
      const cc = (r.headers()['cache-control'] ?? '').toLowerCase(); if (cc) expect(cc).not.toMatch(/max-age=[1-9]/);
    } finally { await c.dispose(); }
  });
});

const interceptBuildId = async (page: Page, state: { id: string | null }) => {
  await page.route('**/build-id.json*', (route) => {
    if (state.id === null) return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: manifest(state.id) });
  });
};

test.describe('browser: the banner appears when the deployed build id changes', () => {
  test.describe.configure({ mode: 'serial' });
  const tag = Math.random().toString(36).slice(2, 8);
  for (const h of FIVE) {
    test(`${h.name}: newer id shows the banner; Later hides it for that id; a still newer id brings it back; the real id and an HTML answer show nothing`, async ({ browser }) => {
      let ctx; let page: Page;
      if (h.persona) { await ensureSession(browser, h.persona); const o = await openAs(browser, h.persona); ctx = o.context; page = o.page; }
      else { ctx = await browser.newContext({ locale: 'en-US' }); page = await ctx.newPage(); }
      try {
        const state: { id: string | null } = { id: null };
        await interceptBuildId(page, state);
        // 1) real id: no false positive
        await page.goto(`${h.base}/`, { waitUntil: 'domcontentloaded' }); await page.waitForLoadState('networkidle').catch(() => undefined);
        await page.waitForTimeout(1500); await expect(page.locator(BANNER)).toHaveCount(0);
        // 2) a newer build is deployed: the next check (route change or focus after the 30 s gap, here a fresh load) shows the banner
        state.id = `zz-e2e-${tag}-1`;
        await page.goto(`${h.base}/`, { waitUntil: 'domcontentloaded' });
        const banner = page.locator(BANNER); await expect(banner, `${h.name}: banner for a newer build`).toBeVisible({ timeout: 30_000 });
        await expect(banner.getByRole('button')).toHaveCount(2); await expect(banner).toHaveAttribute('class', /fixed/); expect(await banner.locator('[role="status"]').count()).toBe(1);
        const textBefore = (await banner.innerText()).trim(); expect(textBefore.length).toBeGreaterThan(10);
        // 3) Later: hidden, and a reload with the SAME newer id stays hidden (remembered for this tab)
        await banner.getByRole('button').first().click(); await expect(banner).toHaveCount(0);
        await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500); await expect(page.locator(BANNER)).toHaveCount(0);
        // 4) a still newer build: it asks again
        state.id = `zz-e2e-${tag}-2`; await page.reload({ waitUntil: 'domcontentloaded' }); await expect(page.locator(BANNER)).toBeVisible({ timeout: 30_000 });
        // 5) the reload button reloads with the one-shot kx_build parameter (checked on the request, then the original id is served again)
        state.id = null;
        const nav = page.waitForRequest((rq) => rq.isNavigationRequest() && rq.url().includes('kx_build='), { timeout: 20_000 });
        await page.locator(BANNER).getByRole('button').nth(1).click(); const rq = await nav; expect(new URL(rq.url()).searchParams.get('kx_build')).toBe(`zz-e2e-${tag}-2`);
        await page.waitForLoadState('domcontentloaded'); await page.waitForTimeout(1500);
        expect(page.url(), 'the one-shot parameter is removed again at start-up').not.toContain('kx_build=');
        // 6) a non-JSON answer (SPA fallback) shows nothing and breaks nothing
        const ctx2 = h.persona ? (await openAs(browser, h.persona)) : null; const page2 = ctx2 ? ctx2.page : await (await browser.newContext({ locale: 'en-US' })).newPage();
        try {
          await page2.route('**/build-id.json*', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><div id="root"></div>' }));
          await page2.goto(`${h.base}/`, { waitUntil: 'domcontentloaded' }); await page2.waitForTimeout(2500); await expect(page2.locator(BANNER)).toHaveCount(0);
        } finally { await page2.context().close(); }
      } finally { await ctx.close(); }
    });
  }
});
