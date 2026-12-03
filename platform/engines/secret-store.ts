import { signV4 } from './provider-sigv4.ts';
import type { HttpTransport } from './provider-transport.ts';

/**
 * Cloud-neutral secret store (Kiorly Pay mandate sections 27 and 28, gap G15, acceptance scenario J).
 *
 * Configuration only ever holds a secret REFERENCE, never a value. The reference grammar is a superset of kiorex-platform `channel-config/secret-ref.ts`, so existing references keep working:
 *   secret:/kiorex/prod/stripe-secret-key        NEUTRAL: resolved by the store bound to this environment (AWS, Huawei or local). Use this in provider and payment configuration.
 *   /kiorex/prod/stripe-secret-key               bare path: same as `secret:` (the environment's bound store; NOT hard-wired to AWS)
 *   aws-sm:/kiorex/prod/stripe-secret-key        pinned to AWS Secrets Manager (secret id = path without the leading "/")
 *   huawei-csms:/kiorex/prod/stripe-secret-key   pinned to Huawei Cloud CSMS (secret name = path with "/" replaced by "-", max 64 chars, [A-Za-z0-9_-])
 *   local:/kiorex/dev/stripe-secret-key          local development store (refused in staging and production)
 *   env:STRIPE_SECRET_KEY                         a variable the runtime injected (ECS / CCE secret injection)
 *   ...#jsonKey                                   picks one key of a JSON secret (not with env:)
 * Path convention `/{product}/{env}/{purpose}`, identical to `pay/psp-config.ts` `secretRef`.
 *
 * Properties:
 *  - fail closed: an unknown store, a missing secret, a backend error, an expired secret or a reference for another environment throws `SecretStoreError`; no default value, no empty string.
 *    A stale cached value is served after a backend error only when the caller set `maxStaleMs` (default 0 = never).
 *  - caching with expiry: values are cached for `ttlMs` (default 5 min) and never past the store-reported `expiresAt`.
 *  - rotation awareness: the store returns the version id; a version change raises a `rotated` event; `invalidate(ref)` drops one entry when a rotation event arrives;
 *    `resolveForVerification` returns the current and, where the store exposes it, the previous version so an HMAC verifier accepts both during a rotation window.
 *  - redaction: resolved values come back as `SecretHandle`, whose toString / toJSON / util.inspect print `[redacted]`; only `reveal()` returns the value.
 *    Errors and events carry the reference only. `redactText` scrubs known values out of free text before it is logged.
 *  - no I/O of its own (engines rule E1): HTTP goes through the injected `HttpTransport`, credentials and tokens through injected functions, env through an injected map.
 */

export type SecretStoreKind = 'aws-sm' | 'huawei-csms' | 'local' | 'env';
export type RefStore = SecretStoreKind | 'bound';
export interface SecretRef { store: RefStore; path: string; jsonKey?: string; raw: string }

const PATH = /^\/[a-z0-9][a-z0-9_-]{0,63}\/[a-z0-9][a-z0-9_-]{0,63}\/[a-z0-9][a-z0-9_-]{0,127}$/i;
const ENV_NAME = /^[A-Z][A-Z0-9_]{1,127}$/;
const JSON_KEY = /^[A-Za-z0-9_.-]{1,64}$/;

export function parseSecretRef(raw: unknown): SecretRef | null {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  const hash = raw.indexOf('#');
  const body = hash < 0 ? raw : raw.slice(0, hash);
  const jsonKey = hash < 0 ? undefined : raw.slice(hash + 1);
  if (jsonKey !== undefined && !JSON_KEY.test(jsonKey)) return null;
  const m = /^(secret|aws-sm|huawei-csms|local|env):(.+)$/.exec(body);
  const store: RefStore = m ? (m[1] === 'secret' ? 'bound' : (m[1] as SecretStoreKind)) : 'bound';
  const rest = m ? m[2] : body;
  if (store === 'env') return ENV_NAME.test(rest) && jsonKey === undefined ? { store, path: rest, raw } : null;
  return PATH.test(rest) ? { store, path: rest, ...(jsonKey ? { jsonKey } : {}), raw } : null;
}
export const isSecretRef = (v: unknown): boolean => parseSecretRef(v) !== null;
/** `/{product}/{env}/{purpose}` as a neutral reference. */
export const neutralRef = (product: string, env: string, purpose: string): string => `secret:/${product}/${env}/${purpose}`;
/** True when the reference names a specific cloud (aws-sm:, huawei-csms:). Payment and provider configuration should use neutral references (scenario J). */
export const isCloudPinned = (raw: string): boolean => { const r = parseSecretRef(raw); return !!r && (r.store === 'aws-sm' || r.store === 'huawei-csms'); };

