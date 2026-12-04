// Persistence port for the subscription lifecycle. The product implements it over its own tables (tenant, orgSubscription, subscriptionInvoice,
// subscriptionEvent, subscriptionNotice, planPrice); `MemoryStore` is the reference implementation the tests use. The guarantees the engine relies on are
// the ones a database gives: each method is atomic, `transaction` commits all or nothing, invoices are unique on (orgId, periodKey), notices on
// (orgId, dedupeKey), and every conditional update returns how many rows matched (0 = someone else got there first).
import type { BillingInterval, PlanPrice } from "./price-book.ts";
import type { SubscriptionStatus } from "./plans.ts";

export interface OrgRow { orgId: string; edition: string; marketCode: string }
export interface SubscriptionRow {
  orgId: string; status: SubscriptionStatus; interval: BillingInterval; autoRenew: boolean; autoRenewForced: "ON" | "OFF" | null;
  autoRenewChangedAt: Date | null; autoRenewChangedBy: string | null;
  currentPeriodStart: Date; currentPeriodEnd: Date;
  paymentTokenRef: string | null; paymentBrand: string | null; paymentLast4: string | null; paymentExpMonth: number | null; paymentExpYear: number | null;
  failedAttempts: number; firstFailedAt: Date | null; nextRetryAt: Date | null;
  previousEdition: string | null; downgradedToLiteAt: Date | null; downgradeReason: string | null; liteReadOnlyGraceUntil: Date | null;
}
export type InvoiceStatus = "ISSUED" | "PAID" | "VOID";
export interface InvoiceRow {
  id: string; orgId: string; number: string; periodKey: string; periodStart: Date; periodEnd: Date; edition: string; currency: string;
  subtotalMinor: number; taxMinor: number; totalMinor: number; status: InvoiceStatus; attempts: number; providerRef: string | null; issuedAt: Date; paidAt: Date | null;
}
export interface EventRow { orgId: string; type: string; from: Record<string, unknown> | null; to: Record<string, unknown>; actorId: string | null; at: Date }
export interface NoticeRow { orgId: string; kind: string; payload: Record<string, unknown>; dedupeKey: string; notBefore: Date; createdAt: Date }

/** Conditions for a conditional update (all given fields must match the current row). */
export interface SubscriptionWhere { currentPeriodEnd?: Date; currentPeriodEndLte?: Date; status?: SubscriptionStatus }
export interface InvoiceWhere { status?: InvoiceStatus; attempts?: number }

export interface StoreTx {
  org(orgId: string): Promise<OrgRow | null>;
  subscription(orgId: string): Promise<SubscriptionRow | null>;
  /** Inserts unless a row exists; returns the stored row either way (a concurrent create never fails the caller). */
  createSubscription(row: SubscriptionRow): Promise<SubscriptionRow>;
  /** Conditional update; returns the number of rows changed (0 or 1). */
  updateSubscription(orgId: string, patch: Partial<SubscriptionRow>, where?: SubscriptionWhere): Promise<number>;
  /** Compare-and-set of the organisation's edition (the concurrency guard for downgrade and reactivation). */
  setEditionIf(orgId: string, expected: string, next: string): Promise<number>;
  /** "DUPLICATE" when an invoice for (orgId, periodKey) already exists. */
  createInvoice(row: InvoiceRow): Promise<"CREATED" | "DUPLICATE">;
  invoice(id: string): Promise<InvoiceRow | null>;
  latestIssuedInvoice(orgId: string): Promise<InvoiceRow | null>;
  updateInvoice(id: string, patch: Partial<InvoiceRow>, where?: InvoiceWhere): Promise<number>;
  deleteInvoice(id: string, where: InvoiceWhere): Promise<number>;
  addEvent(e: EventRow): Promise<void>;
  /** "DUPLICATE" when a notice with the same (orgId, dedupeKey) exists. */
  addNotice(n: NoticeRow): Promise<"CREATED" | "DUPLICATE">;
  noticeKeys(orgId: string, prefix: string): Promise<string[]>;
  planPrice(edition: string, marketCode: string, interval: BillingInterval, at: Date): Promise<PlanPrice | null>;
}
export interface SubscriptionStore extends StoreTx {
  transaction<T>(fn: (tx: StoreTx) => Promise<T>): Promise<T>;
  subscriptions(scope?: { orgIds?: readonly string[]; limit?: number }): Promise<SubscriptionRow[]>;
}

const clone = <T>(x: T): T => structuredClone(x);
const subMatches = (s: SubscriptionRow, w: SubscriptionWhere = {}) => (w.currentPeriodEnd === undefined || s.currentPeriodEnd.getTime() === w.currentPeriodEnd.getTime()) && (w.currentPeriodEndLte === undefined || s.currentPeriodEnd <= w.currentPeriodEndLte) && (w.status === undefined || s.status === w.status);
const invMatches = (i: InvoiceRow, w: InvoiceWhere = {}) => (w.status === undefined || i.status === w.status) && (w.attempts === undefined || i.attempts === w.attempts);

/**
 * In-memory reference store. Each method is atomic (no await inside), so concurrent callers interleave only between calls, as with a database.
 * Transactions run one at a time (as row locks would serialise them) through their own view with an undo journal, and roll back on throw.
 * Used by the kernel tests and as the template for product adapters.
 */
