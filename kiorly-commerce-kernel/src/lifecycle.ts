// Subscription lifecycle (E33): plan activation and reactivation, renewal, dunning, downgrade to Lite with a read-only grace window, and the signed Kiorly
// Pay renewal callback. Extracted from the identical SubscriptionService in Kiorly Lab and Kiorly Pharmacy (SUB-01), with their differences reconciled:
//   - a charge call that throws withdraws the fresh invoice so the next pass retries (Lab's fix from the WS5 joint run; Pharmacy lacked it);
//   - the daily pass can be scoped to some organisations (Lab);
//   - monthly periods clamp to the month's last day (both products rolled 31 Jan to 3 Mar);
//   - money is integer minor units end to end (both products used 2-decimal strings, wrong for 3-decimal currencies).
// Authorisation (who may change the plan) stays in the product; the engine records the actor it is given.
import { BillingDisabledError, type BillingChargePort, type ChargeResult } from "./billing.ts";
import { invoiceLines } from "./money.ts";
import { FREE_EDITION, isFree, type PlanCatalog } from "./plans.ts";
import type { BillingInterval } from "./price-book.ts";
import { addPeriod, computeDowngradeImpact, DAY_MS, decidePeriodEnd, effectiveAutoRenew, liteGraceActive, nextOutsideQuietHours, reminderOffsetsDue, type DowngradeImpact, type PlanShape, type SubscriptionPolicy } from "./policy.ts";
import type { InvoiceRow, StoreTx, SubscriptionRow, SubscriptionStore } from "./store.ts";

export type NoticeKind = "renewal_reminder" | "renewal_off_reminder" | "payment_method_missing" | "payment_failed" | "downgrade_warning" | "downgraded_to_lite" | "auto_renew_on" | "auto_renew_off" | "reactivated" | "payment_needs_review";
export type DowngradeReason = "auto_renew_off" | "payment_failed" | "platform_forced";

export class KernelError extends Error {
  readonly code: string; readonly httpStatus: number; readonly details?: Record<string, unknown>;
  constructor(code: string, message: string, httpStatus = 400, details?: Record<string, unknown>) { super(message); this.name = "KernelError"; this.code = code; this.httpStatus = httpStatus; if (details) this.details = details; }
}

/** Dunning hooks: called after the state is committed (send the notice through the MessagingHub, write the product's audit row, emit an event). Errors are reported, never undo the state. */
export interface LifecycleHooks {
  onEvent?(e: { orgId: string; type: string; from: Record<string, unknown> | null; to: Record<string, unknown>; actorId: string | null }): void | Promise<void>;
  onNotice?(n: { orgId: string; kind: NoticeKind; payload: Record<string, unknown>; dedupeKey: string; notBefore: Date }): void | Promise<void>;
  onHookError?(err: unknown, where: string): void;
}
export interface EngineDeps<C extends string = string> {
  store: SubscriptionStore; billing: BillingChargePort; catalog: PlanCatalog<C>; policy: () => SubscriptionPolicy;
  usage?: (orgId: string) => Promise<{ users: number; branches: number }>;
  hooks?: LifecycleHooks; now?: () => Date; newId?: () => string;
  /** Invoice number from org and period key (default SUB-<last 6 of org>-<yyyymmdd>). */ invoiceNumber?: (orgId: string, periodKey: string) => string;
}
export interface DailyResult { downgraded: number; renewed: number; failed: number; retried: number; reminders: number; errors: Array<{ orgId: string; error: string }> }

export class SubscriptionEngine<C extends string = string> {
  private readonly d: EngineDeps<C>;
  /** Hooks buffered per transaction, run only after that transaction commits (never for a rolled-back one). */
  private readonly hookBuf = new Map<StoreTx, Array<() => Promise<void>>>();
  constructor(deps: EngineDeps<C>) { this.d = deps; }
  private now() { return this.d.now ? this.d.now() : new Date(); }
  private id() { return this.d.newId ? this.d.newId() : globalThis.crypto.randomUUID(); }
  policy() { return this.d.policy(); }
  private shape(edition: string): PlanShape { const p = this.d.catalog.get(edition); return { edition: p.edition, maxUsers: p.maxUsers, maxBranches: p.maxBranches, capabilities: [...p.capabilities, ...p.addOns.map((a) => `${a} (add-on)`)] }; }

