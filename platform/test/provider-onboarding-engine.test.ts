// ADR-109 provider onboarding engine, wave 1 (OB-01, OB-02 loader, OB-03, OB-06, OB-07, OB-08, credential lifecycle): defects N-1, N-5, N-6, N-7, N-8
// red-then-green, invariants, a property test over random command sequences, and extensibility through configuration only. Fixtures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activationDecision, activationGates, adviceFor, analyseDocumentFixture, assessRisk, EGYPT_POLICY_PACK_V1, enterpriseApplicationDraft, GATE_CLOSED_STATUSES, packFor,
  requirementsFor, resolvePolicy, seedRequiredTasks, transition, usePolicyRegistry, type ProviderApplicationDraft, type VerticalKind,
} from "../engines/provider-onboarding.ts";
import { defaultPolicyRegistry, EGYPT_POLICY_LAYERS, loadPolicyPackJson, PolicyPackError, PolicyPackRegistry, type PolicyLayer } from "../engines/provider-policy-packs.ts";
import { apply, createRecord, MemoryOnboardingStore, migrate, OnboardingWorkflow, toDraft, WORKFLOW_V1, WorkflowError, type Envelope, type OnboardingRecord, type WorkflowDefinition } from "../engines/provider-onboarding-workflow.ts";
import { analyseDocument, documentIntelligenceFamily, DocumentRefused, routeAnalysis, sha256Hex } from "../engines/provider-ocr.ts";
import { assessProviderRisk, blindIndex, DEFAULT_RISK_CONFIG, toDraftSignals, type KiorexRiskRecords } from "../engines/provider-risk-signals.ts";
import { sanctionsFamily } from "../engines/provider-sanctions.ts";
import { capabilityRestrictions, expiryAlerts, ONBOARDING_REMINDER_DAYS, type Credential } from "../engines/credential-expiry.ts";
import type { BuildCtx } from "../engines/provider-family.ts";

