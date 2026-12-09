// V4.1 Phase E (E1/E2/E3) — red-first tests. Pure engine; products add real-DB tests on top.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rcm from "../engines/insurance-rcm.ts";
import * as ins from "../engines/insurance-core.ts";
import * as fin from "../engines/surgical-finance.ts";

function claim(id: string, history: Array<{ status: string; at: string }>, over: Partial<ins.InsuranceClaim> = {}): ins.InsuranceClaim {
  const last = history[history.length - 1]!;
  return {
    claimId: id, product: "CLINIC", orgRef: "o1", patientRef: "p1", payer: { payerRef: "py", mode: "MANUAL" },
    items: [{ serviceRef: "s", quantity: 1, amountMinor: 100_000 }], currency: "EGP", totalMinor: 100_000,
    approvedMinor: 100_000, status: "APPROVED", history, updatedAt: last.at, ...over,
  } as ins.InsuranceClaim;
}

// ───────────── E1 ─────────────
test("E1: no SUBMITTED event → NEEDS_REVIEW, never guessed from updatedAt", () => {
  const legacy = claim("legacy", [{ status: "APPROVED", at: "2026-12-07T10:00:00Z" }], { updatedAt: "2026-12-07T10:00:00Z" });
  const r = rcm.buildReceivables([legacy], "2026-12-08");
  assert.equal(r.rows.length, 0);
  assert.equal(r.needsReview.length, 1);
  assert.equal(r.needsReview[0]!.reason, "NO_SUBMISSION_EVENT");
  assert.throws(() => rcm.claimReceivableOpenedOn(legacy), /INSURANCE_OPENED_ON_AMBIGUOUS/);
  // legacy 3-arg call must not silently age it as brand new either
  assert.equal(rcm.receivablesFromClaims([legacy], "2026-12-08", "2026-12-08").length, 0);
});

test("E1: immutable receivableOpenedOn event wins; conflict with history goes to review", () => {
  const ok = claim("a", [{ status: "DRAFT", at: "2026-09-01T08:00:00Z" }, { status: "SUBMITTED", at: "2026-09-02T08:00:00Z" }, { status: "APPROVED", at: "2026-11-30T08:00:00Z" }], { receivableOpenedOn: "2026-09-02T08:00:00Z" });
  assert.equal(rcm.buildReceivables([ok], "2026-12-08").rows[0]!.openedOn, "2026-09-02");
  const bad = claim("b", ok.history, { receivableOpenedOn: "2026-11-30T08:00:00Z" });
  assert.equal(rcm.buildReceivables([bad], "2026-12-08").needsReview[0]!.reason, "OPENED_ON_CONFLICT");
});

test("E1: out-of-order history, unparsable and future dates go to review", () => {
  const ooo = claim("c", [{ status: "SUBMITTED", at: "2026-10-05T00:00:00Z" }, { status: "APPROVED", at: "2026-10-01T00:00:00Z" }]);
  assert.equal(rcm.buildReceivables([ooo], "2026-12-08").needsReview[0]!.reason, "OUT_OF_ORDER_HISTORY");
  const bad = claim("d", [{ status: "SUBMITTED", at: "not-a-date" }]);
  assert.equal(rcm.buildReceivables([bad], "2026-12-08").needsReview[0]!.reason, "UNPARSEABLE_DATE");
  const fut = claim("e", [{ status: "SUBMITTED", at: "2027-01-01T00:00:00Z" }]);
  assert.equal(rcm.buildReceivables([fut], "2026-12-08").needsReview[0]!.reason, "FUTURE_DATE");
});

