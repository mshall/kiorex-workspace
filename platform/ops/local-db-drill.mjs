// Gate F local drill (synthetic data, throwaway Postgres on 127.0.0.1:55432, never a live or dev database).
// Usage: node local-db-drill.mjs <tier: launch|growth|scale> . Prints JSON. Refuses any host other than 127.0.0.1:55432.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire("/Users/shall/Documents/Peraonal/Work/kiorex-v2/kiorly-pharmacy/package.json");
const { Pool } = require("pg");
const TIERS = { launch: { orgs: 100, txPerDay: 10000, conc: 100 }, growth: { orgs: 1000, txPerDay: 100000, conc: 1000 }, scale: { orgs: 10000, txPerDay: 1000000, conc: 1000 } };
const t = TIERS[process.argv[2] ?? "launch"]; if (!t) throw new Error("tier");
const URL = "postgresql://postgres:phase0@127.0.0.1:55432/phase0"; if (!URL.includes("127.0.0.1:55432")) throw new Error("refuse");
const pool = new Pool({ connectionString: URL, max: Math.min(t.conc, 80) });
const q = (s, p) => pool.query(s, p);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2); };
const out = { tier: process.argv[2] ?? "launch", params: t };

await q(`truncate "Sale" cascade`); await q(`truncate "Tenant" cascade`);
let T = Date.now();
await q(`insert into "Tenant"(id,name) select 'org'||g,'Org '||g from generate_series(1,$1) g`, [t.orgs]);
await q(`insert into "Sale"(id,"orgId","branchId","idempotencyKey",total,"soldBy","soldAt") select 's'||g,'org'||(1+g%$1),'b1','k'||g,(g%500)+1,'u1',now()-((g%86400)||' seconds')::interval from generate_series(1,$2) g`, [t.orgs, t.txPerDay]);
await q(`analyze "Sale"`); out.seedMs = Date.now() - T;

// 1. tenant-scoped read latency (what the API does), 100 concurrent workers
const lat = []; const ops = 2000; let n = 0;
T = Date.now();
await Promise.all(Array.from({ length: Math.min(t.conc, 80) }, async () => { while (n < ops) { n++; const org = "org" + (1 + Math.floor(Math.random() * t.orgs)); const s = performance.now(); await q(`select id,total,"soldAt" from "Sale" where "orgId"=$1 and "branchId"='b1' order by "soldAt" desc limit 50`, [org]); lat.push(performance.now() - s); } }));
out.read = { ops: lat.length, p50ms: pct(lat, .5), p95ms: pct(lat, .95), p99ms: pct(lat, .99), rps: Math.round(lat.length / ((Date.now() - T) / 1000)) };

// 2. concurrent writes with duplicate idempotency keys: exactly one row per key
const keys = 500, dup = 5; let w = 0; const wl = []; T = Date.now(); let conflicts = 0;
await Promise.all(Array.from({ length: Math.min(t.conc, 80) }, async () => { while (w < keys * dup) { const i = w++; const k = "dupk" + (i % keys); const s = performance.now();
  const r = await q(`insert into "Sale"(id,"orgId","branchId","idempotencyKey",total,"soldBy") values ($1,'org1','b1',$2,10,'u1') on conflict ("orgId","idempotencyKey") do nothing`, ["w" + i, k]); if (r.rowCount === 0) conflicts++; wl.push(performance.now() - s); } }));
const cnt = (await q(`select count(*)::int c from "Sale" where "idempotencyKey" like 'dupk%'`)).rows[0].c;
out.writes = { attempts: keys * dup, rowsCreated: cnt, duplicatesRejected: conflicts, duplicatePostings: cnt - keys, p95ms: pct(wl, .95), wps: Math.round(wl.length / ((Date.now() - T) / 1000)) };

// 3. backup + restore drill (custom-format dump, drop DB, restore, compare checksums); RPO/RTO measured for this dataset only
const sum = async () => (await q(`select (select count(*) from "Sale")::text||'/'||(select count(*) from "Tenant")::text||'/'||(select coalesce(sum(total),0) from "Sale")::text s`)).rows[0].s;
const before = await sum(); T = Date.now();
execFileSync("docker", ["exec", "kx-phase0-pg", "pg_dump", "-U", "postgres", "-Fc", "-f", "/tmp/kx-phase0.dump", "phase0"]); out.dumpMs = Date.now() - T;
await pool.end();
const admin = new Pool({ connectionString: "postgresql://postgres:phase0@127.0.0.1:55432/postgres", max: 1 });
await admin.query(`drop database phase0 with (force)`); await admin.query(`create database phase0`); await admin.end();
T = Date.now(); execFileSync("docker", ["exec", "kx-phase0-pg", "pg_restore", "-U", "postgres", "-d", "phase0", "--no-owner", "/tmp/kx-phase0.dump"], { stdio: "pipe" }); out.restoreMs = Date.now() - T;
const p2 = new Pool({ connectionString: URL, max: 1 }); const after = (await p2.query(`select (select count(*) from "Sale")::text||'/'||(select count(*) from "Tenant")::text||'/'||(select coalesce(sum(total),0) from "Sale")::text s`)).rows[0].s; await p2.end();
out.restore = { before, after, identical: before === after, dumpBytes: +execFileSync("docker", ["exec", "kx-phase0-pg", "stat", "-c", "%s", "/tmp/kx-phase0.dump"]).toString() };
console.log(JSON.stringify(out, null, 1));