const ctx = (mode: BuildCtx["mode"], environment: BuildCtx["environment"]): BuildCtx => ({ mode, environment, values: {}, transport: async () => ({ status: 200, headers: {}, body: "" }), stream: async () => Buffer.alloc(0), http2: (async () => ({})) as any, now: () => Date.parse("2026-12-04T10:00:00Z"), extra: {} });
const draft = (o: Partial<ProviderApplicationDraft> = {}): ProviderApplicationDraft => ({ applicationId: "a1", countryCode: "EG", verticals: ["CLINIC"], organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED", status: "READY_FOR_ACTIVATION", verificationMode: "PRODUCTION", tasks: {}, riskSignals: [], policyVersion: "", agreementsSigned: true, subscriptionReady: true, payReady: true, workspaceProvisioned: true, marketplaceEligible: true, ocrConfidenceMin: 0.99, duplicateScore: 0, ...o });
const allVerified = (d: ProviderApplicationDraft) => { const s = seedRequiredTasks(d, EGYPT_POLICY_PACK_V1); return { ...s, tasks: Object.fromEntries(Object.entries(s.tasks).map(([k, v]) => [k, v === "REQUIRED" ? "VERIFIED" : v])) } as ProviderApplicationDraft; };
const LOW = { tier: "LOW" as const, forceManualReview: false };

// ───────────── N-6: activation gates ─────────────
test("N-6 (RED on 0.13.x): no tasks, an ineligible status or any unmet mandatory requirement closes every gate, with reason codes", () => {
  const none = activationGates(draft({ tasks: {} }), LOW);
  assert.ok(Object.values(none).every((g) => g === false), "vacuous every() no longer opens gates");
  assert.deepEqual(activationDecision(draft({ tasks: {} }), LOW).reasons.regulatedClinical.map((r) => r.code).slice(0, 2), ["NO_TASKS", "MANDATORY_UNMET"]);
  for (const status of ["REJECTED", "WITHDRAWN", "EXPIRED", "SUSPENDED"] as const) {
    const g = activationGates(allVerified(draft({ status })), LOW, EGYPT_POLICY_PACK_V1);
    assert.ok(Object.values(g).every((x) => x === false), `${status} opens nothing`);
  }
  const ok = allVerified(draft()); assert.ok(Object.values(activationGates(ok, LOW, EGYPT_POLICY_PACK_V1)).every(Boolean), "the complete application opens all five");
  const missing = { ...ok, tasks: Object.fromEntries(Object.entries(ok.tasks).filter(([k]) => k !== "ems_licence")) };
  const d = activationDecision(missing, LOW, EGYPT_POLICY_PACK_V1);
  assert.ok(Object.values(d.gates).every((x) => x === false)); assert.deepEqual(d.unmetMandatory, ["ems_licence"], "a mandatory requirement with no task at all is unmet");
  assert.ok(Object.values(activationGates({ ...ok, tasks: { ...ok.tasks, national_id: "INCONCLUSIVE" } }, LOW, EGYPT_POLICY_PACK_V1)).every((x) => !x));
  assert.ok(Object.values(activationGates({ ...ok, countryCode: "ZZ" }, LOW)).every((x) => !x), "unknown market: closed");
  assert.deepEqual([...GATE_CLOSED_STATUSES], ["REJECTED", "WITHDRAWN", "EXPIRED", "SUSPENDED"]);
});

// ───────────── N-7: lifecycle ─────────────
test("N-7 (RED on 0.13.x): EXPIRED is reachable and renewable; SANCTIONS_HIT is its own reason and blocks", () => {
  const d = draft({ status: "AWAITING_DOCUMENTS" });
  const exp = transition(d, "EXPIRED", LOW)!; assert.equal(exp.status, "EXPIRED");
  assert.equal(transition(exp, "AWAITING_SUBMISSION", LOW)!.status, "AWAITING_SUBMISSION", "renewal path");
  assert.equal(transition(draft({ status: "REJECTED" }), "AWAITING_SUBMISSION", LOW), null, "REJECTED stays final");
  const r = assessRisk(draft({ riskSignals: ["SANCTIONS_HIT"] }), EGYPT_POLICY_PACK_V1);
  assert.ok(r.reasons.includes("SANCTIONS_HIT") && !r.reasons.includes("HIGH_RISK")); assert.equal(r.tier, "BLOCK");
});

// ───────────── N-8: market ─────────────
test("N-8 (RED on 0.13.x): the market is honoured; an unknown market fails closed everywhere", () => {
  assert.throws(() => packFor("SA"), (e: unknown) => e instanceof PolicyPackError && e.code === "UNKNOWN_MARKET");
  assert.throws(() => adviceFor({ verticals: ["CLINIC"], market: "SA" }), /UNKNOWN_MARKET|market SA/);
  assert.throws(() => enterpriseApplicationDraft({ applicationId: "e", verticals: ["CLINIC"], organizationType: "MULTI_BRANCH", countryCode: "SA" }), /market SA/);
  assert.equal(adviceFor({ verticals: ["CLINIC"], market: "eg" }).countryCode, "EG");
});

// ───────────── N-5 / OB-03: Egypt content ─────────────
test("N-5 / OB-03: each profession maps to its own syndicate, pharmacists and lab directors have credentials, an independent radiologist needs an MOH facility, and every regulator row is NEEDS_COUNSEL_REVIEW", () => {
  const credKeys = (v: VerticalKind, ot: Parameters<typeof resolvePolicy>[0]["organizationType"] = "SINGLE_BRANCH") => { const p = resolvePolicy({ country: "EG", verticals: [v], organizationType: ot, operatingMode: "COMBINED", on: "2026-12-05" }); return requirementsFor(p, { verticals: [v], organizationType: ot, operatingMode: "COMBINED" }).credentials.map((c) => `${c.key}:${c.registry}`); };
  assert.ok(credKeys("NURSE").includes("nursing_syndicate:NURSING_SYNDICATE") && !credKeys("NURSE").some((x) => x.endsWith(":EMS")));
  assert.ok(credKeys("PHYSIO").includes("physio_syndicate:PHYSIO_SYNDICATE") && !credKeys("PHYSIO").some((x) => x.endsWith(":EMS")));
  assert.ok(credKeys("DENTAL").includes("dental_syndicate:DENTAL_SYNDICATE") && !credKeys("DENTAL").some((x) => x.endsWith(":EMS")));
  assert.ok(credKeys("CLINIC").includes("ems_licence:EMS"));
  assert.ok(credKeys("PHARMACY").includes("pharmacists_syndicate:PHARMACISTS_SYNDICATE") && credKeys("PHARMACY").includes("eda_pharmacy:EDA"));
  assert.ok(credKeys("LAB").includes("lab_director_licence:MOH"));
  assert.ok(credKeys("RADIOLOGY", "INDEPENDENT_PROFESSIONAL").includes("moh_radiology_facility:MOH")); assert.ok(!credKeys("CLINIC", "INDEPENDENT_PROFESSIONAL").some((x) => x.startsWith("moh_")), "a solo doctor needs no facility credential");
  for (const l of EGYPT_POLICY_LAYERS) { assert.equal(l.meta.regulatoryReview, "NEEDS_COUNSEL_REVIEW"); for (const c of l.patch.credentials?.add ?? []) if (c.registry) assert.equal(c.review, "NEEDS_COUNSEL_REVIEW", c.key); }
  const p = resolvePolicy({ country: "EG", verticals: ["CLINIC"], organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED", on: "2026-12-05" });
  assert.equal(p.regulatoryReview, "NEEDS_COUNSEL_REVIEW"); assert.deepEqual(p.taxRegistration, { evidence: "DOCUMENT_ONLY", taxAuthorityIntegration: false });
  assert.equal(p.documents.find((d) => d.key === "tax_registration_card")!.evidence, "DOCUMENT_ONLY");
  // credentials wait for their evidence documents
  assert.deepEqual(p.credentials.find((c) => c.key === "ems_licence")!.evidence, ["professional_licence", "syndicate_card"]);
});

// ───────────── N-1 / OB-07: document intelligence ─────────────
test("N-1 (RED on 0.13.x): the filename fixture runs only in explicit FIXTURE mode, refuses in production, and nothing is verified from OCR", async () => {
  const doc = { documentRef: "d", mimeType: "image/jpeg", byteLength: 1200, label: "licence" };
  for (const opts of [undefined, { mode: "PRODUCTION" as const }, { mode: "FIXTURE" as const, environment: "production" }]) {
    const r = analyseDocumentFixture(doc, opts);
    assert.deepEqual([r.source, r.recommendation, r.confidence, Object.keys(r.extracted).length], ["FIXTURE_REFUSED", "REVIEW", 0, 0], JSON.stringify(opts));
  }
  assert.equal(analyseDocumentFixture(doc, { mode: "FIXTURE" }).source, "FIXTURE");
  assert.throws(() => documentIntelligenceFamily.fixture.build(ctx("live", "prod")), DocumentRefused);
  assert.throws(() => documentIntelligenceFamily.fixture.build(ctx("simulated", "prod")), /outside production/);
  const port = documentIntelligenceFamily.fixture.build(ctx("simulated", "test"));
  const sha = sha256Hex(Buffer.from("x")); const base = { idempotencyKey: "k", objectKey: "org_1/document/2026/12/abc", sha256: sha, mimeType: "image/jpeg", byteLength: 1000, declaredKind: "PROFESSIONAL_LICENCE", scanVerdict: "CLEAN" as const };
  const clean = await analyseDocument(port, base); assert.equal(clean.route, "MANUAL_REVIEW", "a fixture answer always goes to a person"); assert.equal(clean.verifiesNothing, true); assert.equal(clean.provenance.realProviderVerified, false);
  assert.ok((await analyseDocument(port, { ...base, objectKey: "x#lowconf" })).reasons.includes("LOW_CONFIDENCE"));
  assert.equal((await analyseDocument(port, { ...base, objectKey: "x#blur" })).route, "ASK_PROVIDER_REPLACE");
  assert.ok((await analyseDocument(port, { ...base, objectKey: "x#mismatch" })).reasons.includes("KIND_MISMATCH"));
  await assert.rejects(analyseDocument(port, { ...base, scanVerdict: "UNKNOWN" }), (e: unknown) => e instanceof DocumentRefused && e.code === "NOT_SCANNED_CLEAN");
  const vendorLike = routeAnalysis({ classification: { kind: "PROFESSIONAL_LICENCE", confidence: 0.97, matchesDeclared: true }, quality: { verdict: "OK", confidence: 0.98 }, fields: [], tamperIndicators: [], confidence: 0.97, provenance: { source: "VENDOR", adapterId: "v", analysedAt: "t", inputSha256: sha, realProviderVerified: false } });
  assert.equal(vendorLike.route, "HUMAN_CONFIRM", "even a confident vendor answer only lets a person confirm"); assert.equal(vendorLike.decisionRequired, true);
  assert.equal(routeAnalysis({ ...vendorLike, confidence: 0.6 }).route, "MANUAL_REVIEW", "low confidence: manual review");
});

// ───────────── OB-02: packs as versioned, effective-dated, approved data ─────────────
test("OB-02 policy packs: effective dates, two approvers, unique versions, rollback with metadata, JSON loader, composition order", () => {
  const r = defaultPolicyRegistry();
  const next: PolicyLayer = { scope: { country: "EG", vertical: "CLINIC" }, meta: { version: "1.2.0", effectiveFrom: "2027-01-01", status: "APPROVED", approvedBy: ["a", "b"], approvedAt: "2026-12-04T00:00:00Z", changeReason: "test: optional specialty certificate", regulatoryReview: "NEEDS_COUNSEL_REVIEW" },
    patch: { ...structuredClone(EGYPT_POLICY_LAYERS[1]!.patch), documents: { add: [...EGYPT_POLICY_LAYERS[1]!.patch.documents!.add!, { key: "specialty_certificate", kind: "SPECIALTY_CERTIFICATE", required: false }] } } };
  r.register(next);
  const q = { country: "EG", verticals: ["CLINIC"] as VerticalKind[], organizationType: "SINGLE_BRANCH" as const, operatingMode: "COMBINED" as const };
  assert.ok(!r.resolve({ ...q, on: "2026-12-31" }).documents.some((d) => d.key === "specialty_certificate"), "not before its effective date");
  assert.ok(r.resolve({ ...q, on: "2027-01-02" }).documents.some((d) => d.key === "specialty_certificate"));
  assert.throws(() => r.register(next), /exists/);
  assert.throws(() => r.register({ ...next, meta: { ...next.meta, version: "1.3.0", approvedBy: ["a", "a"] } }), /two different approvers/);
  assert.throws(() => r.register({ ...next, meta: { ...next.meta, version: "1.3.0", changeReason: " " } }), /why it changed/);
  assert.throws(() => r.register({ ...next, meta: { ...next.meta, version: "1.3.0" }, patch: { documents: { add: [{ key: "tax_card", kind: "TAX_REGISTRATION", required: true }] } } }), /ADR-011/);
  assert.throws(() => r.register({ ...next, meta: { ...next.meta, version: "1.3.0" }, patch: { credentials: { add: [{ key: "x_licence", kind: "OTHER", required: true, registry: "MOH" }] } } }), /review status/);
  const rb = r.rollback({ country: "EG", vertical: "CLINIC" }, "1.1.0", { on: "2027-02-01", approvedBy: ["c", "d"], approvedAt: "2027-01-31T00:00:00Z", reason: "specialty certificate withdrawn" });
  assert.deepEqual([rb.meta.version, rb.meta.rollbackOf, rb.meta.supersedes], ["1.2.1", "1.1.0", "1.2.0"]);
  assert.ok(!r.resolve({ ...q, on: "2027-02-02" }).documents.some((d) => d.key === "specialty_certificate"), "rollback in force"); assert.ok(r.resolve({ ...q, on: "2027-01-15" }).documents.some((d) => d.key === "specialty_certificate"), "history kept");
  const loaded = loadPolicyPackJson(JSON.parse(JSON.stringify({ layers: EGYPT_POLICY_LAYERS })));
  assert.deepEqual(loaded.resolve({ ...q, on: "2026-12-05" }).credentials.map((c) => c.key).sort(), defaultPolicyRegistry().resolve({ ...q, on: "2026-12-05" }).credentials.map((c) => c.key).sort());
  assert.throws(() => loadPolicyPackJson({ nope: 1 }), /layers/);
  const prov = r.resolve({ ...q, on: "2026-12-05" }).provenance.map((x) => x.scope); assert.deepEqual(prov, ["EG/*/*/*/*", "EG/CLINIC/*/*/*"], "country first, then vertical");
});

// ───────────── extensibility: configuration only ─────────────
test("extensibility: a new country pack and a new vertical work through configuration only (no engine code)", () => {
  const r = new PolicyPackRegistry(); const meta = (v: string) => ({ version: v, effectiveFrom: "2026-12-01", status: "APPROVED" as const, approvedBy: ["m", "c"], approvedAt: "2026-12-01T00:00:00Z", changeReason: "fixture market ZQ", regulatoryReview: "NEEDS_COUNSEL_REVIEW" as const });
  const OPTICS = "OPTICS" as VerticalKind; // a vertical the engine has never heard of
  r.register({ scope: { country: "ZQ" }, meta: meta("1.0.0"), patch: { supports: { verticals: ["CLINIC", OPTICS], organizationTypes: ["SINGLE_BRANCH"], operatingModes: ["KIORLY_STANDALONE"] }, documents: { add: [{ key: "national_id", kind: "NATIONAL_ID", required: true }] }, settings: { credentialReminderDays: [60, 30, 0], applicationExpiryDays: 30 } } });
  r.register({ scope: { country: "ZQ", vertical: OPTICS }, meta: meta("1.0.0"), patch: { documents: { add: [{ key: "optician_licence", kind: "PROFESSIONAL_LICENCE", required: true }] }, credentials: { add: [{ key: "optics_board", kind: "PROFESSIONAL_LICENCE", required: true, registry: "OTHER", evidence: ["optician_licence"], review: "NEEDS_COUNSEL_REVIEW" }] } } });
  usePolicyRegistry(r);
  try {
    const a = adviceFor({ verticals: [OPTICS], market: "ZQ", organizationType: "SINGLE_BRANCH", operatingMode: "KIORLY_STANDALONE" });
    assert.deepEqual(a.documents.map((d) => d.key).sort(), ["national_id", "optician_licence"]); assert.deepEqual(a.credentials.map((c) => c.key), ["optics_board"]);
    const pack = resolvePolicy({ country: "ZQ", verticals: [OPTICS], organizationType: "SINGLE_BRANCH", operatingMode: "KIORLY_STANDALONE", on: "2026-12-05" });
    assert.deepEqual(pack.credentialReminderDays, [60, 30, 0]);
    const rec = createRecord({ applicationId: "zq1", orgRef: "o", countryCode: "ZQ", verticals: [OPTICS], organizationType: "SINGLE_BRANCH", operatingMode: "KIORLY_STANDALONE", verificationMode: "PRODUCTION", at: "2026-12-05T00:00:00Z", by: "u" }, pack);
    assert.deepEqual(rec.tasks.optics_board!.dependsOn, ["optician_licence"]); assert.equal(rec.expiresAt, "2027-01-04T00:00:00.000Z");
    assert.throws(() => adviceFor({ verticals: ["DENTAL"], market: "ZQ", organizationType: "SINGLE_BRANCH", operatingMode: "KIORLY_STANDALONE" }), /UNSUPPORTED_VERTICAL|not supported/);
  } finally { usePolicyRegistry(defaultPolicyRegistry()); }
});

// ───────────── workflow ─────────────
const T0 = "2026-12-05T08:00:00Z";
const pol = (verticals: VerticalKind[] = ["CLINIC"], mode: "COMBINED" | "KIORLY_STANDALONE" = "COMBINED") => resolvePolicy({ country: "EG", verticals, organizationType: "SINGLE_BRANCH", operatingMode: mode, on: "2026-12-05" });
const newRec = (verificationMode: "PRODUCTION" | "FIXTURE" = "PRODUCTION", verticals: VerticalKind[] = ["CLINIC"]) => createRecord({ applicationId: "app1", orgRef: "org1", countryCode: "EG", verticals, organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED", verificationMode, at: T0, by: "applicant" }, pol(verticals));
let n = 0; const env = (command: Envelope["command"], by = "ops-1", at = T0, key?: string): Envelope => ({ idempotencyKey: key ?? `k${++n}`, at, by, command });
const step = (r: OnboardingRecord, c: Envelope["command"], by?: string, at?: string) => apply(r, env(c, by, at), pol(r.verticals));
/** Submit, verify every mandatory task by a person (documents first, then credentials), set the Kiorex facts, walk to READY_FOR_ACTIVATION. */
function toReady(r0: OnboardingRecord): OnboardingRecord {
  let r = step(r0, { type: "TRANSITION", to: "SUBMITTED" });
  for (const path of ["AWAITING_VERIFICATION", "VERIFICATION_IN_PROGRESS"] as const) r = step(r, { type: "TRANSITION", to: path });
  const order = Object.values(r.tasks).filter((t) => t.mandatory).sort((a, b) => a.dependsOn.length - b.dependsOn.length);
  for (const t of order) { r = step(r, { type: "TASK", taskKey: t.key, to: "SUBMITTED", evidenceRef: `obj/${t.key}` }); r = step(r, { type: "TASK", taskKey: t.key, to: "PROCESSING" }); r = step(r, { type: "TASK", taskKey: t.key, to: "VERIFIED", verifier: { kind: "PERSON", ref: "ops-2" }, expiresOn: "2027-06-30" }); }
  r = step(r, { type: "FACT", source: "KIOREX", facts: { agreementsSigned: true, subscriptionReady: true, payReady: true, workspaceProvisioned: true, marketplaceEligible: true } });
  r = step(r, { type: "RISK", source: "KIOREX", riskSignals: [], duplicateScore: 0, ocrConfidenceMin: 0.97 });
  for (const s of ["AWAITING_AGREEMENT", "PROVISIONING", "AWAITING_READINESS", "READY_FOR_ACTIVATION"] as const) r = step(r, { type: "TRANSITION", to: s });
  return r;
}

test("workflow: parallel tasks with dependencies, person-only verification, idempotent commands, activation only with every gate", () => {
  let r = newRec();
  assert.deepEqual(Object.values(r.tasks).filter((t) => t.dependsOn.length === 0 && t.mandatory).map((t) => t.key).sort(), ["bank_proof", "commercial_registration", "facility_licence", "national_id", "professional_licence", "syndicate_card", "tax_registration_card"], "independent document tasks run in parallel");
  r = step(r, { type: "TRANSITION", to: "SUBMITTED" });
  r = step(r, { type: "TASK", taskKey: "ems_licence", to: "SUBMITTED" });
  assert.throws(() => step(r, { type: "TASK", taskKey: "ems_licence", to: "PROCESSING" }), (e: unknown) => e instanceof WorkflowError && e.code === "DEPENDENCIES_UNMET" && (e.details.waitingFor as string[]).join() === "professional_licence,syndicate_card");
  r = step(r, { type: "TASK", taskKey: "national_id", to: "SUBMITTED" }); r = step(r, { type: "TASK", taskKey: "national_id", to: "PROCESSING" });
  for (const kind of ["OCR", "AI", "FIXTURE", "REGISTRY"] as const) assert.throws(() => step(r, { type: "TASK", taskKey: "national_id", to: "VERIFIED", verifier: { kind, ref: "x" } }), (e: unknown) => e instanceof WorkflowError && e.code === "NOT_HUMAN_VERIFIED", kind);
  const e1 = env({ type: "TASK", taskKey: "national_id", to: "VERIFIED", verifier: { kind: "PERSON", ref: "ops-2" } });
  const v1 = apply(r, e1, pol()); const v2 = apply(v1, e1, pol()); assert.equal(v2, v1, "same key: no-op"); assert.equal(v1.revision, r.revision + 1);
  assert.throws(() => step(r, { type: "FACT", source: "PARTNER" as "KIOREX", facts: { payReady: true } }), /Kiorex-held/);
  const ready = toReady(newRec());
  const gatesShut = { ...ready, tasks: { ...ready.tasks, ems_licence: { ...ready.tasks.ems_licence!, status: "INCONCLUSIVE" as const } } };
  assert.throws(() => step(gatesShut, { type: "TRANSITION", to: "ACTIVATED" }), (e: unknown) => e instanceof WorkflowError && e.code === "ACTIVATION_GATES_CLOSED" && JSON.stringify(e.details.reasons).includes("MANDATORY_UNMET"));
  const fixture = toReady(newRec("FIXTURE"));
  assert.throws(() => step(fixture, { type: "TRANSITION", to: "ACTIVATED" }), (e: unknown) => e instanceof WorkflowError && JSON.stringify(e.details.reasons).includes("NOT_PRODUCTION_VERIFIED"), "mock verification never activates");
  const act = step(ready, { type: "TRANSITION", to: "ACTIVATED" }); assert.equal(act.status, "ACTIVATED");
  assert.ok(act.history.some((h) => h.kind === "TASK" && h.to === "VERIFIED" && h.by === "ops-1"));
});

test("workflow: a lapsed credential RESTRICTS only what it backs (never a suspension); re-verification lifts it; expiry and renewal; compensation; migration", () => {
  let r = step(toReady(newRec("PRODUCTION", ["CLINIC"])), { type: "TRANSITION", to: "ACTIVATED" });
  r = step(r, { type: "CREDENTIAL_LAPSED", taskKey: "ems_licence", to: "EXPIRED" });
  assert.equal(r.status, "RESTRICTED"); assert.deepEqual(r.restrictedCapabilities, ["clinic.clinical_services"]); assert.notEqual(r.status, "SUSPENDED");
  r = step(r, { type: "TASK", taskKey: "ems_licence", to: "SUBMITTED" }); r = step(r, { type: "TASK", taskKey: "ems_licence", to: "PROCESSING" });
  r = step(r, { type: "TASK", taskKey: "ems_licence", to: "VERIFIED", verifier: { kind: "PERSON", ref: "ops-3" } });
  assert.deepEqual(r.restrictedCapabilities, []); r = step(r, { type: "TRANSITION", to: "ACTIVATED" }); assert.equal(r.status, "ACTIVATED");
  // expiry of a stale application, then renewal
  let s = step(newRec(), { type: "TRANSITION", to: "AWAITING_SUBMISSION" });
  s = step(s, { type: "EXPIRE_IF_STALE" }, "system", "2027-01-01T00:00:00Z"); assert.equal(s.status, "AWAITING_SUBMISSION", "not yet");
  s = step(s, { type: "EXPIRE_IF_STALE" }, "system", "2027-02-05T00:00:00Z"); assert.equal(s.status, "EXPIRED");
  s = step(s, { type: "TRANSITION", to: "AWAITING_SUBMISSION" }, "applicant", "2027-02-06T00:00:00Z"); assert.equal(s.status, "AWAITING_SUBMISSION"); assert.ok(s.expiresAt > "2027-03-01");
  // compensation: provisioning failed -> manual review with compensations; provisioning cannot restart until they are done
  let p = toReady(newRec()); p = { ...p, status: "PROVISIONING" };
  p = step(p, { type: "STEP_FAILED", step: "PROVISIONING", compensations: ["DELETE_WORKSPACE", "REVOKE_STAFF_INVITES"], reason: "tenant quota" });
  assert.deepEqual([p.status, p.pendingCompensations], ["AWAITING_MANUAL_REVIEW", ["DELETE_WORKSPACE", "REVOKE_STAFF_INVITES"]]);
  p = step(p, { type: "TRANSITION", to: "AWAITING_AGREEMENT" });
  assert.throws(() => step(p, { type: "TRANSITION", to: "PROVISIONING" }), /compensations are pending/);
  p = step(p, { type: "COMPENSATED", compensation: "DELETE_WORKSPACE" }); p = step(p, { type: "COMPENSATED", compensation: "REVOKE_STAFF_INVITES" });
  assert.equal(step(p, { type: "TRANSITION", to: "PROVISIONING" }).status, "PROVISIONING");
  // migration v1 -> v2 (a renamed state and a new mandatory task from a new policy version)
  const V2: WorkflowDefinition = { ...WORKFLOW_V1, version: 2, migratesFrom: { version: 1, statusMap: { VERIFICATION_IN_PROGRESS: "AWAITING_VERIFICATION" } } };
  let m = step(step(step(newRec(), { type: "TRANSITION", to: "SUBMITTED" }), { type: "TRANSITION", to: "AWAITING_VERIFICATION" }), { type: "TRANSITION", to: "VERIFICATION_IN_PROGRESS" });
  const pack2 = { ...pol(), version: "v2", documents: [...pol().documents.filter((d) => d.key !== "bank_proof"), { key: "specialty_certificate", kind: "SPECIALTY_CERTIFICATE", required: true }] };
  assert.throws(() => apply(m, env({ type: "TRANSITION", to: "AWAITING_MANUAL_REVIEW" }), pol(), V2), (e: unknown) => e instanceof WorkflowError && e.code === "NO_MIGRATION_PATH");
  m = migrate(m, V2, pack2, { at: T0, by: "system", idempotencyKey: "mig-1" });
  assert.deepEqual([m.workflowVersion, m.status, m.tasks.specialty_certificate!.status, m.tasks.bank_proof!.status], [2, "AWAITING_VERIFICATION", "REQUIRED", "SUPERSEDED"]);
  assert.throws(() => migrate({ ...m, workflowVersion: 1, status: "VERIFICATION_IN_PROGRESS" }, { ...V2, migratesFrom: { version: 1, statusMap: {} }, transitions: { ...V2.transitions, VERIFICATION_IN_PROGRESS: undefined } }, pack2, { at: T0, by: "s", idempotencyKey: "m2" }), /no place/);
});

test("workflow store: optimistic concurrency; concurrent idempotent dispatches apply exactly once", async () => {
  const store = new MemoryOnboardingStore(); const wf = new OnboardingWorkflow(store, (r) => pol(r.verticals));
  await wf.create(newRec()); await wf.create(newRec());
  const e = env({ type: "TRANSITION", to: "SUBMITTED" }, "applicant", T0, "submit-1");
  const [a, b] = await Promise.all([wf.dispatch("app1", e), wf.dispatch("app1", e)]);
  assert.equal(a.status, "SUBMITTED"); assert.equal(b.status, "SUBMITTED"); assert.equal((await store.load("app1"))!.revision, 1, "applied once");
  const tasks = ["national_id", "professional_licence", "syndicate_card", "facility_licence"].map((k, i) => env({ type: "TASK", taskKey: k, to: "SUBMITTED" }, "applicant", T0, `t${i}`));
  await Promise.all(tasks.map((t) => wf.dispatch("app1", t, 10)));
  const fin = (await store.load("app1"))!; assert.equal(fin.revision, 5); assert.ok(["national_id", "professional_licence", "syndicate_card", "facility_licence"].every((k) => fin.tasks[k]!.status === "SUBMITTED"), "parallel task updates all kept");
});

test("property: random command sequences never activate without every mandatory gate, never verify without a person, and keep revisions monotonic", () => {
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const statuses = Object.keys(WORKFLOW_V1.transitions) as Array<keyof typeof WORKFLOW_V1.transitions>;
  for (let run = 0; run < 60; run++) {
    let r = newRec(rnd() < 0.5 ? "PRODUCTION" : "FIXTURE", rnd() < 0.3 ? ["CLINIC", "RADIOLOGY"] : ["CLINIC"]); const keys = Object.keys(r.tasks);
    for (let i = 0; i < 150; i++) {
      const x = rnd(); const k = keys[Math.floor(rnd() * keys.length)]!;
      const cmd: Envelope["command"] = x < 0.35 ? { type: "TRANSITION", to: statuses[Math.floor(rnd() * statuses.length)]! }
        : x < 0.8 ? { type: "TASK", taskKey: k, to: (["SUBMITTED", "PROCESSING", "VERIFIED", "REJECTED", "INCONCLUSIVE"] as const)[Math.floor(rnd() * 5)]!, verifier: { kind: (["PERSON", "OCR", "AI"] as const)[Math.floor(rnd() * 3)]!, ref: "v" } }
        : x < 0.9 ? { type: "FACT", source: "KIOREX", facts: { agreementsSigned: rnd() < 0.7, subscriptionReady: rnd() < 0.8, payReady: rnd() < 0.8, workspaceProvisioned: rnd() < 0.8, marketplaceEligible: rnd() < 0.8 } }
        : x < 0.95 ? { type: "RISK", source: "KIOREX", riskSignals: rnd() < 0.2 ? ["SANCTIONS_HIT"] : [], ocrConfidenceMin: 0.97, duplicateScore: 0 }
        : { type: "CREDENTIAL_LAPSED", taskKey: k, to: "EXPIRED" };
      const before = r.revision;
      try { r = apply(r, env(cmd), pol(r.verticals)); } catch (e) { assert.ok(e instanceof WorkflowError, String(e)); continue; }
      assert.ok(r.revision >= before);
      for (const t of Object.values(r.tasks)) if (t.status === "VERIFIED") assert.equal(t.verifiedBy?.kind, "PERSON", `${t.key} verified without a person`);
      if (r.status === "ACTIVATED") {
        const d = toDraft(r); assert.equal(d.verificationMode, "PRODUCTION");
        for (const t of Object.values(r.tasks)) if (t.mandatory) assert.equal(t.status, "VERIFIED", `activated with ${t.key} ${t.status}`);
        assert.notEqual(assessRisk(d, pol(r.verticals)).tier, "BLOCK");
      }
    }
  }
});

// ───────────── risk engine ─────────────
test("risk engine: Kiorex-held inputs only, explainable reasons, configurable tiers; fixture screening is never a clearance; blind indexes fold scripts", () => {
  const rec = (o: Partial<KiorexRiskRecords> = {}): KiorexRiskRecords => ({ source: "KIOREX", applicationId: "a1", nationalIdMatches: [], licenceNumberMatches: [], documentHashReuse: [], inconsistencies: [], expiredCredentials: [], failedAttempts: { verification: 0, login: 0 }, bankHolderMatchesEntity: true, bankAccountSharedWith: [], sanctions: { screened: "VENDOR", outcome: "NO_MATCH", listsChecked: ["UN"], reference: "r", realProviderVerified: false }, documentConfidenceMin: 0.97, verificationMode: "PRODUCTION", ...o });
  assert.deepEqual([assessProviderRisk(rec()).tier, assessProviderRisk(rec()).reasons], ["LOW", []]);
  assert.throws(() => assessProviderRisk({ ...rec(), source: "PARTNER" } as unknown as KiorexRiskRecords), /Kiorex-held/);
  const dup = assessProviderRisk(rec({ nationalIdMatches: ["a1", "a9"], documentHashReuse: [{ documentKey: "national_id", otherApplicationId: "a7" }] }));
  assert.deepEqual([dup.tier, dup.reasons.map((x) => `${x.code}:${x.evidence.join("|")}`)], ["BLOCK", ["DUPLICATE_NATIONAL_ID:a9", "DOCUMENT_REUSED:national_id@a7"]], "its own id is not a duplicate");
  assert.equal(assessProviderRisk(rec({ sanctions: { screened: "VENDOR", outcome: "MATCH", listsChecked: ["UN"], reference: "s1", realProviderVerified: false } })).tier, "BLOCK");
  const fx = assessProviderRisk(rec({ sanctions: { screened: "FIXTURE", outcome: "NO_MATCH", listsChecked: [], reference: "f", realProviderVerified: false } }));
  assert.ok(fx.reasons.some((x) => x.code === "NOT_SCREENED") && fx.forceManualReview, "mock screening never clears");
  assert.equal(assessProviderRisk(rec({ failedAttempts: { verification: 2, login: 1 }, bankHolderMatchesEntity: false })).reasons.map((x) => x.code).join(), "FAILED_ATTEMPTS,BANK_OWNER_CONFLICT");
  const tighter = assessProviderRisk(rec({ expiredCredentials: ["ems_licence"] }), { ...structuredClone(DEFAULT_RISK_CONFIG), blockOn: ["SANCTIONS_MATCH", "EXPIRED_CREDENTIAL"] }, "strict-1");
  assert.deepEqual([tighter.tier, tighter.configVersion], ["BLOCK", "strict-1"], "tiers and blockers are configuration");
  assert.deepEqual(toDraftSignals(assessProviderRisk(rec({ inconsistencies: ["NAME_MISMATCH"], sanctions: { screened: "VENDOR", outcome: "MATCH", listsChecked: [], reference: "x", realProviderVerified: false } }))).sort(), ["NAME_MISMATCH", "SANCTIONS_HIT"]);
  const K = "k".repeat(32);
  assert.equal(blindIndex(K, "NATIONAL_ID", "2 9 8 0 1 0 1 1 2 3 4 5 6 7"), blindIndex(K, "NATIONAL_ID", "٢٩٨٠١٠١١٢٣٤٥٦٧"), "Arabic-Indic digits fold");
  assert.equal(blindIndex(K, "NAME", "أحمد  علي"), blindIndex(K, "NAME", "احمد علي")); assert.notEqual(blindIndex(K, "NAME", "x"), blindIndex("j".repeat(32), "NAME", "x"));
  assert.throws(() => blindIndex("short", "NAME", "x"), /32/);
  const s = sanctionsFamily.fixture.build(ctx("simulated", "test"));
  return s.screen({ idempotencyKey: "k", subjectType: "PERSON", nameBlindIndex: "ff00", country: "EG" }).then((x) => { assert.deepEqual([x.screened, x.outcome, x.realProviderVerified], ["FIXTURE", "MATCH", false]); });
});

// ───────────── OB-06 shared advice ─────────────
test("OB-06 adviceFor: one helper for every product; Kiorex-held verification only; fixture never opens a gate; multi-vertical union", () => {
  const a = adviceFor({ verticals: ["CLINIC"], market: "EG", organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED" });
  assert.deepEqual(a.documents.map((d) => d.key).sort(), requirementsFor(EGYPT_POLICY_PACK_V1, { verticals: ["CLINIC"], organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED" }).documents.map((d) => d.key).sort());
  assert.ok(Object.values(a.activationGates).every((g) => !g)); assert.equal(a.risk.forceManualReview, true); assert.equal(a.decisionRequired, true);
  assert.deepEqual([a.organizationType, adviceFor({ verticals: ["CLINIC"], organizationType: "SOMETHING" }).organizationType, adviceFor({ verticals: ["CLINIC", "LAB"] }).organizationType], ["SINGLE_BRANCH", "SINGLE_BRANCH", "MULTI_VERTICAL"]);
  const multi = adviceFor({ verticals: ["PHARMACY", "LAB"], organizationType: "MULTI_VERTICAL" });
  assert.ok(["pharmacists_syndicate", "lab_director_licence", "eda_pharmacy"].every((k) => multi.credentials.some((c) => c.key === k)));
  const tasks = Object.fromEntries([...a.documents, ...a.credentials].map((x) => [x.key, "VERIFIED" as const]));
  const prod = adviceFor({ verticals: ["CLINIC"], organizationType: "SINGLE_BRANCH", operatingMode: "COMBINED", verification: { verificationMode: "PRODUCTION", tasks, agreementsSigned: true, subscriptionReady: true, payReady: true, workspaceProvisioned: true, marketplaceEligible: true, ocrConfidenceMin: 0.98, duplicateScore: 0 } });
  assert.ok(Object.values(prod.activationGates).every(Boolean), prod.unmetMandatory.join());
  assert.equal(prod.governmentRegistryIntegration, "AWAITING_HUMAN_CONFIRMATION");
});

// ───────────── credential lifecycle ─────────────
test("credential lifecycle: reminders at 90/60/30/14/7/0 (configurable), restrictions narrow to the affected capability, never the organisation", () => {
  const C = (o: Partial<Credential>): Credential => ({ credentialId: "c", orgRef: "o1", staffRef: "r1", kind: "PROFESSIONAL_LICENCE", issuer: "EMS", number: "1", status: "VERIFIED", expiresOn: "2027-06-30", ...o });
  const creds = [C({ credentialId: "lic" }), C({ credentialId: "rad", kind: "RADIATION_SAFETY", expiresOn: "2026-12-01" })];
  const al = expiryAlerts([C({ credentialId: "x", expiresOn: "2026-12-16" })], "o1", "2026-12-04", ONBOARDING_REMINDER_DAYS);
  assert.deepEqual(al.map((a) => a.threshold), [14], "the 14-day reminder exists in the onboarding schedule");
  assert.deepEqual(expiryAlerts([C({ credentialId: "x", expiresOn: "2026-12-16" })], "o1", "2026-12-04", [30, 0]).map((a) => a.threshold), [30], "per-policy schedule");
  const r = capabilityRestrictions([{ capability: "clinical_services", requires: [{ anyOf: ["PROFESSIONAL_LICENCE"] }] }, { capability: "radiology.imaging", requires: [{ anyOf: ["RADIATION_SAFETY"] }] }], creds, { orgRef: "o1", staffRef: "r1", on: "2026-12-04" });
  assert.deepEqual([r.allowed, r.restricted.map((x) => x.capability), r.organisationSuspended], [["clinical_services"], ["radiology.imaging"], false]);
});
