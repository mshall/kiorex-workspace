// @kiorly/commerce-kernel tests: money and state invariants of the subscription lifecycle, entitlements parity with the Lab and Pharmacy local kernels,
// price book, billing port (live payments off), ledger, wallet and settlement. Fixtures only; no provider, no database.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addPeriod, applyBps, BillingDisabledError, checkLimit, classifyPayError, decideEntitlement, DEFAULT_SUBSCRIPTION_POLICY, invoiceLines, KernelEntitlements, KernelError,
  KiorlyPayBillingCharge, ledgerBalances, ledgerIsBalanced, MemoryCreditWallet, MemorySettlement, MemoryStore, MockBillingCharge, ModeSelectedBillingCharge, nextPrice, orderFee,
  parseSubscriptionPolicy, PlanCatalog, planPriceFor, nextPlanPrice, PriceBookError, policyFromJson, resolvePrice, SubscriptionEngine, toDecimal, toMinor, type BillingChargePort, type PlanDefinition, type PriceEntry,
  type SubscriptionPolicy,
} from "../src/index.ts";

const D = (s: string) => new Date(s);
const DAY = 86_400_000;

// The two products' edition matrices as they are today (Lab KX-07 section 02, Pharmacy KX-06 section 02), used as fixtures.
type LabCap = "analyzer_interfaces" | "home_collection" | "referral_labs" | "multi_branch" | "kiorex_bookings";
const LAB: PlanDefinition<LabCap>[] = [
  { edition: "LITE", rank: 0, maxUsers: null, maxBranches: null, capabilities: ["kiorex_bookings"], addOns: [] },
  { edition: "PRO", rank: 1, maxUsers: null, maxBranches: null, capabilities: ["kiorex_bookings", "analyzer_interfaces", "home_collection", "referral_labs"], addOns: [] },
  { edition: "CHAIN", rank: 2, maxUsers: null, maxBranches: null, capabilities: ["kiorex_bookings", "analyzer_interfaces", "home_collection", "referral_labs", "multi_branch"], addOns: [] },
];
type PhCap = "purchasing" | "forecasting" | "transfers" | "central_price_book" | "insurer_claims" | "kiorex_orders";
const PHARMACY: PlanDefinition<PhCap>[] = [
  { edition: "LITE", rank: 0, maxUsers: 2, maxBranches: 1, capabilities: ["kiorex_orders"], addOns: [] },
  { edition: "PRO", rank: 1, maxUsers: 5, maxBranches: null, capabilities: ["kiorex_orders", "purchasing", "forecasting"], addOns: ["insurer_claims"] },
  { edition: "CHAIN", rank: 2, maxUsers: null, maxBranches: null, capabilities: ["kiorex_orders", "purchasing", "forecasting", "transfers", "central_price_book", "insurer_claims"], addOns: [] },
  { edition: "ENTERPRISE", rank: 3, maxUsers: null, maxBranches: null, capabilities: ["kiorex_orders", "purchasing", "forecasting", "transfers", "central_price_book", "insurer_claims"], addOns: [] },
];

// ───────────── money ─────────────
test("money: exact minor units per currency exponent, half-up bps, invoice lines always sum, unknown currency refused", () => {
  assert.deepEqual([toMinor("150.50", "EGP"), toMinor("1.250", "KWD"), toMinor("100", "JPY"), toMinor("-0.05", "EGP")], [15050, 1250, 100, -5]);
  assert.deepEqual([toDecimal(15050, "EGP"), toDecimal(1250, "KWD"), toDecimal(-5, "EGP")], ["150.50", "1.250", "-0.05"]);
  assert.throws(() => toMinor("1.005", "EGP"), /lose precision/); assert.throws(() => toMinor("1", "XXX"), /not configured/);
  assert.deepEqual([applyBps(1000, 1450), applyBps(1, 5000), applyBps(3, 5000), applyBps(-3, 5000)], [145, 1, 2, -2]);
  for (let s = 0; s < 20_000; s += 137) for (const r of [0, 5, 14, 14.25, 100]) { const l = invoiceLines(s, r); assert.equal(l.totalMinor, l.subtotalMinor + l.taxMinor); assert.ok(Number.isSafeInteger(l.taxMinor)); }
  assert.deepEqual(invoiceLines(99_900, 14), { subtotalMinor: 99_900, taxMinor: 13_986, totalMinor: 113_886 });
  assert.throws(() => invoiceLines(100, 14.125), /two decimals/);
});