  private async event(tx: StoreTx, orgId: string, type: string, from: Record<string, unknown> | null, to: Record<string, unknown>, actorId: string | null) {
    await tx.addEvent({ orgId, type, from, to, actorId, at: this.now() });
    const h = this.d.hooks?.onEvent; if (h) this.hookBuf.get(tx)?.push(async () => { await h({ orgId, type, from, to, actorId }); });
  }
  private async notify(tx: StoreTx, orgId: string, kind: NoticeKind, payload: Record<string, unknown>, dedupeKey: string, notBefore = this.now()) {
    if ((await tx.addNotice({ orgId, kind, payload, dedupeKey, notBefore, createdAt: this.now() })) === "DUPLICATE") return;
    const h = this.d.hooks?.onNotice; if (h) this.hookBuf.get(tx)?.push(async () => { await h({ orgId, kind, payload, dedupeKey, notBefore }); });
  }
  private async tx<T>(fn: (tx: StoreTx) => Promise<T>): Promise<T> {
    let buf: Array<() => Promise<void>> = [];
    const r = await this.d.store.transaction(async (t) => { this.hookBuf.set(t, buf); try { return await fn(t); } finally { buf = this.hookBuf.get(t) ?? buf; this.hookBuf.delete(t); } })
      .catch((e) => { buf = []; throw e; });
    for (const h of buf) { try { await h(); } catch (e) { this.d.hooks?.onHookError?.(e, "hook"); } }
    return r;
  }

  /** Lazily creates the subscription row (period starts now, monthly, auto-renew per policy). Concurrent calls return the same row. */
  async ensure(orgId: string): Promise<SubscriptionRow> {
    const ex = await this.d.store.subscription(orgId); if (ex) return ex;
    const now = this.now();
    return this.d.store.createSubscription({ orgId, status: "ACTIVE", interval: "MONTHLY", autoRenew: this.policy().autoRenewDefault, autoRenewForced: null, autoRenewChangedAt: null, autoRenewChangedBy: null, currentPeriodStart: now, currentPeriodEnd: addPeriod(now, "MONTHLY"), paymentTokenRef: null, paymentBrand: null, paymentLast4: null, paymentExpMonth: null, paymentExpYear: null, failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, previousEdition: null, downgradedToLiteAt: null, downgradeReason: null, liteReadOnlyGraceUntil: null });
  }
  private async org(orgId: string) { const o = await this.d.store.org(orgId); if (!o) throw new KernelError("ORG_NOT_FOUND", `organisation ${orgId} not found`, 404); return o; }

  async impact(orgId: string, to: string = FREE_EDITION): Promise<DowngradeImpact> {
    const o = await this.org(orgId); const usage = this.d.usage ? await this.d.usage(orgId) : { users: 0, branches: 0 };
    return computeDowngradeImpact(this.shape(o.edition), this.shape(to), usage, this.policy().liteReadOnlyGraceDays);
  }

  /** What the subscription screen shows (no prices invented; the product adds its own price display from PlanPrice). */
  async view(orgId: string, opts: { isOwner: boolean }) {
    const sub = await this.ensure(orgId); const o = await this.org(orgId); const policy = this.policy(); const onFree = isFree(o.edition); const eff = effectiveAutoRenew(sub); const now = this.now();
    return {
      isOwner: opts.isOwner, edition: o.edition, status: sub.status, onFreePlan: onFree, autoRenew: onFree ? false : eff, autoRenewForced: sub.autoRenewForced,
      canChangeAutoRenew: !onFree && !sub.autoRenewForced && (policy.orgMayDisableAutoRenew || !eff) && opts.isOwner,
      willDowngradeAtPeriodEnd: !onFree && !eff, currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
      renewsOn: !onFree && eff ? sub.currentPeriodEnd.toISOString() : null, endsOn: !onFree && !eff ? sub.currentPeriodEnd.toISOString() : null,
      paymentMethod: sub.paymentLast4 ? { brand: sub.paymentBrand, last4: sub.paymentLast4, expMonth: sub.paymentExpMonth, expYear: sub.paymentExpYear } : null,
      downgradedToLiteAt: sub.downgradedToLiteAt?.toISOString() ?? null, downgradeReason: sub.downgradeReason,
      liteReadOnlyGraceUntil: liteGraceActive(sub, now) ? sub.liteReadOnlyGraceUntil!.toISOString() : null,
      previousEdition: sub.previousEdition, canReactivate: onFree && sub.previousEdition != null,
      downgradeImpact: onFree ? null : await this.impact(orgId),
      policy: { downgradeAfterDays: policy.downgradeAfterDays, renewalReminderDaysBefore: policy.renewalReminderDaysBefore, liteReadOnlyGraceDays: policy.liteReadOnlyGraceDays, retryDays: policy.retryDays },
    };
  }

