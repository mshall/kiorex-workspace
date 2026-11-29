import { expect, request as pwRequest, test, type Browser } from '@playwright/test';
import { URLS } from '../lib/hosts';

/**
 * Language in the URL on both public sites (29 Nov 2026: patient web 581788e, Kiorly site 9b13ffd): `/` goes to `/ar` (Arabic is the default whatever the browser language), the switch goes to `/en`,
 * the choice persists (cookie + localStorage) so `/` then opens `/en`, a deep link in the other language works, `<html lang dir>` follows, and an unknown language prefix is not served as a page of its own.
 * Public pages only: no sign-in, no Passport code, nothing written (the preference lives in the browser context).
 */
const SITES = [
  { name: 'patient web (SPA)', base: URLS.patientWeb, enUrl: /\/en\/?$/, arUrl: /\/ar\/?$/, switchToEn: '[data-testid="lang-toggle"]', switchToAr: '[data-testid="lang-toggle"]', store: 'kx-lang' },
  { name: 'Kiorly site (static)', base: URLS.site, enUrl: /\/en\/?$/, arUrl: /\/ar\/?$/, switchToEn: 'a[href="/en/"]', switchToAr: 'a[href="/ar/"]', store: 'kiorly-lang' },
] as const;

const html = async (page: import('@playwright/test').Page) => ({ lang: await page.locator('html').getAttribute('lang'), dir: await page.locator('html').getAttribute('dir') });
const fresh = async (browser: Browser, locale: string) => { const ctx = await browser.newContext({ locale }); return { ctx, page: await ctx.newPage() }; };

for (const s of SITES) {
  test.describe(s.name, () => {
    for (const locale of ['en-US', 'ar-EG']) {
      test(`browser language ${locale}: "/" opens /ar (Arabic default, RTL)`, async ({ browser }) => {
        const { ctx, page } = await fresh(browser, locale);
        try {
          await page.goto(`${s.base}/`); await expect(page).toHaveURL(s.arUrl, { timeout: 20_000 });
          expect(await html(page)).toEqual({ lang: 'ar', dir: 'rtl' });
        } finally { await ctx.close(); }
      });
    }

    test('switch to English goes to /en, shows English, and the choice persists: "/" now opens /en; switching back goes to /ar and persists too', async ({ browser }) => {
      const { ctx, page } = await fresh(browser, 'ar-EG');
      try {
        await page.goto(`${s.base}/`); await expect(page).toHaveURL(s.arUrl);
        const arH1 = (await page.locator('h1').first().innerText()).trim();
        await page.locator(s.switchToEn).first().click(); await expect(page).toHaveURL(s.enUrl, { timeout: 20_000 });
        expect(await html(page)).toEqual({ lang: 'en', dir: 'ltr' });
        const enH1 = (await page.locator('h1').first().innerText()).trim(); expect(enH1).not.toBe(arH1); expect(enH1).toMatch(/[A-Za-z]{3}/);
        // persisted in a cookie AND in storage
        expect(await page.evaluate((k) => localStorage.getItem(k), s.store)).toBe('en');
        expect((await ctx.cookies()).find((c) => c.name === s.store)?.value).toBe('en');
        // leave and come back to the bare address: English is remembered
        await page.goto(`${s.base}/`); await expect(page).toHaveURL(s.enUrl, { timeout: 20_000 }); expect((await html(page)).lang).toBe('en');
        // a reload keeps it
        await page.reload(); await expect(page).toHaveURL(s.enUrl); expect((await html(page)).lang).toBe('en');
        // back to Arabic
        await page.locator(s.switchToAr).first().click(); await expect(page).toHaveURL(s.arUrl, { timeout: 20_000 }); expect(await html(page)).toEqual({ lang: 'ar', dir: 'rtl' });
        await page.goto(`${s.base}/`); await expect(page).toHaveURL(s.arUrl, { timeout: 20_000 });
      } finally { await ctx.close(); }
    });

    test('deep link /en opens English straight away (no flash of Arabic URL), and /ar opens Arabic, in a browser with the opposite language', async ({ browser }) => {
      for (const [path, lang, locale] of [['/en', 'en', 'ar-EG'], ['/ar', 'ar', 'en-US']] as const) {
        const { ctx, page } = await fresh(browser, locale);
        try { await page.goto(`${s.base}${path}`); await expect(page.locator('html')).toHaveAttribute('lang', lang, { timeout: 20_000 }); expect(new URL(page.url()).pathname.replace(/\/$/, '')).toBe(path); }
        finally { await ctx.close(); }
      }
    });

    test('an unsupported language prefix (/fr) is never a language of its own: html stays en/ar and no 5xx', async ({ browser }) => {
      const { ctx, page } = await fresh(browser, 'en-US');
      try {
        const resp = await page.goto(`${s.base}/fr`); expect(resp!.status()).toBeLessThan(500);
        await page.waitForTimeout(1500); expect(['en', 'ar']).toContain((await html(page)).lang);
        expect(new URL(page.url()).pathname).not.toMatch(/^\/fr(\/|$)/);
      } finally { await ctx.close(); }
    });
  });
}

test.describe('Kiorly site: static pages carry the language for crawlers', () => {
  for (const [lang, dir] of [['en', 'ltr'], ['ar', 'rtl']] as const) {
    test(`/${lang}/ is served as HTML with lang=${lang} dir=${dir}, a canonical and hreflang alternates (no script needed)`, async () => {
      const c = await pwRequest.newContext();
      try {
        const r = await c.get(`${URLS.site}/${lang}/`); expect(r.status()).toBe(200); const t = await r.text();
        expect(t).toContain(`<html lang="${lang}" dir="${dir}">`); expect(t).toMatch(new RegExp(`<link rel="canonical" href="${URLS.site.replace(/[.]/g, '\\.')}/${lang}/">`));
        expect(t).toMatch(/hreflang="en"/); expect(t).toMatch(/hreflang="ar"/);
      } finally { await c.dispose(); }
    });
  }
});
