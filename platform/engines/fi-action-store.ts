// Persistence for the Business Action Center: a store contract, a memory reference and a Postgres adapter over the same pg-style TenantSql port as provider-host.
// The product owns the database and applies the additive DDL (with RLS). Invariants live in the database too: one item per finding per organisation,
// append-only history, realised value only on VERIFIED, approver never the recommender.
import { ActionError, applyCommand, detectionEvent, escalateIfOverdue, openAction, type ActionEvent, type ActionItem, type Actor, type Command } from "./fi-action-center.ts";
import type { Finding } from "./fi-detectors.ts";
import type { Sql, TenantSql } from "./provider-host.ts";

export interface DetectOutcome { id: string; created: boolean; reopened: boolean }
export interface ActionStore {
  /** Idempotent per (org, dedupeKey). A VERIFIED item seen again with NEW evidence is reopened. */
  detect(orgRef: string, finding: Finding, o: { id: string; now: string }): Promise<DetectOutcome>;
  get(orgRef: string, id: string): Promise<ActionItem | null>;
  list(orgRef: string): Promise<ActionItem[]>;
  events(orgRef: string, id: string): Promise<ActionEvent[]>;
  /** Applies one command atomically with its history event. `expectedVersion` guards against a stale screen. */
  run(orgRef: string, id: string, cmd: Command, actor: Actor, now: string, expectedVersion?: number): Promise<ActionItem>;
  /** Records one escalation per overdue item per day (the product's daily job). Returns how many were escalated. */
  escalateOverdue(orgRef: string, now: string): Promise<number>;
}

const evidenceKeys = (xs: ActionItem["evidence"]) => new Set(xs.map((e) => JSON.stringify([e.sourceType, e.sourceId])));
const hasNewEvidence = (item: ActionItem, f: Finding) => { const known = evidenceKeys(item.evidence); return [...evidenceKeys(f.evidence)].some((k) => !known.has(k)); };
const systemReopen = (item: ActionItem, f: Finding, now: string) => {
  const r = applyCommand(item, { type: "reopen", reason: "the same finding recurred with new evidence" }, { id: "system", orgRef: item.orgRef, permissions: ["fi.action.verify"] }, now);
  r.item.evidence = [...item.evidence, ...f.evidence]; r.event.data.newEvidence = f.evidence;
  return r;
};
const check = (item: ActionItem, expected?: number) => { if (expected !== undefined && item.version !== expected) throw new ActionError("VERSION_CONFLICT", `expected ${expected}, current ${item.version}`); };

export class MemoryActionStore implements ActionStore {
  private readonly items = new Map<string, ActionItem>();
  private readonly log: ActionEvent[] = [];
  private key(orgRef: string, id: string) { return JSON.stringify([orgRef, id]); }
  async detect(orgRef: string, f: Finding, o: { id: string; now: string }) {
    const found = [...this.items.values()].find((i) => i.orgRef === orgRef && i.dedupeKey === f.dedupeKey);
    if (!found) { const item = openAction(f, { ...o, orgRef }); this.items.set(this.key(orgRef, item.id), item); this.log.push(detectionEvent(item)); return { id: item.id, created: true, reopened: false }; }
    if (found.status !== "VERIFIED" || !hasNewEvidence(found, f)) return { id: found.id, created: false, reopened: false };
    const r = systemReopen(found, f, o.now); this.items.set(this.key(orgRef, found.id), r.item); this.log.push(r.event);
    return { id: found.id, created: false, reopened: true };
  }
  async get(orgRef: string, id: string) { const i = this.items.get(this.key(orgRef, id)); return i ? structuredClone(i) : null; }
  async list(orgRef: string) { return [...this.items.values()].filter((i) => i.orgRef === orgRef).map((i) => structuredClone(i)); }
  async events(orgRef: string, id: string) { return this.log.filter((e) => e.orgRef === orgRef && e.actionId === id); }
  async run(orgRef: string, id: string, cmd: Command, actor: Actor, now: string, expectedVersion?: number) {
    const item = this.items.get(this.key(orgRef, id));
    if (!item) throw new ActionError("NOT_FOUND");
    check(item, expectedVersion);
    const r = applyCommand(item, cmd, actor, now);
    this.items.set(this.key(orgRef, id), r.item); this.log.push(r.event);
    return structuredClone(r.item);
  }
  async escalateOverdue(orgRef: string, now: string) {
    let n = 0;
    for (const [key, item] of this.items) {
      const r = item.orgRef === orgRef ? escalateIfOverdue(item, now) : null;
      if (r) { this.items.set(key, r.item); this.log.push(r.event); n++; }
    }
    return n;
  }
}