// ───────────── plans and entitlements (parity with the local kernels) ─────────────
test("entitlements: same decisions as Lab's and Pharmacy's local kernels (plan, add-on, suspended, read-only grace), limits, catalogue validation", async () => {
  const lab = new PlanCatalog(LAB); const ph = new PlanCatalog(PHARMACY); const now = D("2026-12-04T10:00:00Z");
  assert.equal(decideEntitlement(lab, { edition: "LITE", status: "ACTIVE" }, "home_collection").allowed, false);
  assert.equal(decideEntitlement(lab, { edition: "PRO", status: "ACTIVE" }, "home_collection").reason, "PLAN");
  const grace = { edition: "LITE", status: "ACTIVE", previousEdition: "CHAIN", liteReadOnlyGraceUntil: D("2026-12-20T00:00:00Z") };
  assert.equal(decideEntitlement(lab, grace, "multi_branch", { now }).allowed, false, "writes are not allowed after the downgrade");
  assert.equal(decideEntitlement(lab, grace, "multi_branch", { now, readOnlyRequest: true }).reason, "READ_ONLY_GRACE");
  assert.equal(decideEntitlement(lab, grace, "multi_branch", { now: D("2026-12-21T00:00:00Z"), readOnlyRequest: true }).allowed, false, "grace ends");
  assert.equal(decideEntitlement(ph, { edition: "CHAIN", status: "SUSPENDED" }, "kiorex_orders").reason, "SUSPENDED");
  assert.equal(decideEntitlement(ph, { edition: "PRO", status: "ACTIVE" }, "insurer_claims").allowed, false, "add-on not bought");
  assert.equal(decideEntitlement(ph, { edition: "PRO", status: "ACTIVE", addOns: ["insurer_claims"] }, "insurer_claims").reason, "ADD_ON");
  assert.equal(decideEntitlement(ph, { edition: "LITE", status: "ACTIVE", addOns: ["insurer_claims"] }, "insurer_claims").allowed, false, "Lite does not offer the add-on");
  assert.deepEqual([checkLimit(ph.get("LITE"), "users", 3), checkLimit(ph.get("LITE"), "users", 2), checkLimit(ph.get("CHAIN"), "branches", 500)], [{ limit: 2 }, null, null]);
  const ents = new KernelEntitlements(ph, async (o) => (o === "o1" ? { edition: "PRO", status: "ACTIVE", addOns: [] } : null), () => now);
  assert.equal(await ents.isEntitled("o1", "purchasing"), true); assert.equal(await ents.edition("unknown"), "LITE"); assert.deepEqual(await ents.checkLimit("o1", "users", 6), { limit: 5 });
  assert.throws(() => new PlanCatalog([{ edition: "PRO", rank: 1, maxUsers: null, maxBranches: null, capabilities: [], addOns: [] }]), /free edition LITE/);
  assert.throws(() => new PlanCatalog([...LAB, { ...LAB[1]!, rank: 9 }]), /defined twice/);
  assert.equal(lab.relation("PRO", "LITE"), "DOWNGRADE"); assert.equal(lab.relation("PRO", "CHAIN"), "UPGRADE");
});

// ───────────── price book ─────────────
test("price book: explicit list beats default, newest valid version wins, no price is null (never zero), versioning closes the open row", () => {
  const lists = [{ id: "def", orgId: "o1", isDefault: true, active: true }, { id: "corp", orgId: "o1", isDefault: false, active: true }, { id: "old", orgId: "o1", isDefault: false, active: false }];
  const e = (o: Partial<PriceEntry>): PriceEntry => ({ orgId: "o1", priceListId: "def", itemRef: "CBC", amountMinor: 15000, currency: "EGP", version: 1, effectiveFrom: D("2026-01-01"), effectiveTo: null, createdBy: "u", ...o });
  const rows = [e({ version: 1, effectiveTo: D("2026-06-01") }), e({ version: 2, amountMinor: 18000, effectiveFrom: D("2026-06-01") }), e({ priceListId: "corp", amountMinor: 12000 }), e({ priceListId: "old", amountMinor: 1 })];
  assert.equal(resolvePrice(lists, rows, { orgId: "o1", itemRef: "CBC", at: D("2026-03-01") })!.amountMinor, 15000);
  assert.equal(resolvePrice(lists, rows, { orgId: "o1", itemRef: "CBC", at: D("2026-07-01") })!.amountMinor, 18000);
  assert.equal(resolvePrice(lists, rows, { orgId: "o1", itemRef: "CBC", priceListId: "corp", at: D("2026-07-01") })!.priceListId, "corp");
  assert.equal(resolvePrice(lists, rows, { orgId: "o1", itemRef: "CBC", priceListId: "old", at: D("2026-07-01") })!.amountMinor, 18000, "an inactive list is skipped");
  assert.equal(resolvePrice(lists, rows, { orgId: "o1", itemRef: "TSH" }), null); assert.equal(resolvePrice(lists, rows, { orgId: "o2", itemRef: "CBC" }), null, "tenants never cross");
  const n = nextPrice(rows, { orgId: "o1", priceListId: "def", itemRef: "CBC", amountMinor: 19000, currency: "EGP", actorId: "u2", at: D("2026-12-01") });
  assert.deepEqual([n.close!.version, n.close!.effectiveTo, n.open.version, n.open.effectiveTo], [2, D("2026-12-01"), 3, null]);
  assert.throws(() => nextPrice(rows, { orgId: "o1", priceListId: "def", itemRef: "CBC", amountMinor: 19000, currency: "USD", actorId: "u", at: D("2026-12-01") }), /EGP/);
  const pp = [{ edition: "PRO", marketCode: "EG", interval: "MONTHLY" as const, amountMinor: 99_900, currency: "EGP", validFrom: D("2026-01-01"), validTo: null }];
  assert.equal(planPriceFor(pp, "PRO", "EG", "MONTHLY", D("2026-12-01"))!.amountMinor, 99_900); assert.equal(planPriceFor(pp, "PRO", "SA", "MONTHLY", D("2026-12-01")), null);
});