  /**
   * Subscription readiness for provider onboarding (ADR-109 OB-16, the software-subscription activation gate): ready when the subscription is ACTIVE (not
   * past due or suspended) and either on the free plan or with a payment method on file for the next renewal. Reason codes explain a "not ready".
   */
  async readiness(orgId: string): Promise<{ ready: boolean; edition: string; status: string; onFreePlan: boolean; hasPaymentMethod: boolean; reasons: Array<"ORG_NOT_FOUND" | "PAST_DUE" | "SUSPENDED" | "NO_PAYMENT_METHOD"> }> {
    const o = await this.d.store.org(orgId);
    if (!o) return { ready: false, edition: FREE_EDITION, status: "UNKNOWN", onFreePlan: true, hasPaymentMethod: false, reasons: ["ORG_NOT_FOUND"] };
    const sub = await this.ensure(orgId); const onFree = isFree(o.edition); const reasons: Array<"PAST_DUE" | "SUSPENDED" | "NO_PAYMENT_METHOD"> = [];
    if (sub.status === "PAST_DUE") reasons.push("PAST_DUE"); if (sub.status === "SUSPENDED") reasons.push("SUSPENDED");
    if (!onFree && !sub.paymentTokenRef) reasons.push("NO_PAYMENT_METHOD");
    return { ready: reasons.length === 0, edition: o.edition, status: sub.status, onFreePlan: onFree, hasPaymentMethod: !!sub.paymentTokenRef, reasons };
  }

  async setAutoRenew(orgId: string, body: { enabled: boolean; confirmDowngrade?: boolean }, actorId: string): Promise<void> {
    const sub = await this.ensure(orgId); const o = await this.org(orgId); const policy = this.policy();
    if (isFree(o.edition)) throw new KernelError("AUTO_RENEW_NOT_APPLICABLE", "The free plan has nothing to renew");
    if (sub.autoRenewForced) throw new KernelError("AUTO_RENEW_FORCED", `Auto-renew is set to ${sub.autoRenewForced} by the platform`, 403);
    if (!body.enabled) {
      if (!policy.orgMayDisableAutoRenew) throw new KernelError("AUTO_RENEW_CANNOT_DISABLE", "Auto-renew cannot be switched off in this market", 403);
      if (body.confirmDowngrade !== true) throw new KernelError("AUTO_RENEW_CONFIRMATION_REQUIRED", "Confirm that the plan moves to Lite at the end of the period", 400, { impact: await this.impact(orgId), endsOn: sub.currentPeriodEnd.toISOString() });
    }
    if (sub.autoRenew === body.enabled) return;
    const now = this.now();
    await this.tx(async (tx) => {
      await tx.updateSubscription(orgId, { autoRenew: body.enabled, autoRenewChangedAt: now, autoRenewChangedBy: actorId });
      await this.event(tx, orgId, body.enabled ? "auto_renew_on" : "auto_renew_off", { autoRenew: sub.autoRenew }, { autoRenew: body.enabled, effectiveAt: sub.currentPeriodEnd.toISOString() }, actorId);
      await this.notify(tx, orgId, body.enabled ? "auto_renew_on" : "auto_renew_off", { edition: o.edition, endsOn: sub.currentPeriodEnd.toISOString() }, `auto_renew:${now.getTime()}`);
    });
  }

