// E06 Entitlement and Feature Flag: the pure evaluation of a flag against the control-plane snapshot (ADR-023, ADR-024, ADR-025).
// Effective = global AND market AND org AND every dependency; a launch-locked flag is OFF until its gate is satisfied; a missing snapshot falls back to the code
// definitions (ON, launch-locked OFF); safety controls are never flags. Snapshot fetch, persistence and the route guard stay in the product.
import { isProhibited } from "./tax-boundary.ts";
export type Switch = "ON" | "OFF";
export interface SnapshotFlag { key: string; class?: string; scopes?: string[]; dependsOn?: string[]; launchLocked?: boolean; gateSatisfied?: boolean; values?: { global?: Switch; markets?: Record<string, Switch>; orgs?: Record<string, Switch> }; expiresAt?: string }
export interface FlagSnapshot { product: string; version: number | string; generatedAt: string; flags: SnapshotFlag[]; signature?: string }
/** Contracts 1.56.0 orgScope: the flag is effective only for organisations of these Clinic editions (e.g. NURSE) or specialty packs (e.g. pack_physio). */
export interface OrgScope { readonly editions?: readonly string[]; readonly packs?: readonly string[] }
export interface FlagDefinition { key: string; dependsOn: readonly string[]; launchLocked: boolean; orgScope?: OrgScope }
export interface FlagContext { orgId?: string; market?: string; /** The organisation's Clinic edition (CLINIC | NURSE); compared case-insensitively. */ edition?: string; /** Specialty packs the organisation has (exact ids). */ packs?: readonly string[] }
export type FlagScope = "global" | "market" | "org" | "dependency" | "launch-locked";
export interface FlagDecision { enabled: boolean; /** Which layer turned it OFF (for the 403 FEATURE_DISABLED body). */ scope?: FlagScope; key: string; /** Set when an org-scoped flag is OFF because the organisation is outside its editions and packs (same reason as contracts evaluateFlag). */ reason?: "out_of_org_scope" }
export interface GateOptions { /** Product safety-control ids (keys starting "safety." are always safety controls). */ safetyKeys?: readonly string[]; now?: () => number }

export class SafetyControlNotAFlagError extends Error {
  readonly key: string;
  constructor(key: string) { super(`"${key}" is a safety control (ADR-025); it can never be evaluated as a feature flag.`); this.name = "SafetyControlNotAFlagError"; this.key = key; }
}
export const isSafetyControlKey = (key: string, safetyKeys: readonly string[] = []): boolean => key.startsWith("safety.") || safetyKeys.includes(key);

// Market codes compare case-insensitively on both sides (the contract does; an exact compare would skip an OFF written as "EG" for a context "eg" and fail open).
/**
 * Contracts 1.56.0 rule: a flag with an orgScope is OFF for every organisation outside its editions and packs, whatever the snapshot says; no edition and no
 * packs in the context (or no context at all) is outside the scope (fail closed). An empty orgScope restricts nothing. Same logic as contracts evaluateFlag.
 */
export function inOrgScope(scope: OrgScope | undefined, ctx: FlagContext): boolean {
  if (!scope || !(scope.editions?.length || scope.packs?.length)) return true;
  const edition = ctx.edition?.toUpperCase();
  const inEdition = !!edition && (scope.editions ?? []).some((e) => e.toUpperCase() === edition);
  const inPack = (scope.packs ?? []).some((p) => (ctx.packs ?? []).includes(p));
  return inEdition || inPack;
}

const marketOff = (markets: Record<string, Switch> | undefined, market: string): boolean => Object.entries(markets ?? {}).some(([m, v]) => m.toUpperCase() === market.toUpperCase() && v === "OFF");
function layers(key: string, v: SnapshotFlag["values"], ctx: FlagContext): FlagDecision {
  if (v?.global === "OFF") return { key, enabled: false, scope: "global" };
  if (ctx.market && marketOff(v?.markets, ctx.market)) return { key, enabled: false, scope: "market" };
  if (ctx.orgId && v?.orgs?.[ctx.orgId] === "OFF") return { key, enabled: false, scope: "org" };
  return { key, enabled: true };
}

export function evaluate(snapshot: FlagSnapshot | null | undefined, definitions: readonly FlagDefinition[], key: string, ctx: FlagContext = {}, opts: GateOptions = {}, path: readonly string[] = []): FlagDecision {
  if (isSafetyControlKey(key, opts.safetyKeys)) throw new SafetyControlNotAFlagError(key);
  if (isProhibited("FEATURE_FLAG", key)) return { key, enabled: false, scope: "launch-locked" }; // V5.1 Part 16: no snapshot, org value or admin can turn a tax-submission capability on
  if (path.includes(key)) return { key, enabled: false, scope: "dependency" }; // a dependency cycle fails closed
  const def = definitions.find((f) => f.key === key);
  if (!def) throw new Error(`Unknown flag key "${key}"`);
  if (!inOrgScope(def.orgScope, ctx)) return { key, enabled: false, scope: "org", reason: "out_of_org_scope" }; // Nurse/Physio flags never reach general clinics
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
