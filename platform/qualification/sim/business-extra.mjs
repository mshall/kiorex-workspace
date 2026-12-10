// The §100 problem types that business.mjs and longitudinal.mjs do not carry, as seeded data with near-boundary NORMAL controls
// and an oracle written from the stated rule. DATA ONLY: no product detector is run or scored here. SYNTHETIC ONLY.
// usage: node business-extra.mjs <outDir> [seed]   then score a product's detections with score.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { rng } from "./rng.mjs";
import { apply, P, ASOF } from "./business.mjs";

const pad = (p, i) => `${p}-${String(i).padStart(6, "0")}`;
const rows = (n, p, make) => [...Array(n)].map((_, i) => ({ id: pad(p, i), ...make(i) }));

export function generateExtra(seed = 20261210) {
  const r = rng(seed);
  const db = {
    branchMonths: rows(120, "BM", () => ({ priorRevenueMinor: r.int(100, 900) * 10000, revenueMinor: 0 })),
    payments: rows(3000, "PAY", (i) => ({ invoiceId: pad("INV", i), amountMinor: r.int(100, 900) * 100, providerRef: `R${i}` })),
    remittanceLines: rows(1500, "RL", (i) => ({ claimId: pad("CLM", i), claimedMinor: r.int(100, 900) * 100, paidMinor: 0, allocatedClaimId: pad("CLM", i) })),
    analyzerDays: rows(300, "AD", () => ({ downMinutes: r.int(0, 30) })),
    staffWeeks: rows(500, "SW", () => ({ contractMinutes: 2880, workedMinutes: r.int(2400, 2880) })),
    visits: rows(2000, "VIS", () => ({ nurseId: "N", startsInHours: r.int(25, 200) })),
    tickets: rows(800, "TCK", () => ({ status: "OPEN", ageHours: r.int(1, 47) })),
  };
  db.branchMonths.forEach((x) => (x.revenueMinor = x.priorRevenueMinor));
  db.remittanceLines.forEach((x) => (x.paidMinor = x.claimedMinor));
  const res = apply(r, db, [
    // a fall of 20% or more on the prior month
    P("REVENUE_DECLINE", "branchMonths", 8, 8, (x) => { x.revenueMinor = x.priorRevenueMinor * 0.8; }, (x) => { x.revenueMinor = x.priorRevenueMinor * 0.8 + 1; }, (x) => x.revenueMinor <= x.priorRevenueMinor * 0.8),
    // the same invoice, amount and provider reference twice (two part payments of one invoice are normal)
    P("DUPLICATE_PAYMENT", "payments", 30, 30,
      (x, rr, d) => { const o = d.payments[rr.int(0, 99)]; x.invoiceId = o.invoiceId; x.amountMinor = o.amountMinor; x.providerRef = o.providerRef; x.dup = true; },
      (x, rr, d) => { const o = d.payments[rr.int(100, 199)]; x.invoiceId = o.invoiceId; x.amountMinor = o.amountMinor; },
      (x) => !!x.dup),
    // a line allocated to a claim other than the one it names
    P("REMITTANCE_MISALLOCATED", "remittanceLines", 20, 20, (x) => { x.allocatedClaimId = x.claimId + "-X"; }, (x) => { x.paidMinor = x.claimedMinor - 100; }, (x) => x.allocatedClaimId !== x.claimId),
    // down for more than 120 minutes in a day
    P("ANALYZER_DOWNTIME", "analyzerDays", 12, 12, (x) => { x.downMinutes = r.int(121, 600); }, (x) => { x.downMinutes = 120; }, (x) => x.downMinutes > 120),
    // more than 10% over contract in a week
    P("STAFF_OVERTIME", "staffWeeks", 25, 25, (x) => { x.workedMinutes = r.int(3169, 3600); }, (x) => { x.workedMinutes = 3168; }, (x) => x.workedMinutes > x.contractMinutes * 1.1),
    // no nurse and due within 24 hours
    P("UNASSIGNED_VISIT", "visits", 40, 40, (x) => { x.nurseId = null; x.startsInHours = r.int(1, 24); }, (x) => { x.nurseId = null; x.startsInHours = 25; }, (x) => !x.nurseId && x.startsInHours <= 24),
    // still open after 48 hours
    P("SUPPORT_BACKLOG", "tickets", 45, 45, (x) => { x.ageHours = r.int(49, 400); }, (x) => { x.ageHours = 48; }, (x) => x.status === "OPEN" && x.ageHours > 48),
  ]);
  return { seed, asOf: ASOF, db, ...res };
}

if (process.argv[1]?.endsWith("business-extra.mjs")) {
  const out = process.argv[2] ?? "out", g = generateExtra(process.argv[3] ? Number(process.argv[3]) : undefined);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "extra.json"), JSON.stringify(g.db));
  fs.writeFileSync(path.join(out, "extra.truth.json"), JSON.stringify({ truth: g.truth, controls: g.controls }));
  const ok = g.oracle.join() === g.truth.join();
  console.log(JSON.stringify({ seed: g.seed, injected: g.truth.length, normalControls: g.controls.length, oracleMatchesInjected: ok, sha256: crypto.createHash("sha256").update(JSON.stringify(g.db)).digest("hex") }));
  process.exit(ok ? 0 : 1);
}
