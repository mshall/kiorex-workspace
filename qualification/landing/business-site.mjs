// Landing V3 qualification of the deployed business site. Synthetic data only; the lead POST is intercepted and never reaches the server.
// usage: DEPS=<repo with @playwright/test and @axe-core/playwright> BASE=https://… node business-site.mjs <out-dir>
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(process.env.DEPS + '/package.json');
const { chromium } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const BASE = process.env.BASE.replace(/\/$/, ''), OUT = process.argv[2];
mkdirSync(OUT + '/shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const HOST = new URL(BASE).host;

// discover routes by following same-host links from both home pages
const seen = new Map(), queue = ['/en/', '/ar/'], linkFrom = {};
const ctx0 = await browser.newContext(); const p0 = await ctx0.newPage();
while (queue.length) {
  const path = queue.shift(); if (seen.has(path)) continue;
  const r = await p0.goto(BASE + path, { waitUntil: 'domcontentloaded' }); seen.set(path, r.status());
  for (const h of await p0.$$eval('a[href]', (as) => as.map((a) => a.href))) {
    const u = new URL(h); if (u.host !== HOST) continue;
    linkFrom[u.pathname] ??= path;
    if (!seen.has(u.pathname) && /^\/(en|ar)\//.test(u.pathname)) queue.push(u.pathname);
  }
}
await ctx0.close();
const routes = [...seen.keys()].sort();
console.log('routes', routes.length);

const results = [];
for (const width of [1280, 360]) for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 360 ? 740 : 800 }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: width === 360 });
  for (const path of routes) {
    const page = await ctx.newPage(); const errors = [], failed = [], external = new Set();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + new URL(r.url()).host + new URL(r.url()).pathname); });
    page.on('request', (r) => { const h = new URL(r.url()).host; if (h && h !== HOST) external.add(h); });
    const res = await page.goto(BASE + path, { waitUntil: 'load' });
    // scroll through so lazy and in-view content mounts
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-in')); });
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const text = document.body.innerText;
      const latin = document.documentElement.lang === 'ar' ? [...document.querySelectorAll('h1,h2,h3,p,li,button,a,label')].map((e) => e.childElementCount ? '' : e.textContent.trim()).filter((t) => /^[A-Za-z][A-Za-z ,.'’&()-]{14,}$/.test(t)) : [];
      const small = [...document.querySelectorAll('a[href],button,summary,input:not([type=hidden]),select,textarea')].filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && (r.height < 24 || r.width < 24) && s.display !== 'inline' && !e.closest('[hidden],[aria-hidden=true]') && !/^(radio|checkbox)$/.test(e.type); }).length;
      return { lang: document.documentElement.lang, dir: getComputedStyle(document.body).direction, title: document.title, h1: document.querySelectorAll('h1').length, robots: document.querySelector('meta[name=robots]')?.content ?? null,
        canonical: document.querySelector('link[rel=canonical]')?.href ?? null, hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang).sort().join(','),
        overflow: Math.max(0, document.documentElement.scrollWidth - vw), oldBrand: (text.match(/kiorex|كيوركس/gi) ?? []).length, imgNoAlt: document.querySelectorAll('img:not([alt])').length,
        running: document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length, latin: [...new Set(latin)].slice(0, 8), small };
    });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const violations = axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, first: v.nodes[0]?.target.join(' ') }));
    if (theme === 'light') await page.screenshot({ path: `${OUT}/shots/${path.replace(/\//g, '_')}${width}.png` });
    results.push({ path, width, theme, status: res.status(), ...info, errors, failed, external: [...external], axe: violations });
    await page.close();
  }
  await ctx.close();
}

// keyboard: the first tab stops are visible and have a visible focus indicator
const keyboard = [];
for (const lang of ['en', 'ar']) for (const width of [1280, 360]) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' }); await page.goto(`${BASE}/${lang}/`);
  const stops = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { tag: e.tagName, text: (e.innerText || e.getAttribute('aria-label') || '').slice(0, 30), visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && s.visibility !== 'hidden', ring: s.outlineStyle !== 'none' || s.boxShadow !== 'none' }; }));
  }
  keyboard.push({ lang, width, first: stops[0], invisible: stops.filter((s) => !s.visible).length, noRing: stops.filter((s) => !s.ring).map((s) => s.tag + ':' + s.text).slice(0, 6) });
  await page.close();
}

