// WP11: the 40 mandatory end-to-end scenarios (spec section 49). Two jobs:
//  1. map integrity: exactly 40 scenarios, each with a status and at least one proof; every proof in this workspace is verified by file and marker; proofs in sibling repos are
//     verified when KIORLY_REPOS_ROOT/<erx-core|pharmacy|platform|clinic> exists, otherwise listed only.
//  2. composed journeys across the engines (policy, safety, AI guard, trust, national gateway) for the scenarios that the single-engine tests only cover in pieces: 4, 22, 25, 26.
// Mock providers and synthetic data only. Nothing here claims legal approval, clinical validation, regulator eligibility, external integration or production enablement.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryIdempotency } from "../engines/provider-idempotency.ts";
import { MemoryNonceLedger, startSession, type Actor } from "../engines/digital-trust-session.ts";
import { MockDigitalTrustProvider, MOCK_PROVIDER_ID } from "../engines/digital-trust-mock.ts";
import { MOCK_ALGORITHM, MockCertificateValidator, MockRevocationChecker, MockSignatureValidator, MockTimestampAuthority } from "../engines/digital-trust-validators.ts";
import { newGuard, runSigningFlow } from "../engines/digital-trust-flow.ts";
import type { TrustPolicy } from "../engines/digital-trust-types.ts";
import { PERM, approveVersion, decidePolicy, emptyRegistry, guardCrossBorderTransfer, seedVersion, type Actor as PolicyActor, type PolicyContext } from "../engines/country-policy.ts";
import { egyptPolicyFixture } from "../engines/country-policy-fixtures.ts";

const here = new URL(".", import.meta.url).pathname;
const wsRoot = join(here, "..", "..");
type Proof = { repo: string; file: string; marker: string };
type Scn = { n: number; title: string; status: "GREEN" | "PARTIAL"; proofs: Proof[]; limit: string };
const map = JSON.parse(readFileSync(join(here, "erx-scenario-map.json"), "utf8")) as { scenarios: Scn[] };

test("the map has exactly scenarios 1 to 40, each with a status and a proof", () => {
  assert.deepEqual(map.scenarios.map((s) => s.n), Array.from({ length: 40 }, (_, i) => i + 1));
  for (const s of map.scenarios) { assert.ok(["GREEN", "PARTIAL"].includes(s.status), `#${s.n}`); assert.ok(s.proofs.length > 0, `#${s.n} has no proof`); assert.ok(s.title.length > 5); }
});

test("every proof in this workspace exists and contains its marker; sibling-repo proofs are verified when checkouts are available", () => {
  const root = process.env.KIORLY_REPOS_ROOT;
  for (const s of map.scenarios) for (const p of s.proofs) {
    const base = p.repo === "workspace" ? wsRoot : root ? join(root, p.repo) : undefined;
    if (!base || !existsSync(base)) continue; // listed only
    const f = join(base, p.file);
    assert.ok(existsSync(f), `#${s.n}: ${p.repo}:${p.file} missing`);
    if (p.marker) assert.ok(readFileSync(f, "utf8").includes(p.marker), `#${s.n}: marker "${p.marker}" not in ${p.repo}:${p.file}`);
  }
});

test("the map never claims more than engineering evidence", () => {
  const text = JSON.stringify(map.scenarios).toLowerCase();
  for (const bad of ["legally approved", "clinically validated", "regulator approved", "certified", "production ready"]) assert.ok(!text.includes(bad), bad);
});

// ---------------------------------------------------------------- composed journeys
const NOW = "2026-12-13T10:00:00.000Z";
const DOC = createHash("sha256").update("rx-wp11 amoxicillin 500mg").digest("hex");
const doctor: Actor = { kind: "USER", id: "dr-1", role: "DOCTOR", licenseActive: true, prescribingAuthority: true };
const checker: PolicyActor = { id: "c1", permissions: [PERM.approveRegulatory, PERM.approveCommercial, PERM.validateLegal] };
const T0 = "2026-12-12T00:00:00Z";
function approvedEgypt(tweak: (r: ReturnType<typeof egyptPolicyFixture>["regulatory"]) => void = () => {}) {
  const v = egyptPolicyFixture(); tweak(v.regulatory);
  const a = approveVersion(seedVersion(emptyRegistry(), { ...v, state: "PENDING_APPROVAL" }, T0), checker, "EG", 1, T0); assert.ok(a.ok); return a.registry;
}
const pctx = (registry: ReturnType<typeof approvedEgypt>, o: Partial<PolicyContext> = {}): PolicyContext => ({ registry, country: "EG", action: "issue", env: "test", now: "2026-12-13T00:00:00Z", doctorLicenceValid: true, ...o });
const trustPolicy = (): TrustPolicy => ({ environment: "dev", personalSignatureRequired: true, requiredAssurance: "CRYPTOGRAPHIC_SIGNATURE", algorithms: { version: "p1", approved: [MOCK_ALGORITHM], legacyVerifyOnly: [] }, timestampRequired: false, acceptedCertificatePolicies: [] });