test("price book writes are append-only: a new version starts strictly after the newest (no row ends before it starts); unchanged prices write nothing; plan prices follow the same rule (Pharmacy request, RED on 0.1.1)", () => {
  const e = (o: Partial<PriceEntry>): PriceEntry => ({ orgId: "o1", priceListId: "def", itemRef: "PANADOL", amountMinor: 3500, currency: "EGP", version: 1, effectiveFrom: D("2026-06-01T00:00:00Z"), effectiveTo: null, createdBy: "u", ...o });
  const rows = [e({ version: 1, effectiveFrom: D("2026-01-01T00:00:00Z"), effectiveTo: D("2026-06-01T00:00:00Z"), amountMinor: 3000 }), e({ version: 2 })];
  const q = { orgId: "o1", priceListId: "def", itemRef: "PANADOL", amountMinor: 4000, currency: "EGP", actorId: "u" };
  for (const at of [D("2026-05-01T00:00:00Z"), D("2026-06-01T00:00:00Z")]) assert.throws(() => nextPrice(rows, { ...q, at }), (err: unknown) => err instanceof PriceBookError && err.code === "PRICE_NOT_AFTER_LATEST" && err.details.newestVersion === 2 && err.details.newestEffectiveFrom === "2026-06-01T00:00:00.000Z");
  const ok = nextPrice(rows, { ...q, at: D("2026-06-01T00:00:01Z") }); assert.ok(ok.close!.effectiveTo! > ok.close!.effectiveFrom, "closed row never ends before it starts"); assert.equal(ok.open.version, 3);
  assert.deepEqual(nextPrice(rows, { ...q, amountMinor: 3500, at: D("2026-07-01T00:00:00Z") }, { skipUnchanged: true }), { close: null, open: null, unchanged: true });
  assert.equal(nextPrice(rows, { ...q, amountMinor: 3500, at: D("2026-07-01T00:00:00Z") }).unchanged, false, "without the option a same-price version is still written");
  assert.throws(() => nextPrice(rows, { ...q, currency: "USD", at: D("2026-07-01T00:00:00Z") }), (err: unknown) => err instanceof PriceBookError && err.code === "PRICE_CURRENCY_MISMATCH");
  const pp = [{ edition: "PRO", marketCode: "EG", interval: "MONTHLY" as const, amountMinor: 99_900, currency: "EGP", validFrom: D("2026-01-01T00:00:00Z"), validTo: D("2026-09-01T00:00:00Z") }, { edition: "PRO", marketCode: "EG", interval: "MONTHLY" as const, amountMinor: 109_900, currency: "EGP", validFrom: D("2026-09-01T00:00:00Z"), validTo: null }];
  const pq = { edition: "PRO", marketCode: "EG", interval: "MONTHLY" as const, amountMinor: 119_900, currency: "EGP" };
  assert.throws(() => nextPlanPrice(pp, { ...pq, at: D("2026-08-01T00:00:00Z") }), (err: unknown) => err instanceof PriceBookError && err.code === "PRICE_NOT_AFTER_LATEST" && err.details.newestVersion === 2);
  const np = nextPlanPrice(pp, { ...pq, at: D("2027-01-01T00:00:00Z") }); assert.deepEqual([np.close!.validTo, np.open!.validFrom, np.open!.validTo], [D("2027-01-01T00:00:00Z"), D("2027-01-01T00:00:00Z"), null]);
  assert.equal(nextPlanPrice(pp, { ...pq, amountMinor: 109_900, at: D("2027-01-01T00:00:00Z") }, { skipUnchanged: true }).unchanged, true);
  assert.equal(nextPlanPrice([], { ...pq, at: D("2027-01-01T00:00:00Z") }).open!.amountMinor, 119_900, "first plan price");
  const after = [...pp.map((p, k) => (k === 1 ? np.close! : p)), np.open!]; assert.equal(planPriceFor(after, "PRO", "EG", "MONTHLY", D("2027-02-01T00:00:00Z"))!.amountMinor, 119_900);
});

// ───────────── policy ─────────────
test("policy: lenient parse, JSON fallback, monthly periods clamp to the month end (both products rolled 31 Jan to 3 Mar)", () => {
  assert.deepEqual(parseSubscriptionPolicy({ retryDays: [7, 1, 3, 1, 200], downgradeAfterDays: 0, taxRatePercent: 140 }).retryDays, [1, 3, 7]);
  assert.equal(parseSubscriptionPolicy({ downgradeAfterDays: 0 }).downgradeAfterDays, 1); assert.deepEqual(policyFromJson("{not json"), parseSubscriptionPolicy(null));
  const legacy = (d: Date) => { const e = new Date(d); e.setUTCMonth(e.getUTCMonth() + 1); return e; }; // what Lab and Pharmacy did
  assert.equal(legacy(D("2027-01-31T09:00:00Z")).toISOString(), "2027-03-03T09:00:00.000Z", "the old roll skipped February");
  assert.equal(addPeriod(D("2027-01-31T09:00:00Z"), "MONTHLY").toISOString(), "2027-02-28T09:00:00.000Z");
  assert.equal(addPeriod(D("2028-01-31T00:00:00Z"), "MONTHLY").toISOString(), "2028-02-29T00:00:00.000Z");
  assert.equal(addPeriod(D("2028-02-29T00:00:00Z"), "ANNUAL").toISOString(), "2029-02-28T00:00:00.000Z");
  assert.equal(addPeriod(D("2026-12-15T00:00:00Z"), "MONTHLY").toISOString(), "2027-01-15T00:00:00.000Z");
  let d = D("2027-01-31T00:00:00Z"); for (let i = 0; i < 24; i++) { const n = addPeriod(d, "MONTHLY"); const len = (n.getTime() - d.getTime()) / DAY; assert.ok(len >= 28 && len <= 31, `${d.toISOString()} -> ${n.toISOString()}`); d = n; }
});

