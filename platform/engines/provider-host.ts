// Host contract for the shared provider layer (ADR-100): what a product must supply around providers.* so that no product re-writes it.
//   - SQL-agnostic stores for the audit, idempotency and webhook-replay ports (pg-style `Sql`, tenant-scoped through a `TenantSql` the product implements) with a reference DDL,
//   - the per-organisation choice of adapter and mode behind a store port (provider_settings), secret REFERENCES resolved at call time behind a SecretResolver port,
//   - ProviderHost: adapter selection (OFF = ProviderFlagOff, simulated = the engine fixture, sandbox/live = the named vendor adapter, never a fallback), secret resolution, the runtime call.
// No database driver, no fetch, no process: the product injects `tenantSql`, a transport (makeFetchTransport(fetch)) and its secret sources.
import { ProviderRuntime, type RuntimeDeps } from "./provider-runtime.ts";
import { sanitizeAudit, type AuditEvent, type AuditSink } from "./provider-audit.ts";
import { assertLive } from "./provider-runtime.ts";
import type { IdemRecord, IdempotencyStore, ReplayStore } from "./provider-idempotency.ts";
import type { AdapterDef, FamilyDef } from "./provider-family.ts";
import type { HttpTransport, StreamTransport } from "./provider-transport.ts";
import { ProviderCallError, type Environment, type Mode, type ProviderPort, type Stamped } from "./provider-types.ts";
import type { Http2Request } from "./provider-apns.ts";