test("E1: duplicate SUBMITTED events use the first; resubmission inherits the original's age; notes/payments don't reset", () => {
  const orig = claim("o", [{ status: "SUBMITTED", at: "2026-08-01T10:00:00Z" }, { status: "SUBMITTED", at: "2026-11-01T10:00:00Z" }, { status: "REJECTED", at: "2026-08-10T10:00:00Z" }], { status: "REJECTED", approvedMinor: 0 });
  // history out of order above would be review; use ordered duplicate
  const orig2 = claim("o2", [{ status: "SUBMITTED", at: "2026-08-01T10:00:00Z" }, { status: "SUBMITTED", at: "2026-08-02T10:00:00Z" }, { status: "REJECTED", at: "2026-08-10T10:00:00Z" }], { status: "REJECTED", approvedMinor: 0 });
  assert.equal(rcm.buildReceivables([orig], "2026-12-08").needsReview.length, 0 + (orig ? 0 : 1) + 0, "REJECTED originals are not receivables");
  const re = claim("re", [{ status: "DRAFT", at: "2026-09-20T00:00:00Z" }, { status: "SUBMITTED", at: "2026-09-21T00:00:00Z" }, { status: "APPROVED", at: "2026-09-25T00:00:00Z" }], { resubmissionOf: "o2" });
  const rows = rcm.buildReceivables([orig2, re], "2026-12-08").rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.openedOn, "2026-08-01", "resubmission must not reset ageing");
  const paid = { ...re, paidMinor: 10_000, updatedAt: "2026-12-07T00:00:00Z" };
  assert.equal(rcm.buildReceivables([orig2, paid], "2026-12-08").rows[0]!.openedOn, "2026-08-01");
  assert.equal(rcm.buildReceivables([orig2, paid], "2026-12-08").rows[0]!.outstandingMinor, 90_000);
});

test("E1: resubmission whose root is missing or cyclic goes to review", () => {
  const re = claim("re2", [{ status: "SUBMITTED", at: "2026-09-21T00:00:00Z" }], { resubmissionOf: "ghost" });
  assert.equal(rcm.buildReceivables([re], "2026-12-08").needsReview[0]!.reason, "ROOT_NOT_FOUND");
  const a = claim("ca", [{ status: "SUBMITTED", at: "2026-09-21T00:00:00Z" }], { resubmissionOf: "cb" });
  const b = claim("cb", [{ status: "SUBMITTED", at: "2026-09-21T00:00:00Z" }], { resubmissionOf: "ca" });
  assert.equal(rcm.buildReceivables([a, b], "2026-12-08").needsReview.every((x) => x.reason === "RESUBMISSION_CYCLE"), true);
});

test("E1: business-day boundary uses the declared timezone offset; bucket boundaries", () => {
  // 23:30Z on 1 Sep is already 2 Sep in Cairo (UTC+3 in summer 2026 = 180min)
  const c = claim("tz", [{ status: "SUBMITTED", at: "2026-09-01T23:30:00Z" }]);
  assert.equal(rcm.buildReceivables([c], "2026-12-08", { tzOffsetMinutes: 180 }).rows[0]!.openedOn, "2026-09-02");
  assert.equal(rcm.buildReceivables([c], "2026-12-08").rows[0]!.openedOn, "2026-09-01");
  assert.equal(rcm.ageingBucket(30), "0_30"); assert.equal(rcm.ageingBucket(31), "31_60");
  assert.equal(rcm.ageingBucket(60), "31_60"); assert.equal(rcm.ageingBucket(61), "61_90");
  assert.equal(rcm.ageingBucket(90), "61_90"); assert.equal(rcm.ageingBucket(91), "OVER_90");
});

test("E1: submitted exposure is separated from adjudicated receivables; currencies never summed", () => {
  const sub = claim("s1", [{ status: "SUBMITTED", at: "2026-12-01T00:00:00Z" }], { status: "SUBMITTED", approvedMinor: undefined });
  const adj = claim("s2", [{ status: "SUBMITTED", at: "2026-11-01T00:00:00Z" }, { status: "PARTIALLY_APPROVED", at: "2026-11-05T00:00:00Z" }], { status: "PARTIALLY_APPROVED", approvedMinor: 60_000 });
  const usd = claim("s3", [{ status: "SUBMITTED", at: "2026-11-01T00:00:00Z" }], { currency: "USD", status: "SUBMITTED", approvedMinor: undefined });
  const rep = rcm.receivablesAgeingReport([sub, adj, usd], "EGP", "2026-12-08");
  assert.equal(rep.report.totalOutstandingMinor, 160_000);
  assert.equal(rep.report.byKind.SUBMITTED_EXPOSURE.amountMinor, 100_000);
  assert.equal(rep.report.byKind.ADJUDICATED.amountMinor, 60_000);
  assert.equal(rep.report.currency, "EGP");
});

