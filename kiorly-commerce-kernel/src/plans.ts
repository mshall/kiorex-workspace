// Plans and entitlements. Each product supplies its own edition matrix (Lab: KX-07 section 02, Pharmacy: KX-06 section 02); the kernel validates it and
// decides entitlements the same way everywhere. Prices are NOT here: plan prices come from the product's PlanPrice rows (a missing price is NEEDS_HUMAN,
// never invented). Safety controls are in every edition and are never capabilities (ADR-025).

export const FREE_EDITION = "LITE";
export const isFree = (edition: string): boolean => edition === FREE_EDITION;

export interface PlanDefinition<C extends string = string> {
  edition: string;
  /** Order in the comparison table and for upgrade/downgrade (0 = Lite). */ rank: number;
  /** null = unlimited (or not decided for this product: nothing is enforced or promised). */ maxUsers: number | null; maxBranches: number | null;
  capabilities: readonly C[];
  /** Capabilities that an add-on can unlock on this plan (e.g. insurer_claims on Pharmacy Pro). */ addOns: readonly C[];
}
export class PlanCatalog<C extends string = string> {
  private readonly byEdition: Map<string, PlanDefinition<C>>;
  readonly plans: readonly PlanDefinition<C>[];
  constructor(plans: readonly PlanDefinition<C>[]) {
    const m = new Map<string, PlanDefinition<C>>();
    for (const p of plans) {
      if (m.has(p.edition)) throw new Error(`edition ${p.edition} defined twice`);
      for (const n of [p.maxUsers, p.maxBranches]) if (n !== null && (!Number.isInteger(n) || n < 1)) throw new Error(`${p.edition}: limits are positive integers or null`);
      if (p.addOns.some((a) => p.capabilities.includes(a))) throw new Error(`${p.edition}: an add-on cannot also be included`);
      m.set(p.edition, { ...p, capabilities: [...p.capabilities], addOns: [...p.addOns] });
    }
    if (!m.has(FREE_EDITION)) throw new Error(`the catalogue needs the free edition ${FREE_EDITION}`);
    const ranks = plans.map((p) => p.rank); if (new Set(ranks).size !== ranks.length) throw new Error("ranks must be unique");
    if (m.get(FREE_EDITION)!.rank !== Math.min(...ranks)) throw new Error("the free edition ranks lowest");
    this.byEdition = m; this.plans = [...m.values()].sort((a, b) => a.rank - b.rank);
  }
  get(edition: string): PlanDefinition<C> { const p = this.byEdition.get(edition); if (!p) throw new Error(`unknown edition ${edition}`); return p; }
  has(edition: string): boolean { return this.byEdition.has(edition); }
  relation(current: string, other: string): "CURRENT" | "UPGRADE" | "DOWNGRADE" { const a = this.get(current).rank; const b = this.get(other).rank; return a === b ? "CURRENT" : b > a ? "UPGRADE" : "DOWNGRADE"; }
}

export type SubscriptionStatus = "ACTIVE" | "PAST_DUE" | "SUSPENDED";
export interface EntitlementSubject { edition: string; status: SubscriptionStatus | string; addOns?: readonly string[]; previousEdition?: string | null; liteReadOnlyGraceUntil?: Date | null }
export type EntitlementReason = "PLAN" | "ADD_ON" | "READ_ONLY_GRACE" | "SUSPENDED" | "NOT_IN_PLAN";
/**
 * One decision for every product. SUSPENDED gives nothing. The plan's capabilities are granted; an add-on only when the plan offers it AND the organisation
 * bought it. After a downgrade to Lite the previous edition's capabilities stay READ-ONLY until the grace date (data is never deleted, SUB-01).
 */
export function decideEntitlement<C extends string>(catalog: PlanCatalog<C>, s: EntitlementSubject, capability: C, opts: { readOnlyRequest?: boolean; now?: Date } = {}): { allowed: boolean; reason: EntitlementReason } {
  if (s.status === "SUSPENDED") return { allowed: false, reason: "SUSPENDED" };
  const plan = catalog.get(s.edition);
  if (plan.capabilities.includes(capability)) return { allowed: true, reason: "PLAN" };
  if (plan.addOns.includes(capability) && (s.addOns ?? []).includes(capability)) return { allowed: true, reason: "ADD_ON" };
  const now = opts.now ?? new Date();
  if (opts.readOnlyRequest && s.previousEdition && catalog.has(s.previousEdition) && s.liteReadOnlyGraceUntil && s.liteReadOnlyGraceUntil > now && catalog.get(s.previousEdition).capabilities.includes(capability)) return { allowed: true, reason: "READ_ONLY_GRACE" };
  return { allowed: false, reason: "NOT_IN_PLAN" };
}
/** The violated limit, or null. `countAfter` is the count the action would produce (adding the 6th user = 6). */
export function checkLimit(plan: PlanDefinition, kind: "users" | "branches", countAfter: number): { limit: number } | null {
  const limit = kind === "users" ? plan.maxUsers : plan.maxBranches; return limit !== null && countAfter > limit ? { limit } : null;
}

/** The port products call (Nest providers inject an implementation over their tables). */
export interface EntitlementsPort<C extends string = string> {
  edition(orgId: string): Promise<string>;
  isEntitled(orgId: string, capability: C, opts?: { readOnlyRequest?: boolean }): Promise<boolean>;
  checkLimit(orgId: string, kind: "users" | "branches", countAfter: number): Promise<{ limit: number } | null>;
}
/** Reference implementation over a read function (the product reads its tenant and subscription rows). */
export class KernelEntitlements<C extends string = string> implements EntitlementsPort<C> {
  private readonly catalog: PlanCatalog<C>;
  private readonly read: (orgId: string) => Promise<EntitlementSubject | null>;
  private readonly now: () => Date;
  constructor(catalog: PlanCatalog<C>, read: (orgId: string) => Promise<EntitlementSubject | null>, now: () => Date = () => new Date()) { this.catalog = catalog; this.read = read; this.now = now; }
  async edition(orgId: string): Promise<string> { return (await this.read(orgId))?.edition ?? FREE_EDITION; }
  async isEntitled(orgId: string, capability: C, opts: { readOnlyRequest?: boolean } = {}): Promise<boolean> {
    const s = (await this.read(orgId)) ?? { edition: FREE_EDITION, status: "ACTIVE" };
    return decideEntitlement(this.catalog, s, capability, { ...opts, now: this.now() }).allowed;
  }
  async checkLimit(orgId: string, kind: "users" | "branches", countAfter: number) { return checkLimit(this.catalog.get(await this.edition(orgId)), kind, countAfter); }
}
