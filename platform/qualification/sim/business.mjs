// Seeded synthetic businesses with injected problems, near-boundary NORMAL controls and expected results. SYNTHETIC ONLY.
// Rules and thresholds are stated here as the qualification's expectation; a product detector with a different threshold
// must be reconciled explicitly, not by editing this file after seeing results.
// usage: node business.mjs <outDir> [seed]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { rng } from "./rng.mjs";

export const ASOF = "2026-12-09";
const DAY = 86400000;
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const age = (d) => Math.round((Date.parse(ASOF) - Date.parse(d)) / DAY);
const sum = (rows, f) => rows.reduce((a, x) => a + f(x), 0);
const pad = (p, i) => `${p}-${String(i).padStart(6, "0")}`;

// A "problem" = { type, table, count, controls, inject(row,r), control(row,r), detect(row, db) }
export function apply(r, db, problems) {
  const truth = [], controls = [], used = new Map();
  for (const p of problems) {
    const rows = db[p.table];
    const taken = used.get(p.table) ?? new Set(); used.set(p.table, taken);
    const pick = (k) => { const out = []; while (out.length < k) { const i = r.int(0, rows.length - 1); if (!taken.has(i)) { taken.add(i); out.push(rows[i]); } } return out; };
    for (const row of pick(p.count)) { p.inject(row, r, db); truth.push(`${p.type}|${row.id}`); }
    for (const row of pick(p.controls)) { p.control(row, r, db); controls.push(`${p.type}|${row.id}`); }
  }
  const oracle = [];
  for (const p of problems) { const ctx = p.index?.(db); for (const row of db[p.table]) if (p.detect(row, db, ctx)) oracle.push(`${p.type}|${row.id}`); }
  return { truth: truth.sort(), controls: controls.sort(), oracle: oracle.sort() };
}

export const P = (type, table, count, controls, inject, control, detect, index) => ({ type, table, count, controls, inject, control, detect, index });

function clinic(r) {
  const db = { doctors: [], patients: [], encounters: [], results: [], invoices: [] };
  for (let i = 0; i < 10; i++) db.doctors.push({ id: pad("DOC", i) });
  for (let i = 0; i < 10000; i++) db.patients.push({ id: pad("PT", i), nationalId: `SYN${String(i).padStart(11, "0")}` });
  for (let i = 0; i < 24000; i++) {
    const date = addDays(ASOF, -r.int(2, 180)), fee = r.pick([20000, 35000, 50000, 80000]);
    db.encounters.push({ id: pad("ENC", i), patientId: pad("PT", r.int(0, 9999)), doctorId: pad("DOC", r.int(0, 9)), date, status: "COMPLETED", feeMinor: fee, billable: true });
    db.invoices.push({ id: pad("INV", i), encounterId: pad("ENC", i), totalMinor: fee, paidMinor: fee, dueDate: addDays(date, 30) });
  }
  for (let i = 0; i < 6000; i++) db.results.push({ id: pad("RES", i), patientId: pad("PT", r.int(0, 9999)), date: addDays(ASOF, -r.int(8, 120)), abnormal: false, followUpDate: null });
  const probs = [
    P("UNBILLED_ENCOUNTER", "encounters", 120, 40, (e) => { e.unbilled = true; }, (e) => { e.billable = false; e.unbilled = true; }, (e) => !!e.unbilled && e.billable),
    P("OVERDUE_RECEIVABLE_60D", "invoices", 200, 100, (v) => { v.paidMinor = 0; v.dueDate = addDays(ASOF, -61); }, (v) => { v.paidMinor = 0; v.dueDate = addDays(ASOF, -60); }, (v) => v.paidMinor < v.totalMinor && age(v.dueDate) > 60),
    P("ABNORMAL_NO_FOLLOWUP_7D", "results", 90, 90, (x) => { x.abnormal = true; }, (x) => { x.abnormal = true; x.followUpDate = addDays(x.date, 3); }, (x) => x.abnormal && !x.followUpDate && age(x.date) > 7),
    P("DUPLICATE_PATIENT", "patients", 60, 60, (p) => { p.nationalId = null; p.dupOf = true; }, (p) => { p.sharedPhone = true; }, (p) => !!p.dupOf),
  ];
  const res = apply(r, db, probs);
  const billed = db.encounters.filter((e) => !e.unbilled);
  const inv = new Map(db.invoices.map((v) => [v.encounterId, v]));
  const expected = {
    billedTotalMinor: sum(billed, (e) => inv.get(e.id).totalMinor),
    collectedMinor: sum(billed, (e) => inv.get(e.id).paidMinor),
    unbilledValueMinor: sum(db.encounters.filter((e) => e.unbilled && e.billable), (e) => e.feeMinor),
  };
  expected.outstandingMinor = expected.billedTotalMinor - expected.collectedMinor;
  db.invoices = db.invoices.filter((v) => !db.encounters[+v.encounterId.slice(4)].unbilled);
  return { db, ...res, expected };
}

