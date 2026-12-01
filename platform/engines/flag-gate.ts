// E06 Entitlement and Feature Flag: the pure evaluation of a flag against the control-plane snapshot (ADR-023, ADR-024, ADR-025).
// Effective = global AND market AND org AND every dependency; a launch-locked flag is OFF until its gate is satisfied; a missing snapshot falls back to the code
// definitions (ON, launch-locked OFF); safety controls are never flags. Snapshot fetch, persistence and the route guard stay in the product.
export type Switch = "ON" | "OFF";
export interface SnapshotFlag { key: string; class?: string; scopes?: string[]; dependsOn?: string[]; launchLocked?: boolean; gateSatisfied?: boolean; values?: { global?: Switch; markets?: Record<string, Switch>; orgs?: Record<string, Switch> }; expiresAt?: string }
export interface FlagSnapshot { product: string; version: number | string; generatedAt: string; flags: SnapshotFlag[]; signature?: string }
export interface FlagDefinition { key: string; dependsOn: readonly string[]; launchLocked: boolean }
export interface FlagContext { orgId?: string; market?: string }
export type FlagScope = "global" | "market" | "org" | "dependency" | "launch-locked";
export interface FlagDecision { enabled: boolean; /** Which layer turned it OFF (for the 403 FEATURE_DISABLED body). */ scope?: FlagScope; key: string }
export interface GateOptions { /** Product safety-control ids (keys starting "safety." are always safety controls). */ safetyKeys?: readonly string[]; now?: () => number }

export class SafetyControlNotAFlagError extends Error {
  readonly key: string;
  constructor(key: string) { super(`"${key}" is a safety control (ADR-025); it can never be evaluated as a feature flag.`); this.name = "SafetyControlNotAFlagError"; this.key = key; }
}
export const isSafetyControlKey = (key: string, safetyKeys: readonly string[] = []): boolean => key.startsWith("safety.") || safetyKeys.includes(key);

// Market codes compare case-insensitively on both sides (the contract does; an exact compare would skip an OFF written as "EG" for a context "eg" and fail open).
const marketOff = (markets: Record<string, Switch> | undefined, market: string): boolean => Object.entries(markets ?? {}).some(([m, v]) => m.toUpperCase() === market.toUpperCase() && v === "OFF");
function layers(key: string, v: SnapshotFlag["values"], ctx: FlagContext): FlagDecision {
  if (v?.global === "OFF") return { key, enabled: false, scope: "global" };
  if (ctx.market && marketOff(v?.markets, ctx.market)) return { key, enabled: false, scope: "market" };
  if (ctx.orgId && v?.orgs?.[ctx.orgId] === "OFF") return { key, enabled: false, scope: "org" };
  return { key, enabled: true };
}

export function evaluate(snapshot: FlagSnapshot | null | undefined, definitions: readonly FlagDefinition[], key: string, ctx: FlagContext = {}, opts: GateOptions = {}, path: readonly string[] = []): FlagDecision {
  if (isSafetyControlKey(key, opts.safetyKeys)) throw new SafetyControlNotAFlagError(key);
  if (path.includes(key)) return { key, enabled: false, scope: "dependency" }; // a dependency cycle fails closed
  const def = definitions.find((f) => f.key === key);
  if (!def) throw new Error(`Unknown flag key "${key}"`);
  for (const dep of def.dependsOn) if (!evaluate(snapshot, definitions, dep, ctx, opts, [...path, key]).enabled) return { key, enabled: false, scope: "dependency" };
  const row = snapshot?.flags.find((f) => f.key === key);
  const launchLocked = row?.launchLocked ?? def.launchLocked;
  if (launchLocked && !(row?.gateSatisfied ?? false)) return { key, enabled: false, scope: "launch-locked" };
  if (row?.expiresAt && Date.parse(row.expiresAt) <= (opts.now ?? Date.now)()) return { key, enabled: true }; // an expired override no longer restricts
  return layers(key, row?.values, ctx);
}

/** Entitlement keys outside the shared catalogue: the same snapshot layers (global/market/org), default ON; the plan default is applied by the caller. Never a safety control. */
export function evaluateEntitlement(snapshot: FlagSnapshot | null | undefined, entitlementKeys: readonly string[], key: string, ctx: FlagContext = {}, opts: GateOptions = {}): FlagDecision {
  if (isSafetyControlKey(key, opts.safetyKeys) || !entitlementKeys.includes(key)) throw new Error(`"${key}" is not an entitlement key`);
  return layers(key, snapshot?.flags.find((f) => f.key === key)?.values, ctx);
}
export const isEnabled = (snapshot: FlagSnapshot | null | undefined, definitions: readonly FlagDefinition[], key: string, ctx: FlagContext = {}, opts: GateOptions = {}): boolean => evaluate(snapshot, definitions, key, ctx, opts).enabled;
