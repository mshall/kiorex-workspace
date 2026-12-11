// Landing V3 qualification of the patient web on the test host, signed out. No form is submitted, no credential is typed.
// usage: DEPS=<repo with @playwright/test, @axe-core/playwright, lighthouse> BASE=https://… node patient-site.mjs <out-dir>
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(process.env.DEPS + '/package.json');
const { chromium } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const BASE = process.env.BASE.replace(/\/$/, ''), OUT = process.argv[2], HOST = new URL(BASE).host;
mkdirSync(OUT + '/shots', { recursive: true });
const SLUGS = ['', 'discover', 'doctors', 'specialties', 'anatomy', 'clinics', 'pharmacy', 'laboratory', 'radiology', 'dental', 'nursing', 'physiotherapy', 'telemedicine', 'surgery', 'medical-tourism', 'health-passport', 'family', 'insurance', 'payments', 'assistant', 'download', 'help', 'about', 'contact'];
const routes = ['ar', 'en'].flatMap((l) => SLUGS.map((s) => `/${l}/${s}`));
const consent = JSON.stringify({ v: 1, textVersion: 'TODO_NEEDS_HUMAN_v0', analytics: false, marketing: false, consentId: null, at: new Date().toISOString() });
const browser = await chromium.launch({ channel: 'chrome' });
async function open(path, { width, theme = 'light', motion = 'reduce' }) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 360 ? 740 : 800 }, colorScheme: theme, reducedMotion: motion, hasTouch: width === 360 });
  await ctx.addInitScript(([c, t]) => { localStorage.setItem('kx-consent', c); localStorage.setItem('kx-theme', t); }, [consent, theme]); // optional cookies rejected
  const page = await ctx.newPage(); const errors = [], failed = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + new URL(r.url()).host + new URL(r.url()).pathname); });
  const res = await page.goto(BASE + path, { waitUntil: 'load' });
  await page.locator('h1').first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(500);
  return { ctx, page, errors, failed, status: res.status() };
}
const results = [];
for (const width of [1280, 360]) for (const theme of ['light', 'dark']) for (const path of routes) {
  const { ctx, page, errors, failed, status } = await open(path, { width, theme });
  const info = await page.evaluate(() => {
    const text = document.body.innerText;
    const latin = document.documentElement.lang === 'ar' ? [...document.querySelectorAll('h1,h2,h3,p,li,button,a,label')].map((e) => e.childElementCount ? '' : e.textContent.trim()).filter((t) => /^[A-Za-z][A-Za-z ,.'’&()-]{14,}$/.test(t)) : [];
    return { lang: document.documentElement.lang, dir: document.documentElement.dir || getComputedStyle(document.body).direction, dark: document.documentElement.classList.contains('dark') || document.documentElement.dataset.theme === 'dark', title: document.title, h1: document.querySelectorAll('h1').length,
      robots: document.querySelector('meta[name=robots]')?.content ?? null, canonical: document.querySelector('link[rel=canonical]')?.getAttribute('href') ?? null, overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      oldBrand: (text.match(/kiorex|كيوركس/gi) ?? []).length, imgNoAlt: document.querySelectorAll('img:not([alt])').length, latin: [...new Set(latin)].slice(0, 8), chars: text.length };
  });
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  if (theme === 'light') await page.screenshot({ path: `${OUT}/shots/${path.replace(/\//g, '_')}_${width}.png` });
  results.push({ path, width, theme, status, ...info, errors, failed, axe: axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, first: v.nodes[0]?.target.join(' ') })) });
  await ctx.close();
}
// interactions: every control inside each demo block responds; links of every information page resolve
const interactions = [], links = new Set();
for (const lang of ['ar', 'en']) for (const width of [1280, 360]) for (const slug of SLUGS) {
  const { ctx, page, errors } = await open(`/${lang}/${slug}`, { width });
  for (const h of await page.$$eval('a[href]', (as) => as.map((a) => a.href))) { const u = new URL(h); if (u.host === HOST) links.add(u.pathname); }
  const blocks = await page.$$eval('[data-testid]', (es) => es.map((e) => e.dataset.testid).filter((t) => /^(journey-|compare-demo|passport-demo|anatomy$)/.test(t)));
  if (slug === 'assistant') blocks.push('page');
  for (const id of blocks) {
    const scope = id === 'page' ? page.locator('main') : page.getByTestId(id).first();
    const controls = scope.locator('button, [role=tab], input[type=radio], input[type=checkbox], select');
    const n = await controls.count(); let changed = 0, problem = null;
    for (let i = 0; i < n; i++) {
      const c = controls.nth(i);
      try { if (!(await c.isVisible()) || !(await c.isEnabled())) continue; const before = await scope.innerHTML(); await c.click({ timeout: 3000 }); await page.waitForTimeout(80); if ((await scope.innerHTML()) !== before) changed++; }
      catch (e) { problem = String(e).split('\n')[0].slice(0, 160); }
    }
    interactions.push({ path: `/${lang}/${slug}`, width, block: id, controls: n, changedSomething: changed, problem, errors: [...errors] });
  }
  await ctx.close();
}
const linkStatus = {};
for (const path of [...links].sort()) { const { ctx, page, status } = await open(path, { width: 1280 }); linkStatus[path] = { status, notFound: (await page.locator('[data-testid*=not-found]').count()) > 0 || /404|not found|غير موجودة/i.test(await page.locator('h1').first().innerText().catch(() => '')) }; await ctx.close(); }
// keyboard
const keyboard = [];
for (const lang of ['ar', 'en']) for (const width of [1280, 360]) {
  const { ctx, page } = await open(`/${lang}/`, { width }); const stops = [];
  await page.evaluate(() => window.scrollTo(0, 0));
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); stops.push(await page.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(), s = getComputedStyle(e); return { text: (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30), visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight, ring: s.outlineStyle !== 'none' || s.boxShadow !== 'none' }; })); }
  keyboard.push({ lang, width, first: stops[0], invisible: stops.filter((s) => !s.visible).map((s) => s.text), noRing: stops.filter((s) => !s.ring).map((s) => s.text) }); await ctx.close();
}
// motion on, wide: the home hero effect mounts without errors
const motion = [];
for (const path of ['/ar/', '/en/']) { const { ctx, page, errors } = await open(path, { width: 1280, motion: 'no-preference' }); await page.waitForTimeout(1500); motion.push({ path, cellCore: await page.locator('[data-premium="cell-core"]').count(), nacre: await page.locator('[data-premium="nacre"]').count(), errors }); await ctx.close(); }
writeFileSync(OUT + '/raw.json', JSON.stringify({ base: BASE, browser: 'Google Chrome ' + browser.version(), at: new Date().toISOString(), results, interactions, linkStatus, keyboard, motion }, null, 1));
await browser.close();
console.log('done');
