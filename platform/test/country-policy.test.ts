// WP7 POL-01 / MODE-01 / DR-01 / FLAG-01: country policy engine. Fixture-tested (UNVERIFIED values), scenarios 24, 29, 35, 39.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PERM, activeVersion, approveVersion, decidePolicy, emptyRegistry, guardCrossBorderTransfer, impactAnalysis, pinPolicy, proposeVersion, recordLegalValidation, rollbackTo, seedVersion, type Actor, type PolicyContext, type PolicyRegistry, type PolicyVersion, REGULATORY_KEYS } from "../engines/country-policy.ts";
import { egyptPolicyFixture, allFixtures, ksaPolicySkeleton } from "../engines/country-policy-fixtures.ts";
import { checkModeEnablement, enableMode, modesOff, evaluateScopedFlag, killSwitchState, canEditCategory, type GateState } from "../engines/country-policy-modes.ts";

const maker: Actor = { id: "m1", permissions: [PERM.editRegulatory, PERM.editCommercial] };
const checker: Actor = { id: "c1", permissions: [PERM.approveRegulatory, PERM.approveCommercial, PERM.validateLegal] };
const commercial: Actor = { id: "k1", permissions: [PERM.editCommercial] };
const T0 = "2026-12-12T00:00:00Z";

/** An EG registry with v1 seeded then approved. */
function approvedEg(open: Partial<PolicyVersion["regulatory"]> = {}): PolicyRegistry {
  let r = seedVersion(emptyRegistry(), { ...egyptPolicyFixture(), state: "PENDING_APPROVAL", regulatory: { ...egyptPolicyFixture().regulatory, ...open } }, T0);
  const a = approveVersion(r, checker, "EG", 1, T0); assert.ok(a.ok); return a.registry;
}
const ctx = (r: PolicyRegistry, o: Partial<PolicyContext> = {}): PolicyContext => ({ registry: r, country: "EG", action: "issue", env: "test", now: "2026-12-13T00:00:00Z", doctorLicenceValid: true, ...o });

test("every fixture value is UNVERIFIED and starts as DRAFT with legal validation PENDING", () => {
  for (const v of allFixtures()) { assert.equal(v.state, "DRAFT"); assert.equal(v.legalValidation, "PENDING"); for (const k of REGULATORY_KEYS) assert.equal(v.evidence[k], "UNVERIFIED", `${v.country}.${k}`); }
  assert.equal(ksaPolicySkeleton().regulatory.delivery.allowed, false);
});

test("unknown country, draft and unapproved policy all deny (scenario 35)", () => {
  assert.equal(decidePolicy(ctx(emptyRegistry())).code, "UNKNOWN_POLICY");
  const draft = seedVersion(emptyRegistry(), egyptPolicyFixture(), T0);
  assert.equal(decidePolicy(ctx(draft)).allowed, false);
  assert.equal(decidePolicy(ctx(approvedEg(), { country: "SA" })).code, "UNKNOWN_POLICY");
  assert.equal(decidePolicy(ctx(approvedEg(), { action: "verify", country: "AE" })).allowed, false);
  assert.equal(decidePolicy(ctx(approvedEg(), { action: "bogus" as never })).code, "UNKNOWN_ACTION");
});

test("production needs legal validation: an engineering-approved fixture still denies", () => {
  const r = approvedEg();
  assert.equal(decidePolicy(ctx(r)).allowed, true);
  assert.equal(decidePolicy(ctx(r, { env: "production" })).code, "LEGAL_VALIDATION_PENDING");
  assert.equal(recordLegalValidation(r, maker, "EG", 1, "OPINION-1", T0).ok, false);
  assert.equal(recordLegalValidation(r, checker, "EG", 1, " ", T0).ok, false);
  const v = recordLegalValidation(r, checker, "EG", 1, "OPINION-1", T0); assert.ok(v.ok);
  assert.equal(decidePolicy(ctx(v.registry, { env: "production" })).allowed, true);
});

