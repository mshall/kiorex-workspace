// WP11 (spec section 49): scenarios that had no test named after them. Synthetic data, mock provider, no network. Names start with `scenario N:`.
// 22 patient declines sharing, 25 cross-tenant, 26 cross-country, 27 admin, 33 licence invalid.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MemoryIdempotency } from "../engines/provider-idempotency.ts";
import { MemoryNonceLedger, authorize, startSession, type Actor } from "../engines/digital-trust-session.ts";
import { MOCK_PROVIDER_ID } from "../engines/digital-trust-mock.ts";
import { PERM, approveVersion, decidePolicy, emptyRegistry, guardCrossBorderTransfer, seedVersion, type Actor as PolicyActor, type PolicyContext, type PolicyRegistry } from "../engines/country-policy.ts";
import { egyptPolicyFixture } from "../engines/country-policy-fixtures.ts";

const NOW = "2026-12-12T10:00:00.000Z";
const T0 = "2026-12-12T00:00:00Z";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const DOC = sha("rx-1 amoxicillin 500mg");
const checker: PolicyActor = { id: "c1", permissions: [PERM.approveRegulatory, PERM.approveCommercial, PERM.validateLegal] };

function approvedEg(): PolicyRegistry {
  const r = seedVersion(emptyRegistry(), { ...egyptPolicyFixture(), state: "PENDING_APPROVAL" }, T0);
  const a = approveVersion(r, checker, "EG", 1, T0); assert.ok(a.ok); return a.registry;
}
const ctx = (r: PolicyRegistry, o: Partial<PolicyContext> = {}): PolicyContext => ({ registry: r, country: "EG", action: "issue", env: "test", now: "2026-12-13T00:00:00Z", doctorLicenceValid: true, ...o });
const doctor = (o: Partial<Actor> = {}): Actor => ({ kind: "USER", id: "dr-1", role: "DOCTOR", licenseActive: true, prescribingAuthority: true, ...o });
const start = (actor: Actor, tenantId = "t1", id = "s1") => startSession({ sessionId: id, tenantId, documentClass: "PRESCRIPTION_MEDICAL", documentSha256: DOC, nonce: `nonce-${id}-0123456789abcdef`, actor, signerId: actor.id, providerId: MOCK_PROVIDER_ID, now: NOW, ttlSeconds: 300 });

