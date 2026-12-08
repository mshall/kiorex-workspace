// Insurance programme 2026-12-08: adapter SDK, Curacel fixture adapter, RCM helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as sdk from "../engines/insurance-adapter-sdk.ts";
import * as curacel from "../engines/insurance-curacel.ts";
import * as rcm from "../engines/insurance-rcm.ts";
import * as ins from "../engines/insurance-core.ts";

const here = dirname(fileURLToPath(import.meta.url));

test("adapter SDK: capability assert, routing never cross-payer, simulated coverage not approved", () => {
  const manual = sdk.builtInManualAdapter(["EG"]);
  const mock = sdk.builtInMockAdapter(["EG"]);
  const cur = curacel.curacelDescriptor({ markets: ["EG"] });
  assert.equal(sdk.capabilityOf(manual, "submitClaim"), "MANUAL_ONLY");
  assert.throws(() => sdk.assertCapability(manual, "processWebhook"), (e: any) => e.code === "UNSUPPORTED_OPERATION");
  const blocked = { ...cur, capabilities: { ...cur.capabilities, submitClaim: "EXTERNALLY_BLOCKED" as const } };
  assert.throws(() => sdk.assertCapability(blocked, "submitClaim"), (e: any) => e.code === "EXTERNAL_BLOCKED");

  const route = sdk.routeInsurance([manual, mock, cur], { market: "EG", operation: "submitClaim", financialPayerRef: "mock" });
  assert.equal(route.ok, true);
  if (route.ok) assert.equal(route.adapterId, "insurance.mock");

  const noRoute = sdk.routeInsurance([cur], { market: "SA", operation: "submitClaim" });
  assert.equal(noRoute.ok, false);
  if (!noRoute.ok) assert.equal(noRoute.manualFallback, true);

  assert.equal(sdk.coverageLabel("SIMULATED", true).displayAsApproved, false);
  assert.equal(sdk.coverageLabel("EXTERNALLY_VERIFIED", true).displayAsApproved, true);
  assert.equal(sdk.transitionOperatingMode("MANUAL", "SEMI_AUTOMATED"), "SEMI_AUTOMATED");
  assert.throws(() => sdk.transitionOperatingMode("MANUAL", "PRODUCTION_INTEGRATED"), /illegal/);
});

test("adapter SDK: HTTP error normalisation", () => {
  assert.equal(sdk.normalizePartnerHttpError(401).code, "AUTHENTICATION_FAILED");
  assert.equal(sdk.normalizePartnerHttpError(429).retryable, true);
  assert.equal(sdk.normalizePartnerHttpError(503).code, "PARTNER_UNAVAILABLE");
  assert.equal(sdk.normalizePartnerHttpError(422).code, "INVALID_CLAIM");
});

test("Curacel: OpenAPI summary fixture matches documented servers and key paths", () => {
  const summary = JSON.parse(readFileSync(join(here, "../engines/fixtures/curacel-health-openapi-summary.json"), "utf8"));
  assert.equal(summary.info.version, curacel.CURACEL_OPENAPI_VERSION);
  const urls = summary.servers.map((s: { url: string }) => s.url);
  assert.ok(urls.includes(curacel.CURACEL_ENVIRONMENTS.production));
  assert.ok(urls.includes(curacel.CURACEL_ENVIRONMENTS.sandbox));
  for (const p of ["/v1/claims", "/v1/pa-requests", "/v1/enrollees/single-enrollee", "/v1/hmos", "/v1/auth/login"]) {
    assert.ok(summary.paths[p], `missing path ${p}`);
  }
});

test("Curacel fixture client: membership, benefits, claim, preauth; credentials missing blocks live", async () => {
  const fx = new curacel.CuracelHealthClient({ env: "sandbox", fixtureOnly: true, http: curacel.curacelFixtureHttp() });
  assert.equal((await fx.healthCheck()).ok, true);
  const miss = await fx.verifyMembership({ insuranceNumber: "M100" });
  assert.equal(miss.found, false);
  assert.equal(miss.provenance, "SIMULATED");
  const ok = await fx.verifyMembership({ insuranceNumber: "M101" });
  assert.equal(ok.found, true);
  const benefits = await fx.getBenefits({ insuranceNumber: "M101" });
  assert.ok(benefits.items.length >= 1);
  const claim = await fx.submitClaim({
    idempotencyKey: "idem-1",
    encounterDate: "2026-12-01",
    insuranceNumber: "M101",
    items: [{ name: "Consult", amount: 1500 }],
  });
  assert.equal(claim.provenance, "SIMULATED");
  assert.ok(claim.externalId.startsWith("fx_"));
  const status = await fx.getClaim(claim.externalId);
  assert.equal(status.status, "APPROVED");
  const pa = await fx.requestPreAuthorization({ insurance_number: "M101" });
  assert.equal(pa.paCode, "PA-FX-7");

  const liveBlocked = new curacel.CuracelHealthClient({ env: "sandbox", http: curacel.curacelFixtureHttp() });
  await assert.rejects(() => liveBlocked.listInsurers(), (e: any) => e.code === "CREDENTIALS_MISSING");

  const prodGate = new curacel.CuracelHealthClient({
    env: "production",
    bearerToken: "tok",
    fixtureOnly: false,
    http: async () => ({ status: 200, json: { data: [] } }),
  });
  await assert.rejects(() => prodGate.listInsurers(), (e: any) => e.code === "EXTERNAL_BLOCKED");
});