// ───────────── lifecycle world ─────────────
function world(o: { edition?: string; token?: string | null; price?: number | null; billing?: BillingChargePort; policy?: Partial<SubscriptionPolicy>; periodEnd?: string; orgs?: number } = {}) {
  const store = new MemoryStore(); const billing = o.billing ?? new MockBillingCharge(); let clock = D("2026-12-01T08:00:00Z");
  const events: string[] = []; const notices: string[] = []; let n = 0;
  const policy = { ...parseSubscriptionPolicy(null), ...(o.policy ?? {}) };
  const engine = new SubscriptionEngine({ store, billing, catalog: new PlanCatalog(PHARMACY), policy: () => policy, now: () => clock, newId: () => `inv_${++n}`, usage: async () => ({ users: 3, branches: 2 }),
    hooks: { onEvent: (e) => { events.push(`${e.orgId}:${e.type}`); }, onNotice: (x) => { notices.push(`${x.orgId}:${x.kind}`); } } });
  if (o.price !== null) store.prices.push({ edition: "PRO", marketCode: "EG", interval: "MONTHLY", amountMinor: o.price ?? 99_900, currency: "EGP", validFrom: D("2026-01-01"), validTo: null });
  for (let i = 1; i <= (o.orgs ?? 1); i++) {
    const orgId = `org${i}`; store.orgs.set(orgId, { orgId, edition: o.edition ?? "PRO", marketCode: "EG" });
    store.subs.set(orgId, { orgId, status: "ACTIVE", interval: "MONTHLY", autoRenew: true, autoRenewForced: null, autoRenewChangedAt: null, autoRenewChangedBy: null, currentPeriodStart: D("2026-11-05T00:00:00Z"), currentPeriodEnd: D(o.periodEnd ?? "2026-12-05T00:00:00Z"), paymentTokenRef: o.token === undefined ? "tok_ok" : o.token, paymentBrand: "visa", paymentLast4: "4242", paymentExpMonth: 1, paymentExpYear: 2030, failedAttempts: 0, firstFailedAt: null, nextRetryAt: null, previousEdition: null, downgradedToLiteAt: null, downgradeReason: null, liteReadOnlyGraceUntil: null });
  }
  return { store, billing, engine, events, notices, at: (s: string) => { clock = D(s); return clock; }, get now() { return clock; } };
}
const paidTotals = (s: MemoryStore) => [...s.invoices.values()].filter((i) => i.status === "PAID");

test("renewal: one invoice, charged once, exact total with tax, period rolls exactly once, hooks after commit", async () => {
  const w = world({ policy: { taxRatePercent: 14 } }); const now = w.at("2026-12-05T01:00:00Z");
  const r = await w.engine.runDaily(now);
  assert.equal(r.renewed, 1); const [inv] = paidTotals(w.store);
  assert.deepEqual([inv!.subtotalMinor, inv!.taxMinor, inv!.totalMinor, inv!.periodKey], [99_900, 13_986, 113_886, "2026-12-05"]);
  assert.equal((w.billing as MockBillingCharge).calls.length, 1); assert.equal((w.billing as MockBillingCharge).calls[0]!.amountMinor, 113_886);
  assert.equal(w.store.subs.get("org1")!.currentPeriodEnd.toISOString(), "2027-01-05T00:00:00.000Z");
  assert.deepEqual(w.events, ["org1:renewed"]);
  assert.equal((await w.engine.runDaily(now)).renewed, 0, "a second pass the same day does nothing");
});

test("concurrency: three parallel daily passes create one invoice, charge once and roll the period once (RED without the unique-invoice guard)", async () => {
  const w = world(); const now = w.at("2026-12-05T01:00:00Z");
  const rs = await Promise.all([w.engine.runDaily(now), w.engine.runDaily(now), w.engine.runDaily(now)]);
  assert.equal(rs.reduce((s, r) => s + r.renewed, 0), 1);
  assert.equal(w.store.invoices.size, 1); assert.equal((w.billing as MockBillingCharge).calls.length, 1);
  assert.equal(w.events.filter((e) => e.endsWith(":renewed")).length, 1);
  assert.equal(w.store.subs.get("org1")!.currentPeriodEnd.toISOString(), "2027-01-05T00:00:00.000Z");
});

