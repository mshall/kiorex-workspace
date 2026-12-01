// Verifies that every ```mermaid block in the given Markdown files / folders renders (headless Chromium + mermaid).
//   node check-mermaid.mjs [paths...]      default: _docs (handbook and domain docs), exit 1 on any failure
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/pdf.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const roots = (process.argv.slice(2).length ? process.argv.slice(2) : ['_docs']).map((p) => path.resolve(repo, p));
const files = [];
(function walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) { if (/node_modules|test-flow|\/pdf$|\.git/.test(p)) return; fs.readdirSync(p).forEach((f) => walk(path.join(p, f))); }
  else if (p.endsWith('.md')) files.push(p);
})(roots[0] && roots.length === 1 ? roots[0] : repo);
if (roots.length > 1) { files.length = 0; roots.forEach((r) => (fs.statSync(r).isDirectory() ? (function w(p) { fs.readdirSync(p).forEach((f) => { const q = path.join(p, f); if (fs.statSync(q).isDirectory()) { if (!/node_modules|test-flow|\.git/.test(q)) w(q); } else if (q.endsWith('.md')) files.push(q); }); })(r) : files.push(r))); }
const blocks = [];
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8'); const re = /```mermaid\n([\s\S]*?)```/g; let m; let i = 0;
  while ((m = re.exec(t))) blocks.push({ file: path.relative(repo, f), n: ++i, code: m[1] });
}
const browser = await launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ path: path.join(here, 'node_modules/mermaid/dist/mermaid.min.js') });
await page.evaluate(() => window.mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' }));
let bad = 0;
for (const b of blocks) {
  const r = await page.evaluate(async (code) => { try { const o = await window.mermaid.render('m' + Math.random().toString(36).slice(2), code); return o.svg.includes('Syntax error') ? 'syntax error svg' : 'ok'; } catch (e) { return String(e.message || e).split('\n')[0]; } }, b.code);
  if (r !== 'ok') { bad++; console.log(`FAIL ${b.file} block ${b.n}: ${r}`); }
}
await browser.close();
console.log(`${blocks.length} mermaid blocks in ${new Set(blocks.map((b) => b.file)).size} files, ${bad} failed`);
process.exit(bad ? 1 : 0);