test("maker-checker: maker cannot approve; commercial editor cannot change regulatory fields; commercial-only change needs no regulatory approver", () => {
  const r = approvedEg();
  assert.equal(proposeVersion(r, commercial, { country: "EG", effectiveFrom: T0, regulatory: { delivery: { allowed: true } }, note: "x", now: T0 }).ok, false);
  const p = proposeVersion(r, maker, { country: "EG", effectiveFrom: "2027-01-01T00:00:00Z", regulatory: { delivery: { allowed: true } }, note: "open delivery", now: T0 }); assert.ok(p.ok);
  assert.equal(p.version.evidence.delivery, "UNVERIFIED"); assert.equal(p.version.legalValidation, "PENDING");
  const self = approveVersion(p.registry, { ...maker, permissions: [PERM.approveRegulatory] }, "EG", 2, T0); assert.ok(!self.ok); assert.equal(self.code, "MAKER_CANNOT_CHECK");
  assert.equal(approveVersion(p.registry, { id: "x", permissions: [PERM.approveCommercial] }, "EG", 2, T0).ok, false, "regulatory change needs the regulatory approver");
  const c = proposeVersion(r, commercial, { country: "EG", effectiveFrom: T0, commercial: { fulfilmentFeePct: 3 }, note: "fee", now: T0 }); assert.ok(c.ok);
  assert.equal(approveVersion(c.registry, { id: "x", permissions: [PERM.approveCommercial] }, "EG", 2, T0).ok, true);
  assert.ok(p.registry.audit.some((a) => a.action === "PROPOSE"));
});

test("effective-date scheduling and pinning keep an active prescription on its version (scenario 39)", () => {
  const r1 = approvedEg(); const pin = pinPolicy(r1, "EG", "2026-12-13T00:00:00Z"); assert.deepEqual(pin, { country: "EG", version: 1 });
  const p = proposeVersion(r1, maker, { country: "EG", effectiveFrom: "2027-01-01T00:00:00Z", regulatory: { validityDays: 7 }, note: "shorter", now: T0 }); assert.ok(p.ok);
  const a = approveVersion(p.registry, checker, "EG", 2, T0); assert.ok(a.ok);
  assert.equal(activeVersion(a.registry, "EG", "2026-12-20T00:00:00Z")?.version, 1, "scheduled version not in force yet");
  assert.equal(activeVersion(a.registry, "EG", "2027-01-02T00:00:00Z")?.version, 2);
  const d = decidePolicy(ctx(a.registry, { now: "2027-01-02T00:00:00Z", pinnedVersion: 1, action: "verify" })); assert.equal(d.version, 1);
  assert.equal(decidePolicy(ctx(a.registry, { now: "2027-01-02T00:00:00Z", action: "verify" })).version, 2);
  assert.equal(decidePolicy(ctx(a.registry, { pinnedVersion: 9 })).code, "PIN_NOT_FOUND");
  const imp = impactAnalysis(a.registry, "EG", 1, 2, [pin!, pin!]); assert.ok(imp.ok); assert.deepEqual(imp.impact.changedKeys, ["validityDays"]); assert.equal(imp.impact.activePinnedToFrom, 2);
});

test("impact analysis flags loosening; rollback is a new pending version that needs a checker", () => {
  const r1 = approvedEg();
  const p = proposeVersion(r1, maker, { country: "EG", effectiveFrom: T0, regulatory: { delivery: { allowed: true }, controlled: { classes: { NARCOTIC: "ALLOW" }, controlledDefault: "BLOCK" } }, note: "x", now: T0 }); assert.ok(p.ok);
  const a = approveVersion(p.registry, checker, "EG", 2, T0); assert.ok(a.ok);
  const imp = impactAnalysis(a.registry, "EG", 1, 2); assert.ok(imp.ok); assert.ok(imp.impact.loosened.includes("delivery")); assert.ok(imp.impact.loosened.includes("controlled:NARCOTIC"));
  const rb = rollbackTo(a.registry, maker, "EG", 1, "2026-12-14T00:00:00Z", T0); assert.ok(rb.ok); assert.equal(rb.version.state, "PENDING_APPROVAL"); assert.equal(rb.version.rollbackOf, 1);
  assert.equal(rollbackTo(a.registry, commercial, "EG", 1, T0, T0).ok, false);
  assert.equal(rollbackTo(rb.registry, maker, "EG", 3, T0, T0).ok, false, "target must be approved");
  assert.equal(a.registry.versions.length, 2, "history untouched");
});