export class MemoryStore implements SubscriptionStore {
  orgs = new Map<string, OrgRow>(); subs = new Map<string, SubscriptionRow>(); invoices = new Map<string, InvoiceRow>();
  events: EventRow[] = []; notices: NoticeRow[] = []; prices: PlanPrice[] = [];
  private lock: Promise<void> = Promise.resolve();
  private readonly direct: StoreTx = this.view(null);
  async transaction<T>(fn: (tx: StoreTx) => Promise<T>): Promise<T> {
    let release!: () => void; const prev = this.lock; this.lock = new Promise<void>((r) => { release = r; }); await prev;
    const journal: Array<() => void> = [];
    try { return await fn(this.view(journal)); }
    catch (e) { for (const u of journal.reverse()) u(); throw e; }
    finally { release(); }
  }
  private view(journal: Array<() => void> | null): StoreTx {
    const undo = (f: () => void) => { journal?.push(f); };
    const removeRef = <T>(arr: T[], x: T) => () => { const k = arr.indexOf(x); if (k >= 0) arr.splice(k, 1); };
    return {
      org: async (orgId) => { const o = this.orgs.get(orgId); return o ? clone(o) : null; },
      subscription: async (orgId) => { const s = this.subs.get(orgId); return s ? clone(s) : null; },
      createSubscription: async (row) => { const ex = this.subs.get(row.orgId); if (ex) return clone(ex); this.subs.set(row.orgId, clone(row)); undo(() => this.subs.delete(row.orgId)); return clone(row); },
      updateSubscription: async (orgId, patch, where) => {
        const s = this.subs.get(orgId); if (!s || !subMatches(s, where)) return 0;
        const before = clone(s); Object.assign(s, clone(patch)); undo(() => this.subs.set(orgId, before)); return 1;
      },
      setEditionIf: async (orgId, expected, next) => { const o = this.orgs.get(orgId); if (!o || o.edition !== expected) return 0; o.edition = next; undo(() => { o.edition = expected; }); return 1; },
      createInvoice: async (row) => {
        for (const i of this.invoices.values()) if (i.orgId === row.orgId && i.periodKey === row.periodKey) return "DUPLICATE" as const;
        this.invoices.set(row.id, clone(row)); undo(() => this.invoices.delete(row.id)); return "CREATED" as const;
      },
      invoice: async (id) => { const i = this.invoices.get(id); return i ? clone(i) : null; },
      latestIssuedInvoice: async (orgId) => { const xs = [...this.invoices.values()].filter((i) => i.orgId === orgId && i.status === "ISSUED").sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime()); return xs[0] ? clone(xs[0]) : null; },
      updateInvoice: async (id, patch, where) => { const i = this.invoices.get(id); if (!i || !invMatches(i, where)) return 0; const before = clone(i); Object.assign(i, clone(patch)); undo(() => this.invoices.set(id, before)); return 1; },
      deleteInvoice: async (id, where) => { const i = this.invoices.get(id); if (!i || !invMatches(i, where)) return 0; this.invoices.delete(id); undo(() => this.invoices.set(id, i)); return 1; },
      addEvent: async (e) => { const ev = clone(e); this.events.push(ev); undo(removeRef(this.events, ev)); },
      addNotice: async (n) => {
        if (this.notices.some((x) => x.orgId === n.orgId && x.dedupeKey === n.dedupeKey)) return "DUPLICATE" as const;
        const nv = clone(n); this.notices.push(nv); undo(removeRef(this.notices, nv)); return "CREATED" as const;
      },
      noticeKeys: async (orgId, prefix) => this.notices.filter((n) => n.orgId === orgId && n.dedupeKey.startsWith(prefix)).map((n) => n.dedupeKey),
      planPrice: async (edition, marketCode, interval, at) => {
        const p = this.prices.filter((x) => x.edition === edition && x.marketCode === marketCode && x.interval === interval && x.validFrom <= at && (x.validTo === null || x.validTo > at)).sort((a, b) => b.validFrom.getTime() - a.validFrom.getTime())[0];
        return p ? clone(p) : null;
      },
    };
  }
  org(orgId: string) { return this.direct.org(orgId); }
  subscription(orgId: string) { return this.direct.subscription(orgId); }
  createSubscription(row: SubscriptionRow) { return this.direct.createSubscription(row); }
  updateSubscription(orgId: string, patch: Partial<SubscriptionRow>, where?: SubscriptionWhere) { return this.direct.updateSubscription(orgId, patch, where); }
  setEditionIf(orgId: string, expected: string, next: string) { return this.direct.setEditionIf(orgId, expected, next); }
  createInvoice(row: InvoiceRow) { return this.direct.createInvoice(row); }
  invoice(id: string) { return this.direct.invoice(id); }
  latestIssuedInvoice(orgId: string) { return this.direct.latestIssuedInvoice(orgId); }
  updateInvoice(id: string, patch: Partial<InvoiceRow>, where?: InvoiceWhere) { return this.direct.updateInvoice(id, patch, where); }
  deleteInvoice(id: string, where: InvoiceWhere) { return this.direct.deleteInvoice(id, where); }
  addEvent(e: EventRow) { return this.direct.addEvent(e); }
  addNotice(n: NoticeRow) { return this.direct.addNotice(n); }
  noticeKeys(orgId: string, prefix: string) { return this.direct.noticeKeys(orgId, prefix); }
  planPrice(edition: string, marketCode: string, interval: BillingInterval, at: Date) { return this.direct.planPrice(edition, marketCode, interval, at); }
  async subscriptions(scope: { orgIds?: readonly string[]; limit?: number } = {}) {
    return [...this.subs.values()].filter((s) => !scope.orgIds || scope.orgIds.includes(s.orgId)).slice(0, scope.limit ?? 1000).map(clone);
  }
}