function pharmacy(r) {
  const db = { branches: [], skus: [], stock: [], supplierInvoices: [] };
  for (let i = 0; i < 5; i++) db.branches.push({ id: pad("BR", i) });
  for (let i = 0; i < 30000; i++) { const cost = r.int(500, 60000); db.skus.push({ id: pad("SKU", i), costMinor: cost, priceMinor: cost + Math.ceil(cost * (0.1 + r() * 0.3)) }); }
  // one batch line per SKU, spread across branches
  for (let i = 0; i < 30000; i++) {
    const daily = r.int(0, 8), lead = r.int(2, 10);
    db.stock.push({ id: pad("STK", i), skuId: pad("SKU", i), branchId: pad("BR", i % 5), qty: daily * (lead + r.int(5, 40)) + r.int(1, 20), countedQty: null, avgDailySales: daily, leadTimeDays: lead, expiry: addDays(ASOF, r.int(120, 900)) });
  }
  for (let i = 0; i < 4000; i++) db.supplierInvoices.push({ id: pad("SINV", i), supplier: `S${r.int(1, 40)}`, number: `N${i}`, totalMinor: r.int(10000, 900000) });
  const probs = [
    P("EXPIRED_ON_SHELF", "stock", 150, 100, (s) => { s.expiry = addDays(ASOF, -r.int(1, 200)); }, (s) => { s.expiry = ASOF; }, (s) => s.qty > 0 && s.expiry < ASOF),
    P("NEAR_EXPIRY_90D", "stock", 300, 100, (s) => { s.expiry = addDays(ASOF, r.int(1, 90)); }, (s) => { s.expiry = addDays(ASOF, 91); }, (s) => s.qty > 0 && s.expiry > ASOF && age(s.expiry) >= -90),
    P("STOCKOUT_RISK", "stock", 400, 200, (s) => { s.avgDailySales = r.int(3, 8); s.qty = s.avgDailySales * s.leadTimeDays - 1; }, (s) => { s.avgDailySales = r.int(3, 8); s.qty = s.avgDailySales * s.leadTimeDays; }, (s) => s.avgDailySales > 0 && s.qty < s.avgDailySales * s.leadTimeDays),
    P("NEGATIVE_MARGIN", "skus", 80, 80, (k) => { k.priceMinor = k.costMinor - 1; }, (k) => { k.priceMinor = k.costMinor; }, (k) => k.priceMinor < k.costMinor),
    P("COUNT_VARIANCE", "stock", 120, 120, (s) => { s.countedQty = s.qty + r.pick([-3, -2, -1, 2]); }, (s) => { s.countedQty = s.qty; }, (s) => s.countedQty !== null && s.countedQty !== s.qty),
    P("DUPLICATE_SUPPLIER_INVOICE", "supplierInvoices", 25, 25,
      (v, rr, d) => { const o = d.supplierInvoices[rr.int(0, 99)]; v.supplier = o.supplier; v.number = o.number; v.totalMinor = o.totalMinor; v.dup = true; o.dupSource = true; },
      (v, rr, d) => { const o = d.supplierInvoices[rr.int(100, 199)]; v.totalMinor = o.totalMinor; v.supplier = o.supplier; },
      (v, d, first) => first.get(`${v.supplier}|${v.number}|${v.totalMinor}`) !== v.id,
      (d) => { const m = new Map(); for (const v of d.supplierInvoices) { const k = `${v.supplier}|${v.number}|${v.totalMinor}`; if (!m.has(k) || (!v.dup && m.get(k).dup)) m.set(k, v); } return new Map([...m].map(([k, v]) => [k, v.id])); }),
  ];
  // the duplicate sources must never be drawn as another problem row
  const res = apply(r, db, probs);
  const cost = new Map(db.skus.map((k) => [k.id, k.costMinor]));
  const expected = {
    stockValueAtCostMinor: sum(db.stock, (s) => Math.max(0, s.qty) * cost.get(s.skuId)),
    expiredValueAtCostMinor: sum(db.stock.filter((s) => s.expiry < ASOF), (s) => s.qty * cost.get(s.skuId)),
  };
  return { db, ...res, expected };
}