test("dunning: failure -> PAST_DUE, retries on days 1/3/7 with new keys, warning the day before, downgrade to Lite on day 15 with read-only grace; data kept", async () => {
  const w = world({ token: "tok_fail" }); const t0 = w.at("2026-12-05T01:00:00Z");
  assert.equal((await w.engine.runDaily(t0)).failed, 1);
  let s = w.store.subs.get("org1")!; assert.deepEqual([s.status, s.failedAttempts, s.nextRetryAt?.toISOString()], ["PAST_DUE", 1, "2026-12-06T01:00:00.000Z"]);
  const keys = () => (w.billing as MockBillingCharge).calls.map((c) => c.idempotencyKey);
  for (const d of [1, 2, 3, 7]) await w.engine.runDaily(w.at(new Date(t0.getTime() + d * DAY).toISOString()));
  assert.deepEqual(keys(), ["renew:org1:2026-12-05", "renew:org1:2026-12-05:r2", "renew:org1:2026-12-05:r3", "renew:org1:2026-12-05:r4"]);
  await w.engine.runDaily(w.at(new Date(t0.getTime() + 14 * DAY).toISOString()));
  assert.ok(w.notices.includes("org1:downgrade_warning"));
  assert.equal((await w.engine.runDaily(w.at(new Date(t0.getTime() + 15 * DAY).toISOString()))).downgraded, 1);
  s = w.store.subs.get("org1")!; assert.equal(w.store.orgs.get("org1")!.edition, "LITE");
  assert.deepEqual([s.previousEdition, s.downgradeReason, s.status, s.failedAttempts], ["PRO", "payment_failed", "ACTIVE", 0]);
  assert.equal(decideEntitlement(new PlanCatalog(PHARMACY), { edition: "LITE", status: "ACTIVE", previousEdition: s.previousEdition, liteReadOnlyGraceUntil: s.liteReadOnlyGraceUntil }, "purchasing", { now: w.now, readOnlyRequest: true }).allowed, true);
  assert.equal(paidTotals(w.store).length, 0, "nothing was ever marked paid");
});

test("unknown outcome: a pending charge is never retried under another key; the signed callback pays once; a callback for another charge is ignored; FAILED continues dunning", async () => {
  const w = world({ token: "tok_pending" }); const t0 = w.at("2026-12-05T01:00:00Z");
  await w.engine.runDaily(t0); const inv = [...w.store.invoices.values()][0]!;
  assert.deepEqual([inv.status, inv.attempts, inv.providerRef], ["ISSUED", 1, "mock_renew:org1:2026-12-05"]);
  await w.engine.runDaily(w.at("2026-12-06T01:00:00Z")); await w.engine.runDaily(w.at("2026-12-09T01:00:00Z"));
  assert.equal((w.billing as MockBillingCharge).calls.length, 1, "no second charge while the outcome is unknown");
  assert.equal(await w.engine.applyRenewalOutcome(inv.id, "pi_someone_else", "SUCCEEDED"), true); assert.equal(w.store.invoices.get(inv.id)!.status, "ISSUED");
  assert.equal(await w.engine.applyRenewalOutcome(inv.id, inv.providerRef!, "SUCCEEDED"), true);
  assert.equal(await w.engine.applyRenewalOutcome(inv.id, inv.providerRef!, "SUCCEEDED"), true);
  assert.equal(w.events.filter((e) => e.endsWith(":renewed")).length, 1, "paid once"); assert.equal(w.store.subs.get("org1")!.currentPeriodEnd.toISOString(), "2027-01-05T00:00:00.000Z");
  assert.equal(await w.engine.applyRenewalOutcome("nope", "x", "SUCCEEDED"), false);
  const w2 = world({ token: "tok_pending" }); await w2.engine.runDaily(w2.at("2026-12-05T01:00:00Z")); const i2 = [...w2.store.invoices.values()][0]!;
  await w2.engine.applyRenewalOutcome(i2.id, i2.providerRef!, "FAILED");
  assert.deepEqual([w2.store.subs.get("org1")!.status, w2.store.subs.get("org1")!.nextRetryAt?.toISOString()], ["PAST_DUE", "2026-12-06T01:00:00.000Z"]);
});

test("late callbacks after a downgrade: FAILED never puts a Lite organisation past due; SUCCEEDED is recorded for staff review, never as a renewal (RED on the products' callback)", async () => {
  const w = world({ token: "tok_pending" }); await w.engine.runDaily(w.at("2026-12-05T01:00:00Z"));
  const inv = [...w.store.invoices.values()][0]!;
  await w.engine.downgradeToLite("org1", "platform_forced", "admin", w.at("2026-12-06T00:00:00Z"));
  await w.engine.applyRenewalOutcome(inv.id, inv.providerRef!, "FAILED", w.at("2026-12-07T00:00:00Z"));
  assert.equal(w.store.subs.get("org1")!.status, "ACTIVE", "a Lite organisation is never past due"); assert.ok(!w.notices.includes("org1:payment_failed"));
  await w.engine.applyRenewalOutcome(inv.id, inv.providerRef!, "SUCCEEDED", w.at("2026-12-08T00:00:00Z"));
  assert.equal(w.store.invoices.get(inv.id)!.status, "PAID", "the money is recorded"); assert.equal(w.store.orgs.get("org1")!.edition, "LITE", "the plan never changes silently");
  assert.ok(!w.events.includes("org1:renewed")); assert.ok(w.events.includes("org1:paid_after_downgrade")); assert.ok(w.notices.includes("org1:payment_needs_review"));
});