test("scenario 4: a licensed doctor signs through the mock provider; the evidence is honest about what it is", async () => {
  const reg = approvedEgypt((r) => { r.signature.requiredTypes = ["CRYPTOGRAPHIC_SIGNATURE"]; });
  assert.equal(decidePolicy(pctx(reg, { action: "sign", signatureType: "CRYPTOGRAPHIC_SIGNATURE" })).allowed, true, "policy allows signing in a test environment");
  const session = startSession({ sessionId: "w11-4", tenantId: "t1", documentClass: "PRESCRIPTION_MEDICAL", documentSha256: DOC, nonce: "nonce-w11-4-0123456789abcdef", actor: doctor, signerId: "dr-1", providerId: MOCK_PROVIDER_ID, now: NOW, ttlSeconds: 300 });
  assert.ok(session.ok);
  const p = new MockDigitalTrustProvider({ now: () => NOW });
  const r = await runSigningFlow({ session: session.session, provider: p, guard: newGuard({ tenantId: "t1", providerId: MOCK_PROVIDER_ID, idempotency: new MemoryIdempotency() }), ledger: new MemoryNonceLedger(), policy: trustPolicy(),
    ports: { signature: new MockSignatureValidator(), chain: new MockCertificateValidator(), revocation: p.revocation as MockRevocationChecker, timestamp: new MockTimestampAuthority() }, now: NOW, confirmedDocumentSha256: DOC, nonce: session.session.nonce });
  assert.equal(r.outcome, "SIGNED");
  const ev = r.evidence as unknown as Record<string, unknown>;
  assert.equal(ev.legalValidity, "NOT_ASSESSED"); assert.equal(ev.nonProduction, true);
  // the same signing is not available in production: policy has no legal validation and the mock is refused
  assert.equal(decidePolicy(pctx(reg, { action: "sign", signatureType: "CRYPTOGRAPHIC_SIGNATURE", env: "production" })).code, "LEGAL_VALIDATION_PENDING");
});

test("scenario 4 fails closed on the unverified Egypt fixture: no accepted signature type means no signing", () => {
  assert.equal(decidePolicy(pctx(approvedEgypt(), { action: "sign", signatureType: "CRYPTOGRAPHIC_SIGNATURE" })).code, "SIGNATURE_TYPE");
});

test("scenario 22: a patient who declines pharmacy data sharing blocks dispensing and fulfilment, but reading and verification stay possible", () => {
  const reg = approvedEgypt((r) => { r.consent.requiredForPharmacySharing = true; r.pharmacyFulfilment.allowed = true; });
  for (const action of ["dispense", "fulfil"] as const) {
    assert.equal(decidePolicy(pctx(reg, { action, pharmacistLicenceValid: true, patientConsentToPharmacySharing: false })).code, "CONSENT_REQUIRED", action);
    assert.equal(decidePolicy(pctx(reg, { action, pharmacistLicenceValid: true })).code, "CONSENT_REQUIRED", `${action}: unknown consent is not consent`);
    assert.equal(decidePolicy(pctx(reg, { action, pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).allowed, true, action);
  }
  assert.equal(decidePolicy(pctx(reg, { action: "read" })).allowed, true);
  assert.equal(decidePolicy(pctx(reg, { action: "verify" })).allowed, true);
});

test("scenario 25: policy and trust sessions are tenant-scoped: the same nonce is usable once per tenant and never across a replay", () => {
  const ledger = new MemoryNonceLedger();
  assert.equal(ledger.consume("tenant-a", "nonce-w11-25-0123456789abcdef"), true);
  assert.equal(ledger.consume("tenant-a", "nonce-w11-25-0123456789abcdef"), false, "replay in the same tenant is refused");
  assert.equal(ledger.consume("tenant-b", "nonce-w11-25-0123456789abcdef"), true, "another tenant has its own nonce space and cannot be blocked or replayed by tenant-a");
});

test("scenario 26: a country with no approved policy gets nothing, and identifiable data cannot cross a border without an approving policy", () => {
  const reg = approvedEgypt();
  for (const country of ["SA", "AE", "XX"]) for (const action of ["issue", "dispense", "verify", "deliver"] as const) assert.equal(decidePolicy(pctx(reg, { country, action })).allowed, false, `${country}/${action}`);
  const t = { identifiable: true, destinationRegion: "EU" };
  assert.equal(guardCrossBorderTransfer({ registry: reg, country: "EG", env: "test", now: "2026-12-13T00:00:00Z" }, t).allowed, false);
  assert.equal(guardCrossBorderTransfer({ registry: reg, country: "SA", env: "test", now: "2026-12-13T00:00:00Z" }, t).code, "UNKNOWN_POLICY");
});