test("controlled medication blocked by policy (scenario 24); restricted needs its approval; delivery disabled (scenario 29)", () => {
  const r = approvedEg({ controlled: { classes: { PSYCHOTROPIC: "RESTRICT" }, controlledDefault: "BLOCK" } });
  assert.equal(decidePolicy(ctx(r, { medicationClass: "NARCOTIC" })).code, "CONTROLLED_BLOCKED");
  assert.equal(decidePolicy(ctx(r, { action: "dispense", medicationClass: "NARCOTIC", pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).code, "CONTROLLED_BLOCKED");
  assert.equal(decidePolicy(ctx(r, { medicationClass: "PSYCHOTROPIC" })).code, "CONTROLLED_RESTRICTED");
  assert.equal(decidePolicy(ctx(r, { medicationClass: "PSYCHOTROPIC", controlledRestrictedApproved: true })).allowed, true);
  assert.equal(decidePolicy(ctx(r, { action: "deliver" })).code, "NOT_PERMITTED");
});

test("licence, signature type, telemedicine, consent and refill rules", () => {
  const r = approvedEg({ signature: { requiredTypes: ["QUALIFIED"] }, refills: { allowed: true, max: 2 }, telemedicine: { allowed: false } });
  assert.equal(decidePolicy(ctx(r, { doctorLicenceValid: false })).code, "LICENCE_REQUIRED");
  assert.equal(decidePolicy(ctx(r, { action: "sign", signatureType: "SERVER_ATTESTED" })).code, "SIGNATURE_TYPE");
  assert.equal(decidePolicy(ctx(r, { action: "sign", signatureType: "QUALIFIED" })).allowed, true);
  assert.equal(decidePolicy(ctx(r, { telemedicine: true })).code, "TELEMEDICINE_NOT_ALLOWED");
  assert.equal(decidePolicy(ctx(r, { action: "dispense", pharmacistLicenceValid: true })).code, "CONSENT_REQUIRED");
  assert.equal(decidePolicy(ctx(r, { action: "refill", refillNumber: 3, pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).code, "REFILL_LIMIT");
  assert.equal(decidePolicy(ctx(r, { action: "substitute", pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).code, "NOT_PERMITTED");
});

test("kill switch blocks new signing and dispensing but reads always work", () => {
  const r = approvedEg({ signature: { requiredTypes: ["QUALIFIED"] } });
  const ks = { signing: true, dispensing: true };
  assert.equal(decidePolicy(ctx(r, { action: "sign", signatureType: "QUALIFIED", killSwitch: ks })).code, "KILL_SWITCH");
  assert.equal(decidePolicy(ctx(r, { action: "dispense", killSwitch: ks, pharmacistLicenceValid: true, patientConsentToPharmacySharing: true })).code, "KILL_SWITCH");
  assert.equal(decidePolicy(ctx(emptyRegistry(), { action: "read", killSwitch: ks })).allowed, true, "reads work even with no policy");
  assert.equal(decidePolicy(ctx(r, { action: "verify", killSwitch: ks })).allowed, true);
});

test("DR-01: identifiable Egyptian record export to another region is refused; fails closed without policy", () => {
  const r = approvedEg();
  assert.equal(guardCrossBorderTransfer(ctx(r), { identifiable: true, destinationRegion: "eu-west-1" }).code, "CROSS_BORDER_NOT_ALLOWED");
  assert.equal(guardCrossBorderTransfer(ctx(r), { identifiable: true, destinationRegion: "eg" }).allowed, true);
  assert.equal(guardCrossBorderTransfer(ctx(r), { identifiable: false, destinationRegion: "eu-west-1" }).allowed, true);
  assert.equal(guardCrossBorderTransfer(ctx(emptyRegistry()), { identifiable: true, destinationRegion: "eg" }).code, "UNKNOWN_POLICY");
  assert.equal(guardCrossBorderTransfer(ctx(r, { env: "production" }), { identifiable: true, destinationRegion: "eg" }).allowed, false);
});

const closed = (...g: string[]): GateState => Object.fromEntries(g.map((x) => [x, { closed: true, evidenceRef: `ev-${x}` }]));
test("operating modes need their own gates with evidence; modes never enable each other", () => {
  assert.equal(checkModeEnablement({ mode: "A", gates: closed("A", "B", "C", "D") }).allowed, true);
  assert.deepEqual(checkModeEnablement({ mode: "B", gates: closed("A", "B", "C", "D") }).missing, ["E"]);
  assert.equal(checkModeEnablement({ mode: "A", gates: { A: { closed: true }, B: { closed: true, evidenceRef: "x" }, C: { closed: true, evidenceRef: "x" }, D: { closed: true, evidenceRef: "x" } } }).allowed, false, "gate without evidence ref is open");
  assert.deepEqual(checkModeEnablement({ mode: "C", gates: closed("A", "B", "C", "D", "F"), signedPrescriptions: true }).missing, ["E"]);
  assert.equal(checkModeEnablement({ mode: "C", gates: closed("A", "B", "C", "D", "F") }).allowed, true);
  assert.equal(checkModeEnablement({ mode: "E", gates: closed("A", "B", "D", "E", "F") }).allowed, false, "needs the national agreement flag");
  assert.equal(checkModeEnablement({ mode: "E", gates: closed("A", "B", "D", "E", "F"), nationalGatewayAgreement: true }).allowed, true);
  assert.equal(checkModeEnablement({ mode: "D", gates: closed("A", "B", "C", "D", "F"), modeDEnableRequestedBySigning: true }).allowed, false);
  const e = enableMode(modesOff(), { mode: "B", gates: closed("A", "B", "C", "D", "E") }); assert.deepEqual(e.state, { A: false, B: true, C: false, D: false, E: false });
  assert.deepEqual(enableMode(modesOff(), { mode: "B", gates: {} }).state, modesOff());
});

test("FLAG-01: scoped flags default OFF, OFF wins, kill switch scoped, per-category edit permission", () => {
  const rules = [{ key: "erx.mode_a.enabled", category: "technical" as const, scope: { country: "EG", pilotGroup: "p1", medicationCategory: "antibiotic" }, value: "ON" as const }];
  assert.equal(evaluateScopedFlag(rules, "erx.mode_a.enabled", { country: "eg", pilotGroup: "p1", medicationCategory: "antibiotic" }), true);
  assert.equal(evaluateScopedFlag(rules, "erx.mode_a.enabled", { country: "EG", pilotGroup: "p2", medicationCategory: "antibiotic" }), false);
  assert.equal(evaluateScopedFlag(rules, "erx.mode_a.enabled", { country: "EG" }), false);
  assert.equal(evaluateScopedFlag([...rules, { ...rules[0]!, scope: { country: "EG" }, value: "OFF" }], "erx.mode_a.enabled", { country: "EG", pilotGroup: "p1", medicationCategory: "antibiotic" }), false);
  assert.equal(evaluateScopedFlag(rules, "erx.unknown", { country: "EG" }), false);
  assert.deepEqual(killSwitchState([{ key: "erx.kill_switch.signing", category: "security", scope: { country: "EG" }, value: "ON" }], { country: "EG" }), { signing: true, dispensing: false });
  assert.equal(canEditCategory(["config.commercial.edit"], "regulatory"), false);
  assert.equal(canEditCategory([PERM.editRegulatory], "regulatory"), true);
});