  /** Stores a provider token reference and display details only; a card number is refused outright (never accepted, never stored). */
  async setPaymentMethod(orgId: string, m: { tokenRef: string; brand?: string; last4: string; expMonth?: number; expYear?: number }, actorId: string): Promise<void> {
    if (/^\d{12,19}$/.test(m.tokenRef.replace(/[\s-]/g, ""))) throw new KernelError("PAN_NOT_ACCEPTED", "Card numbers are never accepted: send the provider token reference");
    if (!/^\d{4}$/.test(m.last4)) throw new KernelError("BAD_LAST4", "last4 is four digits");
    await this.ensure(orgId);
    await this.tx(async (tx) => {
      await tx.updateSubscription(orgId, { paymentTokenRef: m.tokenRef, paymentBrand: m.brand ?? null, paymentLast4: m.last4, paymentExpMonth: m.expMonth ?? null, paymentExpYear: m.expYear ?? null });
      await this.event(tx, orgId, "payment_method_set", null, { brand: m.brand ?? null, last4: m.last4 }, actorId);
    });
  }

  async forceAutoRenew(orgId: string, force: "ON" | "OFF" | null, reason: string, actorId: string): Promise<void> {
    if (!reason?.trim()) throw new KernelError("REASON_REQUIRED", "reason is required");
    const sub = await this.ensure(orgId); const now = this.now();
    await this.tx(async (tx) => {
      await tx.updateSubscription(orgId, { autoRenewForced: force, ...(force ? { autoRenew: force === "ON" } : {}), autoRenewChangedAt: now, autoRenewChangedBy: actorId });
      await this.event(tx, orgId, "auto_renew_forced", { autoRenew: sub.autoRenew, forced: sub.autoRenewForced }, { forced: force, reason: reason.trim() }, actorId);
    });
  }

  /** Idempotent and concurrency-safe: only the call whose compare-and-set still finds the paid edition moves the organisation. Data is never deleted. */
  async downgradeToLite(orgId: string, reason: DowngradeReason, actorId: string | null, now = this.now()): Promise<boolean> {
    const sub = await this.ensure(orgId); const o = await this.org(orgId);
    if (isFree(o.edition)) return false;
    const policy = this.policy();
    return this.tx(async (tx) => {
      if ((await tx.setEditionIf(orgId, o.edition, FREE_EDITION)) === 0) return false;
      const elapsed = sub.currentPeriodEnd <= now;
      await tx.updateSubscription(orgId, {
        previousEdition: o.edition, status: "ACTIVE", autoRenew: true, downgradedToLiteAt: now, downgradeReason: reason, liteReadOnlyGraceUntil: new Date(now.getTime() + policy.liteReadOnlyGraceDays * DAY_MS),
        failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, ...(elapsed ? { currentPeriodStart: sub.currentPeriodEnd, currentPeriodEnd: addPeriod(sub.currentPeriodEnd, "MONTHLY") } : {}),
      });
      await this.event(tx, orgId, "downgraded_to_lite", { edition: o.edition }, { edition: FREE_EDITION, reason, readOnlyGraceDays: policy.liteReadOnlyGraceDays }, actorId);
      await this.notify(tx, orgId, "downgraded_to_lite", { fromEdition: o.edition, reason, readOnlyGraceDays: policy.liteReadOnlyGraceDays }, `downgraded:${now.getTime()}`);
      return true;
    });
  }