test("charge error: Kiorly Pay off (live payments OFF) withdraws the fresh invoice so the next pass retries; nothing charged (RED on Pharmacy's copy, which left it ISSUED)", async () => {
  let calls = 0; let on = false;
  const kp = new KiorlyPayBillingCharge(async () => { calls++; return { id: "pi_1", status: "PROCESSING" }; }, async () => on);
  const w = world({ billing: kp }); const now = w.at("2026-12-05T01:00:00Z");
  const r = await w.engine.runDaily(now);
  assert.equal(r.errors.length, 1); assert.match(r.errors[0]!.error, /Kiorly Pay renewals are off/); assert.equal(calls, 0);
  assert.equal(w.store.invoices.size, 0, "the invoice was withdrawn"); assert.ok(w.store.events.some((e) => e.type === "renewal_charge_error" && e.to.error === "KIORLY_PAY_DISABLED"));
  on = true; await w.engine.runDaily(w.at("2026-12-05T02:00:00Z"));
  const inv = [...w.store.invoices.values()][0]!; assert.deepEqual([inv.status, inv.providerRef, calls], ["ISSUED", "pi_1", 1], "real charges are only ever pending until the signed callback");
});

test("Kiorly Pay adapter: refusal codes fail (dunning), 5xx and timeouts stay pending, our own 4xx and missing configuration rethrow, the mock is the default mode", async () => {
  const pe = (status: number, code: string) => Object.assign(new Error(code), { status, body: { code } });
  assert.deepEqual([classifyPayError(pe(422, "MIT_CONSENT_MISSING")), classifyPayError(pe(422, "NO_ELIGIBLE_PROVIDER")), classifyPayError(pe(503, "X")), classifyPayError(new Error("timeout")), classifyPayError(pe(401, "BAD_SIGNATURE")), classifyPayError(Object.assign(new Error("x"), { code: "PROVIDER_NOT_CONFIGURED" }))], ["failed", "failed", "pending", "pending", "rethrow", "rethrow"]);
  const req = { orgId: "o", tokenRef: "t", amountMinor: 100, currency: "EGP", invoiceId: "i", idempotencyKey: "k" };
  assert.deepEqual(await new KiorlyPayBillingCharge(async () => { throw pe(422, "SAVED_METHOD_NOT_FOUND"); }, async () => true).charge(req), { providerRef: "", status: "failed" });
  await assert.rejects(new KiorlyPayBillingCharge(async () => { throw pe(400, "IDEMPOTENCY_KEY_REUSED"); }, async () => true).charge(req), /IDEMPOTENCY_KEY_REUSED/);
  await assert.rejects(new KiorlyPayBillingCharge(async () => ({ id: "x", status: "SUCCEEDED" }), async () => false).charge(req), BillingDisabledError);
  assert.deepEqual(await new KiorlyPayBillingCharge(async () => ({ id: "pi", status: "SUCCEEDED" }), async () => true).charge(req), { providerRef: "pi", status: "pending" }, "never 'succeeded' without the signed callback");
  // close-lab report: a product's own configuration error must reach an operator, not read as pending
  class ProviderError extends Error { constructor(m: string) { super(m); this.name = "ProviderError"; } }
  assert.equal(classifyPayError(new ProviderError("KIORLY_PAY_SAAS_ORG_ID missing")), "pending", "unknown names stay pending (safe for money)");
  assert.equal(classifyPayError(new ProviderError("x"), (e) => e instanceof ProviderError), "rethrow");
  assert.deepEqual([classifyPayError(Object.assign(new Error("x"), { code: "KIORLY_PAY_NOT_CONFIGURED" })), classifyPayError(Object.assign(new Error("x"), { name: "SettingsNotConfiguredError" }))], ["rethrow", "rethrow"]);
  await assert.rejects(new KiorlyPayBillingCharge(async () => { throw new ProviderError("no merchant id"); }, async () => true, { isConfigError: (e) => e instanceof ProviderError }).charge(req), /no merchant id/);
  assert.deepEqual(await new KiorlyPayBillingCharge(async () => { throw new ProviderError("no merchant id"); }, async () => true).charge(req), { providerRef: "", status: "pending" });
  let real = 0; const sel = new ModeSelectedBillingCharge(() => undefined, () => { real++; return new MockBillingCharge(); });
  assert.equal((await sel.charge(req)).status, "succeeded"); assert.equal(real, 0, "no mode = mock");
});

test("concurrent downgrade moves once; auto-renew off needs confirmation and downgrades at period end; activation needs a price; card numbers refused", async () => {
  const w = world(); const now = w.at("2026-12-02T00:00:00Z");
  const moved = await Promise.all([w.engine.downgradeToLite("org1", "platform_forced", "admin", now), w.engine.downgradeToLite("org1", "platform_forced", "admin", now)]);
  assert.deepEqual(moved.sort(), [false, true]); assert.equal(w.events.filter((e) => e.endsWith(":downgraded_to_lite")).length, 1);
  await assert.rejects(w.engine.activate("org1", { edition: "CHAIN" }, "owner"), (e: unknown) => e instanceof KernelError && e.code === "NO_ACTIVE_PRICE");
  const a = await w.engine.activate("org1", {}, "owner"); assert.deepEqual([a.activated, a.edition, w.store.orgs.get("org1")!.edition], [true, "PRO", "PRO"]);
  assert.equal(w.store.subs.get("org1")!.previousEdition, null);
  const w2 = world(); w2.at("2026-12-02T00:00:00Z");
  await assert.rejects(w2.engine.setAutoRenew("org1", { enabled: false }, "owner"), (e: unknown) => e instanceof KernelError && e.code === "AUTO_RENEW_CONFIRMATION_REQUIRED" && !!e.details?.impact);
  await w2.engine.setAutoRenew("org1", { enabled: false, confirmDowngrade: true }, "owner");
  assert.equal((await w2.engine.runDaily(w2.at("2026-12-05T01:00:00Z"))).downgraded, 1); assert.equal(w2.store.invoices.size, 0, "nothing charged when auto-renew was off");
  await assert.rejects(w2.engine.setPaymentMethod("org1", { tokenRef: "4242 4242 4242 4242", last4: "4242" }, "owner"), /never accepted/);
  await assert.rejects(w2.engine.activate("org1", { edition: "LITE" }, "owner"), /paid plan/);
});