function lab(r) {
  const db = { branches: [0, 1, 2].map((i) => ({ id: pad("BR", i) })), orders: [] };
  // 7 days of 1000 orders/day; hours relative to ASOF 00:00
  for (let i = 0; i < 7000; i++) {
    const orderedH = -24 - r.int(0, 143), tat = r.pick([4, 24, 48]);
    db.orders.push({ id: pad("ORD", i), branchId: pad("BR", i % 3), orderedH, tatHours: tat, releasedH: orderedH + r.int(1, tat), rejected: false, recollectionOrderId: null, critical: false, ackH: null, priceMinor: r.pick([9000, 15000, 40000]) });
  }
  const probs = [
    P("TAT_BREACH", "orders", 150, 100, (o) => { o.releasedH = null; o.orderedH = -(o.tatHours + r.int(1, 90)); }, (o) => { o.releasedH = o.orderedH + o.tatHours; }, (o) => !o.rejected && (o.releasedH ?? 0) - o.orderedH > o.tatHours),
    P("CRITICAL_UNACKNOWLEDGED_1H", "orders", 40, 40, (o) => { o.critical = true; o.ackH = null; }, (o) => { o.critical = true; o.ackH = o.releasedH + 1; }, (o) => o.critical && o.releasedH !== null && (o.ackH === null ? -o.releasedH > 1 : o.ackH - o.releasedH > 1)),
    P("REJECTED_NOT_RECOLLECTED", "orders", 70, 70, (o) => { o.rejected = true; o.releasedH = null; }, (o) => { o.rejected = true; o.releasedH = null; o.recollectionOrderId = "ORD-R"; }, (o) => o.rejected && !o.recollectionOrderId),
  ];
  const res = apply(r, db, probs);
  return { db, ...res, expected: { releasedRevenueMinor: sum(db.orders.filter((o) => o.releasedH !== null), (o) => o.priceMinor), releasedCount: db.orders.filter((o) => o.releasedH !== null).length } };
}

function dental(r) {
  const db = { chairs: [...Array(8)].map((_, i) => ({ id: pad("CH", i) })), patients: [...Array(5000)].map((_, i) => ({ id: pad("PT", i), lastRecallDate: addDays(ASOF, r.int(10, 150)) })), plans: [], labWorks: [], instalments: [] };
  for (let i = 0; i < 1500; i++) db.plans.push({ id: pad("PLAN", i), acceptedDate: addDays(ASOF, -r.int(15, 120)), nextAppointment: addDays(ASOF, r.int(1, 30)), valueMinor: r.int(5, 300) * 10000 });
  for (let i = 0; i < 600; i++) db.labWorks.push({ id: pad("LW", i), dueDate: addDays(ASOF, r.int(1, 20)), receivedDate: null });
  for (let i = 0; i < 2500; i++) db.instalments.push({ id: pad("INS", i), dueDate: addDays(ASOF, -r.int(1, 90)), amountMinor: r.int(2, 50) * 10000, paid: true });
  const probs = [
    P("ACCEPTED_PLAN_UNSCHEDULED_14D", "plans", 90, 90, (p) => { p.nextAppointment = null; }, (p) => { p.nextAppointment = null; p.acceptedDate = addDays(ASOF, -14); }, (p) => !p.nextAppointment && age(p.acceptedDate) > 14),
    P("LAB_WORK_OVERDUE", "labWorks", 45, 45, (w) => { w.dueDate = addDays(ASOF, -r.int(1, 15)); }, (w) => { w.dueDate = ASOF; }, (w) => !w.receivedDate && w.dueDate < ASOF),
    P("MISSED_INSTALMENT", "instalments", 110, 80, (x) => { x.paid = false; }, (x) => { x.paid = false; x.dueDate = ASOF; }, (x) => !x.paid && x.dueDate < ASOF),
    P("RECALL_OVERDUE", "patients", 200, 100, (p) => { p.lastRecallDate = addDays(ASOF, -r.int(1, 200)); }, (p) => { p.lastRecallDate = ASOF; }, (p) => p.lastRecallDate < ASOF),
  ];
  const res = apply(r, db, probs);
  return { db, ...res, expected: { acceptedPlanValueMinor: sum(db.plans, (p) => p.valueMinor), overdueInstalmentMinor: sum(db.instalments.filter((x) => !x.paid && x.dueDate < ASOF), (x) => x.amountMinor) } };
}

