// Static route inventory from each product's origin/main. A listed route is source evidence only, not proof it renders.
//   node route-inventory.mjs <workspace root>  > routes.tsv
import { execFileSync } from 'node:child_process';
const root = process.argv[2] ?? '../../../../..';
const git = (repo, ...a) => execFileSync('git', ['-C', `${root}/${repo}`, ...a], { encoding: 'utf8', maxBuffer: 64e6 });
const show = (repo, f) => git(repo, 'show', `origin/main:${f}`);
const files = (repo, dir) => git(repo, 'ls-tree', '-r', '--name-only', 'origin/main', '--', dir).split('\n').filter(Boolean);
const rows = [];
const add = (app, repo, route, file, guard) => rows.push({ app, repo, sha: git(repo, 'rev-parse', '--short=8', 'origin/main').trim(), route, file, guard });

// React Router JSX and object routers. Guard is read from the same line; "none seen" is not proof of a public route.
function reactRoutes(app, repo, file) {
  for (const line of show(repo, file).split('\n')) {
    const m = line.match(/<Route\b[^>]*?\bpath=["']([^"']+)["']/) ?? line.match(/<Route\s+(index)\b/) ?? line.match(/(?:^|[{,]\s*)path:\s*["']([^"']*)["']/) ?? line.match(/(?:^|\{\s*)(index):\s*true/);
    if (!m) continue;
    const g = line.match(/guard\(|ProtectedRoute|RequireOps|[A-Z][A-Za-z]*Gate\b/g);
    const flag = line.match(/\{(\w+)\s*&&\s*<Route/);
    add(app, repo, m[1], file, [...new Set(g ?? [])].join('+') || (flag ? `conditional:${flag[1]}` : 'none seen on line'));
  }
}
reactRoutes('kiorex-web', 'kiorex-platform', 'apps/web/src/App.tsx');
reactRoutes('kiorex-ops', 'kiorex-platform', 'apps/ops/src/App.tsx');
reactRoutes('kiorly-clinic', 'clinics-management', 'apps/web/src/app/router.tsx');
reactRoutes('kiorly-pharmacy', 'kiorly-pharmacy', 'apps/web/src/app/App.tsx');
reactRoutes('kiorly-lab', 'kiorly-lab', 'apps/web/src/app/App.tsx');
reactRoutes('passport', 'kiorex-account', 'apps/passport-ui/src/App.tsx');

// Expo router: one route per screen file.
for (const [app, repo, dir] of [['kiorex-mobile', 'kiorex-platform', 'apps/mobile/app'], ['kiorly-staff', 'kiorly', 'app']]) {
  for (const f of files(repo, dir)) {
    if (!/\.tsx$/.test(f) || /\/_layout|\+not-found|\+html|\.test\./.test(f)) continue;
    add(app, repo, f.slice(dir.length).replace(/\.tsx$/, '').replace(/\/index$/, '') || '/', f, 'see layout');
  }
}
// Vanilla hash-routed apps: one entry per view module or declared navigation id.
for (const f of files('kiorly-dental', 'apps/dental-web/public/js/views')) add('kiorly-dental', 'kiorly-dental', `#/${f.split('/').pop().replace('.js', '')} (view)`, f, 'session');
const radHtml = show('kiorly-radiology', 'apps/web/public/index.html');
for (const id of new Set([...radHtml.matchAll(/data-tab="([\w-]+)"/g)].map((m) => m[1]))) add('kiorly-radiology', 'kiorly-radiology', ` (tab)`, 'apps/web/public/index.html', 'session');
for (const f of files('kiorly-radiology', 'apps/web/public')) if (f.endsWith('.html')) add('kiorly-radiology', 'kiorly-radiology', `/${f.split('/').pop()}`, f, 'none seen');
add('kiorly-home', 'kiorex-account', '/', 'apps/kiorly-home/src/App.tsx', 'signed-out and signed-in states');

console.log('app\trepo\tsha\troute\tsource\tguard');
for (const r of rows) console.log([r.app, r.repo, r.sha, r.route, r.file, r.guard].join('\t'));
const by = {};
for (const r of rows) by[r.app] = (by[r.app] ?? 0) + 1;
console.error(rows.length, JSON.stringify(by));
