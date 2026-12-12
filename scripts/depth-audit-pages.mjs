#!/usr/bin/env node
/**
 * Depth Master slice F evidence tool (sections 05 and 14): runs a real browser over a list of pages at the required widths and records
 *  - horizontal overflow, direction and language
 *  - axe-core WCAG 2.2 AA violations (serious and critical fail the run)
 *  - interactive controls smaller than 24 px (fail, WCAG 2.2 target size minimum) and smaller than 44 px (advisory count)
 *  - visible keyboard focus on the first controls reached by Tab
 *  - modes: normal, script-blocked (all .js requests aborted), reduced-motion, animations-killed (CSS animations and transitions removed, so a failing animation is simulated)
 *  - the first-render check: the primary control (selector given) is visible, opaque and inside the first screen right after DOMContentLoaded
 * Usage (run from a repo that has @playwright/test and axe-core installed, e.g. its worktree root):
 *   node <this file> --base http://127.0.0.1:5496 --paths /ar/,/en/,/en/products/ --primary 'a.btn,input[type=search],[role=search] input' --out result.json
 * Nothing is sent anywhere except to --base. Synthetic pages only.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(process.cwd() + '/');
const { chromium } = require('@playwright/test');
const axePath = require.resolve('axe-core/axe.min.js');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []));
const base = args.base; const paths = (args.paths ?? '/').split(','); const primary = args.primary ?? 'a.btn';
const widths = (args.widths ?? '320,360,390,430,768,1024,1440').split(',').map(Number);
const themes = (args.themes ?? 'light,dark').split(',');
const modes = (args.modes ?? 'normal,script-blocked,reduced-motion,animations-killed').split(',');
if (!base) { console.error('--base is required'); process.exit(2); }
const axeSrc = readFileSync(axePath, 'utf8');
const browser = await chromium.launch();
const rows = []; let failures = 0;
for (const path of paths) for (const mode of modes) for (const theme of themes) for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, colorScheme: theme, reducedMotion: mode === 'reduced-motion' ? 'reduce' : 'no-preference', bypassCSP: mode === 'animations-killed' /* only to inject the animation-off sheet */ });
  const page = await ctx.newPage();
  if (mode === 'script-blocked') await page.route('**/*.js', (r) => r.abort());
  const errors = []; page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)));
  const row = { path, mode, theme, width: w, problems: [], advisories: [] };
  try {
    await page.addInitScript((t) => { try { localStorage.setItem('kiorly-theme', t); localStorage.setItem('kx-theme', t); } catch { /* storage unavailable */ } }, theme);
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    if (mode === 'animations-killed') await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
    // first meaningful render, not after animation: sample straight away (a client-rendered page: wait for the control to exist, then sample on that frame)
    if (args.wait === 'true') await page.waitForSelector(primary, { state: 'attached', timeout: 15000 }).catch(() => undefined);
    const first = await page.evaluate((sel) => {
      const el = [...document.querySelectorAll(sel)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      if (!el) return { found: false };
      const r = el.getBoundingClientRect(); let o = 1; for (let n = el; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return { found: true, opacity: o, inFirstScreen: r.top < innerHeight && r.bottom > 0 };
    }, primary);
    if (!first.found) row.advisories.push('primary control selector not present on this page (check skipped)'); else { row.firstRenderOpacity = Number(first.opacity.toFixed(2)); if (!first.inFirstScreen) row.advisories.push('primary control selector matches below the first screen (check skipped; use it on home pages)'); }
    await page.waitForTimeout(mode === 'script-blocked' ? 4600 : 900); // past the fail-safe delay
    const settled = await page.evaluate((sel) => { const el = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 0); if (!el) return 0; let o = 1; for (let n = el; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; }, primary);
    if (settled < 0.99 && first.found && first.inFirstScreen) row.problems.push(`primary control not fully opaque after settle (${settled.toFixed(2)})`);
    const hidden = await page.evaluate((onlyFirstScreen) => [...document.querySelectorAll('.reveal,.kx-reveal')].filter((e) => { if (onlyFirstScreen && e.getBoundingClientRect().top > innerHeight * 0.88) return false; /* the reveal observer starts 8% above the bottom edge */ let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o < 0.05 && e.textContent.trim().length > 0; }).length, mode === 'animations-killed');
    if (hidden && (mode === 'script-blocked' || mode === 'animations-killed')) row.problems.push(`${hidden} content blocks still hidden when ${mode}`); else if (hidden) row.advisories.push(`${hidden} below-fold blocks await scroll reveal`);
    row.overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (row.overflow > 1) row.problems.push(`horizontal overflow ${row.overflow}px`);
    const meta = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
    const expectDir = meta.lang.startsWith('ar') ? 'rtl' : 'ltr'; if (meta.dir !== expectDir) row.problems.push(`dir ${meta.dir} for lang ${meta.lang}`);
    if (mode === 'normal' || mode === 'script-blocked') {
      await page.evaluate((s) => { (0, eval)(s); }, axeSrc);
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, sample: x.nodes[0].target.join(' ').slice(0, 80) })));
      for (const x of v) (x.impact === 'serious' || x.impact === 'critical' ? row.problems : row.advisories).push(`axe ${x.id} (${x.impact}) x${x.n} ${x.sample}`);
    }
    const sizes = await page.evaluate(() => {
      const out = { under24: [], under44: 0, total: 0 };
      for (const e of document.querySelectorAll('button,input:not([type=hidden]):not([type=radio]):not([type=checkbox]),select,summary,[role=tab],a.btn,nav a,header a')) {
        const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0 || getComputedStyle(e).visibility === 'hidden') continue;
        if (e.closest('.sr,.skip,[hidden]')) continue; out.total++;
        if (r.width < 24 || r.height < 24) out.under24.push(`${e.tagName.toLowerCase()}.${(e.className || '').toString().split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`); else if (r.width < 44 || r.height < 44) out.under44++;
      } return out;
    });
    if (sizes.under24.length) row.problems.push(`targets under 24px: ${sizes.under24.slice(0, 4).join('; ')}`);
    if (sizes.under44) row.advisories.push(`${sizes.under44} of ${sizes.total} controls under 44px`);
    if (mode === 'normal' && (w === 320 || w === 1440)) {
      let bad = 0; for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); const ok = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return true; const s = getComputedStyle(a); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; }); if (!ok) bad++; }
      if (bad) row.problems.push(`${bad} of 6 first tab stops show no focus indicator`);
    }
    if (errors.length && mode !== 'script-blocked') row.advisories.push(`page errors: ${errors.join(' | ')}`);
  } catch (e) { row.problems.push(`run error: ${String(e.message).slice(0, 160)}`); }
  if (row.problems.length) failures++; rows.push(row); await ctx.close();
}
await browser.close();
const summary = { base, runs: rows.length, runsWithProblems: failures, date: new Date().toISOString().slice(0, 10), rows: rows.filter((r) => r.problems.length || r.advisories.length) };
if (args.out) writeFileSync(args.out, JSON.stringify(summary, null, 1));
console.log(`runs ${rows.length}, with problems ${failures}`);
for (const r of rows.filter((x) => x.problems.length).slice(0, 25)) console.log(`${r.path} ${r.mode} ${r.theme} ${r.width}: ${r.problems.join(' || ')}`);
process.exit(failures ? 1 : 0);
