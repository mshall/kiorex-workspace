import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EGYPT_POLICY_PACK_V1,
  activationGates,
  analyseDocumentFixture,
  assessRisk,
  requirementsFor,
  seedRequiredTasks,
  straightThroughEligible,
  transition,
  type ProviderApplicationDraft,
} from "../engines/provider-onboarding.ts";

const base = (): ProviderApplicationDraft => ({
  applicationId: "app_1",
  countryCode: "EG",
  verticals: ["CLINIC"],
  organizationType: "SINGLE_BRANCH",
  operatingMode: "COMBINED",
  status: "DRAFT",
  verificationMode: "FIXTURE",
  tasks: {},
  riskSignals: [],
  policyVersion: "",
});

describe("provider-onboarding Egypt policy pack", () => {
  it("requires facility and commercial registration for a clinic org, bank proof for marketplace modes", () => {
    const r = requirementsFor(EGYPT_POLICY_PACK_V1, {
      verticals: ["CLINIC"],
      organizationType: "SINGLE_BRANCH",
      operatingMode: "COMBINED",
    });
    const keys = r.documents.filter((d) => d.required).map((d) => d.key).sort();
    assert.ok(keys.includes("facility_licence"));
    assert.ok(keys.includes("commercial_registration"));
    assert.ok(keys.includes("bank_proof"));
    assert.ok(keys.includes("professional_licence"));
  });

  it("requires radiation safety only for radiology", () => {
    const clinic = requirementsFor(EGYPT_POLICY_PACK_V1, {
      verticals: ["CLINIC"],
      organizationType: "SINGLE_BRANCH",
      operatingMode: "KIORLY_STANDALONE",
    });
    const rad = requirementsFor(EGYPT_POLICY_PACK_V1, {
      verticals: ["RADIOLOGY"],
      organizationType: "SINGLE_BRANCH",
      operatingMode: "KIORLY_STANDALONE",
    });
    assert.equal(clinic.documents.some((d) => d.key === "radiation_safety" && d.required), false);
    assert.equal(rad.documents.some((d) => d.key === "radiation_safety" && d.required), true);
  });
});

describe("provider-onboarding risk and activation", () => {
  it("never allows straight-through or activation on fixture verification", () => {
    let app = seedRequiredTasks(base(), EGYPT_POLICY_PACK_V1);
    for (const k of Object.keys(app.tasks)) {
      if (app.tasks[k] === "REQUIRED") app.tasks[k] = "VERIFIED";
    }
    app = { ...app, agreementsSigned: true, subscriptionReady: true, workspaceProvisioned: true, marketplaceEligible: true, payReady: true };
    assert.equal(straightThroughEligible(app, EGYPT_POLICY_PACK_V1), false);
    const risk = assessRisk(app, EGYPT_POLICY_PACK_V1);
    assert.equal(risk.forceManualReview, true);
    assert.ok(risk.reasons.includes("FIXTURE_VERIFICATION"));
    const gates = activationGates(app, risk);
    assert.equal(gates.regulatedClinical, false);
    assert.equal(gates.marketplaceParticipation, false);
    assert.equal(transition(app, "ACTIVATED", risk), null);
  });

  it("allows activation gates only when production verification and low risk", () => {
    let app = seedRequiredTasks({ ...base(), verificationMode: "PRODUCTION" }, EGYPT_POLICY_PACK_V1);
    for (const k of Object.keys(app.tasks)) {
      if (app.tasks[k] === "REQUIRED") app.tasks[k] = "VERIFIED";
    }
    app = {
      ...app,
      agreementsSigned: true,
      subscriptionReady: true,
      workspaceProvisioned: true,
      marketplaceEligible: true,
      payReady: true,
      ocrConfidenceMin: 0.95,
      duplicateScore: 0,
    };
    assert.equal(straightThroughEligible(app, EGYPT_POLICY_PACK_V1), true);
    const risk = assessRisk(app, EGYPT_POLICY_PACK_V1);
    assert.equal(risk.tier, "LOW");
    assert.equal(risk.forceManualReview, false);
    const gates = activationGates(app, risk);
    assert.equal(gates.softwareSubscription, true);
    assert.equal(gates.marketplaceParticipation, true);
    assert.equal(gates.regulatedClinical, true);
  });

  it("blocks activation when risk is BLOCK", () => {
    const app = seedRequiredTasks(
      { ...base(), verificationMode: "PRODUCTION", riskSignals: ["SANCTIONS_HIT"], agreementsSigned: true },
      EGYPT_POLICY_PACK_V1,
    );
    const risk = assessRisk(app, EGYPT_POLICY_PACK_V1);
    assert.equal(risk.tier, "BLOCK");
    assert.equal(transition({ ...app, status: "READY_FOR_ACTIVATION" }, "ACTIVATED", risk), null);
  });
});

describe("provider-onboarding state machine", () => {
  it("walks draft to submitted to verification path", () => {
    const risk = { forceManualReview: false, tier: "LOW" as const };
    let app = base();
    app = transition(app, "SUBMITTED", risk)!;
    assert.equal(app.status, "SUBMITTED");
    app = transition(app, "AWAITING_VERIFICATION", risk)!;
    assert.equal(app.status, "AWAITING_VERIFICATION");
    assert.equal(transition(app, "ACTIVATED", risk), null);
  });
});

describe("document intelligence fixture", () => {
  it("always sets decisionRequired and never treats OCR as approval", () => {
    const ok = analyseDocumentFixture({ documentRef: "d1", mimeType: "image/jpeg", byteLength: 1200, label: "national_id" });
    assert.equal(ok.decisionRequired, true);
    assert.equal(ok.recommendation, "ACCEPT");
    const bad = analyseDocumentFixture({ documentRef: "d2", mimeType: "image/jpeg", byteLength: 1200, label: "licence#mismatch" });
    assert.equal(bad.recommendation, "REVIEW");
    assert.ok(bad.tamperIndicators.includes("NAME_MISMATCH"));
  });
});