  /**
   * Plan activation from Lite (first paid plan or back to the previous one). Needs an active plan price in the organisation's market: no price = refused
   * (NEEDS_HUMAN), never activated for free. The first charge happens at the period end through the normal renewal (product decision kept from SUB-01).
   */
  async activate(orgId: string, body: { edition?: string; interval?: BillingInterval }, actorId: string): Promise<{ activated: boolean; needsPaymentMethod: boolean; edition: string }> {
    const sub = await this.ensure(orgId); const o = await this.org(orgId);
    if (!isFree(o.edition)) throw new KernelError("ALREADY_PAID", "The organisation is already on a paid plan");
    const edition = body.edition ?? sub.previousEdition;
    if (!edition || isFree(edition) || !this.d.catalog.has(edition)) throw new KernelError("PLAN_REQUIRED", "Choose a paid plan to upgrade to");
    const interval = body.interval ?? "MONTHLY"; const now = this.now();
    if (!(await this.d.store.planPrice(edition, o.marketCode, interval, now))) throw new KernelError("NO_ACTIVE_PRICE", "No active price for this plan in your market (price to be confirmed)");
    const policy = this.policy();
    const ok = await this.tx(async (tx) => {
      if ((await tx.setEditionIf(orgId, FREE_EDITION, edition)) === 0) return false;
      await tx.updateSubscription(orgId, { interval, status: "ACTIVE", autoRenew: policy.autoRenewDefault, autoRenewChangedAt: now, autoRenewChangedBy: actorId, downgradedToLiteAt: null, downgradeReason: null, liteReadOnlyGraceUntil: null, previousEdition: null, currentPeriodStart: now, currentPeriodEnd: addPeriod(now, interval), failedAttempts: 0, firstFailedAt: null, nextRetryAt: null });
      await this.event(tx, orgId, sub.previousEdition ? "reactivated" : "activated", { edition: FREE_EDITION }, { edition, interval, autoRenew: policy.autoRenewDefault }, actorId);
      await this.notify(tx, orgId, "reactivated", { edition }, `reactivated:${now.getTime()}`);
      return true;
    });
    return { activated: ok, needsPaymentMethod: !sub.paymentTokenRef, edition };
  }
  /** SUB-01 name kept for the product swap. */
  reactivate(orgId: string, body: { edition?: string; interval?: BillingInterval }, actorId: string) { return this.activate(orgId, body, actorId); }

  // ─────────────────────────────── daily pass ───────────────────────────────
  /** Renewals, dunning, downgrades and reminders. `scope.orgIds` limits the pass (tests, per-organisation reruns); the scheduler runs it for everyone. */
  async runDaily(now = this.now(), scope: { orgIds?: readonly string[] } = {}): Promise<DailyResult> {
    const policy = this.policy(); const out: DailyResult = { downgraded: 0, renewed: 0, failed: 0, retried: 0, reminders: 0, errors: [] };
    for (const sub of await this.d.store.subscriptions({ ...(scope.orgIds ? { orgIds: scope.orgIds } : {}), limit: 1000 })) {
      try {
        const o = await this.d.store.org(sub.orgId); if (!o || isFree(o.edition)) continue;
        const eff = effectiveAutoRenew(sub);
        if (sub.status === "PAST_DUE") { await this.dunning(sub, policy, now, out); continue; }
        const d = decidePeriodEnd({ edition: o.edition, autoRenew: eff, currentPeriodEnd: sub.currentPeriodEnd, now });
        if (d === "DOWNGRADE_AUTO_RENEW_OFF") { if (await this.downgradeToLite(sub.orgId, "auto_renew_off", null, now)) out.downgraded += 1; }
        else if (d === "RENEW") await this.renew(sub, o.edition, o.marketCode, policy, now, out);
        else out.reminders += await this.reminders(sub, o.edition, o.marketCode, eff, policy, now);
      } catch (e) { out.errors.push({ orgId: sub.orgId, error: e instanceof Error ? e.message.slice(0, 200) : String(e) }); }
    }
    return out;
  }

  private async reminders(sub: SubscriptionRow, edition: string, market: string, eff: boolean, policy: SubscriptionPolicy, now: Date): Promise<number> {
    const marker = sub.currentPeriodEnd.toISOString();
    const sent = (await this.d.store.noticeKeys(sub.orgId, `reminder:${marker}:`)).map((k) => Number(k.split(":").pop()));
    const due = reminderOffsetsDue({ currentPeriodEnd: sub.currentPeriodEnd, now, offsets: policy.renewalReminderDaysBefore, alreadySent: sent });
    if (!due.length) return 0;
    const kind: NoticeKind = !eff ? "renewal_off_reminder" : sub.paymentTokenRef ? "renewal_reminder" : "payment_method_missing";
    const price = await this.d.store.planPrice(edition, market, sub.interval, now);
    await this.tx((tx) => this.notify(tx, sub.orgId, kind, { edition, renewsOn: marker, daysBefore: due[0], amountMinor: price?.amountMinor ?? null, currency: price?.currency ?? null }, `reminder:${marker}:${due[0]}`, nextOutsideQuietHours(now, policy.reminderQuietHours)));
    return 1;
  }

