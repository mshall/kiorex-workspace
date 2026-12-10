// Repeatable public acceptance and lab-performance run (master prompt 13.1, 14.2). Loads pages only; submits nothing.
//   AXE_PATH=... NODE_PATH=<root>/node_modules node acceptance.mjs <out.json> [kiorexUrl] [kiorlyUrl]
// Run before and after a change on the same machine. Lab proxy only, never field Core Web Vitals.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
const { chromium } = createRequire(`${process.env.NODE_PATH}/x.js`)('playwright');
const [out = 'acceptance.json', kiorex = 'https://test.kiorex.com/', kiorly = 'https://test.kiorly.com/'] = process.argv.slice(2);
const sites = { kiorex, kiorly };
const result = { at: new Date().toISOString(), loadAverage: loadavg().map((n) => +n.toFixed(1)), sites: {} };
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const observe = () => {
  window.__v = { lcp: 0, cls: 0, long: 0, inp: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.long += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__v.inp = Math.max(window.__v.inp, e.duration); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
};
const pageFacts = () => ({
  h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang,
  canonical: document.querySelector('link[rel=canonical]')?.href ?? null,
  hreflang: [...document.querySelectorAll('link[hreflang]')].map((l) => l.hreflang),
  robots: document.querySelector('meta[name=robots]')?.content ?? null,
  description: !!document.querySelector('meta[name=description]')?.content,
  jsonLd: document.querySelectorAll('script[type="application/ld+json"]').length,
  draftMarkers: (document.body.innerText.match(/TODO[_A-Z]*|NEEDS_HUMAN/g) ?? []).length,
});
async function open(url, opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', ...opts });
  await ctx.addInitScript(observe);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const hosts = new Set(), errors = [];
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
  const res = await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForTimeout(2500);
  return { ctx, page, res, hosts, errors };
}
for (const [name, url] of Object.entries(sites)) {
  const s = (result.sites[name] = { url });
  // First response and head facts
  {
    const { ctx, page, res, hosts, errors } = await open(url);
    s.robotsHeader = res.headers()['x-robots-tag'] ?? null;
    s.facts = await page.evaluate(pageFacts);
    s.externalHosts = [...hosts].filter((h) => !/(kiorex|kiorly)\.com$|cloudfront\.net$/.test(h));
    s.pageErrors = errors;
    s.robotsTxt = (await (await ctx.request.get(new URL('/robots.txt', url).href)).text()).slice(0, 120);
    await ctx.close();
  }
  // Widths: no sideways scroll
  s.overflowByWidth = {};
  {
    const { ctx, page } = await open(url);
    for (const w of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250);
      s.overflowByWidth[w] = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
    }
    await ctx.close();
  }
  // Throttled: 4x CPU, slow 4G, mobile, three runs, median
  const runs = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(observe);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(url, { waitUntil: 'load', timeout: 120000 }); await page.waitForTimeout(3000);
    await page.mouse.click(200, 12); await page.waitForTimeout(500); // a harmless tap near the top edge: interaction proxy
    runs.push(await page.evaluate(() => window.__v));
    await ctx.close();
  }
  const median = (k) => Math.round(runs.map((r) => r[k]).sort((a, b) => a - b)[1] * (k === 'cls' ? 1000 : 1)) / (k === 'cls' ? 1000 : 1);
  s.throttled = { lcpMs: median('lcp'), cls: median('cls'), blockingMs: median('long'), tapMs: median('inp') };
  // WebGL blocked and reduced motion: content and heading must still be there
  for (const [mode, opts, init] of [
    ['noWebGL', {}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(t) ? null : g.call(this, t, ...a); }; }],
    ['reducedMotion', { reducedMotion: 'reduce' }],
  ]) {
    const { ctx, page, errors } = await open(url, opts, init);
    s[mode] = { h1Visible: await page.locator('h1').first().isVisible(), words: await page.evaluate(() => document.body.innerText.split(/\s+/).length), runningAnimations: await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), pageErrors: errors };
    await ctx.close();
  }
  // Without JavaScript: is there meaningful content?
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false }); const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    s.noJs = { words: (await page.locator('body').innerText()).split(/\s+/).filter(Boolean).length, links: await page.locator('a[href]').count() };
    await ctx.close();
  }
  // Memory and canvases after 20 reloads of the route in one tab
  {
    const { ctx, page } = await open(url);
    const cdp = await ctx.newCDPSession(page);
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6); };
    const before = await heap();
    for (let i = 0; i < 20; i++) { await page.reload({ waitUntil: 'load' }); }
    await page.waitForTimeout(2000);
    s.reload20 = { heapMbBefore: before, heapMbAfter: await heap(), canvases: await page.locator('canvas').count() };
    await ctx.close();
  }
  console.log(name, JSON.stringify(s));
  writeFileSync(out, JSON.stringify(result, null, 1));
}
await browser.close();
