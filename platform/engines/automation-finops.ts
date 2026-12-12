// V5.1 Part 34: automation cost accounting with ATOMIC reservation. Cost is reserved against every applicable scope (tenant, product, workflow, agent, day, month)
// in one synchronous step before work starts, so concurrent executions cannot jointly exceed a cap. Settlement replaces the estimate with the actual.
// The in-memory store is single-threaded-atomic; a database store must implement `reserve` as one conditional UPDATE ... WHERE used+reserved+amount <= cap per scope, in one transaction.
export type CostKind = "AI_TOKENS" | "VOICE_MINUTES" | "OCR_PAGES" | "WHATSAPP" | "SMS" | "EMAIL" | "EXTERNAL_API" | "COMPUTE" | "STORAGE" | "RETRY" | "HUMAN_EXCEPTION";
export interface Scope { kind: "tenant" | "product" | "workflow" | "agent" | "day" | "month"; id: string }
export interface CostLimit { scope: Scope; capMicros: number; hard: boolean; alertAtRatio?: number }
export type ReserveResult =
  | { ok: true; token: string; alerts: string[] }
  | { ok: false; code: "BUDGET_EXHAUSTED" | "INVALID_AMOUNT" | "UNKNOWN_TOKEN"; scope?: Scope };
interface Reservation { token: string; scopes: Scope[]; estimatedMicros: number; kind: CostKind; workflowId: string; tenant: string; settled: boolean; actualMicros: number | null; billable: boolean; released: boolean }
const key = (s: Scope) => `${s.kind}:${s.id}`;

export class CostLedger {
  private limits = new Map<string, CostLimit>(); private used = new Map<string, number>(); private held = new Map<string, number>();
  private res = new Map<string, Reservation>(); private seq = 0;
  setLimit(l: CostLimit) { if (!Number.isSafeInteger(l.capMicros) || l.capMicros < 0) throw new Error("BAD_LIMIT"); this.limits.set(key(l.scope), l); }
  /** Approved overage raises the cap explicitly and is recorded by the caller; the ledger never silently exceeds a hard cap. */
  grantOverage(scope: Scope, extraMicros: number) { const l = this.limits.get(key(scope)); if (l) l.capMicros += extraMicros; }
  reserve(scopes: Scope[], estimatedMicros: number, meta: { kind: CostKind; workflowId: string; tenant: string }): ReserveResult {
    if (!Number.isSafeInteger(estimatedMicros) || estimatedMicros < 0) return { ok: false, code: "INVALID_AMOUNT" };
    const alerts: string[] = [];
    for (const s of scopes) {            // check everything first ...
      const l = this.limits.get(key(s)); if (!l) continue;
      const after = (this.used.get(key(s)) ?? 0) + (this.held.get(key(s)) ?? 0) + estimatedMicros;
      if (l.hard && after > l.capMicros) return { ok: false, code: "BUDGET_EXHAUSTED", scope: s };
      if (l.alertAtRatio && after >= l.capMicros * l.alertAtRatio) alerts.push(`${key(s)} at ${Math.round((after / l.capMicros) * 100)}%`);
    }
    for (const s of scopes) this.held.set(key(s), (this.held.get(key(s)) ?? 0) + estimatedMicros); // ... then take it, with no await in between
    const token = `res-${++this.seq}`;
    this.res.set(token, { token, scopes, estimatedMicros, kind: meta.kind, workflowId: meta.workflowId, tenant: meta.tenant, settled: false, actualMicros: null, billable: true, released: false });
    return { ok: true, token, alerts };
  }
  /** Replace the estimate with the actual. `billable:false` records platform-defect retries so they are not charged to the customer (Part 170). */
  settle(token: string, actualMicros: number, opts: { billable?: boolean } = {}): ReserveResult | { ok: true } {
    const r = this.res.get(token); if (!r || r.settled || r.released) return { ok: false, code: "UNKNOWN_TOKEN" };
    for (const s of r.scopes) { this.held.set(key(s), (this.held.get(key(s)) ?? 0) - r.estimatedMicros); this.used.set(key(s), (this.used.get(key(s)) ?? 0) + actualMicros); }
    r.settled = true; r.actualMicros = actualMicros; r.billable = opts.billable ?? true; return { ok: true };
  }
  release(token: string) {
    const r = this.res.get(token); if (!r || r.settled || r.released) return false;
    for (const s of r.scopes) this.held.set(key(s), (this.held.get(key(s)) ?? 0) - r.estimatedMicros);
    r.released = true; return true;
  }
  usage(scope: Scope) { const k = key(scope), l = this.limits.get(k); return { usedMicros: this.used.get(k) ?? 0, heldMicros: this.held.get(k) ?? 0, capMicros: l?.capMicros ?? null, remainingMicros: l ? l.capMicros - (this.used.get(k) ?? 0) - (this.held.get(k) ?? 0) : null }; }
  /** Customer-facing statement: estimated and actual are separate; non-billable (platform defect) cost is shown but not charged. */
  statement(tenant: string) {
    let estimatedOpen = 0, actual = 0, billable = 0; const byWorkflow: Record<string, number> = {};
    for (const r of this.res.values()) {
      if (r.tenant !== tenant || r.released) continue;
      if (!r.settled) { estimatedOpen += r.estimatedMicros; continue; }
      actual += r.actualMicros!; if (r.billable) billable += r.actualMicros!; byWorkflow[r.workflowId] = (byWorkflow[r.workflowId] ?? 0) + r.actualMicros!;
    }
    return { tenant, estimatedOpenMicros: estimatedOpen, actualMicros: actual, billableMicros: billable, nonBillableMicros: actual - billable, byWorkflow };
  }
}

/** Part 168: deterministic work is free of model cost; the router sends only the work that needs language understanding to a model. */
export type TaskNeed = "ARITHMETIC" | "LOOKUP" | "RULE_MATCH" | "EXTRACTION" | "SUMMARISATION" | "CLASSIFICATION_AMBIGUOUS" | "EXPLANATION";
export const needsModel = (n: TaskNeed): boolean => n === "EXTRACTION" || n === "SUMMARISATION" || n === "CLASSIFICATION_AMBIGUOUS" || n === "EXPLANATION";
