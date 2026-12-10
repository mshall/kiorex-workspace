// Read-only API latency on the seeded local stack (V4.3 §101): npx tsx perf/read-load.ts [seconds per level] [levels]
// SMALL SYNTHETIC SEED, one machine, load generator on the same machine: a regression baseline, NOT capacity and NOT a deployed
// environment. A route that does not answer 200 once before the run is left out and listed. No writes are sent.
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import pg from 'pg';
import { KIOREX_API, KIORLY_API, PHARMACY_API, LAB_API } from '../src/env.js';
import { staffLogin } from '../src/clients.js';
import { pharmacyStaff, labStaff, patientToken } from '../src/verticals.js';

const SECONDS = Number(process.argv[2] ?? 60), LEVELS = (process.argv[3] ?? '1,10,25').split(',').map(Number);
const ROUTES: Record<string, [string, () => Promise<string>, string[]]> = {
  kiorex: [KIOREX_API, patientToken, ['/me/profile', '/me/prescriptions', '/me/notifications', '/me/lab-orders', '/me/wallet/reports', '/pharmacy/pharmacies', '/lab/tests', '/specialties', '/bookings']],
  clinic: [KIORLY_API, () => staffLogin('physician@kiorly.com'), ['/auth/me', '/clinics', '/patients?pageSize=50', '/appointments?pageSize=50', '/mobile/bootstrap', '/users', '/feature-flags/effective']],
  pharmacy: [PHARMACY_API, () => pharmacyStaff('owner'), ['/auth/me', '/catalogue/drugs', '/prescriptions', '/dispensings', '/inventory/stock', '/kiorex-orders', '/kiorex-orders/settings', '/growth/performance?days=7']],
  lab: [LAB_API, () => labStaff('owner'), ['/auth/me', '/orders', '/catalogue/tests', '/instruments', '/qc/materials', '/patients']],
};

type Target = { product: string; url: string; token: string };
const targets: Target[] = [], skipped: string[] = [];
for (const [product, [base, login, paths]] of Object.entries(ROUTES)) {
  const token = await login();
  for (const p of paths) {
    const r = await fetch(base + p, { headers: { authorization: `Bearer ${token}` } });
    await r.arrayBuffer();
    if (r.status === 200) targets.push({ product, url: base + p, token }); else skipped.push(`${product} ${p} -> ${r.status}`);
  }
}

const db = new pg.Client({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:5433/postgres' });
await db.connect();
const deadlocks = async () => Number((await db.query('select coalesce(sum(deadlocks),0) n from pg_stat_database')).rows[0].n);
const quant = (a: number[], p: number) => Math.round(a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] ?? 0);

const levels = [];
for (const concurrency of LEVELS) {
  const seen: Record<string, { ms: number[]; errors: number; codes: Record<string, number> }> = {};
  const peak = { dbConnections: 0, waitingOnLock: 0, serviceRssMb: 0, serviceCpuPct: 0 };
  const routes: Record<string, number[]> = {};
  const before = await deadlocks();
  const sample = setInterval(async () => {
    const c = (await db.query("select count(*) n, count(*) filter (where wait_event_type='Lock') l from pg_stat_activity where datname is not null")).rows[0];
    const ps = execFileSync('ps', ['-eo', 'rss=,pcpu=,comm=']).toString().split('\n').filter((l) => /node/.test(l)).map((l) => l.trim().split(/\s+/));
    peak.dbConnections = Math.max(peak.dbConnections, Number(c.n)); peak.waitingOnLock = Math.max(peak.waitingOnLock, Number(c.l));
    peak.serviceRssMb = Math.max(peak.serviceRssMb, Math.round(ps.reduce((a, x) => a + Number(x[0]), 0) / 1024));
    peak.serviceCpuPct = Math.max(peak.serviceCpuPct, Math.round(ps.reduce((a, x) => a + Number(x[1]), 0)));
  }, 5000);
  const end = Date.now() + SECONDS * 1000, t0 = Date.now();
  await Promise.all(Array.from({ length: concurrency }, async (_, w) => {
    for (let i = w; Date.now() < end; i++) {
      const t = targets[i % targets.length]!, s = (seen[t.product] ??= { ms: [], errors: 0, codes: {} });
      const at = performance.now(); let code = 0;
      try { const r = await fetch(t.url, { headers: { authorization: `Bearer ${t.token}` }, signal: AbortSignal.timeout(20_000) }); await r.arrayBuffer(); code = r.status; } catch { /* 0 */ }
      const took = performance.now() - at;
      (routes[`${t.product} ${new URL(t.url).pathname.replace('/api/v1', '')}${new URL(t.url).search}`] ??= []).push(took);
      s.ms.push(took); s.codes[code] = (s.codes[code] ?? 0) + 1; if (code !== 200) s.errors++;
    }
  }));
  clearInterval(sample);
  const seconds = (Date.now() - t0) / 1000;
  levels.push({ concurrency, seconds, deadlocks: (await deadlocks()) - before, peak,
    // per route only when asked (PERF_ROUTES=1): CI logs of this repository are public
    slowestRoutes: !process.env.PERF_ROUTES ? undefined : Object.entries(routes).map(([route, a]) => { a.sort((x, y) => x - y); return { route, requests: a.length, p50ms: quant(a, 50), p95ms: quant(a, 95) }; }).sort((x, y) => y.p95ms - x.p95ms).slice(0, 5), products: Object.fromEntries(Object.entries(seen).map(([k, s]) => {
    const ms = s.ms.sort((a, b) => a - b);
    return [k, { requests: ms.length, perSecond: Math.round(ms.length / seconds), p50ms: quant(ms, 50), p95ms: quant(ms, 95), p99ms: quant(ms, 99), errors: s.errors, statusCodes: s.codes }];
  })) });
}
await db.end();
const result = { kind: 'read-only latency baseline', notCapacity: true, commit: process.env.GITHUB_SHA ?? null, machine: `${os.cpus()[0]?.model}, ${os.cpus().length} cores, ${Math.round(os.totalmem() / 2 ** 30)} GB`, routes: targets.length, skipped: process.env.PERF_ROUTES ? skipped : skipped.length, levels };
mkdirSync('../.e2e/perf', { recursive: true });
writeFileSync('../.e2e/perf/read-load.json', JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
if (!targets.length) process.exit(1);
