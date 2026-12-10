// Proof that no part of the master prompt is dropped. The prompt is private, so pass its path:
//   node check-coverage.mjs /path/to/master-prompt.md
// Fails if any content line (not blank, heading, table rule or table header) has no requirement row,
// or if a status file names an unknown id.
import { readFileSync, existsSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const rows = readFileSync(new URL('requirements.tsv', here), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
const covered = new Set();
for (const [, span] of rows) {
  const [a, b = a] = span.split('-').map(Number);
  for (let n = a; n <= b; n++) covered.add(n);
}
let bad = 0;
const spec = process.argv[2];
if (spec) {
  readFileSync(spec, 'utf8').split('\n').forEach((line, i, all) => {
    const t = line.trim();
    const skip = !t || t.startsWith('#') || t === '---' || /^\|[\s|:-]+$/.test(t)
      || (t.startsWith('|') && /^\|[\s|:-]+$/.test((all[i + 1] ?? '').trim())) || t.startsWith('**Version') || t.startsWith('**Target');
    if (!skip && !covered.has(i + 1)) { console.log(`uncovered line ${i + 1}: ${t.slice(0, 60)}`); bad++; }
  });
}
const ids = new Set(rows.map((r) => r[0]));
const count = {};
for (const owner of ['landing', 'cards', 'ops']) {
  const file = new URL(`status-${owner}.tsv`, here);
  if (!existsSync(file)) continue;
  for (const l of readFileSync(file, 'utf8').trim().split('\n').slice(1)) {
    const [id, status] = l.split('\t');
    if (!ids.has(id)) { console.log(`status-${owner}: unknown id ${id}`); bad++; }
    count[status] = (count[status] ?? 0) + 1;
  }
}
console.log(`${rows.length} requirements; reported statuses: ${JSON.stringify(count)}; problems: ${bad}`);
process.exit(bad ? 1 : 0);