test("no plan price: the period rolls without a charge and the gap is recorded (NEEDS_HUMAN, never a made-up price)", async () => {
  const w = world({ price: null }); await w.engine.runDaily(w.at("2026-12-05T01:00:00Z"));
  assert.equal(w.store.invoices.size, 0); assert.equal((w.billing as MockBillingCharge).calls.length, 0); assert.deepEqual(w.events, ["org1:renewed_without_charge"]);
});

test("reminders: the tightest offset once per period, outside quiet hours; missing payment method is its own notice", async () => {
  const w = world({ token: null }); await w.engine.runDaily(w.at("2026-11-28T20:00:00Z")); // 7 days before, 22:00 Cairo (quiet)
  const n = w.store.notices; assert.equal(n.length, 1); assert.deepEqual([n[0]!.kind, n[0]!.dedupeKey], ["payment_method_missing", "reminder:2026-12-05T00:00:00.000Z:7"]);
  assert.equal(n[0]!.notBefore.toISOString(), "2026-11-29T06:00:00.000Z", "08:00 Cairo");
  await w.engine.runDaily(w.at("2026-11-29T20:00:00Z")); assert.equal(w.store.notices.length, 1, "not again for the same offset");
  await w.engine.runDaily(w.at("2026-12-03T10:00:00Z")); assert.equal(w.store.notices.at(-1)!.dedupeKey, "reminder:2026-12-05T00:00:00.000Z:3");
});

test("hooks run only after commit: a rolled-back transaction never notifies", async () => {
  const store = new MemoryStore(); let fired = 0;
  store.orgs.set("o", { orgId: "o", edition: "PRO", marketCode: "EG" });
  const e = new SubscriptionEngine({ store, billing: new MockBillingCharge(), catalog: new PlanCatalog(PHARMACY), policy: () => DEFAULT_SUBSCRIPTION_POLICY as SubscriptionPolicy, hooks: { onNotice: () => { fired++; }, onEvent: () => { fired++; } } });
  await e.ensure("o"); const orig = store.updateSubscription.bind(store);
  await assert.rejects(store.transaction(async (tx) => { await tx.addEvent({ orgId: "o", type: "x", from: null, to: {}, actorId: null, at: new Date() }); throw new Error("boom"); }));
  assert.equal(store.events.length, 0, "rolled back");
  await e.setAutoRenew("o", { enabled: false, confirmDowngrade: true }, "owner"); assert.equal(fired, 2, "event + notice after commit");
  void orig;
});

// Long randomised run: money and state invariants after every simulated day.
test("invariants over 400 simulated days for 6 organisations with random charge outcomes and callbacks", async () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const answers = new Map<string, "succeeded" | "failed" | "pending">(); // Kiorly Pay is idempotent: the same key always gets the same answer
  const billing: BillingChargePort = { async charge(r) { await new Promise((res) => setImmediate(res)); const x = rnd(); const st = answers.get(r.idempotencyKey) ?? (x < 0.35 ? "succeeded" : x < 0.8 ? "failed" : "pending"); answers.set(r.idempotencyKey, st); return { providerRef: `pi_${r.idempotencyKey}`, status: st }; } };
  const w = world({ billing, orgs: 6, policy: { taxRatePercent: 14 } }); let t = D("2026-12-01T03:00:00Z");
  const lastEnd = new Map<string, number>();
  for (let day = 0; day < 400; day++) {
    t = new Date(t.getTime() + DAY); w.at(t.toISOString());
    await Promise.all([w.engine.runDaily(t), w.engine.runDaily(t)]);
    for (const inv of [...w.store.invoices.values()].filter((i) => i.status === "ISSUED" && i.providerRef && rnd() < 0.5)) await w.engine.applyRenewalOutcome(inv.id, inv.providerRef!, rnd() < 0.7 ? "SUCCEEDED" : "FAILED", t);
    if (day % 30 === 29) for (const [o, org] of w.store.orgs) if (org.edition === "LITE") await w.engine.activate(o, { edition: "PRO" }, "owner"); // owners come back regularly
    const keys = new Set<string>();
    for (const inv of w.store.invoices.values()) {
      assert.equal(inv.totalMinor, inv.subtotalMinor + inv.taxMinor); assert.ok(Number.isSafeInteger(inv.totalMinor) && inv.totalMinor >= 0);
      const k = `${inv.orgId}:${inv.periodKey}`; assert.ok(!keys.has(k), `two invoices for ${k}`); keys.add(k);
      assert.ok(inv.periodEnd > inv.periodStart); if (inv.status === "PAID") assert.ok(inv.paidAt && inv.providerRef);
    }
    for (const [orgId, s] of w.store.subs) {
      const ed = w.store.orgs.get(orgId)!.edition;
      assert.ok(s.currentPeriodEnd > s.currentPeriodStart, `${orgId} period`);
      const prev = lastEnd.get(orgId); if (prev !== undefined) assert.ok(s.currentPeriodEnd.getTime() >= prev, `${orgId} period moved backwards`); lastEnd.set(orgId, s.currentPeriodEnd.getTime());
      if (ed === "LITE") assert.notEqual(s.status, "PAST_DUE", `${orgId} past due on Lite`);
      if (s.status === "ACTIVE") assert.equal(s.failedAttempts, 0, `${orgId} active with failed attempts`);
    }
  }
  const types = new Set(w.store.events.map((e) => e.type)); assert.ok(paidTotals(w.store).length > 10, `paid ${paidTotals(w.store).length}`); for (const t of ["renewed", "renewal_failed", "renewal_pending", "downgraded_to_lite", "reactivated"]) assert.ok(types.has(t), `the run exercised ${t}`);
});