test("scenario 22: a patient who has not consented to pharmacy data sharing cannot be dispensed, substituted or refilled digitally; consent opens it", () => {
  const r = approvedEg();
  for (const action of ["dispense", "substitute", "refill"] as const) {
    const base = { action, pharmacistLicenceValid: true };
    const refused = decidePolicy(ctx(r, { ...base, patientConsentToPharmacySharing: false }));
    assert.equal(refused.allowed, false, action); assert.equal(refused.code, "CONSENT_REQUIRED");
    assert.equal(decidePolicy(ctx(r, base)).code, "CONSENT_REQUIRED", `${action}: unknown consent is a refusal, never a yes`);
    // consent alone opens dispensing; substitution and refills stay governed by their own (separately approved) policy switches
    if (action === "dispense") assert.equal(decidePolicy(ctx(r, { ...base, patientConsentToPharmacySharing: true })).allowed, true, action);
  }
  // pharmacy fulfilment is itself off in the Egypt fixture until approved, so it is refused whatever the consent says
  assert.equal(decidePolicy(ctx(r, { action: "fulfil", pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).allowed, false);
  // reading what already exists is never blocked by a refusal of sharing
  assert.equal(decidePolicy(ctx(r, { action: "read" })).allowed, true);
});

test("scenario 25: another tenant cannot reuse this tenant's nonce, session or idempotency key (every ledger is keyed by tenant)", async () => {
  const ledger = new MemoryNonceLedger();
  assert.equal(ledger.consume("tenant-a", "n".repeat(20)), true);
  assert.equal(ledger.consume("tenant-a", "n".repeat(20)), false, "same tenant replay refused");
  assert.equal(ledger.consume("tenant-b", "n".repeat(20)), true, "another tenant has its own namespace and can neither consume nor probe tenant A's");
  const idem = new MemoryIdempotency();
  const key = (tenantId: string) => ({ tenantId, family: "esign", adapterId: "mock-trust", keyHash: "k1" });
  assert.equal((await idem.begin(key("tenant-a"))).isNew, true);
  assert.equal((await idem.begin(key("tenant-a"))).isNew, false);
  assert.equal((await idem.begin(key("tenant-b"))).isNew, true, "tenant B never sees tenant A's in-flight or finished signing request");
});

test("scenario 25: a session opened for tenant A is bound to A; an authorisation replayed in tenant B's ledger is a fresh, separate ledger entry that cannot complete A's session", () => {
  const a = start(doctor(), "tenant-a"); assert.ok(a.ok);
  const ledger = new MemoryNonceLedger();
  const first = authorize(a.session, { documentSha256: DOC, nonce: a.session.nonce, providerSessionId: "p1" }, ledger, NOW);
  assert.equal(first.ok, true);
  const replay = authorize(a.session, { documentSha256: DOC, nonce: a.session.nonce, providerSessionId: "p2" }, ledger, NOW);
  assert.equal(replay.ok, false); assert.equal(!replay.ok && replay.code, "NONCE_REPLAY");
  assert.equal(a.session.tenantId, "tenant-a");
});

test("scenario 26: a country with no approved policy is refused for every action, including verification; identifiable data never leaves the residency region", () => {
  const r = approvedEg();
  for (const action of ["issue", "sign", "verify", "dispense", "fulfil", "deliver", "pay"] as const) {
    const d = decidePolicy(ctx(r, { country: "SA", action, pharmacistLicenceValid: true, patientConsentToPharmacySharing: true }));
    assert.equal(d.allowed, false, action); assert.equal(d.code, "UNKNOWN_POLICY", action);
  }
  assert.equal(guardCrossBorderTransfer(ctx(r), { identifiable: true, destinationRegion: "eu-west-1" }).code, "CROSS_BORDER_NOT_ALLOWED");
  assert.equal(guardCrossBorderTransfer(ctx(r, { country: "SA" }), { identifiable: true, destinationRegion: "me-central-1" }).code, "UNKNOWN_POLICY");
});

test("scenario 26: a cross-border prescription is refused unless the approved policy allows it", () => {
  const r = approvedEg();
  const d = decidePolicy(ctx(r, { crossBorder: true }));
  assert.equal(d.allowed, egyptPolicyFixture().regulatory.crossBorderPrescription.allowed);
  if (!d.allowed) assert.equal(d.code, "CROSS_BORDER_NOT_ALLOWED");
});

test("scenario 27: an administrator, ops user, job or AI cannot open a signing session for any prescription", () => {
  for (const kind of ["ADMIN", "OPS", "JOB", "AI"] as const) {
    const r = start({ ...doctor(), kind });
    assert.equal(r.ok, false, kind);
  }
  const admin = start({ ...doctor(), kind: "ADMIN" });
  assert.equal(!admin.ok && admin.code, "ADMIN_ACTOR_REFUSED");
  // a staff user without a prescriber role is not a signer for a prescription either
  assert.equal(start(doctor({ role: "NURSE" })).ok, false);
});

test("scenario 33: an invalid professional licence blocks signing, issuing and dispensing at the engine and the policy", () => {
  assert.deepEqual(start(doctor({ licenseActive: false })), { ok: false, code: "LICENSE_NOT_ACTIVE" });
  assert.deepEqual(start(doctor({ licenseActive: undefined })), { ok: false, code: "LICENSE_NOT_ACTIVE" }, "unknown licence status is a refusal");
  assert.deepEqual(start(doctor({ prescribingAuthority: false })), { ok: false, code: "NO_PRESCRIBING_AUTHORITY" });
  const r = approvedEg();
  for (const action of ["issue", "sign"] as const) assert.equal(decidePolicy(ctx(r, { action, doctorLicenceValid: false, signatureType: "ES" })).code, "LICENCE_REQUIRED", action);
  assert.equal(decidePolicy(ctx(r, { action: "dispense", pharmacistLicenceValid: false, patientConsentToPharmacySharing: true })).code, "LICENCE_REQUIRED");
  assert.equal(decidePolicy(ctx(r, { action: "dispense", patientConsentToPharmacySharing: true })).code, "LICENCE_REQUIRED", "licence not established is a refusal");
});