  private invoiceNumber(orgId: string, periodKey: string) { return this.d.invoiceNumber ? this.d.invoiceNumber(orgId, periodKey) : `SUB-${orgId.slice(-6).toUpperCase()}-${periodKey.replace(/-/g, "")}`; }

  private async renew(sub: SubscriptionRow, edition: string, market: string, policy: SubscriptionPolicy, now: Date, out: DailyResult): Promise<void> {
    const periodKey = sub.currentPeriodEnd.toISOString().slice(0, 10);
    const nextStart = sub.currentPeriodEnd; const nextEnd = addPeriod(nextStart, sub.interval);
    const price = await this.d.store.planPrice(edition, market, sub.interval, now);
    if (!price) { // no catalogue price yet (NEEDS_HUMAN): nothing can be charged, the period rolls and the gap is recorded
      const rolled = await this.tx(async (tx) => {
        if (!(await tx.updateSubscription(sub.orgId, { currentPeriodStart: nextStart, currentPeriodEnd: nextEnd }, { currentPeriodEnd: sub.currentPeriodEnd }))) return false;
        await this.event(tx, sub.orgId, "renewed_without_charge", null, { reason: "no_price", periodKey }, null); return true;
      });
      if (rolled) out.renewed += 1; return;
    }
    const lines = invoiceLines(price.amountMinor, policy.taxRatePercent);
    const inv: InvoiceRow = { id: this.id(), orgId: sub.orgId, number: this.invoiceNumber(sub.orgId, periodKey), periodKey, periodStart: nextStart, periodEnd: nextEnd, edition, currency: price.currency, ...lines, status: "ISSUED", attempts: 0, providerRef: null, issuedAt: now, paidAt: null };
    if ((await this.d.store.createInvoice(inv)) === "DUPLICATE") return; // a concurrent run already owns this period's invoice
    let res: ChargeResult;
    try {
      res = sub.paymentTokenRef ? await this.d.billing.charge({ orgId: sub.orgId, tokenRef: sub.paymentTokenRef, amountMinor: inv.totalMinor, currency: inv.currency, invoiceId: inv.id, idempotencyKey: `renew:${sub.orgId}:${periodKey}` }) : { status: "failed", providerRef: "" };
    } catch (e) {
      // the port throws only when nothing was charged (not configured, flag off, our own request refused): withdraw the fresh invoice so the next pass tries
      // again, instead of leaving an ISSUED invoice that every later pass skips
      await this.tx(async (tx) => {
        await tx.deleteInvoice(inv.id, { status: "ISSUED", attempts: 0 });
        await this.event(tx, sub.orgId, "renewal_charge_error", null, { periodKey, error: e instanceof BillingDisabledError ? e.code : (e instanceof Error ? e.message : String(e)).slice(0, 120) }, null);
      });
      throw e;
    }
    if (res.status === "pending") {
      await this.tx(async (tx) => {
        await tx.updateInvoice(inv.id, { attempts: 1, ...(res.providerRef ? { providerRef: res.providerRef } : {}) }, { status: "ISSUED" });
        await this.event(tx, sub.orgId, "renewal_pending", null, { periodKey, attempt: 1 }, null);
      });
      return;
    }
    if (res.status === "succeeded") {
      await this.tx(async (tx) => {
        if (!(await tx.updateInvoice(inv.id, { status: "PAID", paidAt: now, providerRef: res.providerRef, attempts: 1 }, { status: "ISSUED" }))) return;
        if (await tx.updateSubscription(sub.orgId, { currentPeriodStart: nextStart, currentPeriodEnd: nextEnd, failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, status: "ACTIVE" }, { currentPeriodEnd: sub.currentPeriodEnd })) await this.event(tx, sub.orgId, "renewed", null, { periodKey, invoice: inv.number }, null);
      });
      out.renewed += 1; return;
    }
    const first = policy.retryDays[0];
    await this.tx(async (tx) => {
      if (!(await tx.updateInvoice(inv.id, { attempts: 1 }, { status: "ISSUED" }))) return;
      if (!(await tx.updateSubscription(sub.orgId, { status: "PAST_DUE", failedAttempts: 1, firstFailedAt: now, nextRetryAt: first != null ? new Date(now.getTime() + first * DAY_MS) : null }, { currentPeriodEnd: sub.currentPeriodEnd, status: "ACTIVE" }))) return;
      await this.event(tx, sub.orgId, "renewal_failed", null, { periodKey, attempt: 1 }, null);
      await this.notify(tx, sub.orgId, "payment_failed", { edition, downgradeInDays: policy.downgradeAfterDays }, `failed:${periodKey}`);
    });
    out.failed += 1;
  }