test("RCM: ageing buckets, remittance match, funding split invariant, metrics definitions", () => {
  assert.equal(rcm.ageingBucket(0), "0_30");
  assert.equal(rcm.ageingBucket(31), "31_60");
  assert.equal(rcm.ageingBucket(91), "OVER_90");

  const book = new ins.ClaimBook();
  const c = book.create({
    claimId: "c1", idempotencyKey: "k1", product: "CLINIC", orgRef: "o1", patientRef: "p1",
    payer: { payerRef: "py", mode: "MANUAL", planRef: "gold" },
    items: [{ serviceRef: "cx", quantity: 1, amountMinor: 100_000 }], currency: "EGP", updatedAt: "2026-10-01T10:00:00Z",
  });
  book.submit("o1", "c1", "2026-10-01T11:00:00Z");
  book.adjudicate("o1", "c1", { approvedMinor: [80_000], at: "2026-10-05T10:00:00Z" });
  const rows = rcm.receivablesFromClaims(book.list("o1"), "2026-12-08", "2026-10-01");
  assert.equal(rows[0]!.openedOn, "2026-10-01"); // first SUBMITTED, not post-adjudication updatedAt
  const age = rcm.receivablesAgeing(rows, "EGP", "2026-12-08");
  assert.equal(age.totalOutstandingMinor, 80_000);
  assert.ok(age.buckets.OVER_90.amountMinor === 80_000 || age.buckets["61_90"].amountMinor === 80_000);

  // Amendment (updatedAt moves) must not rejuvenate the receivable.
  book.list("o1")[0]!.updatedAt = "2026-12-07T23:00:00Z";
  const rows2 = rcm.receivablesFromClaims(book.list("o1"), "2026-12-08", "2026-10-01");
  assert.equal(rows2[0]!.openedOn, "2026-10-01");

  const { matches } = rcm.matchRemittances(
    [{ claimId: "c1", externalClaimRef: "EXT-1", expectedMinor: 80_000, currency: "EGP" }],
    [
      { remittanceRef: "R1", externalClaimRef: "EXT-1", amountMinor: 80_000, currency: "EGP" },
      { remittanceRef: "R1", externalClaimRef: "EXT-1", amountMinor: 80_000, currency: "EGP" },
      { remittanceRef: "R2", externalClaimRef: "UNKNOWN", amountMinor: 10, currency: "EGP" },
    ],
  );
  assert.equal(matches[0]!.status, "MATCHED");
  assert.equal(matches[1]!.status, "DUPLICATE");
  assert.equal(matches[2]!.status, "UNMATCHED");

  // Amount-only never auto-settles (SUGGESTED only).
  const amountOnly = rcm.matchRemittances(
    [
      { claimId: "cA", externalClaimRef: "A", expectedMinor: 50_000, currency: "EGP" },
      { claimId: "cB", externalClaimRef: "B", expectedMinor: 50_000, currency: "EGP" },
    ],
    [{ remittanceRef: "RX", externalClaimRef: "NOPE", amountMinor: 50_000, currency: "EGP" }],
  );
  assert.equal(amountOnly.matches[0]!.status, "UNMATCHED");

  const split = rcm.buildFundingSplit({
    grossMinor: 100_000, contractedMinor: 100_000, patientLiabilityMinor: 20_000, insuranceLiabilityMinor: 80_000,
    approvedMinor: 80_000, collectedPatientMinor: 20_000, settledMinor: 75_000, currency: "EGP",
  });
  assert.equal(split.insuranceReceivableMinor, 5_000);
  assert.throws(() => rcm.buildFundingSplit({
    grossMinor: 100, contractedMinor: 100, patientLiabilityMinor: 40, insuranceLiabilityMinor: 50,
    collectedPatientMinor: 0, settledMinor: 0, currency: "EGP",
  }), /SPLIT_INVARIANT/);

  const metrics = rcm.computeRcmMetrics({ claims: book.list("o1"), currency: "EGP" });
  assert.equal(metrics.approvedMinor, 80_000);
  assert.ok(metrics.definitions.firstPassAcceptanceBps);

  const denial = rcm.assertWriteOffAllowed({
    denialId: "d1", claimId: "c2", category: "CODING_ISSUE", deniedMinor: 1000, currency: "EGP",
    status: "OPEN", openedOn: "2026-11-01",
  }, { approverRef: "mgr1", reason: "unrecoverable" });
  assert.equal(denial.status, "WRITTEN_OFF");
});

