// Shared outbox / inbox runtime (platform/engines) on a REAL Postgres with parallel workers, injected sender and receiver
// crashes, plus audit hash-chain tamper tests. Throwaway database on 127.0.0.1:55777 only. usage: node queue-audit-drill.mjs [events]
import { createRequire } from "node:module";
import crypto from "node:crypto";
import { enqueueOnce, deliverDue, replayFailed } from "../../engines/outbox-runner.ts";
import { InboxRunner } from "../../engines/inbox-runner.ts";
import { sealAudit, verifyAudit } from "../../engines/audit-chain.ts";
import { rng } from "../sim/rng.mjs";
const { Pool } = createRequire("/Users/shall/Documents/Peraonal/Work/kiorex-v2/e2e/package.json")("pg");

const URL = "postgresql://postgres:qual@127.0.0.1:55777/postgres";
const pool = new Pool({ connectionString: URL, max: 40 });
const q = (s, p, c = pool) => c.query(s, p);
const N = Number(process.argv[2] ?? 3000), r = rng(7);
await q(`drop schema if exists qd cascade; create schema qd;
  create table qd.biz(id text primary key, org text not null);
  create table qd.outbox(id text primary key, org text, type text, dedupe text, payload jsonb, status text default 'PENDING', attempts int default 0, next timestamptz, err text, unique(org,dedupe));
  create table qd.inbox(consumer text, event_id text, org text, type text, state text, attempts int, next timestamptz, err text, payload jsonb, primary key(consumer,event_id));
  create table qd.effect(n bigserial primary key, event_id text, org text);`);

const outbox = {
  async findByDedupe(org, k, tx) { return (await q(`select id from qd.outbox where org=$1 and dedupe=$2`, [org, k], tx ?? pool)).rows[0] ?? null; },
  async insert(x, tx) { await q(`insert into qd.outbox(id,org,type,dedupe,payload) values($1,$2,$3,$4,$5)`, [x.id, x.orgId, x.type, x.dedupeKey, x.payload], tx ?? pool); },
  async findDue(now, limit) { return (await q(`select id, org "orgId", type, payload, attempts from qd.outbox where status='PENDING' and (next is null or next<=$1) order by random() limit $2`, [now, limit])).rows; },
  async claim(id, now, until) { return (await q(`update qd.outbox set next=$3 where id=$1 and status='PENDING' and (next is null or next<=$2)`, [id, now, until])).rowCount === 1; },
  async markSent(id, _at, a) { await q(`update qd.outbox set status='SENT', attempts=$2 where id=$1`, [id, a]); },
  async markFailed(id, a, next, e, dead) { await q(`update qd.outbox set status=$5, attempts=$2, next=$3, err=$4 where id=$1`, [id, a, next, e, dead ? "FAILED" : "PENDING"]); },
  async resetFailed(org, ids, now) { return (await q(`update qd.outbox set status='PENDING', attempts=0, next=$3, err=null where org=$1 and id=any($2) and status='FAILED'`, [org, ids, now])).rowCount; },
  isDuplicateError: (e) => e?.code === "23505",
};
const inbox = {
  async find(_o, c, id) { const x = (await q(`select org "orgId", consumer, event_id "eventId", type "eventType", state, attempts, next "nextAttemptAt", err "lastError", payload from qd.inbox where consumer=$1 and event_id=$2`, [c, id])).rows[0]; return x ?? null; },
  async save(x) { await q(`insert into qd.inbox values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict(consumer,event_id) do update set state=$5, attempts=$6, next=$7, err=$8`, [x.consumer, x.eventId, x.orgId, x.eventType, x.state, x.attempts, x.nextAttemptAt, x.lastError, x.payload]); },
  async applyOnce(e, prev, attempts, handler) {
    const c = await pool.connect();
    try {
      await c.query("begin");
      const claim = prev
        ? await q(`update qd.inbox set state='PROCESSED', attempts=$3 where consumer=$1 and event_id=$2 and state='FAILED' and attempts=$4`, [e.consumer, e.eventId, attempts, prev.attempts], c)
        : await q(`insert into qd.inbox(consumer,event_id,org,type,state,attempts,next,payload) values($1,$2,$3,$4,'PROCESSED',$5,now(),$6) on conflict do nothing`, [e.consumer, e.eventId, e.orgId, e.eventType, attempts, e.payload], c);
      if (claim.rowCount !== 1) { await c.query("rollback"); return { status: "DUPLICATE" }; }
      const result = await handler(c); await c.query("commit"); return { status: "APPLIED", result };
    } catch (err) { await c.query("rollback"); throw err; } finally { c.release(); }
  },
  async resetDead(o, cons, ids) { return (await q(`update qd.inbox set state='FAILED', attempts=0, next=now() where org=$1 and consumer=$2 and event_id=any($3) and state='DEAD'`, [o, cons, ids])).rowCount; },
  isDuplicateError: (e) => e?.code === "23505",
};

