import assert from "node:assert/strict";
import { test } from "node:test";
import * as ins from "../engines/insurance-core.ts";
import { classifyDenial, scrubClaim } from "../engines/insurance-scrub.ts";

function setup() {
  const reg = new ins.PayerRegistry();
  reg.addPayer({ orgRef: "o1", payerRef: "py1", name: "Payer", mode: "MOCK", currency: "EGP", active: true, plans: [{ planRef: "gold", name: "Gold", coverageBps: 8000, preauthRequired: ["MRI"], excludedServices: ["COSMETIC"] }] });
  reg.setPriceList({ orgRef: "o1", payerRef: "py1", planRef: "gold", currency: "EGP", entries: [{ serviceRef: "VISIT", priceMinor: 50_000, validFrom: "2026-01-01" }, { serviceRef: "MRI", priceMinor: 300_000, validFrom: "2026-01-01" }] });
  const claim = (over: Partial<ins.InsuranceClaim> = {}): ins.InsuranceClaim => ({ claimId: "c1", product: "CLINIC", orgRef: "o1", patientRef: "p1", payer: { payerRef: "py1", mode: "MOCK", planRef: "gold", memberRef: "m1" }, items: [{ serviceRef: "VISIT", codeSystem: "CPT", code: "99213", quantity: 1, amountMinor: 50_000 }], currency: "EGP", totalMinor: 50_000, status: "DRAFT", history: [], updatedAt: "2026-12-01", ...over });
  return { reg, claim };
}
const ctx = (reg: ins.PayerRegistry, over = {}) => ({ registry: reg, serviceDate: "2026-12-01", identityVerified: true, payerCurrency: "EGP", ...over });

test("a clean claim passes and the scrubber is read-only", () => {
  const { reg, claim } = setup(); const r = scrubClaim(claim(), ctx(reg));
  assert.deepEqual([r.ok, r.findings.length, r.readOnly], [true, 0, true]);
});
test("scrubbing finds identity, coverage, code, document, currency, total and pre-authorisation problems, and never invents a code", () => {
  const { reg, claim } = setup();
  const c = claim({ payer: { payerRef: "py1", mode: "MOCK", planRef: "gold" }, items: [{ serviceRef: "MRI", quantity: 1, amountMinor: 350_000 }], currency: "USD", totalMinor: 1 });
  const r = scrubClaim(c, ctx(reg, { identityVerified: false, requiredDocs: { MRI: ["REFERRAL"] }, attachedDocs: [] }));
  const kinds = r.findings.map((f) => f.kind);
  for (const k of ["PATIENT_IDENTITY_UNVERIFIED", "PAYER_OR_POLICY_MISSING", "CODE_MISSING", "REQUIRED_DOCUMENT_MISSING", "CURRENCY_MISMATCH", "TOTAL_MISMATCH", "PREAUTH_MISSING", "ABOVE_CONTRACTED_PRICE"]) assert.ok(kinds.includes(k as never), k);
  assert.equal(r.ok, false);
  assert.equal(c.items[0]!.code, undefined, "the claim is not modified: no code is added");
  assert.match(r.findings.find((f) => f.kind === "CODE_MISSING")!.suggestion, /never invents/);
});
test("a likely duplicate is flagged but does not block on its own", () => {
  const { reg, claim } = setup();
  const r = scrubClaim(claim(), ctx(reg, { recentClaims: [claim({ claimId: "c0", status: "SUBMITTED" })] }));
  assert.ok(r.findings.some((f) => f.kind === "DUPLICATE_CLAIM_RISK" && !f.blocking)); assert.equal(r.ok, true);
});
test("denials are classified for a person; clinical or coding denials need a clinician; no clinical document may be altered", () => {
  assert.equal(classifyDenial("Missing document: referral report").category, "MISSING_DOCUMENTS");
  assert.equal(classifyDenial("Pre-authorization required, not obtained").category, "MISSING_AUTHORIZATION");
  assert.equal(classifyDenial("Duplicate claim, already paid").category, "DUPLICATE_CLAIM");
  assert.equal(classifyDenial("Not medically necessary").requiresClinician, true);
  assert.equal(classifyDenial("ICD code invalid for service").requiresClinician, true);
  const o = classifyDenial("something unrecognised"); assert.equal(o.category, "OTHER");
  for (const t of ["Missing document", "Not medically necessary", "x"]) assert.equal(classifyDenial(t).mayAlterClinicalDocument, false);
});