test("E1: ClaimBook.submit records an immutable receivableOpenedOn that later edits never move", () => {
  const book = new ins.ClaimBook();
  book.create({ claimId: "k1", idempotencyKey: "i1", product: "CLINIC", orgRef: "o1", patientRef: "p", payer: { payerRef: "py", mode: "MANUAL" }, items: [{ serviceRef: "s", quantity: 1, amountMinor: 5000 }], currency: "EGP", updatedAt: "2026-09-01T00:00:00Z" });
  const s = book.submit("o1", "k1", "2026-09-02T00:00:00Z");
  assert.equal(s.receivableOpenedOn, "2026-09-02T00:00:00Z");
  const again = book.submit("o1", "k1", "2026-11-02T00:00:00Z");
  assert.equal(again.receivableOpenedOn, "2026-09-02T00:00:00Z");
  book.adjudicate("o1", "k1", { approvedMinor: [5000], at: "2026-11-03T00:00:00Z" });
  assert.equal(book.get("o1", "k1")!.receivableOpenedOn, "2026-09-02T00:00:00Z");
});

// ───────────── E2 ─────────────
const S = { tenantRef: "t1", payerRef: "py1", remittanceRef: "R1", lineRef: "L1", currency: "EGP" };
const line = (over: Partial<rcm.RemittanceReceiptLine> = {}): rcm.RemittanceReceiptLine => ({ ...S, externalClaimRef: "EXT-1", amountMinor: 10_000, ...over });
const open = (over: Partial<rcm.MatchableReceivable> = {}): rcm.MatchableReceivable => ({ claimId: "c1", externalClaimRef: "EXT-1", expectedMinor: 10_000, currency: "EGP", ...over });

test("E2: source key excludes amount; payload hash includes it; keys are tenant/payer/currency scoped", () => {
  assert.equal(rcm.remittanceSourceKey(line()), rcm.remittanceSourceKey(line({ amountMinor: 99 })));
  assert.notEqual(rcm.remittancePayloadHash(line()), rcm.remittancePayloadHash(line({ amountMinor: 99 })));
  assert.notEqual(rcm.remittanceSourceKey(line()), rcm.remittanceSourceKey(line({ tenantRef: "t2" })));
  assert.notEqual(rcm.remittanceSourceKey(line()), rcm.remittanceSourceKey(line({ payerRef: "py2" })));
  assert.notEqual(rcm.remittanceSourceKey(line()), rcm.remittanceSourceKey(line({ currency: "USD" })));
  // delimiter injection must not collide
  assert.notEqual(rcm.remittanceSourceKey(line({ remittanceRef: "a|b", lineRef: "c" })), rcm.remittanceSourceKey(line({ remittanceRef: "a", lineRef: "b|c" })));
  assert.match(rcm.remittancePayloadHash(line()), /^v1:[0-9a-f]{64}$/);
});

test("E2: replay is DUPLICATE and settles exactly once", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { sourceKey: string; claimId: string }) => { settled.push(x.claimId); };
  const a = await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "t" });
  assert.equal(a[0]!.state, "APPLIED");
  const b = await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "t2" });
  assert.equal(b[0]!.state, "DUPLICATE");
  assert.deepEqual(settled, ["c1"]);
});

test("E2: same identity with a corrected amount is a CONFLICT, quarantined, never a new payment", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { claimId: string }) => { settled.push(x.claimId); };
  await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "t" });
  const r = await rcm.processRemittanceLines({ open: [open({ claimId: "c2", expectedMinor: 12_000 })], lines: [line({ amountMinor: 12_000 })], store, settle, at: "t2" });
  assert.equal(r[0]!.state, "NEEDS_REVIEW");
  assert.equal(r[0]!.reason, "PAYLOAD_CONFLICT");
  assert.deepEqual(settled, ["c1"]);
  assert.equal(store.conflicts.length, 1);
});