test("readiness for provider onboarding (OB-16): ACTIVE with a payment method, or on Lite; past due or no card is not ready, with reasons", async () => {
  const w = world(); assert.deepEqual((await w.engine.readiness("org1")).ready, true);
  const n = world({ token: null }); assert.deepEqual((await n.engine.readiness("org1")).reasons, ["NO_PAYMENT_METHOD"]);
  const f = world({ token: "tok_fail" }); await f.engine.runDaily(f.at("2026-12-05T01:00:00Z")); assert.deepEqual((await f.engine.readiness("org1")).reasons, ["PAST_DUE"]);
  const l = world({ edition: "LITE", token: null }); const r = await l.engine.readiness("org1"); assert.deepEqual([r.ready, r.onFreePlan], [true, true]);
  assert.deepEqual((await w.engine.readiness("nobody")).reasons, ["ORG_NOT_FOUND"]);
});

// ───────────── ledger, wallet, settlement ─────────────
test("ledger balances sum to zero per currency; wallet idempotent and never negative; settlement fee half-up and recorded once", async () => {
  const e = (o: object) => ({ orgId: "o", refType: "invoice", refId: "i1", debit: "AR", credit: "REVENUE", amountMinor: 1000, currency: "EGP", ...o });
  const b = ledgerBalances([e({}), e({ debit: "CASH", credit: "AR", amountMinor: 600 }), e({ currency: "KWD", amountMinor: 1250 })]);
  assert.deepEqual(b, { EGP: { AR: 400, REVENUE: -1000, CASH: 600 }, KWD: { AR: 1250, REVENUE: -1250 } }); assert.ok(ledgerIsBalanced(b));
  assert.throws(() => ledgerBalances([e({ credit: "AR", debit: "AR" })]), /two different/); assert.throws(() => ledgerBalances([e({ amountMinor: 10.5 })]));
  const w = new MemoryCreditWallet(); assert.deepEqual(await w.credit({ orgId: "o", amountMinor: 500, currency: "EGP", kind: "topup", idempotencyKey: "k1" }), { created: true });
  assert.deepEqual(await w.credit({ orgId: "o", amountMinor: 500, currency: "EGP", kind: "topup", idempotencyKey: "k1" }), { created: false });
  await assert.rejects(w.credit({ orgId: "o", amountMinor: 900, currency: "EGP", kind: "topup", idempotencyKey: "k1" }), /different amount/);
  await assert.rejects(w.credit({ orgId: "o", amountMinor: -600, currency: "EGP", kind: "spend", idempotencyKey: "k2" }), /insufficient/); assert.equal(await w.balance("o", "EGP"), 500);
  assert.deepEqual([orderFee(12_345, 400), orderFee(12_350, 400), orderFee(0, 400)], [494, 494, 0]);
  let rate = 400; const s = new MemorySettlement(() => rate);
  assert.deepEqual(await s.recordFulfilledOrder({ orgId: "o", orderRef: "kx1", orderValueMinor: 25_000, currency: "EGP" }), { created: true, feeMinor: 1000, feeRateBps: 400 });
  rate = 500; assert.deepEqual(await s.recordFulfilledOrder({ orgId: "o", orderRef: "kx1", orderValueMinor: 25_000, currency: "EGP" }), { created: false, feeMinor: 1000, feeRateBps: 400 }, "rate in force when first recorded");
  assert.deepEqual(await s.totals("o", "EGP"), { orders: 1, feesMinor: 1000, valueMinor: 25_000 });
});

test("boundaries: no environment reads, no vendor SDK, no tax-authority code, no framework imports in the kernel source", async () => {
  const { readdirSync, readFileSync } = await import("node:fs"); const { join } = await import("node:path");
  const dir = join(import.meta.dirname, "..", "src");
  for (const f of readdirSync(dir)) {
    const t = readFileSync(join(dir, f), "utf8");
    assert.doesNotMatch(t, /process\.env|from\s+["'](@nestjs|@prisma|stripe|@aws-sdk|axios|node:(fs|http|https|net|child_process))/, f);
    assert.doesNotMatch(t, /\b(ZATCA|fatoora|e-?invoic(e|ing)\s+submi\w*|invoicing\.eta\.gov|ETA\s+portal)\b/i, f);
    for (const m of t.matchAll(/from\s+["']([^"']+)["']/g)) assert.ok(m[1]!.startsWith("./"), `${f} imports ${m[1]}`);
  }
});