  private async dunning(sub: SubscriptionRow, policy: SubscriptionPolicy, now: Date, out: DailyResult): Promise<void> {
    const first = sub.firstFailedAt ?? now; const overdue = Math.floor((now.getTime() - first.getTime()) / DAY_MS);
    const inv = await this.d.store.latestIssuedInvoice(sub.orgId);
    if (!inv) { await this.d.store.updateSubscription(sub.orgId, { status: "ACTIVE", failedAttempts: 0, firstFailedAt: null, nextRetryAt: null }, { status: "PAST_DUE" }); return; }
    if (overdue >= policy.downgradeAfterDays) { if (await this.downgradeToLite(sub.orgId, "payment_failed", null, now)) out.downgraded += 1; return; }
    if (overdue >= policy.downgradeAfterDays - 1) await this.tx((tx) => this.notify(tx, sub.orgId, "downgrade_warning", { downgradeInDays: 1 }, `warn:${inv.periodKey}`));
    if (!(sub.nextRetryAt && sub.nextRetryAt <= now && sub.paymentTokenRef)) return;
    const attempt = sub.failedAttempts + 1;
    const res = await this.d.billing.charge({ orgId: sub.orgId, tokenRef: sub.paymentTokenRef, amountMinor: inv.totalMinor, currency: inv.currency, invoiceId: inv.id, idempotencyKey: `renew:${sub.orgId}:${inv.periodKey}:r${attempt}` });
    out.retried += 1;
    if (res.status === "pending") { // no further retry until the signed callback answers (never a second charge under another key)
      await this.tx(async (tx) => {
        if (!(await tx.updateInvoice(inv.id, { attempts: attempt, ...(res.providerRef ? { providerRef: res.providerRef } : {}) }, { status: "ISSUED" }))) return; // paid meanwhile
        await tx.updateSubscription(sub.orgId, { failedAttempts: attempt, nextRetryAt: null }, { status: "PAST_DUE" });
        await this.event(tx, sub.orgId, "renewal_pending", null, { periodKey: inv.periodKey, attempt }, null);
      });
    } else if (res.status === "succeeded") {
      await this.tx(async (tx) => {
        if (!(await tx.updateInvoice(inv.id, { status: "PAID", paidAt: now, providerRef: res.providerRef, attempts: attempt }, { status: "ISSUED" }))) return; // paid once only
        await tx.updateSubscription(sub.orgId, { status: "ACTIVE", failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, currentPeriodStart: inv.periodStart, currentPeriodEnd: inv.periodEnd }, { currentPeriodEndLte: inv.periodStart });
        await this.event(tx, sub.orgId, "renewed", null, { periodKey: inv.periodKey, invoice: inv.number, attempt }, null);
      });
    } else {
      const nextOffset = policy.retryDays[attempt - 1];
      await this.tx(async (tx) => {
        // optimistic: only while still past due on this invoice (a callback or a parallel pass may have paid it meanwhile)
        if (!(await tx.updateInvoice(inv.id, { attempts: attempt }, { status: "ISSUED" }))) return;
        await tx.updateSubscription(sub.orgId, { failedAttempts: attempt, nextRetryAt: nextOffset != null ? new Date(first.getTime() + nextOffset * DAY_MS) : null }, { status: "PAST_DUE" });
      });
    }
  }

