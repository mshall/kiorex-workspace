// Composes the five handbook PDFs from _docs/handbook/*.md and builds them.
//   cd _docs/pdf && node handbook.mjs            # compose + build all five into ./published
//   node handbook.mjs --compose-only             # only write .compose/HB-0N.md
//   node handbook.mjs --doc HB-03                # one PDF
// The handbook Markdown is never modified. Relative file links are reduced to their text (they do not work in a PDF).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'docs.manifest.json'), 'utf8'));
const args = process.argv.slice(2);
const only = args.includes('--doc') ? args[args.indexOf('--doc') + 1].toUpperCase() : null;
const hbDir = path.join(repo, '_docs/handbook');
const files = fs.readdirSync(hbDir).filter((f) => /^\d\d_.*\.md$/.test(f));
const byNum = Object.fromEntries(files.map((f) => [f.slice(0, 2), f]));
const dt = new Date();
const today = `${dt.getDate()} ${dt.toLocaleString('en-GB', { month: 'long' })} ${dt.getFullYear()}`;

function demote(text, by) {
  let fence = false;
  return text.split('\n').map((ln) => {
    if (/^\s*```/.test(ln)) fence = !fence;
    return !fence && /^#{1,5} /.test(ln) ? '#'.repeat(by) + ln : ln;
  }).join('\n');
}
function clean(text) {
  // [label](relative/path) -> label ; keep http links
  return text.replace(/\[([^\]]+)\]\((?!https?:)[^)]+\)/g, '$1').replace(/\.\.\/\.\.\//g, '').replace(/\.\.\//g, '_docs/');
}

fs.mkdirSync(path.join(here, '.compose'), { recursive: true });
const jobs = manifest.docs.filter((d) => (d.handbook || d.compose) && (!only || d.code === only));
for (const d of jobs) {
  const out = [`# ${d.code} — ${d.title}`, `Revision: Rev 3.0 · Handbook edition, ${today} (supersedes the Rev 2.8 volumes for status; the KX volumes remain the product requirements)`, 'Owner role: Founder office and engineering', 'Audience: Founder, engineering, counsel, operations', `Subtitle: ${d.subtitle}`, 'Tags: Kiorex · Kiorly · Handbook · Status labels: BUILT, FIXTURE_TESTED, SIMULATED, OFF, UNVERIFIED', ''];
  const parts = d.handbook ? d.handbook.map((n) => { const f = byNum[n]; if (!f) throw new Error(`handbook ${n} missing`); return [n, path.join(hbDir, f)]; }) : d.compose.map((c, i) => [String(i + 1).padStart(2, '0'), path.join(repo, c)]);
  for (const [n, file] of parts) {
    let t = fs.readFileSync(file, 'utf8');
    const m = /^# (.+)\n/.exec(t); const title = m ? m[1].trim() : path.basename(file);
    t = t.replace(/^# .+\n/, '');
    // drop the italic provenance line only when it is a link list; keep status line
    t = demote(clean(t), 1);
    out.push(`## ${n} ${title}`, '', t.trim(), '');
  }
  fs.writeFileSync(path.join(here, '.compose', `${d.code}.md`), out.join('\n'));
  console.log(`composed ${d.code}`);
}
if (args.includes('--compose-only')) process.exit(0);
const pub = path.join(here, 'published');
const r = spawnSync('node', ['build.mjs', '--doc', jobs.map((j) => j.code).join(','), '--out', pub], { cwd: here, stdio: 'inherit' });
process.exit(r.status ?? 1);