test("E2: amount-only is never settled; suggested/unmatched stay reviewable and replayable", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { claimId: string }) => { settled.push(x.claimId); };
  const amountOnly = await rcm.processRemittanceLines({ open: [open({ externalClaimRef: "OTHER" })], lines: [line({ lineRef: "L2" })], store, settle, at: "t" });
  assert.equal(amountOnly[0]!.state, "SUGGESTED");
  const none = await rcm.processRemittanceLines({ open: [], lines: [line({ lineRef: "L3", externalClaimRef: "NOPE" })], store, settle, at: "t" });
  assert.equal(none[0]!.state, "NEEDS_REVIEW");
  const short = await rcm.processRemittanceLines({ open: [open({ expectedMinor: 12_000 })], lines: [line({ lineRef: "L4" })], store, settle, at: "t" });
  assert.equal(short[0]!.state, "SUGGESTED");
  const ambiguous = await rcm.processRemittanceLines({ open: [open({ claimId: "x1", expectedMinor: 7 }), open({ claimId: "x2", expectedMinor: 8 })], lines: [line({ lineRef: "L5" })], store, settle, at: "t" });
  assert.equal(ambiguous[0]!.state, "NEEDS_REVIEW");
  assert.deepEqual(settled, []);
  // still reviewable: the receipts are not consumed
  assert.equal(store.get(rcm.remittanceSourceKey(line({ lineRef: "L2" })))!.state, "SUGGESTED");
});

test("E2: maker-checker review settles a suggested row once; maker≠checker", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { claimId: string }) => { settled.push(x.claimId); };
  await rcm.processRemittanceLines({ open: [open({ expectedMinor: 12_000 })], lines: [line()], store, settle, at: "t" });
  const key = rcm.remittanceSourceKey(line());
  await assert.rejects(rcm.resolveRemittanceReview({ store, sourceKey: key, claimId: "c1", makerRef: "u1", checkerRef: "u1", settle, at: "t" }), /MAKER_CHECKER/);
  const ok = await rcm.resolveRemittanceReview({ store, sourceKey: key, claimId: "c1", makerRef: "u1", checkerRef: "u2", settle, at: "t" });
  assert.equal(ok.state, "APPLIED");
  const again = await rcm.resolveRemittanceReview({ store, sourceKey: key, claimId: "c1", makerRef: "u1", checkerRef: "u2", settle, at: "t" });
  assert.equal(again.state, "DUPLICATE");
  assert.deepEqual(settled, ["c1"]);
});

test("E2: crash after MATCHED but before APPLIED → retry resumes, settles once (idempotent consumer)", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const ledger = new Set<string>();
  let crash = true;
  const settle = async (x: { sourceKey: string }) => { ledger.add(x.sourceKey); if (crash) { crash = false; throw new Error("CRASH"); } };
  const first = await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "t" });
  assert.equal(first[0]!.state, "MATCHED");
  assert.equal(first[0]!.retriable, true);
  const second = await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "t2" });
  assert.equal(second[0]!.state, "APPLIED");
  assert.equal(ledger.size, 1);
});

test("E2: hard crash inside settle leaves SETTLING; a later worker takes over the stale lease exactly once", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore({ yieldEveryOp: true });
  const key = rcm.remittanceSourceKey(line());
  await store.insertIfAbsent({ sourceKey: key, payloadHash: rcm.remittancePayloadHash(line()), line: line(), state: "SETTLING", claimId: "c1", version: 3, receivedAt: "2026-12-09T10:00:00Z", updatedAt: "2026-12-09T10:00:00Z" });
  let n = 0;
  const settle = async () => { n++; };
  const early = await rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "2026-12-09T10:01:00Z" });
  assert.equal(early[0]!.state, "DUPLICATE", "live lease is respected");
  const runs = await Promise.all([1, 2, 3].map(() => rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "2026-12-09T10:10:00Z" })));
  assert.equal(n, 1);
  assert.equal(runs.filter((r) => r[0]!.state === "APPLIED").length, 1);
});

test("E2: concurrent identical lines — exactly one worker settles", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore({ yieldEveryOp: true });
  let n = 0;
  const settle = async () => { await new Promise((r) => setTimeout(r, 1)); n++; };
  const runs = await Promise.all(Array.from({ length: 8 }, () => rcm.processRemittanceLines({ open: [open()], lines: [line()], store, settle, at: "2026-12-09T10:00:00Z" })));
  assert.equal(n, 1);
  assert.equal(runs.filter((r) => r[0]!.state === "APPLIED").length, 1);
  assert.equal(runs.filter((r) => r[0]!.state === "DUPLICATE").length, 7);
});

