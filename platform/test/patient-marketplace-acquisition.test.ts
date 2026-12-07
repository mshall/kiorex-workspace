import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activationLandingView,
  assertInvitationPayloadSafe,
  classifyAttribution,
  decideActivationRedeem,
  DEFAULT_ACQUISITION_CONFIG,
  evaluateAcquisitionEligibility,
  mergeAcquisitionConfig,
  mintActivationClaim,
  transitionAcquisition,
  verifyActivationClaim,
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

  it("mints and verifies PHI-free activation claims; landing stays gated", () => {
    const secret = "test-activation-secret-32b!!";
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = mintActivationClaim(secret, {
      jti: "jti_demo_1",
      exp,
      providerDisplayName: "Nile Clinic",
      vertical: "CLINIC",
      marketCode: "eg",
      orgRef: "org_hash_abc",
      locale: "ar",
      branchLabel: "Maadi",
    });
    assert.match(token, /^kxpa1\./);
    const ok = verifyActivationClaim(secret, token);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.payload.providerDisplayName, "Nile Clinic");
    assert.equal(activationLandingView(ok, false).status, "FEATURE_DISABLED");
    assert.equal(activationLandingView(ok, true).status, "READY");
    assert.equal(verifyActivationClaim(secret, token.replace(/\.[^.]+$/, ".deadbeef")).ok, false);
    const expired = mintActivationClaim(secret, {
      jti: "jti_old",
      exp: Math.floor(Date.now() / 1000) - 10,
      providerDisplayName: "Nile Clinic",
      vertical: "CLINIC",
      marketCode: "EG",
      orgRef: "org_hash_abc",
    });
    assert.equal(verifyActivationClaim(secret, expired).ok, false);
    const withRef = mintActivationClaim(secret, {
      jti: "jti_bind",
      exp: Math.floor(Date.now() / 1000) + 3600,
      providerDisplayName: "Nile Clinic",
      vertical: "CLINIC",
      marketCode: "EG",
      orgRef: "org_hash_abc",
      patientRef: "a".repeat(64),
    });
    const bound = verifyActivationClaim(secret, withRef);
    assert.equal(bound.ok, true);
    if (bound.ok) assert.equal(bound.payload.patientRef, "a".repeat(64));
    assert.throws(() =>
      mintActivationClaim(secret, {
        jti: "jti_bad",
        exp: Math.floor(Date.now() / 1000) + 3600,
        providerDisplayName: "Nile Clinic",
        vertical: "CLINIC",
        marketCode: "EG",
        orgRef: "org_hash_abc",
        patientRef: "not-opaque",
      }),
    );
  });

  it("redeem decision never auto-creates accounts and refuses without consent", () => {
    const secret = "test-activation-secret-32b!!";
    const claim = verifyActivationClaim(
      secret,
      mintActivationClaim(secret, {
        jti: "jti_r1",
        exp: Math.floor(Date.now() / 1000) + 60,
        providerDisplayName: "Nile Clinic",
        vertical: "CLINIC",
        marketCode: "EG",
        orgRef: "org_hash_abc",
      }),
    );
    assert.equal(decideActivationRedeem({ featureEnabled: false, claim, signedIn: false, alreadyLinkedToKiorex: false, consentGrantedForMarketplace: true }).ok, false);
    assert.equal(decideActivationRedeem({ featureEnabled: true, claim, signedIn: false, alreadyLinkedToKiorex: false, consentGrantedForMarketplace: false }).ok, false);
    const create = decideActivationRedeem({ featureEnabled: true, claim, signedIn: false, alreadyLinkedToKiorex: false, consentGrantedForMarketplace: true });
    assert.equal(create.ok, true);
    if (create.ok) {
      assert.equal(create.next, "CREATE_ACCOUNT");
      assert.equal(create.attribution, "NEW_KIOREX_USER");
    }
    const link = decideActivationRedeem({ featureEnabled: true, claim, signedIn: true, alreadyLinkedToKiorex: false, consentGrantedForMarketplace: true });
    assert.equal(link.ok, true);
    if (link.ok) assert.equal(link.next, "LINK_EXISTING");
  });
});
