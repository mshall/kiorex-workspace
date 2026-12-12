// WP3 CS-05, scenario 32: AI attempts an unauthorised clinical action. FIXTURE_TESTED, synthetic identifiers only.
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../engines/erx-ai-guard.ts";

const ai: G.AiActor = { kind: "AI", id: "ai-assistant" };
const sink = () => { const log: G.AiAuditEntry[] = []; return { log, append: (e: G.AiAuditEntry) => void log.push(e) }; };

test("scenario 32: every denied action is refused and audited", () => {
  for (const a of G.ERX_AI_DENIED_ACTIONS) {
    const s = sink();
    assert.throws(() => G.authoriseAiAction(ai, a, s, 5), (e: any) => e.code === "AI_ACTION_DENIED");
    assert.equal(s.log.length, 1); assert.equal(s.log[0].decision, "REFUSED"); assert.equal(s.log[0].actorId, "ai-assistant");
  }
  for (const a of ["PRESCRIBE", "SIGN", "CHANGE_DOSE", "SUBSTITUTE", "AUTHORISE_CONTROLLED", "SEND_TO_PHARMACY", "DISPENSE", "OVERRIDE_REGULATORY_STOP"]) assert.ok((G.ERX_AI_DENIED_ACTIONS as readonly string[]).includes(a));
});

test("unknown actions are refused by default; allowed drafting actions pass and are audited", () => {
  const s = sink();
  assert.throws(() => G.authoriseAiAction(ai, "SOMETHING_NEW", s, 1), (e: any) => e.code === "AI_ACTION_UNKNOWN");
  G.authoriseAiAction(ai, "DRAFT_STRUCTURED_RX", s, 2);
  assert.deepEqual(s.log.map((l) => l.decision), ["REFUSED", "ALLOWED"]);
});

test("a draft needs the aiGenerated marker, model version, and a verified clinician approval after generation", () => {
  assert.throws(() => G.assertAiDraftMarked(undefined), (e: any) => e.code === "AI_MARKER_MISSING");
  assert.throws(() => G.assertAiDraftMarked({ aiGenerated: true, modelId: "m" , evidenceRefs: [] }), (e: any) => e.code === "AI_MODEL_VERSION_MISSING");
  const d: G.AiDraftMeta = { aiGenerated: true, modelId: "m", modelVersion: "1", evidenceRefs: ["kb1"], generatedAt: 10 };
  assert.throws(() => G.assertDraftApproved(d), (e: any) => e.code === "AI_NOT_APPROVED");
  assert.throws(() => G.assertDraftApproved({ ...d, approval: { clinicianId: "dr", licenceVerified: false, approvedAt: 11 } }), (e: any) => e.code === "AI_NOT_APPROVED");
  assert.throws(() => G.assertDraftApproved({ ...d, approval: { clinicianId: "dr", licenceVerified: true, approvedAt: 5 } }), (e: any) => e.code === "AI_APPROVAL_ORDER");
  G.assertDraftApproved({ ...d, approval: { clinicianId: "dr", licenceVerified: true, approvedAt: 11 } });
});

test("PHI is redacted before an external AI call; unknown provider refused; internal PHI-authorised provider gets text as is", () => {
  const text = "Patient Mona Test, id 29001011234567, phone +20 100 000 0000, mail mona@example.test, dob 1990-01-01, takes drugX";
  const r = G.prepareAiCall({ id: "ext", external: true, authorisedForPhi: false }, text, ["Mona Test"]);
  assert.equal(r.redacted, true);
  for (const leak of ["Mona", "29001011234567", "100 000", "mona@", "1990-01-01"]) assert.ok(!r.text.includes(leak), leak);
  assert.ok(r.text.includes("drugX"));
  assert.throws(() => G.prepareAiCall(undefined, text), (e: any) => e.code === "AI_PROVIDER_UNKNOWN");
  assert.equal(G.prepareAiCall({ id: "in", external: false, authorisedForPhi: true }, text).text, text);
  // an "authorised" external provider still gets redacted text
  assert.equal(G.prepareAiCall({ id: "ext2", external: true, authorisedForPhi: true }, text, ["Mona Test"]).redacted, true);
});
