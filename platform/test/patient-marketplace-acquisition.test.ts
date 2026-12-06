import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertInvitationPayloadSafe,
  classifyAttribution,
  DEFAULT_ACQUISITION_CONFIG,
  evaluateAcquisitionEligibility,
  mergeAcquisitionConfig,
  transitionAcquisition,
  type EligibilityInput,
} from "../engines/patient-marketplace-acquisition.ts";

const base = (over: Partial<EligibilityInput> = {}): EligibilityInput => ({
  config: mergeAcquisitionConfig({ enabled: true, operatingMode: "CONSENT_BASED" }),
  marketCode: "EG",
  vertical: "CLINIC",
  dateOfBirth: "1990-01-15",
  contactVerified: true,
  messagingConsentForInviteChannel: true,
  priorInvitationCount: 0,
  patientOptedOut: false,
  alreadyLinkedToKiorex: false,
  ...over,
});

describe("patient-marketplace-acquisition (ADR-110)", () => {
  it("defaults to disabled STANDALONE", () => {
    assert.equal(DEFAULT_ACQUISITION_CONFIG.enabled, false);
    assert.equal(DEFAULT_ACQUISITION_CONFIG.operatingMode, "STANDALONE");
    const r = evaluateAcquisitionEligibility(base({ config: DEFAULT_ACQUISITION_CONFIG }));
    assert.equal(r.eligible, false);
    assert.ok(r.reasons.includes("ACQUISITION_DISABLED"));
    assert.ok(r.reasons.includes("MODE_STANDALONE"));
  });

  it("Mode A standalone never invites even if enabled flag is wrongly true without mode", () => {
    const r = evaluateAcquisitionEligibility(base({ config: mergeAcquisitionConfig({ enabled: true, operatingMode: "STANDALONE" }) }));
    assert.equal(r.eligible, false);
    assert.ok(r.reasons.includes("MODE_STANDALONE"));
  });

  it("Mode B connected without acquisition blocks unsolicited invites but allows patient-initiated", () => {
    const cfg = mergeAcquisitionConfig({ enabled: true, operatingMode: "CONNECTED_NO_ACQUISITION" });
    assert.equal(evaluateAcquisitionEligibility(base({ config: cfg })).eligible, false);
    const d = evaluateAcquisitionEligibility(base({ config: cfg, patientInitiated: true }));
    assert.equal(d.eligible, true);
    assert.equal(d.nextState, "ACTIVATION_STARTED");
  });

  it("Mode C consent-based eligible path asks for invitation permission by default", () => {
    const r = evaluateAcquisitionEligibility(base());
    assert.equal(r.eligible, true);
    assert.ok(r.reasons.includes("ELIGIBLE"));
    assert.equal(r.nextState, "INVITATION_PERMISSION_PENDING");
  });

  it("refuses opted-out, unverified contact, already linked, and attempt caps", () => {
    assert.equal(evaluateAcquisitionEligibility(base({ patientOptedOut: true })).eligible, false);
    assert.equal(evaluateAcquisitionEligibility(base({ contactVerified: false })).eligible, false);
    assert.equal(evaluateAcquisitionEligibility(base({ alreadyLinkedToKiorex: false, messagingConsentForInviteChannel: false })).eligible, false);
    assert.equal(evaluateAcquisitionEligibility(base({ alreadyLinkedToKiorex: true })).eligible, false);
    assert.equal(evaluateAcquisitionEligibility(base({ priorInvitationCount: 2 })).eligible, false);
  });

  it("blocks historical backfill unless explicitly enabled", () => {
    const r = evaluateAcquisitionEligibility(base({ isHistoricalBackfill: true }));
    assert.equal(r.eligible, false);
    assert.ok(r.reasons.includes("HISTORICAL_BACKFILL_DISABLED"));
  });

  it("minors are not auto-invited; Mode D patient-initiated still flags guardian", () => {
    const minor = base({ dateOfBirth: "2015-06-01" });
    const r = evaluateAcquisitionEligibility(minor);
    assert.equal(r.eligible, false);
    assert.equal(r.requiresGuardian, true);
    const d = evaluateAcquisitionEligibility({ ...minor, patientInitiated: true });
    assert.equal(d.requiresGuardian, true);
    assert.equal(d.eligible, true);
  });

  it("state machine accepts the happy path and refuses illegal jumps", () => {
    let s = transitionAcquisition("LOCAL_PATIENT_REGISTERED", "EVALUATE_ELIGIBILITY");
    s = transitionAcquisition(s, "REQUEST_INVITATION_PERMISSION");
    s = transitionAcquisition(s, "AUTHORIZE_INVITATION");
    s = transitionAcquisition(s, "QUEUE_INVITATION");
    s = transitionAcquisition(s, "MARK_SENT");
    s = transitionAcquisition(s, "START_ACTIVATION");
    s = transitionAcquisition(s, "START_IDENTITY_VERIFICATION");
    s = transitionAcquisition(s, "IDENTITY_OK");
    s = transitionAcquisition(s, "REQUEST_CONSENT");
    s = transitionAcquisition(s, "ACTIVATE_NEW_ACCOUNT");
    s = transitionAcquisition(s, "COMPLETE");
    assert.equal(s, "COMPLETED");
    assert.throws(() => transitionAcquisition("COMPLETED", "ACTIVATE_NEW_ACCOUNT"));
  });

  it("attribution never counts an existing account as a new user", () => {
    assert.equal(classifyAttribution({ patientInitiated: false, hadExistingKiorexAccount: true, inviteInvalidOrDuplicate: false }), "EXISTING_ACCOUNT_LINKED");
    assert.equal(classifyAttribution({ patientInitiated: false, hadExistingKiorexAccount: false, inviteInvalidOrDuplicate: false }), "NEW_KIOREX_USER");
    assert.equal(classifyAttribution({ patientInitiated: true, hadExistingKiorexAccount: false, inviteInvalidOrDuplicate: false }), "PATIENT_INITIATED");
  });

  it("invitation payload guard rejects clinical and identity keys", () => {
    assert.doesNotThrow(() => assertInvitationPayloadSafe({ providerName: "Nile Clinic", link: "https://test.kiorex.com/a/x" }));
    assert.throws(() => assertInvitationPayloadSafe({ body: "Your lab result is ready" }));
    assert.throws(() => assertInvitationPayloadSafe({ patientId: "pat_1" }));
  });
});