function radiology(r) {
  const db = { centres: [0, 1, 2].map((i) => ({ id: pad("C", i) })), exams: [] };
  for (let i = 0; i < 2100; i++) { const performedH = -r.int(2, 168); db.exams.push({ id: pad("EX", i), centreId: pad("C", i % 3), performedH, reportedH: performedH + r.int(1, Math.min(24, -performedH)), orderPatient: `P${i}`, studyPatient: `P${i}`, critical: false, ackH: null, priceMinor: r.pick([25000, 90000, 180000]) }); }
  const probs = [
    P("UNREPORTED_PAST_24H", "exams", 60, 60, (e) => { e.performedH = -r.int(25, 168); e.reportedH = null; }, (e) => { e.performedH = -24; e.reportedH = null; }, (e) => e.reportedH === null && -e.performedH > 24),
    P("STUDY_PATIENT_MISMATCH", "exams", 15, 15, (e) => { e.studyPatient = e.orderPatient + "-X"; }, (e) => { e.studyPatient = e.orderPatient; }, (e) => e.studyPatient !== e.orderPatient),
    P("CRITICAL_UNACKNOWLEDGED_1H", "exams", 20, 20, (e) => { e.critical = true; e.reportedH = e.performedH + 1; e.ackH = null; }, (e) => { e.critical = true; e.reportedH = e.performedH + 1; e.ackH = e.reportedH + 1; }, (e) => e.critical && e.reportedH !== null && (e.ackH === null ? -e.reportedH > 1 : e.ackH - e.reportedH > 1)),
  ];
  const res = apply(r, db, probs);
  return { db, ...res, expected: { reportedRevenueMinor: sum(db.exams.filter((e) => e.reportedH !== null), (e) => e.priceMinor), perCentrePerDay: 100 } };
}

function nurse(r) {
  const db = { staff: [...Array(100)].map((_, i) => ({ id: pad("N", i), licenceExpiry: addDays(ASOF, r.int(60, 700)) })), visits: [] };
  for (let i = 0; i < 2100; i++) db.visits.push({ id: pad("V", i), nurseId: pad("N", r.int(0, 99)), date: addDays(ASOF, -r.int(1, 7)), checkedIn: true, documented: true, nurseLicenceExpiry: addDays(ASOF, 100) });
  const probs = [
    P("MISSED_VISIT", "visits", 50, 50, (v) => { v.checkedIn = false; v.documented = false; }, (v) => { v.checkedIn = false; v.documented = false; v.date = addDays(ASOF, 1); }, (v) => !v.checkedIn && v.date < ASOF),
    P("UNDOCUMENTED_VISIT", "visits", 70, 70, (v) => { v.documented = false; }, (v) => { v.documented = true; }, (v) => v.checkedIn && !v.documented),
    P("EXPIRED_LICENCE_VISIT", "visits", 25, 25, (v) => { v.nurseLicenceExpiry = addDays(v.date, -1); }, (v) => { v.nurseLicenceExpiry = v.date; }, (v) => v.nurseLicenceExpiry < v.date),
  ];
  return { db, ...apply(r, db, probs), expected: { visitsPerDay: 300 } };
}