export type Sql = (text: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>;
/** Runs `fn` in a transaction scoped to one organisation (row level security: set the tenant setting inside). The product implements it with its own database layer. */
export type TenantSql = <T>(orgId: string, fn: (sql: Sql) => Promise<T>) => Promise<T>;

/** Reference migration (Postgres). Additive; apply the RLS block with your tenant setting name (default app.org_id). The audit table is append-only: grant insert and select only. */
export const PROVIDER_STORE_DDL = `
create table if not exists provider_audit (
  id bigserial primary key, org_id text not null, direction text not null, family text not null, adapter_id text not null, mode text not null, provenance text not null,
  operation text not null, outcome text not null, error_code text, http_status int, attempts int, duration_ms int, idempotency_key text, correlation_id text, vendor_ref text,
  at timestamptz not null default now()
);
create index if not exists provider_audit_org on provider_audit (org_id, at desc);
create table if not exists provider_idempotency (
  org_id text not null, family text not null, adapter_id text not null, key_hash text not null, state text not null, vendor_ref text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (org_id, family, adapter_id, key_hash)
);
create table if not exists provider_webhook_receipt (
  org_id text not null, family text not null, adapter_id text not null, event_hash text not null, at timestamptz not null default now(),
  primary key (org_id, family, adapter_id, event_hash)
);
create table if not exists provider_settings (
  org_id text not null, family text not null, mode text not null check (mode in ('simulated','sandbox','live')), adapter text not null default '',
  settings jsonb not null default '{}', updated_by text not null, updated_at timestamptz not null default now(),
  primary key (org_id, family)
);
`;
export const PROVIDER_STORE_RLS = (setting = "app.org_id") => `
do $$ declare t text; begin
  foreach t in array array['provider_audit','provider_idempotency','provider_webhook_receipt','provider_settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_isolation on %I using (org_id = current_setting(''${setting}'', true)) with check (org_id = current_setting(''${setting}'', true))', t);
  end loop;
end $$;`;

export class PgProviderAudit implements AuditSink {
  private readonly t: TenantSql;
  constructor(t: TenantSql) { this.t = t; }
  async record(raw: AuditEvent): Promise<void> {
    const e = sanitizeAudit(raw);
    await this.t(e.tenantId, (q) => q("insert into provider_audit(org_id,direction,family,adapter_id,mode,provenance,operation,outcome,error_code,http_status,attempts,duration_ms,idempotency_key,correlation_id,vendor_ref) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)",
      [e.tenantId, e.direction, e.family, e.adapterId, e.mode, e.provenance, e.operation, e.outcome, e.errorCode ?? null, e.httpStatus ?? null, e.attempts ?? null, e.durationMs ?? null, e.idempotencyKey ?? null, e.correlationId ?? null, e.vendorRef ?? null]));
  }
}

type IdemKey = { tenantId: string; family: string; adapterId: string; keyHash: string };
export class PgProviderIdempotency implements IdempotencyStore {
  private readonly t: TenantSql;
  constructor(t: TenantSql) { this.t = t; }
  async begin(k: IdemKey) {
    return this.t(k.tenantId, async (q) => {
      const ins = await q("insert into provider_idempotency(org_id,family,adapter_id,key_hash,state) values($1,$2,$3,$4,'IN_FLIGHT') on conflict do nothing", [k.tenantId, k.family, k.adapterId, k.keyHash]);
      if (ins.rowCount) return { isNew: true as const };
      // a FAILED attempt may be retried: exactly one concurrent caller wins the takeover (the state guard makes the update atomic)
      const take = await q("update provider_idempotency set state='IN_FLIGHT', updated_at=now() where org_id=$1 and family=$2 and adapter_id=$3 and key_hash=$4 and state='FAILED'", [k.tenantId, k.family, k.adapterId, k.keyHash]);
      if (take.rowCount) return { isNew: true as const };
      const r = (await q("select state, vendor_ref from provider_idempotency where org_id=$1 and family=$2 and adapter_id=$3 and key_hash=$4", [k.tenantId, k.family, k.adapterId, k.keyHash])).rows[0];
      return { isNew: false as const, record: { state: (r?.state ?? "IN_FLIGHT") as IdemRecord["state"], ...(r?.vendor_ref ? { vendorRef: r.vendor_ref as string } : {}) } };
    });
  }
  async finish(k: IdemKey, state: "DONE" | "FAILED", vendorRef?: string) {
    await this.t(k.tenantId, (q) => q("update provider_idempotency set state=$5, vendor_ref=$6, updated_at=now() where org_id=$1 and family=$2 and adapter_id=$3 and key_hash=$4", [k.tenantId, k.family, k.adapterId, k.keyHash, state, vendorRef ?? null]));
  }
}

/** Webhook event-id replay protection: true the first time an event hash is seen for (org, family, adapter). */
export class PgProviderReplay implements ReplayStore {
  private readonly t: TenantSql;
  constructor(t: TenantSql) { this.t = t; }
  async firstSeen(k: { family: string; adapterId: string; eventHash: string; tenantId?: string }) {
    if (!k.tenantId) throw new Error("PgProviderReplay needs a tenantId");
    return this.t(k.tenantId, async (q) => !!(await q("insert into provider_webhook_receipt(org_id,family,adapter_id,event_hash) values($1,$2,$3,$4) on conflict do nothing", [k.tenantId, k.family, k.adapterId, k.eventHash])).rowCount);
  }
}

// ------------------------------------------------------------------------------------------------ configuration and secret references
/** The organisation's choice for one family. `settings` values may be secret references (`env:NAME`, or another scheme your SecretResolver understands): resolved at call time, never stored, never logged. */
export interface ProviderConfig { enabled: boolean; mode: Mode; adapter: string; settings: Record<string, string> }
export const MODES: readonly Mode[] = ["simulated", "sandbox", "live"];
export type ConfigStore = (orgId: string, family: string) => Promise<ProviderConfig | null>;

export interface SecretResolver { resolve(ref: string): string | Promise<string> }
const ENV_REF = /^env:([A-Z][A-Z0-9_]{1,60})$/;
/** `env:NAME` from the supplied environment object (the product passes process.env; the engine never reads it). */
export class EnvSecrets implements SecretResolver {
  private readonly env: Record<string, string | undefined>;
  constructor(env: Record<string, string | undefined>) { this.env = env; }
  resolve(ref: string): string { const m = ENV_REF.exec(ref); if (!m) return ref; const v = this.env[m[1]!]; if (v === undefined) throw new ProviderNotConfigured(`secret reference ${ref} is not set`); return v; }
}
/** Tries each resolver for the references it recognises (a resolver returns the value unchanged for a reference it does not own: the chain stops at the first that changes it). */
export const chainSecrets = (...rs: SecretResolver[]): SecretResolver => ({ async resolve(ref) { for (const r of rs) { const v = await r.resolve(ref); if (v !== ref) return v; } return ref; } });
export const isSecretKey = (k: string) => /(secret|token|password|key|json|credentials)$/i.test(k);

/** Validates the `providers` document of an organisation: { <family>: { mode, adapter?, settings? } }. Secret-looking settings must be references of an allowed scheme, never values. Returns the problems. */
export function validateProviderDocument(doc: unknown, allowedFamilies: readonly string[], opts: { secretRef?: RegExp } = {}): string[] {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return ["the providers document must be an object keyed by family"];
  const ref = opts.secretRef ?? ENV_REF; const out: string[] = [];
  for (const [fam, v] of Object.entries(doc as Record<string, any>)) {
    if (!allowedFamilies.includes(fam)) { out.push(`${fam}: not a family this product uses (${allowedFamilies.join(", ")})`); continue; }
    if (!v || typeof v !== "object") { out.push(`${fam}: must be an object`); continue; }
    if (!MODES.includes(v.mode)) out.push(`${fam}.mode must be one of ${MODES.join(", ")}`);
    if (v.mode !== "simulated" && (typeof v.adapter !== "string" || !v.adapter)) out.push(`${fam}.adapter is required for sandbox and live`);
    for (const [k, s] of Object.entries(v.settings ?? {})) if (typeof s !== "string" || (!ref.test(s) && isSecretKey(k))) out.push(`${fam}.settings.${k}: secrets must be references, never values`);
  }
  return out;
}

/** `provider_settings` as the ConfigStore: one row per (org, family); no row = simulated, adapter none. `isEnabled` is the product's switch (its launch-locked flag). */
export function pgConfigStore(t: TenantSql, isEnabled: (orgId: string, family: string) => Promise<boolean>): ConfigStore {
  return async (orgId, family) => {
    const enabled = await isEnabled(orgId, family); if (!enabled) return null;
    const row = (await t(orgId, (q) => q("select mode, adapter, settings from provider_settings where org_id=$1 and family=$2", [orgId, family]))).rows[0];
    return row ? { enabled: true, mode: row.mode as Mode, adapter: row.adapter as string, settings: (row.settings ?? {}) as Record<string, string> } : { enabled: true, mode: "simulated", adapter: "", settings: {} };
  };
}
/** Writes the organisation's choice after validating it (upsert). */
export async function savePgSettings(t: TenantSql, orgId: string, family: string, c: { mode: Mode; adapter?: string; settings?: Record<string, string> }, updatedBy: string, allowedFamilies: readonly string[]): Promise<void> {
  const problems = validateProviderDocument({ [family]: c }, allowedFamilies); if (problems.length) throw new ProviderNotConfigured(problems.join("; "));
  await t(orgId, (q) => q("insert into provider_settings(org_id,family,mode,adapter,settings,updated_by) values($1,$2,$3,$4,$5,$6) on conflict (org_id,family) do update set mode=excluded.mode, adapter=excluded.adapter, settings=excluded.settings, updated_by=excluded.updated_by, updated_at=now()", [orgId, family, c.mode, c.adapter ?? "", JSON.stringify(c.settings ?? {}), updatedBy]));
}

export class ProviderFlagOff extends Error { readonly code = "PROVIDER_FLAG_OFF"; constructor(family: string) { super(`provider family ${family} is not switched on for this organisation`); } }
export class ProviderNotConfigured extends Error { readonly code = "PROVIDER_NOT_CONFIGURED"; constructor(m: string) { super(m); } }

/** HTTP transport over an injected fetch (`makeFetchTransport(fetch)`): redirects are refused. The engine never calls fetch itself. */
export function makeFetchTransport(fetchImpl: (url: string, init?: any) => Promise<any>): HttpTransport {
  return async (r) => {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), r.timeoutMs);
    try {
      const res = await fetchImpl(r.url, { method: r.method, headers: r.headers, body: r.bodyBytes ?? r.body ?? null, signal: ctl.signal, redirect: "error" });
      const headers: Record<string, string> = {}; res.headers.forEach((v: string, k: string) => { headers[k] = v; });
      return { status: res.status, headers, body: await res.text() };
    } finally { clearTimeout(timer); }
  };
}
const noHttp: HttpTransport = async () => { throw new ProviderCallError("NOT_CONFIGURED") /* no HTTP transport: inject makeFetchTransport(fetch) at deployment */; };
const noStream: StreamTransport = async () => { throw new ProviderCallError("NOT_CONFIGURED") /* no byte-stream transport: clamd, MLLP and ASTM need one at deployment */; };
const noHttp2: Http2Request = async () => { throw new ProviderCallError("NOT_CONFIGURED") /* no HTTP/2 transport: APNs needs one at deployment */; };

