// Anonymous baseline capture of public/sign-in pages. Loads pages only: no sign-in, no form submission.
//   NODE_PATH=<root>/node_modules node capture.mjs <outDir> [targetFilter]
// Lab numbers from one unthrottled machine: comparable before/after on that machine, never field Core Web Vitals.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
const require = createRequire(`${process.env.NODE_PATH}/x.js`);
const { chromium } = require('playwright');
const axeSrc = readFileSync(process.env.AXE_PATH ?? require.resolve('axe-core/axe.min.js'), 'utf8');
const [out = 'px-capture', filter = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const TARGETS = {
  'kiorex-home': 'https://test.kiorex.com/',
  'kiorex-signin': 'https://test.kiorex.com/signin',
  'kiorex-services': 'https://test.kiorex.com/services',
  'kiorly-site': 'https://test.kiorly.com/',
  'kiorly-home-app': 'https://app.test.kiorly.com/',
  'clinic-login': 'https://clinics.test.kiorly.com/login',
  'pharmacy-signin': 'https://pharmacies.test.kiorly.com/',
  'lab-signin': 'https://labs.test.kiorly.com/',
  'radiology-signin': 'https://radiology.test.kiorly.com/',
  'dental-signin': 'https://dental.test.kiorly.com/',
};
const VIEWS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const VARIANTS = [['en-US', 'light'], ['ar-EG', 'light'], ['en-US', 'dark']];

const probe = () => {
  const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const controls = [...document.querySelectorAll('button,a,select,[role=button],summary')].filter(vis);
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  const label = (el) => `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''} ${el.getAttribute('data-theme-toggle') ?? ''} ${el.textContent ?? ''}`.trim();
  const theme = controls.find((c) => /theme|dark|light|المظهر|الداكن|الفاتح|ليلي/i.test(label(c)));
  const language = controls.find((c) => /^(en|ar|عربي|العربية|english)$|language|اللغة/i.test(label(c).replace(/\s+/g, ' ').trim()) || /العربية|English/.test(label(c)));
  const text = document.body.innerText;
  return {
    title: document.title, finalUrl: location.pathname, lang: document.documentElement.lang, dir: document.documentElement.dir,
    h1: [...document.querySelectorAll('h1')].filter(vis).map((h) => h.textContent.trim().slice(0, 90)),
    overflowPx: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    themeControlInFirstScreen: !!theme && inView(theme), languageControlInFirstScreen: !!language && inView(language),
    draftMarkers: (text.match(/TODO[_A-Z]*|NEEDS_HUMAN|lorem ipsum/g) ?? []).slice(0, 5),
    words: text.split(/\s+/).filter(Boolean).length, screensTall: +(document.body.scrollHeight / innerHeight).toFixed(1),
    primaryAboveFold: controls.filter(inView).length,
    smallTargets: controls.filter((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && (r.height < 24 || r.width < 24); }).length,
    lcpMs: Math.round(window.__lcp ?? 0), cls: +(window.__cls ?? 0).toFixed(3),
  };
};

const resultsFile = `${out}/metrics.json`;
const results = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : {};
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
for (const [name, url] of Object.entries(TARGETS)) {
  if (!name.includes(filter)) continue;
  for (const [vname, viewport] of Object.entries(VIEWS)) {
    for (const [locale, scheme] of VARIANTS) {
      const key = `${name}.${locale.slice(0, 2)}-${scheme}-${vname}`;
      const ctx = await browser.newContext({ viewport, locale, colorScheme: scheme, isMobile: vname === 'mobile', hasTouch: vname === 'mobile' });
      await ctx.addInitScript(() => {
        window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await ctx.newPage();
      const consoleErrors = [], failed = [], hosts = new Set();
      let bytes = 0, requests = 0;
      page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 160)));
      page.on('requestfailed', (r) => failed.push(new URL(r.url()).host + new URL(r.url()).pathname));
      page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${new URL(r.url()).host}${new URL(r.url()).pathname}`); });
      page.on('requestfinished', async (r) => { requests++; hosts.add(new URL(r.url()).host); const s = await r.sizes().catch(() => null); if (s) bytes += s.responseBodySize; });
      const row = { url, capturedAt: new Date().toISOString() };
      try {
        const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
        row.status = res?.status();
        await page.waitForTimeout(3500);
        Object.assign(row, await page.evaluate(probe));
        await page.screenshot({ path: `${out}/${key}.first.jpg`, quality: 55, type: 'jpeg' });
        if (scheme === 'light') await page.screenshot({ path: `${out}/${key}.full.jpg`, quality: 40, type: 'jpeg', fullPage: true });
        // Keyboard path: the first 8 tab stops
        row.tabStops = [];
        for (let i = 0; i < 8; i++) {
          await page.keyboard.press('Tab');
          row.tabStops.push(await page.evaluate(() => { const a = document.activeElement; return `${a.tagName.toLowerCase()}:${(a.getAttribute('aria-label') ?? a.textContent ?? a.getAttribute('placeholder') ?? '').trim().slice(0, 30)}`; }));
        }
        await page.evaluate(axeSrc).catch(() => {});
        row.axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}(${v.nodes.length},${v.impact})`)).catch((e) => `not run: ${String(e.message).slice(0, 80)}`);
      } catch (e) { row.error = String(e.message).split('\n')[0]; }
      Object.assign(row, { requests, kb: Math.round(bytes / 1024), externalHosts: [...hosts].filter((h) => !/(kiorex|kiorly)\.com$|cloudfront\.net$|awsapprunner\.com$/.test(h)), consoleErrors: consoleErrors.slice(0, 5), failed: failed.slice(0, 8) });
      results[key] = row;
      writeFileSync(resultsFile, JSON.stringify(results, null, 1));
      console.log(key, row.status ?? row.error, row.kb, 'kB', row.lcpMs, 'ms');
      await ctx.close();
    }
  }
}
await browser.close();