/** Heuristic for "this is a credential value, not a reference" (vendor key prefixes, cloud access keys, long opaque tokens). Used to refuse inline secrets in configuration. */
export function looksLikeSecretValue(v: string): boolean {
  if (parseSecretRef(v)) return false;
  return /^(sk|rk|pk)_(test|live)_/.test(v) || /^whsec_/.test(v) || /^egy_(sk|pk)_/.test(v) || /^(AKIA|ASIA)[A-Z0-9]{12,}/.test(v) || /^-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(v)
    || (/^[A-Za-z0-9+/_=-]{32,}$/.test(v) && !/^[a-z]+(-[a-z]+)*$/.test(v) && !v.includes('.'));
}

// ---------- redaction ----------

const INSPECT = Symbol.for('nodejs.util.inspect.custom');
/** A resolved secret. Printing, JSON-encoding or inspecting it shows `[redacted]`; `reveal()` is the only way to the value. */
export class SecretHandle {
  readonly #value: string;
  readonly ref: string; readonly store: SecretStoreKind; readonly versionId?: string; readonly expiresAt?: number;
  constructor(value: string, ref: string, store: SecretStoreKind, versionId?: string, expiresAt?: number) { this.#value = value; this.ref = ref; this.store = store; this.versionId = versionId; this.expiresAt = expiresAt; }
  reveal(): string { return this.#value; }
  toString() { return '[redacted]'; }
  toJSON() { return { ref: this.ref, store: this.store, versionId: this.versionId ?? null, value: '[redacted]' }; }
  [INSPECT]() { return `SecretHandle(${this.ref}, [redacted])`; }
}
/** Length-only marker for status pages: never the value. */
export const redact = (v: string | null | undefined): string => (v ? `[redacted:${v.length}]` : '[unset]');
/** Replaces every occurrence of the given secret values (min 6 chars, to avoid scrubbing common words) in free text with `[redacted]`. Use before logging vendor errors. */
export function redactText(text: string, secrets: Array<string | SecretHandle>): string {
  let out = text;
  for (const s of secrets) { const v = typeof s === 'string' ? s : s.reveal(); if (v && v.length >= 6) out = out.split(v).join('[redacted]'); }
  return out;
}

// ---------- port ----------

/** Placeholder a cloud container holds before the founder puts the real value (Huawei CSMS needs an initial value; see infra/tofu/modules/payment_secrets). Resolves as NOT_FOUND. */
export const UNSET_SENTINEL = '__UNSET__';

export interface StoredSecret { value: string; versionId?: string; /** epoch ms */ createdAt?: number; /** epoch ms; after it the value is refused */ expiresAt?: number; stages?: string[] }
/** What a cloud adapter implements. `get` returns null when the secret does not exist; it throws on any other failure. */
export interface SecretStorePort {
  readonly kind: SecretStoreKind;
  get(path: string): Promise<StoredSecret | null>;
  /** Previous version during rotation, where the store exposes it (AWSPREVIOUS on AWS; Huawei needs an explicit stage name). */
  getPrevious?(path: string): Promise<StoredSecret | null>;
}

export type SecretErrorCode = 'BAD_REF' | 'NO_STORE' | 'NOT_FOUND' | 'BACKEND_ERROR' | 'BAD_JSON_KEY' | 'EXPIRED' | 'WRONG_ENVIRONMENT' | 'LOCAL_STORE_REFUSED' | 'NAME_TOO_LONG';
export class SecretStoreError extends Error {
  readonly ref: string; readonly code: SecretErrorCode;
  constructor(ref: string, code: SecretErrorCode) { super(`SECRET_${code}: ${ref}`); this.name = 'SecretStoreError'; this.ref = ref; this.code = code; }
}

export type SecretEvent =
  | { type: 'hit' | 'miss'; ref: string; store: SecretStoreKind }
  | { type: 'error'; ref: string; store: SecretStoreKind | null; code: SecretErrorCode }
  | { type: 'stale_served'; ref: string; store: SecretStoreKind; ageMs: number }
  | { type: 'rotated'; ref: string; store: SecretStoreKind; fromVersion?: string; toVersion?: string }
  | { type: 'expiring'; ref: string; store: SecretStoreKind; expiresAt: number };

export interface ResolverOptions {
  /** The store `secret:` and bare paths resolve through. Chosen by environment (kx-test AWS, Egypt production Huawei). */
  bound: SecretStoreKind;
  /** Environment segment every path must carry (`/{product}/{env}/...`), e.g. "prod". Refuses a staging reference in production and vice versa. */
  environment?: string;
  /** Is this a production-class environment (staging, pilot, prod)? Refuses the local store. Defaults to true: the local store must be opted into. */
  productionClass?: boolean;
  ttlMs?: number;
  /** After a backend error, serve a cached value up to this age. Default 0: fail closed. */
  maxStaleMs?: number;
  /** Raise `expiring` when a value expires within this window (credential-expiry alert). Default 7 days. */
  expiryWarningMs?: number;
  now?: () => number;
  onEvent?: (e: SecretEvent) => void;
}

interface Entry { value: string; versionId?: string; expiresAt?: number; fetchedAt: number }

export class SecretResolver {
  private readonly stores = new Map<SecretStoreKind, SecretStorePort>();
  private readonly cache = new Map<string, Entry>();
  private readonly versions = new Map<string, string | undefined>();
  private readonly o: ResolverOptions;
  constructor(stores: SecretStorePort[], o: ResolverOptions) { this.o = o; for (const s of stores) this.stores.set(s.kind, s); }

  private now() { return (this.o.now ?? Date.now)(); }
  private emit(e: SecretEvent) { try { this.o.onEvent?.(e); } catch { /* observers never break resolution */ } }
  private fail(raw: string, store: SecretStoreKind | null, code: SecretErrorCode): never { this.emit({ type: 'error', ref: raw, store, code }); throw new SecretStoreError(raw, code); }

  storeFor(raw: string): SecretStoreKind | null { const r = parseSecretRef(raw); return r ? (r.store === 'bound' ? this.o.bound : r.store) : null; }

  private check(raw: string): { ref: SecretRef; kind: SecretStoreKind; port: SecretStorePort } {
    const ref = parseSecretRef(raw);
    if (!ref) this.fail(String(raw).slice(0, 80), null, 'BAD_REF');
    const kind = ref.store === 'bound' ? this.o.bound : ref.store;
    if (kind === 'local' && this.o.productionClass !== false) this.fail(ref.raw, kind, 'LOCAL_STORE_REFUSED');
    if (this.o.environment && kind !== 'env' && ref.path.split('/')[2] !== this.o.environment) this.fail(ref.raw, kind, 'WRONG_ENVIRONMENT');
    const port = this.stores.get(kind);
    if (!port) this.fail(ref.raw, kind, 'NO_STORE');
    return { ref, kind, port };
  }

  private pick(ref: SecretRef, kind: SecretStoreKind, value: string): string {
    if (!ref.jsonKey) return value;
    try { const x = JSON.parse(value)?.[ref.jsonKey]; if (typeof x === 'string' && x) return x; } catch { /* fall through */ }
    return this.fail(ref.raw, kind, 'BAD_JSON_KEY');
  }

  /** The value of a reference, as a redacting handle. Throws SecretStoreError (reference only, never a value). */
  async resolve(raw: string): Promise<SecretHandle> {
    const { ref, kind, port } = this.check(raw);
    const now = this.now();
    const key = `${kind}|${ref.path}`;
    const hit = this.cache.get(key);
    if (hit && hit.fetchedAt + (this.o.ttlMs ?? 300_000) > now && (hit.expiresAt === undefined || hit.expiresAt > now)) {
      this.emit({ type: 'hit', ref: ref.raw, store: kind });
      return new SecretHandle(this.pick(ref, kind, hit.value), ref.raw, kind, hit.versionId, hit.expiresAt);
    }
    this.emit({ type: 'miss', ref: ref.raw, store: kind });
    let got: StoredSecret | null;
    try {
      if (kind === 'huawei-csms' && HuaweiCsmsStore.secretName(ref.path).length > 64) this.fail(ref.raw, kind, 'NAME_TOO_LONG');
      got = await port.get(ref.path);
    } catch (e) {
      if (e instanceof SecretStoreError) throw e;
      const stale = hit && (this.o.maxStaleMs ?? 0) > 0 && now - hit.fetchedAt <= (this.o.maxStaleMs ?? 0) && (hit.expiresAt === undefined || hit.expiresAt > now);
      if (stale) { this.emit({ type: 'stale_served', ref: ref.raw, store: kind, ageMs: now - hit.fetchedAt }); return new SecretHandle(this.pick(ref, kind, hit.value), ref.raw, kind, hit.versionId, hit.expiresAt); }
      return this.fail(ref.raw, kind, 'BACKEND_ERROR');
    }
    if (!got || !got.value || got.value === UNSET_SENTINEL) { this.cache.delete(key); return this.fail(ref.raw, kind, 'NOT_FOUND'); }
    if (got.expiresAt !== undefined && got.expiresAt <= now) { this.cache.delete(key); return this.fail(ref.raw, kind, 'EXPIRED'); }
    if (got.expiresAt !== undefined && got.expiresAt - now <= (this.o.expiryWarningMs ?? 7 * 86_400_000)) this.emit({ type: 'expiring', ref: ref.raw, store: kind, expiresAt: got.expiresAt });
    if (this.versions.has(key) && this.versions.get(key) !== got.versionId) this.emit({ type: 'rotated', ref: ref.raw, store: kind, fromVersion: this.versions.get(key), toVersion: got.versionId });
    this.versions.set(key, got.versionId);
    this.cache.set(key, { value: got.value, versionId: got.versionId, expiresAt: got.expiresAt, fetchedAt: now });
    return new SecretHandle(this.pick(ref, kind, got.value), ref.raw, kind, got.versionId, got.expiresAt);
  }

  /** Current value plus, where the store exposes it, the previous version: webhook verifiers accept either during a rotation window. Previous is best effort; current is fail-closed. */
  async resolveForVerification(raw: string): Promise<SecretHandle[]> {
    const current = await this.resolve(raw);
    const { ref, kind, port } = this.check(raw);
    if (!port.getPrevious) return [current];
    try {
      const prev = await port.getPrevious(ref.path);
      if (!prev?.value || prev.versionId === current.versionId || (prev.expiresAt !== undefined && prev.expiresAt <= this.now())) return [current];
      return [current, new SecretHandle(this.pick(ref, kind, prev.value), ref.raw, kind, prev.versionId, prev.expiresAt)];
    } catch { return [current]; }
  }

  /** Drop the cached value (rotation event, operator "reload"). */
  invalidate(raw?: string) {
    if (raw === undefined) { this.cache.clear(); return; }
    const r = parseSecretRef(raw); if (!r) return;
    this.cache.delete(`${r.store === 'bound' ? this.o.bound : r.store}|${r.path}`);
  }

  /** Presence only (status pages, readiness checks): never returns the value. */
  async describe(raw: string): Promise<{ ref: string; store: SecretStoreKind | null; state: 'SET' | 'MISSING' | 'EXPIRED' | 'REFUSED' | 'NO_STORE' | 'ERROR' | 'INVALID'; versionId?: string }> {
    try { const h = await this.resolve(raw); return { ref: h.ref, store: h.store, state: 'SET', ...(h.versionId ? { versionId: h.versionId } : {}) }; }
    catch (e) {
      if (!(e instanceof SecretStoreError)) return { ref: String(raw).slice(0, 80), store: null, state: 'ERROR' };
      const map: Record<SecretErrorCode, 'MISSING' | 'EXPIRED' | 'REFUSED' | 'NO_STORE' | 'ERROR' | 'INVALID'> = {
        BAD_REF: 'INVALID', NO_STORE: 'NO_STORE', NOT_FOUND: 'MISSING', BAD_JSON_KEY: 'MISSING', BACKEND_ERROR: 'ERROR', EXPIRED: 'EXPIRED', WRONG_ENVIRONMENT: 'REFUSED', LOCAL_STORE_REFUSED: 'REFUSED', NAME_TOO_LONG: 'INVALID',
      };
      return { ref: e.ref, store: this.storeFor(raw), state: map[e.code] };
    }
  }

  /** Readiness gate: every reference must resolve, or the caller refuses to start (fail closed). Returns the failing references and codes, never values. */
  async assertAll(refs: string[]): Promise<{ ok: boolean; failures: Array<{ ref: string; state: string }> }> {
    const failures: Array<{ ref: string; state: string }> = [];
    for (const r of refs) { const d = await this.describe(r); if (d.state !== 'SET') failures.push({ ref: d.ref, state: d.state }); }
    return { ok: failures.length === 0, failures };
  }
}

// ---------- adapters ----------

async function call(transport: HttpTransport, req: Parameters<HttpTransport>[0]) { return transport(req); }

/**
 * AWS Secrets Manager, GetSecretValue over HTTPS (SigV4, no SDK). Credentials from the workload role, supplied by `credentials()`.
 * Response fields used: SecretString, VersionId, CreatedDate (epoch seconds), VersionStages. 400 ResourceNotFoundException = not found.
 */
export interface AwsStoreOptions { region: string; transport: HttpTransport; credentials: () => Promise<{ accessKeyId: string; secretAccessKey: string; sessionToken?: string }>; /** VPC endpoint or local mock */ baseUrl?: string; timeoutMs?: number; now?: () => Date }
export class AwsSecretsManagerStore implements SecretStorePort {
  readonly kind = 'aws-sm' as const;
  private readonly o: AwsStoreOptions;
  constructor(o: AwsStoreOptions) { this.o = o; }
  static secretId(path: string) { return path.replace(/^\//, ''); }
  private async read(path: string, stage?: string): Promise<StoredSecret | null> {
    const url = this.o.baseUrl ?? `https://secretsmanager.${this.o.region}.amazonaws.com`;
    const body = JSON.stringify({ SecretId: AwsSecretsManagerStore.secretId(path), ...(stage ? { VersionStage: stage } : {}) });
    const c = await this.o.credentials();
    const headers = { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'secretsmanager.GetSecretValue' };
    const signed = signV4({ method: 'POST', url, body, region: this.o.region, service: 'secretsmanager', accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, sessionToken: c.sessionToken, headers, now: this.o.now?.() });
    const res = await call(this.o.transport, { method: 'POST', url, headers: { ...headers, ...signed }, body, timeoutMs: this.o.timeoutMs ?? 5000 });
    if (res.status === 400) { let t = ''; try { t = String(JSON.parse(res.body)?.__type ?? ''); } catch { /* */ } if (t.includes('ResourceNotFoundException')) return null; throw new Error('aws-sm 400'); }
    if (res.status < 200 || res.status >= 300) throw new Error(`aws-sm ${res.status}`);
    const j = JSON.parse(res.body);
    if (typeof j?.SecretString !== 'string') return null;
    return { value: j.SecretString, versionId: j.VersionId, createdAt: typeof j.CreatedDate === 'number' ? Math.round(j.CreatedDate * 1000) : undefined, stages: Array.isArray(j.VersionStages) ? j.VersionStages : undefined };
  }
  get(path: string) { return this.read(path); }
  getPrevious(path: string) { return this.read(path, 'AWSPREVIOUS'); }
}

/**
 * Huawei Cloud CSMS (Data Encryption Workshop, KMS-backed), ShowSecretVersion:
 *   GET {endpoint}/v1/{project_id}/secrets/{secret_name}/versions/latest   header X-Auth-Token (IAM token of the workload's agency, from `token()`)
 *   200 { version: { version_metadata: { id, create_time (ms), expire_time (ms), version_stages }, secret_string } }   404 = not found
 * Source: support.huaweicloud.com/intl/en-us/api-dew/ShowSecretVersion.html (read 3 Dec 2026). secret_name must match ^[a-zA-Z0-9_-]{1,64}$.
 * `/kiorex/prod/stripe-secret-key` is stored as `kiorex-prod-stripe-secret-key` (same mapping as infra/tofu/modules/secrets/huawei and the platform resolver).
 * The endpoint host is NOT defaulted: it comes from the region's official endpoint list (founder action, verify on the Huawei "Regions and Endpoints" page); without it the store fails closed.
 * Previous version: ShowSecretStage `GET .../secrets/{name}/stages/{stage}` then ShowSecretVersion for that id; only when `previousStage` is configured (no stage name is assumed).
 */
export interface HuaweiStoreOptions { /** https origin from the region's official endpoint list */ endpoint: string; projectId: string; transport: HttpTransport; token: () => Promise<string>; /** stage holding the previous version during rotation; none assumed */ previousStage?: string; timeoutMs?: number }
export class HuaweiCsmsStore implements SecretStorePort {
  readonly kind = 'huawei-csms' as const;
  private readonly o: HuaweiStoreOptions;
  constructor(o: HuaweiStoreOptions) {
    this.o = o;
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o.endpoint) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o.endpoint)) throw new Error('huawei-csms endpoint must be an https origin');
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(o.projectId)) throw new Error('huawei-csms projectId is invalid');
  }
  static secretName(path: string) { return path.replace(/^\//, '').replace(/\//g, '-'); }
  private async getJson(p: string): Promise<any | null> {
    const res = await call(this.o.transport, { method: 'GET', url: `${this.o.endpoint}/v1/${encodeURIComponent(this.o.projectId)}${p}`, headers: { 'x-auth-token': await this.o.token(), accept: 'application/json' }, timeoutMs: this.o.timeoutMs ?? 5000 });
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) throw new Error(`csms ${res.status}`);
    return JSON.parse(res.body);
  }
  private toStored(j: any): StoredSecret | null {
    const v = j?.version; if (typeof v?.secret_string !== 'string') return null;
    const m = v.version_metadata ?? {};
    const num = (x: unknown) => (typeof x === 'number' && x > 0 ? x : typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : undefined);
    return { value: v.secret_string, versionId: m.id, createdAt: num(m.create_time), expiresAt: num(m.expire_time), stages: Array.isArray(m.version_stages) ? m.version_stages : undefined };
  }
  async get(path: string) {
    const name = HuaweiCsmsStore.secretName(path);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw new Error('csms name');
    return this.toStored(await this.getJson(`/secrets/${encodeURIComponent(name)}/versions/latest`));
  }
  async getPrevious(path: string): Promise<StoredSecret | null> {
    if (!this.o.previousStage) return null;
    const name = HuaweiCsmsStore.secretName(path);
    const st = await this.getJson(`/secrets/${encodeURIComponent(name)}/stages/${encodeURIComponent(this.o.previousStage)}`);
    const id = st?.stage?.version_id; if (typeof id !== 'string' || !/^v[0-9]{1,10}$/.test(id)) return null;
    return this.toStored(await this.getJson(`/secrets/${encodeURIComponent(name)}/versions/${id}`));
  }
}

/** Local development store: an in-memory map the developer fills (from a git-ignored file read by the app, never from the repo). The resolver refuses it unless `productionClass: false`. */
export class LocalDevStore implements SecretStorePort {
  readonly kind = 'local' as const;
  private readonly m = new Map<string, StoredSecret>();
  constructor(seed: Record<string, string> = {}) { for (const [k, v] of Object.entries(seed)) this.put(k, v); }
  put(path: string, value: string, meta: Omit<StoredSecret, 'value'> = {}) { const prev = this.m.get(path); this.m.set(path, { value, versionId: meta.versionId ?? `v${prev ? Number(String(prev.versionId ?? 'v0').slice(1)) + 1 : 1}`, ...meta }); }
  async get(path: string) { return this.m.get(path) ?? null; }
}

/** Variables the runtime injected (ECS task secrets, CCE secret volumes mapped to env). The map is injected: engines never read process.env. */
export class EnvStore implements SecretStorePort {
  readonly kind = 'env' as const;
  private readonly env: Record<string, string | undefined>;
  constructor(env: Record<string, string | undefined>) { this.env = env; }
  async get(name: string) { const v = this.env[name]; return v ? { value: v } : null; }
}

// ---------- binding by environment ----------

/** Which store an environment binds `secret:` references to. Read from deployment configuration (e.g. SECRET_STORE=huawei-csms), never inferred from the cloud SDK in use. */
export interface SecretBinding {
  store: Exclude<SecretStoreKind, 'env'>;
  environment: string;
  productionClass: boolean;
  aws?: { region: string; baseUrl?: string };
  huawei?: { endpoint: string; projectId: string; previousStage?: string };
}
export interface BindingDeps {
  transport: HttpTransport;
  env?: Record<string, string | undefined>;
  awsCredentials?: () => Promise<{ accessKeyId: string; secretAccessKey: string; sessionToken?: string }>;
  huaweiToken?: () => Promise<string>;
  localSeed?: Record<string, string>;
}
/** Builds the resolver for one environment. Missing configuration for the bound store fails here (at boot), not at the first payment. */
export function createSecretResolver(b: SecretBinding, d: BindingDeps, opts: Omit<ResolverOptions, 'bound' | 'environment' | 'productionClass'> = {}): SecretResolver {
  const stores: SecretStorePort[] = [];
  if (d.env) stores.push(new EnvStore(d.env));
  if (b.store === 'aws-sm' || (b.aws && d.awsCredentials)) {
    if (!b.aws || !d.awsCredentials) throw new Error('secret binding aws-sm needs aws.region and awsCredentials');
    stores.push(new AwsSecretsManagerStore({ region: b.aws.region, baseUrl: b.aws.baseUrl, transport: d.transport, credentials: d.awsCredentials }));
  }
  if (b.store === 'huawei-csms' || (b.huawei && d.huaweiToken)) {
    if (!b.huawei || !d.huaweiToken) throw new Error('secret binding huawei-csms needs huawei.endpoint, huawei.projectId and huaweiToken');
    stores.push(new HuaweiCsmsStore({ ...b.huawei, transport: d.transport, token: d.huaweiToken }));
  }
  if (b.store === 'local') {
    if (b.productionClass) throw new Error('the local secret store cannot be bound in a production-class environment');
    stores.push(new LocalDevStore(d.localSeed ?? {}));
  }
  return new SecretResolver(stores, { ...opts, bound: b.store, environment: b.environment, productionClass: b.productionClass });
}

/** Parses deployment variables into a binding (names only, no secrets): SECRET_STORE, SECRET_ENVIRONMENT, SECRET_PRODUCTION_CLASS, AWS_REGION, SECRET_AWS_ENDPOINT, HUAWEI_CSMS_ENDPOINT, HUAWEI_PROJECT_ID, HUAWEI_CSMS_PREVIOUS_STAGE. */
export function bindingFromEnv(env: Record<string, string | undefined>): SecretBinding {
  const store = env.SECRET_STORE as SecretBinding['store'] | undefined;
  if (store !== 'aws-sm' && store !== 'huawei-csms' && store !== 'local') throw new Error('SECRET_STORE must be aws-sm, huawei-csms or local');
  const environment = env.SECRET_ENVIRONMENT ?? '';
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(environment)) throw new Error('SECRET_ENVIRONMENT is required');
  const productionClass = env.SECRET_PRODUCTION_CLASS !== 'false';
  return {
    store, environment, productionClass,
    ...(env.AWS_REGION ? { aws: { region: env.AWS_REGION, ...(env.SECRET_AWS_ENDPOINT ? { baseUrl: env.SECRET_AWS_ENDPOINT } : {}) } } : {}),
    ...(env.HUAWEI_CSMS_ENDPOINT && env.HUAWEI_PROJECT_ID ? { huawei: { endpoint: env.HUAWEI_CSMS_ENDPOINT, projectId: env.HUAWEI_PROJECT_ID, ...(env.HUAWEI_CSMS_PREVIOUS_STAGE ? { previousStage: env.HUAWEI_CSMS_PREVIOUS_STAGE } : {}) } } : {}),
  };
}
