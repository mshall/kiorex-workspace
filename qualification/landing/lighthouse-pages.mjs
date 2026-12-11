// Lighthouse (lab) on deployed pages, median of 3. usage: DEPS=… BASE=… node lighthouse-pages.mjs <out.json> <path…>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const require = createRequire(process.env.DEPS + '/package.json');
const lh = await import(pathToFileURL(require.resolve('lighthouse')).href);
const chromeLauncher = await import(pathToFileURL(require.resolve('chrome-launcher')).href);
const [out, ...paths] = process.argv.slice(2);
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new'] });
const rows = [], med = (a) => [...a].sort((x, y) => x - y)[1];
for (const factor of ['mobile', 'desktop']) for (const path of paths) {
  const s = [];
  for (let i = 0; i < 3; i++) s.push((await lh.default(process.env.BASE + path, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices'] }, factor === 'desktop' ? lh.desktopConfig : undefined)).lhr);
  const sc = (c) => Math.round(med(s.map((r) => r.categories[c].score * 100))), a = (id) => med(s.map((r) => r.audits[id].numericValue ?? 0));
  rows.push({ path, factor, performance: sc('performance'), accessibility: sc('accessibility'), bestPractices: sc('best-practices'), lcpMs: Math.round(a('largest-contentful-paint')), cls: +a('cumulative-layout-shift').toFixed(3), blockingMs: Math.round(a('total-blocking-time')), transferKB: Math.round(a('total-byte-weight') / 1024) });
  console.log(JSON.stringify(rows.at(-1)));
}
await chrome.kill();
writeFileSync(out, JSON.stringify(rows, null, 1));