test("Egypt discovery adapters: Curacel not LIVE; manual is production-capable manual", () => {
  const adapters = curacel.egyptDiscoveryAdapters();
  const c = adapters.find((a) => a.adapterId === curacel.CURACEL_ADAPTER_ID)!;
  assert.notEqual(c.lifecycle, "LIVE");
  assert.equal(c.capabilities.submitClaim, "PARTNER_API");
  const m = adapters.find((a) => a.adapterId === "insurance.manual")!;
  assert.equal(m.lifecycle, "LIVE");
  assert.equal(m.operatingMode, "MANUAL");
});

test("adapter SDK: SEMI_AUTOMATED cannot jump to PRODUCTION_INTEGRATED; coverage SIMULATED never approved", () => {
  assert.equal(sdk.transitionOperatingMode("SEMI_AUTOMATED", "SANDBOX_INTEGRATED"), "SANDBOX_INTEGRATED");
  assert.throws(() => sdk.transitionOperatingMode("SEMI_AUTOMATED", "PRODUCTION_INTEGRATED"), /illegal/);
  assert.equal(sdk.coverageLabel("SIMULATED", false).displayAsApproved, false);
  assert.equal(sdk.coverageLabel("PATIENT_DECLARED", true).displayAsApproved, false);
  assert.equal(sdk.coverageLabel("PATIENT_DECLARED", true).label, "UNVERIFIED");
});

test("mandate scenarios (shared): self-pay split, expired eligibility, short settlement not auto patient, unknown tx state", () => {
  // Self-pay: 0 coverage → patient pays all
  assert.deepEqual(ins.splitShare({ amountMinor: 50_000, coverageBps: 0 }), { payerMinor: 0, patientMinor: 50_000 });
  // Expired eligibility
  const expired = ins.recordEligibility({
    checkId: "e-exp", product: "CLINIC", orgRef: "o1", patientRef: "p1", checkedAt: "2026-01-01T00:00:00Z",
    validUntil: "2026-01-31", payer: { payerRef: "py", mode: "MANUAL" }, manual: { status: "ELIGIBLE", coveragePercent: 80 },
  });
  assert.equal(ins.eligibilityUsable(expired, "2026-02-01"), false);
  // Short settlement: remittance below approved stays short — patient liability not auto-increased
  const book = new ins.ClaimBook();
  book.create({
    claimId: "c-short", idempotencyKey: "k-short", product: "CLINIC", orgRef: "o1", patientRef: "p1",
    payer: { payerRef: "py", mode: "MANUAL" }, items: [{ serviceRef: "cx", quantity: 1, amountMinor: 100_000 }],
    currency: "EGP", updatedAt: "2026-12-01T10:00:00Z",
  });
  book.submit("o1", "c-short", "t");
  book.adjudicate("o1", "c-short", { approvedMinor: [80_000], at: "t" });
  book.remit("o1", "c-short", { paidMinor: 75_000, remittanceRef: "R-short", at: "t2" });
  const split = rcm.buildFundingSplit({
    grossMinor: 100_000, contractedMinor: 100_000, patientLiabilityMinor: 20_000, insuranceLiabilityMinor: 80_000,
    approvedMinor: 80_000, collectedPatientMinor: 20_000, settledMinor: 75_000, currency: "EGP",
  });
  assert.equal(split.patientLiabilityMinor, 20_000);
  assert.equal(split.insuranceReceivableMinor, 5_000);
  // Unknown HTTP → UNKNOWN_TRANSACTION_STATE (retryable, not silent approve)
  const err = sdk.normalizePartnerHttpError(418, { message: "teapot" });
  assert.equal(err.code, "UNKNOWN_TRANSACTION_STATE");
  assert.equal(err.retryable, true);
});

test("RCM: durable remittance idempotency store — duplicate batch is DUPLICATE", async () => {
  const keys = new Set<string>();
  const store: rcm.RemittanceIdempotencyStore = {
    has: (k) => keys.has(k),
    mark: (k) => { keys.add(k); },
  };
  const open = [{ claimId: "c1", externalClaimRef: "EXT-9", expectedMinor: 10_000, currency: "EGP" }];
  const rows = [{ remittanceRef: "R9", externalClaimRef: "EXT-9", amountMinor: 10_000, currency: "EGP" }];
  const first = await rcm.applyRemittanceBatch({ open, rows, store, at: "2026-12-08T12:00:00Z" });
  assert.equal(first.matches[0]!.status, "MATCHED");
  assert.deepEqual(first.newlyMatchedClaimIds, ["c1"]);
  const second = await rcm.applyRemittanceBatch({ open, rows, store, at: "2026-12-08T12:01:00Z" });
  assert.equal(second.matches[0]!.status, "DUPLICATE");
  assert.deepEqual(second.newlyMatchedClaimIds, []);
});