// lead form: complete it with synthetic data; the POST is intercepted
const form = {};
for (const lang of ['en', 'ar']) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' }); let posted = null, blocked = [];
  await page.route('**/*', (route) => { const q = route.request(); if (q.method() === 'GET' || q.method() === 'OPTIONS' && !/leads/.test(q.url())) return route.continue();
    if (/leads/.test(q.url())) { posted = { url: new URL(q.url()).host + new URL(q.url()).pathname, method: q.method(), key: !!q.headers()['idempotency-key'], referrer: !!q.headers().referer }; return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify({ reference: 'KRX-TEST-0000' }) }); }
    blocked.push(q.url()); return route.abort(); });
  const joinPath = routes.find((r) => r.startsWith(`/${lang}/`) && /join|register/.test(r)) ?? `/${lang}/`;
  await page.goto(BASE + joinPath);
  try {
    const next = () => page.locator('[data-next]').click({ timeout: 5000 });
    await page.locator('input[name=mode][value=CONNECTED]').check({ force: true, timeout: 5000 }); await page.locator('input[name=providerType][value=CLINIC]').check({ force: true }); await next();
    await page.locator('#f-legalName').fill('[TEST] Synthetic Clinic'); await page.locator('#f-branches').fill('2'); await page.locator('#f-staffCount').fill('5'); await page.locator('input[name=specialties][value=PEDIATRICS]').check({ force: true }); await next();
    await page.locator('#f-contactName').fill('[TEST] Person'); await page.locator('#f-contactRole').fill('Owner'); await page.locator('#f-phone').fill('0100 000 0000'); await page.locator('#f-email').fill('test@example.test'); await page.locator('#f-governorate').selectOption('CAIRO'); await page.locator('#f-city').fill('Test'); await next();
    await page.locator('input[name=modules][value=CLINIC]').check({ force: true }); await page.locator('#f-goLive').selectOption('WITHIN_1_MONTH'); await next();
    await page.locator('input[name=contactChannel][value=WHATSAPP]').check({ force: true }); await page.locator('input[name=contactTime][value=EVENING]').check({ force: true }); await page.locator('#f-consent').check();
    await page.locator('[data-submit], button[type=submit]').first().click({ timeout: 5000 }); await page.waitForTimeout(1500);
    form[lang] = { path: joinPath, posted, referenceShown: (await page.getByText('KRX-TEST-0000').count()) > 0 };
  } catch (e) { form[lang] = { path: joinPath, posted, error: String(e).slice(0, 300) }; }
  await page.screenshot({ path: `${OUT}/shots/form-${lang}.png` }); await page.close();
}

// lab performance: cold load, 360 px with 4x CPU and slow-4G-like network; and desktop unthrottled; median of 3
const perf = [];
const perfRoutes = routes.filter((r) => /^\/(en|ar)\/$|\/(clinic|pricing|join)\/?$/.test(r));
for (const path of perfRoutes) for (const profile of ['mobile-throttled', 'desktop']) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: profile === 'desktop' ? { width: 1280, height: 800 } : { width: 360, height: 740 } }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (profile !== 'desktop') { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); }
    let bytes = 0, requests = 0; cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; requests++; });
    await page.addInitScript(() => { window.__v = { lcp: 0, cls: 0, long: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.long += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true }); });
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(3000);
    runs.push({ ...(await page.evaluate(() => window.__v)), bytes, requests }); await ctx.close();
  }
  const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[1];
  perf.push({ path, profile, lcpMs: Math.round(med('lcp')), cls: +med('cls').toFixed(3), blockingMs: Math.round(med('long')), transferKB: Math.round(med('bytes') / 1024), requests: med('requests') });
}
writeFileSync(OUT + '/raw.json', JSON.stringify({ base: BASE, browser: 'Google Chrome ' + browser.version(), at: new Date().toISOString(), routes: Object.fromEntries(seen), linkFrom, results, keyboard, form, perf }, null, 1));
await browser.close();
console.log('done');