  /**
   * The signed Kiorly Pay PaymentIntentStatusChanged for a renewal charge. Idempotent: a PAID or VOID invoice is left alone; a callback for another charge
   * of the same invoice is ignored; SUCCEEDED pays and rolls the period to the invoice's; FAILED continues the dunning schedule. False = unknown invoice.
   */
  async applyRenewalOutcome(invoiceId: string, intentId: string, outcome: "SUCCEEDED" | "FAILED", now = this.now()): Promise<boolean> {
    const inv = await this.d.store.invoice(invoiceId); if (!inv) return false;
    if (inv.status !== "ISSUED") return true;
    if (inv.providerRef && inv.providerRef !== intentId) { this.d.hooks?.onHookError?.(new Error(`renewal ${inv.id}: callback for another charge ignored`), "applyRenewalOutcome"); return true; }
    if (outcome === "SUCCEEDED") {
      await this.tx(async (tx) => {
        if (!(await tx.updateInvoice(inv.id, { status: "PAID", paidAt: now, providerRef: intentId }, { status: "ISSUED" }))) return;
        const org = await tx.org(inv.orgId);
        if (!org || org.edition !== inv.edition) {
          // the money arrived after the organisation left that plan (downgraded to Lite, or moved): it is recorded as paid and handed to staff
          // (reactivate or refund), never reported as a renewal and never silently changes the plan
          await this.event(tx, inv.orgId, "paid_after_downgrade", { edition: org?.edition ?? null }, { invoice: inv.number, invoiceEdition: inv.edition, periodKey: inv.periodKey, via: "kiorly_pay" }, null);
          await this.notify(tx, inv.orgId, "payment_needs_review", { invoice: inv.number, invoiceEdition: inv.edition, currentEdition: org?.edition ?? null, totalMinor: inv.totalMinor, currency: inv.currency }, `review:${inv.id}`);
          return;
        }
        await tx.updateSubscription(inv.orgId, { status: "ACTIVE", failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, currentPeriodStart: inv.periodStart, currentPeriodEnd: inv.periodEnd }, { currentPeriodEndLte: inv.periodStart });
        await this.event(tx, inv.orgId, "renewed", null, { periodKey: inv.periodKey, invoice: inv.number, attempt: inv.attempts, via: "kiorly_pay" }, null);
      });
      return true;
    }
    const policy = this.policy(); const attempt = Math.max(1, inv.attempts);
    await this.tx(async (tx) => {
      const sub = await tx.subscription(inv.orgId); const org = await tx.org(inv.orgId);
      if (!sub || !org || org.edition !== inv.edition) return; // moved to another plan meanwhile (downgraded, reactivated): nothing to dun
      if (!(await tx.updateInvoice(inv.id, { providerRef: intentId }, { status: "ISSUED" }))) return; // paid meanwhile
      if (sub.status !== "PAST_DUE") {
        const first = policy.retryDays[0];
        if (!(await tx.updateSubscription(inv.orgId, { status: "PAST_DUE", failedAttempts: attempt, firstFailedAt: now, nextRetryAt: first != null ? new Date(now.getTime() + first * DAY_MS) : null }, { status: sub.status, currentPeriodEndLte: inv.periodStart }))) return;
        await this.event(tx, inv.orgId, "renewal_failed", null, { periodKey: inv.periodKey, attempt, via: "kiorly_pay" }, null);
        await this.notify(tx, inv.orgId, "payment_failed", { edition: org.edition, downgradeInDays: policy.downgradeAfterDays }, `failed:${inv.periodKey}`);
      } else {
        const first = sub.firstFailedAt ?? now; const nextOffset = policy.retryDays[attempt - 1];
        if (!(await tx.updateSubscription(inv.orgId, { failedAttempts: attempt, nextRetryAt: nextOffset != null ? new Date(first.getTime() + nextOffset * DAY_MS) : null }, { status: "PAST_DUE" }))) return;
        await this.event(tx, inv.orgId, "renewal_failed", null, { periodKey: inv.periodKey, attempt, via: "kiorly_pay" }, null);
      }
    });
    return true;
  }
}