test("E2: tenants, payers and currencies are isolated; same claim ref in another tenant is independent", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { sourceKey: string; claimId: string }) => { settled.push(x.claimId); };
  // the product scopes `open` to one tenant/payer/currency; identical refs elsewhere are independent receipts
  const states: string[] = [];
  for (const l of [line(), line({ tenantRef: "t2" }), line({ payerRef: "py2" }), line({ currency: "USD" })]) {
    const r = await rcm.processRemittanceLines({ open: [open({ currency: l.currency })], lines: [l], store, settle, at: "t" });
    states.push(r[0]!.state);
  }
  assert.deepEqual(states, ["APPLIED", "APPLIED", "APPLIED", "APPLIED"]);
  assert.equal(settled.length, 4);
  // cross-currency never matches: a USD line cannot settle the EGP claim
  const x = await rcm.processRemittanceLines({ open: [open()], lines: [line({ lineRef: "Lx", currency: "USD" })], store, settle, at: "t" });
  assert.notEqual(x[0]!.state, "APPLIED");
});

test("E2: invalid identity/amount is REJECTED without touching the store", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settle = async () => { throw new Error("must not run"); };
  for (const bad of [line({ amountMinor: -1 }), line({ amountMinor: 1.5 }), line({ amountMinor: Number.MAX_SAFE_INTEGER + 2 }), line({ lineRef: "" }), line({ currency: "egp" }), line({ tenantRef: " " })]) {
    const r = await rcm.processRemittanceLines({ open: [open()], lines: [bad], store, settle, at: "t" });
    assert.equal(r[0]!.state, "REJECTED");
  }
  assert.equal(store.size, 0);
});

test("E2: two lines in one remittance cannot both settle the same claim", async () => {
  const store = new rcm.InMemoryRemittanceReceiptStore();
  const settled: string[] = [];
  const settle = async (x: { claimId: string }) => { settled.push(x.claimId); };
  const r = await rcm.processRemittanceLines({ open: [open()], lines: [line(), line({ lineRef: "L2" })], store, settle, at: "t" });
  assert.equal(r[0]!.state, "APPLIED");
  assert.notEqual(r[1]!.state, "APPLIED");
  assert.deepEqual(settled, ["c1"]);
});

// ───────────── E3 ─────────────
const quote: fin.AuthorizedQuotation = {
  quotationId: "q1", caseRef: "c1", status: "ACCEPTED", currency: "USD", gmvMinor: 300_000, platformFeeMinor: 25_000,
  contractRef: "ctr-1", providerLiabilities: { "med:h1": 250_000, "travel:hotel": 25_000 },
};
const fact = (over: Partial<fin.LedgerFact>): fin.LedgerFact => ({ entryId: "e" + Math.random(), caseRef: "c1", kind: "DEPOSIT_COLLECTED", amountMinor: 1, currency: "USD", posted: true, ...over });

test("E3: no ledger source → unknown, never zero", () => {
  const e = fin.buildAuthoritativeUnitEconomics(quote, undefined);
  assert.equal(e.collectedPlatformRevenue.valueMinor, null);
  assert.equal(e.collectedPlatformRevenue.provenance, "UNKNOWN");
  assert.equal(e.collectedPatientFunds.valueMinor, null);
  assert.equal(e.recognizedRevenue.valueMinor, null);
  assert.equal(e.estimatedContributionMargin.valueMinor, null);
  assert.equal(e.gmv.valueMinor, 300_000);
  assert.equal(e.gmv.provenance, "AUTHORIZED_QUOTATION");
  assert.equal(e.contractedPlatformFee.valueMinor, 25_000);
});

