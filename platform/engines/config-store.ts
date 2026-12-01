// E07 Configuration runtime: registered keys, validation, set with lock check, unset and an audit hook, over a ConfigStore port.
// configResolver (config-resolver.ts) is the precedence rule; this is the service every product would otherwise repeat (~100 lines). Pure: no framework, no database client.
import { canSet, resolve, type Context, type Entry, type Level, type Resolved } from "./config-resolver.ts";

export interface KeyDef { key: string; type: "boolean" | "number" | "string"; default: unknown; min?: number; max?: number; maxLength?: number; locked?: boolean; note: string }
export type ConfigErrorKind = "UNKNOWN_KEY" | "INVALID_VALUE" | "BRANCH_REQUIRED" | "SCOPE_NOT_FOUND" | "LOCKED";
/** The product maps `kind` to its own HTTP error (404, 400, 400, 404, 409). */
export class ConfigError extends Error { kind: ConfigErrorKind; constructor(kind: ConfigErrorKind, message: string) { super(message); this.kind = kind; } }
export interface StoredEntry { orgId: string; key: string; level: "org" | "branch"; scope: string; value: unknown; lock: boolean }
export interface ConfigStore {
  /** The org's stored entries (optionally one key). Global defaults come from the key registry, not the store. */
  entries(orgId: string, key?: string): Promise<Array<{ key: string; level: string; scope: string; value: unknown; lock: boolean }>>;
  upsert(e: StoredEntry & { actorId: string }): Promise<{ id: string; lock: boolean }>;
  remove(orgId: string, key: string, level: "org" | "branch", scope: string): Promise<number>;
  /** Optional: does this branch belong to the org? Return false to reject a branch-level write. */
  scopeExists?(orgId: string, level: "org" | "branch", scope: string): Promise<boolean>;
}
export interface AuditRecord { orgId: string; actorId: string; action: "config.set" | "config.unset"; entityType: "ConfigEntry"; entityId: string; meta: Record<string, unknown> }
export interface Actor { orgId: string; userId: string }

export class ConfigRunner {
  private readonly store: ConfigStore; private readonly registry: readonly KeyDef[]; private readonly audit: (r: AuditRecord) => Promise<void>;
  constructor(store: ConfigStore, registry: readonly KeyDef[], audit: (r: AuditRecord) => Promise<void> = async () => {}) { this.store = store; this.registry = registry; this.audit = audit; }
  keys(): readonly KeyDef[] { return this.registry; }
  def(key: string): KeyDef | undefined { return this.registry.find((x) => x.key === key); }
  private globals(): Entry[] { return this.registry.map((k) => ({ key: k.key, level: "global" as const, scope: "*", value: k.default, lock: k.locked === true })); }
  private async entries(orgId: string, key?: string): Promise<Entry[]> {
    const rows = await this.store.entries(orgId, key);
    return [...this.globals(), ...rows.map((r) => ({ key: r.key, level: r.level as Level, scope: r.scope, value: r.value, lock: r.lock }))];
  }
  async resolve(orgId: string, key: string, ctx: { branchId?: string }): Promise<Resolved & { key: string }> {
    const d = this.def(key); if (!d) throw new ConfigError("UNKNOWN_KEY", `Config key ${key} is not registered`);
    return { key, ...resolve(await this.entries(orgId, key), key, { orgId, branchId: ctx.branchId } as Context, d.default) };
  }
  validate(key: string, value: unknown): KeyDef {
    const d = this.def(key); if (!d) throw new ConfigError("UNKNOWN_KEY", `Config key ${key} is not registered`);
    if (typeof value !== d.type || (d.type === "number" && !Number.isFinite(value as number))) throw new ConfigError("INVALID_VALUE", `${key} expects a ${d.type}`);
    if (d.type === "number" && ((d.min !== undefined && (value as number) < d.min) || (d.max !== undefined && (value as number) > d.max))) throw new ConfigError("INVALID_VALUE", `${key} must be between ${d.min} and ${d.max}`);
    if (d.type === "string" && (value as string).length > (d.maxLength ?? 500)) throw new ConfigError("INVALID_VALUE", `${key} is too long`);
    return d;
  }
  async set(u: Actor, input: { key: string; level: "org" | "branch"; branchId?: string; value: unknown; lock?: boolean }) {
    this.validate(input.key, input.value);
    const scope = input.level === "org" ? u.orgId : input.branchId;
    if (!scope) throw new ConfigError("BRANCH_REQUIRED", "branchId is required for a branch-level setting");
    if (input.level === "branch" && this.store.scopeExists && !(await this.store.scopeExists(u.orgId, "branch", scope))) throw new ConfigError("SCOPE_NOT_FOUND", `Branch ${scope} not found`);
    const ctx = { orgId: u.orgId, branchId: input.level === "branch" ? scope : undefined };
    if (!canSet(await this.entries(u.orgId, input.key), input.key, input.level, ctx)) throw new ConfigError("LOCKED", `${input.key} is locked at a broader level`);
    const row = await this.store.upsert({ orgId: u.orgId, key: input.key, level: input.level, scope, value: input.value, lock: input.lock === true, actorId: u.userId });
    await this.audit({ orgId: u.orgId, actorId: u.userId, action: "config.set", entityType: "ConfigEntry", entityId: row.id, meta: { key: input.key, level: input.level, scope, lock: row.lock } });
    return row;
  }
  async unset(u: Actor, key: string, level: "org" | "branch", branchId?: string) {
    const scope = level === "org" ? u.orgId : branchId; if (!scope) throw new ConfigError("BRANCH_REQUIRED", "branchId is required");
    const removed = await this.store.remove(u.orgId, key, level, scope);
    if (removed) await this.audit({ orgId: u.orgId, actorId: u.userId, action: "config.unset", entityType: "ConfigEntry", entityId: `${key}:${level}:${scope}`, meta: { key, level } });
    return { removed };
  }
}