// 1. enqueue inside business transactions; 10% of transactions abort after enqueueing
const validate = () => ({ valid: true });
let committed = 0, aborted = 0;
const t0 = performance.now();
for (let i = 0; i < N; i += 20) {
  await Promise.all(Array.from({ length: Math.min(20, N - i) }, async (_, j) => {
    const k = i + j, org = `org${k % 5}`, abort = r.chance(0.1), c = await pool.connect();
    try {
      await c.query("begin"); await q(`insert into qd.biz values($1,$2)`, [`b${k}`, org], c);
      await enqueueOnce(outbox, { orgId: org, type: "T", aggregateType: "x", aggregateId: `b${k}`, target: "peer", dedupeKey: `b${k}`, data: {} }, { validate, newId: () => crypto.randomUUID() }, c);
      await c.query(abort ? "rollback" : "commit"); abort ? aborted++ : committed++;
    } finally { c.release(); }
  }));
}
// 2. deliver with 8 workers; sender crashes after the receiver applied (10%), receiver fails transiently (10%)
const receiver = new InboxRunner(inbox, { retry: { maxAttempts: 8, baseMs: 5, capMs: 20, random: r } });
let deliveries = 0, redeliveries = 0;
const send = async (row) => {
  const out = await receiver.deliver({ orgId: row.orgId, consumer: "peer", eventId: row.id, eventType: row.type, payload: row.payload }, async (tx, e) => {
    if (r.chance(0.1)) throw new Error("receiver transient");
    await q(`insert into qd.effect(event_id,org) values($1,$2)`, [e.eventId, e.orgId], tx);
  });
  deliveries++; if (out === "DUPLICATE_IGNORED") redeliveries++;
  if (out !== "APPLIED" && out !== "DUPLICATE_IGNORED") throw new Error(out);
  if (r.chance(0.1)) throw new Error("sender crashed before markSent");
};
const policy = { maxAttempts: 8, leaseMs: 5000, backoffMs: () => 30, claim: true };
const start = performance.now();
for (;;) {
  await Promise.all(Array.from({ length: 8 }, () => deliverDue(outbox, send, { policy, limit: 100 })));
  const left = (await q(`select count(*)::int c from qd.outbox where status='PENDING'`)).rows[0].c;
  if (!left) break;
  await new Promise((s) => setTimeout(s, 20));
}
const drainMs = performance.now() - start;
const one = async (s) => (await q(s)).rows[0].c;
const queue = {
  events: N, committed, abortedTransactions: aborted,
  outboxRows: await one(`select count(*)::int c from qd.outbox`),
  orphanOutboxRowsFromAbortedTx: await one(`select count(*)::int c from qd.outbox o where not exists(select 1 from qd.biz b where b.id=o.dedupe)`),
  committedWithoutOutboxRow: await one(`select count(*)::int c from qd.biz b where not exists(select 1 from qd.outbox o where o.dedupe=b.id)`),
  appliedEffects: await one(`select count(*)::int c from qd.effect`),
  duplicatedEffects: await one(`select count(*)::int c from (select event_id from qd.effect group by 1 having count(*)>1) x`),
  crossOrgEffects: await one(`select count(*)::int c from qd.effect e join qd.outbox o on o.id=e.event_id where o.org<>e.org`),
  sentWithoutEffect: await one(`select count(*)::int c from qd.outbox o where status='SENT' and not exists(select 1 from qd.effect e where e.event_id=o.id)`),
  deadOutbound: await one(`select count(*)::int c from qd.outbox where status='FAILED'`),
  deadInbound: await one(`select count(*)::int c from qd.inbox where state='DEAD'`),
  deliveries, duplicateDeliveriesAbsorbed: redeliveries, enqueueMs: Math.round(start - t0), drainMs: Math.round(drainMs), eventsPerSecond: Math.round(committed / (drainMs / 1000)),
};
// 3. one org cannot replay another org's dead letters
await q(`update qd.outbox set status='FAILED' where id in (select id from qd.outbox where org='org1' limit 5)`);
const ids = (await q(`select id from qd.outbox where status='FAILED' and org='org1'`)).rows.map((x) => x.id);
queue.crossOrgReplayReset = (await replayFailed(outbox, "org2", ids)).reset;
queue.ownOrgReplayReset = (await replayFailed(outbox, "org1", ids)).reset;

// 4. audit chain tamper detection
const base = Array.from({ length: 500 }, (_, i) => ({ id: `a${String(i).padStart(4, "0")}`, orgId: "o", actorId: "u", action: "x", entityType: "y", entityId: String(i), meta: { v: i }, at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)) }));
const mk = () => {
  const s = { data: structuredClone(base), cps: [],
    async checkpoints() { return s.cps; }, async latestCheckpoint() { return s.cps.at(-1) ?? null; },
    async *rows(_o, after, upTo) { const k = (x) => `${x.at.toISOString()}|${x.id}`; for (const x of [...s.data].sort((a, b) => k(a).localeCompare(k(b)))) { if (after && k(x) <= k(after)) continue; if (upTo && k(x) > k(upTo)) continue; yield x; } },
    async insertCheckpoint(_o, cp) { s.cps.push(cp); return "CREATED"; } };
  return s;
};
const cases = {
  untouched: () => {},
  editRow: (s) => { s.data[50].meta = { v: -1 }; },
  deleteRow: (s) => { s.data.splice(50, 1); },
  insertBackdatedRow: (s) => { s.data.push({ ...s.data[10], id: "a0010b" }); },
  deleteSealedCheckpointMiddle: (s) => { s.cps.splice(0, 1); },
  truncateNewestCheckpointAndRows: (s) => { s.cps.pop(); s.data.length = 250; },
};
const audit = {};
for (const [name, tamper] of Object.entries(cases)) {
  const s = mk(); const all = s.data; s.data = all.slice(0, 250);
  await sealAudit(s, "o", { marginMs: 0 }); s.data = all; await sealAudit(s, "o", { marginMs: 0 });
  tamper(s);
  const v = await verifyAudit(s, "o");
  audit[name] = { detected: (v.failures?.length ?? 0) > 0 || v.ok === false, reasons: [...new Set((v.failures ?? []).map((f) => f.reason))] };
}
console.log(JSON.stringify({ queue, audit }, null, 1));
await q(`drop schema qd cascade`); await pool.end();