function surgical(r) {
  const db = { cases: [...Array(100)].map((_, i) => ({ id: pad("CASE", i), surgeryDate: addDays(ASOF, 1 + (i % 25)), theatre: `T${i % 4}`, slot: Math.floor(i / 4) % 2, privilegeExpiry: addDays(ASOF, 200), consentVersion: 2, quoteVersion: 2 })) };
  // unique theatre-slot-day per case before injection
  db.cases.forEach((c, i) => { c.surgeryDate = addDays(ASOF, 1 + Math.floor(i / 8)); c.theatre = `T${i % 4}`; c.slot = Math.floor((i % 8) / 4); });
  const key = (c) => `${c.surgeryDate}|${c.theatre}|${c.slot}`;
  const probs = [
    P("PRIVILEGE_EXPIRES_BEFORE_SURGERY", "cases", 5, 5, (c) => { c.privilegeExpiry = addDays(c.surgeryDate, -1); }, (c) => { c.privilegeExpiry = c.surgeryDate; }, (c) => c.privilegeExpiry < c.surgeryDate),
    P("CONSENT_STALE_VERSION", "cases", 6, 6, (c) => { c.consentVersion = 1; }, (c) => { c.consentVersion = 2; }, (c) => c.consentVersion !== c.quoteVersion),
    P("RESOURCE_DOUBLE_BOOKED", "cases", 4, 4,
      (c, rr, d) => { const o = d.cases[+c.id.slice(5) ^ 1]; if (!o.dbl) { c.theatre = o.theatre; c.surgeryDate = o.surgeryDate; c.slot = o.slot; c.dbl = true; } else c.dbl = false; },
      () => {}, (c, d, n) => !!c.dbl && n.get(key(c)) > 1, (d) => d.cases.reduce((m, c) => m.set(key(c), (m.get(key(c)) ?? 0) + 1), new Map())),
  ];
  return { db, ...apply(r, db, probs), expected: { cases: 100 } };
}

function providers(r) {
  const verts = ["clinic", "nurse", "pharmacy", "lab", "dental", "radiology"];
  const db = { orgs: [...Array(18)].map((_, i) => ({ id: pad("ORG", i), vertical: verts[i % 6], profile: ["solo", "multi-branch", "enterprise"][Math.floor(i / 6)], connectedToKiorex: i % 2 === 0, branches: [1, 3, 10][Math.floor(i / 6)], licenceExpiry: addDays(ASOF, 300), hasOwner: true })) };
  const probs = [
    P("LICENCE_EXPIRED", "orgs", 2, 2, (o) => { o.licenceExpiry = addDays(ASOF, -1); }, (o) => { o.licenceExpiry = ASOF; }, (o) => o.licenceExpiry < ASOF),
    P("NO_OWNER", "orgs", 1, 1, (o) => { o.hasOwner = false; }, (o) => { o.hasOwner = true; }, (o) => !o.hasOwner),
  ];
  return { db, ...apply(r, db, probs), expected: { organisations: 18 } };
}

export const BUSINESSES = { clinic, pharmacy, lab, dental, radiology, nurse, surgical, providers };
export function generate(name, seed) { return BUSINESSES[name](rng(seed + Object.keys(BUSINESSES).indexOf(name))); }

if (process.argv[1].endsWith("business.mjs")) {
  const out = process.argv[2] ?? "out", seed = Number(process.argv[3] ?? 20261209);
  fs.mkdirSync(out, { recursive: true });
  const manifest = { seed, asOf: ASOF, businesses: {} };
  let bad = 0;
  for (const name of Object.keys(BUSINESSES)) {
    const g = generate(name, seed);
    const data = JSON.stringify(g.db);
    fs.writeFileSync(path.join(out, `${name}.json`), data);
    fs.writeFileSync(path.join(out, `${name}.truth.json`), JSON.stringify({ truth: g.truth, controls: g.controls, expected: g.expected }));
    const truthSet = new Set(g.truth);
    const oracleOk = g.oracle.length === g.truth.length && g.oracle.every((x) => truthSet.has(x));
    if (!oracleOk) { bad++; const o = new Set(g.oracle); console.error(name, "ORACLE MISMATCH extra", g.oracle.filter((x) => !truthSet.has(x)).slice(0, 5), "missing", g.truth.filter((x) => !o.has(x)).slice(0, 5)); }
    manifest.businesses[name] = { rows: Object.fromEntries(Object.entries(g.db).map(([k, v]) => [k, v.length])), injected: g.truth.length, normalControls: g.controls.length, oracleMatchesInjected: oracleOk, expected: g.expected, sha256: crypto.createHash("sha256").update(data).digest("hex") };
  }
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
  console.log(JSON.stringify(manifest, (k, v) => (k === "sha256" || k === "expected" ? undefined : v)));
  process.exit(bad ? 1 : 0);
}