export interface HostOptions {
  tenantSql: TenantSql; environment: Environment;
  /** Per organisation and family: the switch and the choice. null or enabled=false means OFF (see pgConfigStore). */
  resolveConfig: ConfigStore;
  secrets?: SecretResolver; /** shorthand for secrets: new EnvSecrets(env) */ env?: Record<string, string | undefined>;
  http?: HttpTransport; stream?: StreamTransport; http2?: Http2Request;
  now?: () => number; runtime?: Partial<RuntimeDeps>;
  /** Override the stores (defaults: the Pg stores over tenantSql). */
  audit?: AuditSink; idem?: IdempotencyStore;
}
export interface CallCtx { orgId: string; actor?: string; correlationId?: string }

export class ProviderHost {
  readonly runtime: ProviderRuntime; private readonly o: HostOptions; private readonly secrets: SecretResolver;
  constructor(o: HostOptions) {
    this.o = o; this.secrets = o.secrets ?? new EnvSecrets(o.env ?? {});
    this.runtime = new ProviderRuntime({ audit: o.audit ?? new PgProviderAudit(o.tenantSql), idem: o.idem ?? new PgProviderIdempotency(o.tenantSql), ...(o.now ? { now: o.now } : {}), ...(o.runtime ?? {}) });
  }
  /** The adapter for this organisation, or null when the family is OFF. Simulated mode uses the engine's deterministic fixture; sandbox and live use the named vendor adapter (never the fixture, never a fallback). */
  async adapter<P extends ProviderPort>(fam: FamilyDef<P>, orgId: string): Promise<{ port: P; def: AdapterDef<P>; mode: Mode } | null> {
    const cfg = await this.o.resolveConfig(orgId, fam.family);
    if (!cfg || !cfg.enabled) return null;
    const def = cfg.mode === "simulated" ? fam.fixture : fam.vendors[cfg.adapter];
    if (!def) throw new ProviderNotConfigured(`family ${fam.family} has no adapter "${cfg.adapter}"`);
    const values: Record<string, string> = {};
    if (cfg.mode !== "simulated") for (const [k, v] of Object.entries(cfg.settings)) values[k] = await this.secrets.resolve(v);
    const port = def.build({ mode: cfg.mode, environment: this.o.environment, values, transport: this.o.http ?? noHttp, stream: this.o.stream ?? noStream, http2: this.o.http2 ?? noHttp2, now: this.o.now ?? Date.now, extra: {} });
    return { port, def, mode: cfg.mode };
  }
  /** One outbound call through the shared runtime. Throws ProviderFlagOff when the family is OFF for the organisation. */
  async call<P extends ProviderPort, R>(fam: FamilyDef<P>, c: CallCtx, operation: string, fn: (port: P) => Promise<R>, o: { idempotencyKey?: string; readOnly?: boolean } = {}): Promise<Stamped<R>> {
    const a = await this.adapter(fam, c.orgId); if (!a) throw new ProviderFlagOff(fam.family);
    const readOnly = o.readOnly ?? fam.readOnly.includes(operation);
    return this.runtime.invoke({ meta: a.def.meta, mode: a.mode, environment: this.o.environment, ctx: { tenantId: c.orgId, ...(c.correlationId ? { correlationId: c.correlationId } : {}), ...(c.actor ? { actor: c.actor } : {}) }, operation, ...(o.idempotencyKey ? { idempotencyKey: o.idempotencyKey } : {}), readOnly }, () => fn(a.port));
  }
  /** The organisation's resolved configuration for a family, or null when OFF. */
  config(family: string, orgId: string): Promise<ProviderConfig | null> { return this.o.resolveConfig(orgId, family).then((c) => (c?.enabled ? c : null)); }
  async enabled(family: string, orgId: string): Promise<boolean> { const cfg = await this.o.resolveConfig(orgId, family); return !!cfg?.enabled; }
}
/** For a caller about to tell a person "this really happened": only a LIVE result counts. */
export const requireReal = assertLive;
