// Twelve months of one synthetic business with injected problems, near-boundary normal controls and ordinary rows (V4.3 §99, §100).
// Truth and expected money are written down at injection time, from the stated rule, never read back from the detector. SYNTHETIC ONLY.
// It scores the SHARED detector engine (platform/engines/fi-detectors.ts); it says nothing about a product's adapter or screens.
// usage: node longitudinal.mjs [seed]    (prints the result; exit 1 if any month or rule misses)
import { rng } from "./rng.mjs";
import { runDetectors } from "../../engines/fi-detectors.ts";

export const MONTHS = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
const PER_MONTH = { normal: 40, bad: 4, edge: 4 };

// Each rule: input key, and make(kind, r, n, id) -> { rows, expect }. kind: "normal" | "edge" (on the allowed side of the boundary) | "bad".
// expect (bad only) = { ids: evidence source ids, amount: expected minor units or null }.
const ref = (sourceId) => ({ sourceType: "sim", sourceId });
const one = (id, row, bad, amount) => ({ rows: [{ ref: ref(id), ...row }], expect: bad ? { ids: [id], amount } : null });
export const RULE_SPECS = {
  UNBILLED_SERVICE: ["performedServices", (k, r, d, id) => { const p = r.int(100, 900) * 100;
    return one(id, { serviceCode: "V", performedOn: d, expectedPriceMinor: p, ...(k === "normal" ? { invoiceRef: "I" } : k === "edge" ? { nonBillableReason: "follow-up" } : {}) }, k === "bad", p); }],
  PRICE_MISMATCH: ["billedLines", (k, r, d, id) => { const list = r.int(100, 900) * 100;
    return one(id, { serviceCode: "V", listPriceMinor: list, billedMinor: k === "normal" ? list : list - 500, approvedOverride: k === "edge" }, k === "bad", 500); }],
  DISCOUNT_EXCESS: ["discounts", (k, r, d, id) =>
    one(id, { limitBps: 1000, discountBps: k === "normal" ? 500 : k === "edge" ? 1000 : 1001, amountMinor: 1234, approved: false }, k === "bad", 1234)],
  UNMATCHED_COLLECTION: ["payments", (k, r, d, id) => { const a = r.int(100, 900) * 100;
    return one(id, { amountMinor: a, allocatedMinor: k === "bad" ? a - 1 : a, receivedOn: d }, k === "bad", 1); }],
  REFUND_DUPLICATE: ["refunds", (k, r, d, id) => {
    // normal: one partial refund; edge: two different partial refunds adding up to exactly the payment; bad: the same refund twice, over the payment.
    const amounts = k === "normal" ? [3000] : k === "edge" ? [4000, 6000] : [7000, 7000];
    const rows = amounts.map((amountMinor, i) => ({ ref: ref(`${id}-${i}`), paymentId: id, amountMinor, paymentAmountMinor: 10000 }));
    return { rows, expect: k === "bad" ? { ids: rows.map((x) => x.ref.sourceId), amount: 4000 } : null }; }],
  CLAIM_LATE: ["claims", (k, r, d, id, asOf) =>
    one(id, { amountMinor: 5000, state: k === "normal" ? "PAID" : "SUBMITTED", expectedPaymentBy: k === "edge" ? asOf : d.slice(0, 8) + "01" }, k === "bad", 5000)],
  SUPPLIER_PRICE_RISE: ["supplierPrices", (k, r, d, id) =>
    one(id, { itemRef: id, priorUnitMinor: 10000, unitMinor: k === "normal" ? 10000 : k === "edge" ? 10999 : 11000, annualUnits: 100 }, k === "bad", 100000)],
  INVENTORY_LOSS: ["inventoryAdjustments", (k, r, d, id) =>
    one(id, { itemRef: id, quantity: k === "normal" ? 5 : -3, reason: k === "edge" ? "TRANSFER" : "EXPIRED", unitCostMinor: 700 }, k === "bad", 2100)],
  SERVICE_UNPROFITABLE: ["serviceEconomics", (k, r, d, id) =>
    one(id, { serviceCode: id, priceMinor: k === "normal" ? 20000 : k === "edge" ? 15000 : 14999, directCostMinor: 15000, volume: 10 }, k === "bad", 10)],
  RESOURCE_UNDERUSED: ["resources", (k, r, d, id) =>
    one(id, { resourceRef: id, availableMinutes: 10000, usedMinutes: k === "normal" ? 8000 : k === "edge" ? 4000 : 3999 }, k === "bad", null)],
};

export function month(name, seed) {
  const r = rng(seed + MONTHS.indexOf(name.slice(0, 7)));
  const asOf = `${name}-28`, input = {}, truth = [];
  for (const [rule, [key, make]] of Object.entries(RULE_SPECS)) {
    input[key] = [];
    let n = 0;
    for (const [kind, count] of Object.entries(PER_MONTH).map(([k, v]) => [k, v])) {
      for (let i = 0; i < count; i++) {
        const day = `${name}-${String(r.int(2, 27)).padStart(2, "0")}`;
        const made = make(kind, r, day, `${rule}-${name}-${n++}`, asOf);
        input[key].push(...made.rows);
        if (made.expect) truth.push({ rule, ids: made.expect.ids, amount: made.expect.amount });
      }
    }
  }
  return { asOf, input, truth };
}

const keyOf = (rule, ids) => `${rule}|${[...ids].sort().join(",")}`;
export function run(seed = 20261210) {
  const rules = Object.fromEntries(Object.keys(RULE_SPECS).map((k) => [k, { injected: 0, detected: 0, truePositive: 0, wrongAmount: 0, missingExplanation: 0 }]));
  const notChecked = new Set();
  for (const m of MONTHS) {
    const { asOf, input, truth } = month(m, seed);
    const out = runDetectors({ orgRef: "SIM", currency: "EGP", asOf }, input);
    out.notChecked.forEach((x) => notChecked.add(x));
    const want = new Map(truth.map((t) => [keyOf(t.rule, t.ids), t]));
    for (const t of truth) rules[t.rule].injected++;
    for (const f of out.findings) {
      const s = rules[f.ruleId], t = want.get(keyOf(f.ruleId, f.evidence.map((e) => e.sourceId)));
      s.detected++;
      if (!t) continue;
      want.delete(keyOf(f.ruleId, t.ids)); // a second finding for the same problem is a false positive
      s.truePositive++;
      if ((f.impact?.amountMinor ?? null) !== t.amount || (f.impact && f.impact.currency !== "EGP")) s.wrongAmount++;
      const complete = (x) => x.facts.length && x.possibleCauses.length && x.recommendedActions.length;
      if (!complete(f) || !complete(f.ar)) s.missingExplanation++;
    }
  }
  const ok = notChecked.size === 0 && Object.values(rules).every((s) => s.truePositive === s.injected && s.detected === s.injected && !s.wrongAmount && !s.missingExplanation);
  return { seed, months: MONTHS.length, ok, notChecked: [...notChecked], rules };
}

if (process.argv[1]?.endsWith("longitudinal.mjs")) {
  const result = run(process.argv[2] ? Number(process.argv[2]) : undefined);
  console.log(JSON.stringify(result, null, 1));
  process.exit(result.ok ? 0 : 1);
}
