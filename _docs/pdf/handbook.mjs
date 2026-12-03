// Composes the five handbook PDFs from _docs/handbook/*.md and builds them.
//   cd _docs/pdf && node handbook.mjs            # compose + build all five into ./published
//   node handbook.mjs --compose-only             # only write .compose/HB-0N.md
//   node handbook.mjs --doc HB-03                # one PDF
//   Entries with `section: {file, heading}` (e.g. HB-06C, the counsel pack) are built from ONE `## ` section of a handbook file; its `### ` headings become chapters;
//   `revision`, `owner` and `audience` in the manifest entry replace the handbook defaults. They are built without full-page dividers.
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
// PDFs leave the repository (Drive): drop personal names, live hosts, account ids and demo phone numbers.
function redact(t) {
  return t.replace(/Dr\.? Ahmed Shall('s)?( Group)?/g, (m, s) => 'the pilot clinic' + (s ? "'s" : ''))
    .replace(/Dr\.? Ahmed('s)?/g, (m, s) => 'the pilot clinic' + (s ? "'s" : ''))
    .replace(/\b[a-z0-9]{12,14}\.cloudfront\.net\/?/g, '[live Clinic host]')
    .replace(/DR_AHMED_/g, 'PILOT_')
    .replace(/\b990597228737\b/g, '[AWS account]')
    .replace(/\+2010000\d{5}/g, '[demo phone]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[e-mail]');
}
function clean(text) {
  // [label](relative/path) -> label ; keep http links
  return redact(text).replace(/\[([^\]]+)\]\((?!https?:)[^)]+\)/g, '$1').replace(/\.\.\/\.\.\//g, '').replace(/\.\.\//g, '_docs/');
}

fs.mkdirSync(path.join(here, '.compose'), { recursive: true });
const jobs = manifest.docs.filter((d) => (d.handbook || d.compose || d.section) && (!only || d.code === only));
for (const d of jobs.filter((x) => x.section)) {
  const t = fs.readFileSync(path.join(repo, d.section.file), 'utf8');
  const a = t.indexOf(d.section.heading); if (a < 0) throw new Error(`${d.code}: heading not found in ${d.section.file}`);
  const b = t.indexOf('\n## ', a + d.section.heading.length);
  const body = clean(t.slice(t.indexOf('\n', a) + 1, b < 0 ? undefined : b));
  const [intro, ...chapters] = body.split(/\n### /);
  const out = [`# ${d.code} — ${d.title}`, `Revision: ${d.revision ?? `Rev 1.0 · ${today}`}`, `Owner role: ${d.owner ?? 'Founder'}. Audience: ${d.audience ?? 'Founder'}.`, `Subtitle: ${d.subtitle}`, '', `## 01 ${d.introTitle ?? 'Purpose and status'}`, '', intro.trim(), ''];
  chapters.forEach((c, i) => { const nl = c.indexOf('\n'); out.push(`## ${String(i + 2).padStart(2, '0')} ${c.slice(0, nl).trim()}`, '', c.slice(nl + 1).trim(), ''); });
  fs.writeFileSync(path.join(here, '.compose', `${d.code}.md`), out.join('\n'));
  console.log(`composed ${d.code}`);
}
for (const d of jobs.filter((x) => !x.section)) {
  const out = [`# ${d.code} — ${d.title}`, d.compose ? `Revision: Rev 3.1 · Engine volume, ${today} (status update chapter first)` : `Revision: Rev 3.0 · Handbook edition, ${today} (supersedes the Rev 2.8 volumes for status; the KX volumes remain the product requirements)`, 'Owner role: Founder office and engineering', 'Audience: Founder, engineering, counsel, operations', `Subtitle: ${d.subtitle}`, 'Tags: Kiorex · Kiorly · Handbook · Status labels: BUILT, FIXTURE_TESTED, SIMULATED, OFF, UNVERIFIED', ''];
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
const full = jobs.filter((j) => !j.section); const sections = jobs.filter((j) => j.section);
let status = 0;
if (full.length) status ||= spawnSync('node', ['build.mjs', '--doc', full.map((j) => j.code).join(','), '--out', pub], { cwd: here, stdio: 'inherit' }).status ?? 1;
if (sections.length) status ||= spawnSync('node', ['build.mjs', '--doc', sections.map((j) => j.code).join(','), '--out', pub, '--no-dividers'], { cwd: here, stdio: 'inherit' }).status ?? 1;
process.exit(status);