/** Reference migration (Postgres). Additive and re-runnable. `body` is the item; the extra columns exist so the database can enforce the invariants. */
export const FI_ACTION_DDL = `
create table if not exists fi_action (
  org_id text not null, id text not null, dedupe_key text not null, status text not null, version int not null check (version > 0),
  realised_minor bigint, recommender_id text, approver_id text, body jsonb not null, updated_at timestamptz not null default now(),
  primary key (org_id, id),
  constraint fi_action_one_per_finding unique (org_id, dedupe_key),
  constraint fi_action_realised_only_verified check (realised_minor is null or status = 'VERIFIED'),
  constraint fi_action_maker_checker check (approver_id is null or approver_id is distinct from recommender_id)
);
create table if not exists fi_action_event (
  org_id text not null, action_id text not null, seq int not null, type text not null, actor_id text not null, at timestamptz not null,
  from_status text, to_status text, data jsonb not null default '{}',
  primary key (org_id, action_id, seq),
  foreign key (org_id, action_id) references fi_action (org_id, id)
);
create or replace function fi_action_event_append_only() returns trigger language plpgsql as $$ begin raise exception 'fi_action_event is append-only'; end $$;
drop trigger if exists fi_action_event_no_change on fi_action_event;
create trigger fi_action_event_no_change before update or delete on fi_action_event for each row execute function fi_action_event_append_only();
`;
/** Apply after the DDL with your tenant setting name. Grant the application role select/insert/update on fi_action and select/insert on fi_action_event only. */
export const FI_ACTION_RLS = (setting = "app.org_id") => {
  if (!/^[a-z_]+\.[a-z_]+$/.test(setting)) throw new Error("invalid setting name");
  return ["fi_action", "fi_action_event"].map((t) => `
alter table ${t} enable row level security;
drop policy if exists tenant_isolation on ${t};
create policy tenant_isolation on ${t} using (org_id = current_setting('${setting}', true)) with check (org_id = current_setting('${setting}', true));`).join("\n");
};

const cols = (i: ActionItem) => [i.status, i.version, i.realisedMinor, i.recommenderId, i.approverId, JSON.stringify(i)];
const insertEvent = (q: Sql, e: ActionEvent) => q("insert into fi_action_event(org_id,action_id,seq,type,actor_id,at,from_status,to_status,data) values($1,$2,$3,$4,$5,$6,$7,$8,$9)", [e.orgRef, e.actionId, e.seq, e.type, e.actorId, e.at, e.from, e.to, JSON.stringify(e.data)]);
/** The guard on the previous version makes concurrent writers lose instead of overwriting; the event insert shares the transaction. */
async function save(q: Sql, item: ActionItem, event: ActionEvent) {
  const u = await q("update fi_action set status=$3, version=$4, realised_minor=$5, recommender_id=$6, approver_id=$7, body=$8, updated_at=now() where org_id=$1 and id=$2 and version=$9", [item.orgRef, item.id, ...cols(item), item.version - 1]);
  if (u.rowCount !== 1) throw new ActionError("VERSION_CONFLICT");
  await insertEvent(q, event);
}

export class PgActionStore implements ActionStore {
  private readonly t: TenantSql;
  constructor(t: TenantSql) { this.t = t; }
  async detect(orgRef: string, f: Finding, o: { id: string; now: string }) {
    return this.t(orgRef, async (q) => {
      const item = openAction(f, { ...o, orgRef });
      const ins = await q("insert into fi_action(org_id,id,dedupe_key,status,version,realised_minor,recommender_id,approver_id,body) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (org_id, dedupe_key) do nothing", [orgRef, item.id, item.dedupeKey, ...cols(item)]);
      if (ins.rowCount) { await insertEvent(q, detectionEvent(item)); return { id: item.id, created: true, reopened: false }; }
      const found = (await q("select body from fi_action where org_id=$1 and dedupe_key=$2 for update", [orgRef, f.dedupeKey])).rows[0].body as ActionItem;
      if (found.status !== "VERIFIED" || !hasNewEvidence(found, f)) return { id: found.id, created: false, reopened: false };
      const r = systemReopen(found, f, o.now); await save(q, r.item, r.event);
      return { id: found.id, created: false, reopened: true };
    });
  }
  async get(orgRef: string, id: string) { return this.t(orgRef, async (q) => ((await q("select body from fi_action where org_id=$1 and id=$2", [orgRef, id])).rows[0]?.body as ActionItem | undefined) ?? null); }
  async list(orgRef: string) { return this.t(orgRef, async (q) => (await q("select body from fi_action where org_id=$1 order by id", [orgRef])).rows.map((r) => r.body as ActionItem)); }
  async events(orgRef: string, id: string) {
    return this.t(orgRef, async (q) => (await q("select * from fi_action_event where org_id=$1 and action_id=$2 order by seq", [orgRef, id])).rows.map((r): ActionEvent => ({ actionId: r.action_id, orgRef: r.org_id, seq: r.seq, type: r.type, actorId: r.actor_id, at: new Date(r.at).toISOString(), from: r.from_status, to: r.to_status, data: r.data })));
  }
  async run(orgRef: string, id: string, cmd: Command, actor: Actor, now: string, expectedVersion?: number) {
    return this.t(orgRef, async (q) => {
      const row = (await q("select body from fi_action where org_id=$1 and id=$2 for update", [orgRef, id])).rows[0];
      if (!row) throw new ActionError("NOT_FOUND");
      const item = row.body as ActionItem;
      check(item, expectedVersion);
      const r = applyCommand(item, cmd, actor, now);
      await save(q, r.item, r.event);
      return r.item;
    });
  }
  async escalateOverdue(orgRef: string, now: string) {
    return this.t(orgRef, async (q) => {
      // FOR UPDATE re-reads a row another job just escalated, so the once-per-day rule holds under concurrency
      const rows = (await q("select body from fi_action where org_id=$1 and status not in ('VERIFIED','DISMISSED','COMPENSATED') and body->>'dueAt' < $2 order by id for update", [orgRef, now])).rows;
      let n = 0;
      for (const row of rows) { const r = escalateIfOverdue(row.body as ActionItem, now); if (r) { await save(q, r.item, r.event); n++; } }
      return n;
    });
  }
}