test("E3: collected revenue derives from posted ledger entries net of reversals; deposits are not revenue", () => {
  const dep = fact({ entryId: "d1", kind: "DEPOSIT_COLLECTED", amountMinor: 50_000 });
  const fee = fact({ entryId: "f1", kind: "PLATFORM_FEE_SETTLED", amountMinor: 20_000 });
  const rev = fact({ entryId: "f1r", kind: "PLATFORM_FEE_SETTLED", amountMinor: 5_000, reversalOf: "f1" });
  const ref = fact({ entryId: "r1", kind: "REFUND", amountMinor: 10_000 });
  const unposted = fact({ entryId: "u1", kind: "PLATFORM_FEE_SETTLED", amountMinor: 999, posted: false });
  const e = fin.buildAuthoritativeUnitEconomics(quote, [dep, fee, rev, ref, unposted]);
  assert.equal(e.collectedPlatformRevenue.valueMinor, 15_000);
  assert.equal(e.collectedPlatformRevenue.provenance, "LEDGER_POSTED");
  assert.equal(e.collectedPatientFunds.valueMinor, 50_000);
  assert.equal(e.refunds.valueMinor, 10_000);
  assert.equal(e.medicalPartnerLiabilities.valueMinor, 250_000);
  assert.equal(e.travelPartnerLiabilities.valueMinor, 25_000);
});

test("E3: duplicate entry ids, other case/currency, over-settlement and unaccepted quotations are rejected", () => {
  const f = fact({ entryId: "dup", kind: "PLATFORM_FEE_SETTLED", amountMinor: 1_000 });
  assert.throws(() => fin.buildAuthoritativeUnitEconomics(quote, [f, { ...f }]), (e: any) => e.code === "FINANCE_DUPLICATE_ENTRY");
  assert.throws(() => fin.buildAuthoritativeUnitEconomics(quote, [fact({ caseRef: "other" })]), (e: any) => e.code === "FINANCE_ENTRY_SCOPE");
  assert.throws(() => fin.buildAuthoritativeUnitEconomics(quote, [fact({ currency: "EGP" })]), (e: any) => e.code === "FINANCE_ENTRY_SCOPE");
  assert.throws(() => fin.buildAuthoritativeUnitEconomics(quote, [fact({ kind: "PLATFORM_FEE_SETTLED", amountMinor: 25_001 })]), (e: any) => e.code === "FINANCE_SETTLED_GT_AUTHORIZED");
  assert.throws(() => fin.buildAuthoritativeUnitEconomics({ ...quote, status: "DRAFT" as any }, []), (e: any) => e.code === "FINANCE_QUOTATION_NOT_ACCEPTED");
  assert.throws(() => fin.buildAuthoritativeUnitEconomics(quote, [fact({ kind: "PLATFORM_FEE_SETTLED", reversalOf: "ghost" })]), (e: any) => e.code === "FINANCE_REVERSAL_ORPHAN");
});

test("E3: margin is an ESTIMATE only when costs are supplied; client contractualBasisConfirmed is not an input", () => {
  const e = fin.buildAuthoritativeUnitEconomics(quote, [], { coordinationMinor: 5_000 });
  assert.equal(e.estimatedContributionMargin.valueMinor, 20_000);
  assert.equal(e.estimatedContributionMargin.provenance, "ESTIMATE");
  assert.equal(e.collectedPlatformRevenue.valueMinor, 0, "empty-but-present ledger is a verified zero");
  assert.equal(e.collectedPlatformRevenue.provenance, "LEDGER_POSTED");
});

test("E3: legacy snapshot builder is labelled a client-snapshot simulation", () => {
  const s = fin.buildUnitEconomics({
    caseRef: "c", quotationId: "q", currency: "USD", gmvMinor: 10, patientPayableMinor: 10, depositRequiredMinor: 0, depositCollectedMinor: 0,
    insuranceLabel: "UNKNOWN", authorizedPlatformFeeMinor: 1, providerLiabilities: {}, refundedMinor: 0, contractualBasisConfirmed: true,
  }, {});
  assert.equal(s.basis, "CLIENT_SNAPSHOT_SIMULATION");
  assert.equal(s.confirmedContractual, false, "a client flag can never confirm the contractual basis");
});

test("E3: quotation without a contract/commission config → fee and margin UNKNOWN, not zero", () => {
  const e = fin.buildAuthoritativeUnitEconomics({ ...quote, platformFeeMinor: null, contractRef: null }, [], { coordinationMinor: 1 });
  assert.equal(e.contractedPlatformFee.valueMinor, null);
  assert.equal(e.contractedPlatformFee.provenance, "UNKNOWN");
  assert.equal(e.estimatedContributionMargin.valueMinor, null);
  assert.equal(e.gmv.valueMinor, 300_000);
});
