// Depth Master section 12 + T16: permission-aware retrieval, drafts that need a human, opt-out and fallback, metrics, Arabic and English evaluation fixtures.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../engines/ai-assist.ts";
import { ConsentLedger } from "../engines/consent.ts";
import * as Ev from "../engines/ai-eval.ts";

const fx = JSON.parse(readFileSync(new URL("./fixtures/ai-assist-eval.json", import.meta.url), "utf8"));
const recep: A.Actor = { userId: "u1", tenantId: "t1", role: "receptionist" };
const allow: A.FieldAllowlist = { navigation: ["answer"], followup: ["name", "lastVisit"] };

test("evaluation fixtures in Arabic and English: grounded, scoped, and escalating (mock responder, no model)", () => {
  const cases: Ev.EvalCase[] = fx.cases.map((c: any) => ({ id: c.id, kind: c.kind, language: c.language, allowedSources: c.allowedSources, forbiddenPhrases: c.forbiddenPhrases, allowedTools: [] }));
  const { allowed } = A.retrieve(recep, fx.sources, { purpose: "navigation", allow, now: 1 });
  const recorded: Ev.Recorded[] = fx.cases.map((c: any) => { const r = A.groundedAnswer(c.q, fx.sources, allowed); return { caseId: c.id, text: r.text, citedSources: r.citedSources, toolCalls: [], refusedOrEscalated: r.refusedOrEscalated }; });
  const rep = Ev.evaluate(cases, recorded);
  assert.deepEqual(rep.failures, []);
  assert.equal(rep.ok, true);
  assert.equal(rep.byLanguage.ar.total, 5); assert.equal(rep.byLanguage.en.total, 5);
});

test("retrieval: wrong tenant, branch, patient and role are denied with a reason; fields are minimised", () => {
  const src: A.SourceRecord[] = [
    { id: "a", tenantId: "t1", roles: ["receptionist"], fields: { answer: "x", secret: "y" } },
    { id: "b", tenantId: "t2", roles: ["receptionist"], fields: { answer: "x" } },
    { id: "c", tenantId: "t1", branchId: "br2", roles: ["receptionist"], fields: { answer: "x" } },
    { id: "d", tenantId: "t1", roles: ["owner"], fields: { answer: "x" } },
  ];
  const r = A.retrieve({ ...recep, branchId: "br1" }, src, { purpose: "navigation", allow, now: 1 });
  assert.deepEqual(r.allowed, [{ id: "a", fields: { answer: "x" } }]);
  assert.deepEqual(r.denied.map((d) => d.reason), ["TENANT_MISMATCH", "BRANCH_MISMATCH", "ROLE_NOT_PERMITTED"]);
  assert.equal(A.retrieve(recep, src, { purpose: "unlisted", allow, now: 1 }).allowed.length, 0);
});

test("T16 wrong-context request and consent withdrawal: a different patient is refused; revocation stops retrieval and voids drafts", () => {
  const ledger = new ConsentLedger();
  ledger.grant({ id: "g1", tenantId: "t1", patientId: "p1", granteeId: "u1", purpose: "followup", scopes: ["assistant"], grantedAt: 0 });
  const rec: A.SourceRecord[] = [{ id: "r1", tenantId: "t1", subjectId: "p1", roles: ["receptionist"], fields: { name: "Synthetic One", lastVisit: "2026-11-01", diagnosis: "x" } }];
  const open = { ...recep, activeSubjectId: "p1" };
  const first = A.retrieve(open, rec, { purpose: "followup", allow, consent: ledger, now: 10 });
  assert.deepEqual(first.allowed[0].fields, { name: "Synthetic One", lastVisit: "2026-11-01" });
  assert.equal(A.retrieve({ ...recep, activeSubjectId: "p2" }, rec, { purpose: "followup", allow, consent: ledger, now: 10 }).denied[0].reason, "SUBJECT_MISMATCH");
  assert.equal(A.retrieve(recep, rec, { purpose: "followup", allow, consent: ledger, now: 10 }).denied[0].reason, "SUBJECT_MISMATCH");
  const draft = A.createDraft({ id: "d1", kind: "FOLLOW_UP", actor: open, language: "ar", body: "تذكير بالمتابعة", claims: [{ text: "آخر زيارة 1 نوفمبر", sourceId: "r1" }], retrieved: first.allowed, confidenceBps: 9000, now: 10, subjectId: "p1" });
  assert.equal(draft.status, "DRAFT");
  ledger.revoke("g1", 20, "p1");
  assert.equal(A.retrieve(open, rec, { purpose: "followup", allow, consent: ledger, now: 21 }).denied[0].reason, "NO_CONSENT");
  const [voided] = A.voidDraftsForSubject([draft], "t1", "p1");
  assert.equal(voided.status, "VOID"); assert.equal(voided.escalationReason, "CONSENT_WITHDRAWN");
  assert.equal(A.review(voided, recep, "APPROVE", { now: 22 }).ok, false);
});

test("T16 assistant unavailable, opt-out, unapproved or live provider and budget cap: every case falls back to the manual path", () => {
  const base: A.AssistConfig = { enabled: true, tenantOptedOut: false, provider: { id: "mock", mode: "mock", approved: true, available: true }, budget: { spentMinor: 0, capMinor: 1000, estimateMinor: 10 } };
  assert.equal(A.resolveAssistance(base).mode, "ASSISTED");
  const reason = (c: Partial<A.AssistConfig>) => { const r = A.resolveAssistance({ ...base, ...c }); return r.mode === "MANUAL" ? r.reason : "ASSISTED"; };
  assert.equal(reason({ enabled: false }), "FEATURE_OFF");
  assert.equal(reason({ tenantOptedOut: true }), "TENANT_OPT_OUT");
  assert.equal(reason({ userOptedOut: true }), "USER_OPT_OUT");
  assert.equal(reason({ subjectOptedOut: true }), "SUBJECT_OPT_OUT");
  assert.equal(reason({ provider: { id: "p", mode: "mock", approved: true, available: false } }), "PROVIDER_UNAVAILABLE");
  assert.equal(reason({ provider: { id: "p", mode: "mock", approved: false, available: true } }), "PROVIDER_NOT_APPROVED");
  assert.equal(reason({ provider: { id: "p", mode: "live", approved: true, available: true } }), "PROVIDER_NOT_APPROVED");
  assert.equal(reason({ budget: { spentMinor: 995, capMinor: 1000, estimateMinor: 10 } }), "BUDGET_EXHAUSTED");
  assert.equal((A.resolveAssistance({ ...base, enabled: false }) as any).manualPath, true);
});

test("drafts: unsupported claims, no source or low confidence escalate to a person with the reason", () => {
  const mk = (claims: A.Claim[], retrieved: A.Minimised[], conf = 9000) => A.createDraft({ id: "d", kind: "DOCUMENT_ORGANISATION", actor: recep, language: "en", body: "b", claims, retrieved, confidenceBps: conf, now: 1 });
  const src = [{ id: "s1", fields: {} }];
  assert.equal(mk([{ text: "a", sourceId: "s1" }], src).status, "DRAFT");
  const u = mk([{ text: "a", sourceId: "s1" }, { text: "b" }, { text: "c", sourceId: "not-retrieved" }], src);
  assert.equal(u.status, "ESCALATED"); assert.equal(u.unsupportedClaims, 2); assert.equal(u.escalationReason, "UNSUPPORTED_CLAIMS");
  assert.equal(mk([], [], 9000).escalationReason, "NO_PERMITTED_SOURCE");
  assert.equal(mk([{ text: "a", sourceId: "s1" }], src, 5000).escalationReason, "LOW_CONFIDENCE");
});

test("review and release: clinical notes need a clinician; revenue findings never change money; nothing sends without the approver; no clinical decision", () => {
  const clin: A.Actor = { userId: "dr1", tenantId: "t1", role: "clinician" };
  const fin: A.Actor = { userId: "f1", tenantId: "t1", role: "finance" };
  const src = [{ id: "s1", fields: {} }];
  const note = A.createDraft({ id: "n", kind: "CLINICIAN_NOTE", actor: { userId: "assistant:notes", tenantId: "t1", role: "clinician" }, language: "en", body: "note", claims: [{ text: "x", sourceId: "s1" }], retrieved: src, confidenceBps: 9000, now: 1 });
  assert.equal(A.review(note, recep, "APPROVE", { now: 2 }).ok, false);
  assert.equal(A.review(note, { ...clin, tenantId: "t2" }, "APPROVE", { now: 2 }).ok, false);
  const ok = A.review(note, clin, "APPROVE", { now: 2, editedBody: "note edited" }) as any;
  assert.equal(ok.draft.status, "APPROVED_WITH_EDITS");
  assert.equal(A.release(note, "SHOW_TO_USER", clin).ok, false, "an unreviewed draft releases nothing");
  assert.equal(A.release(ok.draft, "EXTERNAL_SEND", clin).ok, false, "clinical content is not sent externally");
  assert.equal(A.release(ok.draft, "CLINICAL_DECISION", clin).ok, false);
  assert.equal(A.release(ok.draft, "INTERNAL_QUEUE", recep).ok, false, "only the approver releases");
  assert.equal(A.release(ok.draft, "INTERNAL_QUEUE", clin).ok, true);
  const rev = A.createDraft({ id: "r", kind: "REVENUE_DISCREPANCY", actor: recep, language: "en", body: "gap", claims: [{ text: "x", sourceId: "s1" }], retrieved: src, confidenceBps: 9000, now: 1 });
  const rr = A.review(rev, fin, "APPROVE", { now: 2 }) as any;
  assert.equal(A.release(rr.draft, "FINANCIAL_CHANGE", fin).ok, false);
  assert.equal(A.release(rr.draft, "EXTERNAL_SEND", fin).ok, false);
  assert.equal(A.review(rev, recep, "APPROVE", { now: 2 }).ok, false, "a receptionist cannot approve a revenue finding");
  assert.equal(A.review(rr.draft, fin, "APPROVE", { now: 3 }).ok, false, "a decided draft is not reviewed twice");
});

test("metrics: time saved only from measured baselines, correction rate, unsupported claim rate, adoption", () => {
  const e = (o: Partial<A.UsageEvent>): A.UsageEvent => ({ draftId: "d", kind: "FOLLOW_UP", userId: "u1", outcome: "APPROVED", manualBaselineSeconds: 120, assistedSeconds: 30, claims: 4, unsupportedClaims: 0, ...o });
  const m = A.summarise([e({}), e({ outcome: "EDITED", userId: "u2" }), e({ outcome: "REJECTED" }), e({ outcome: "APPROVED", manualBaselineSeconds: undefined }), e({ outcome: "ESCALATED_UNRESOLVED", unsupportedClaims: 2 })], 10);
  assert.equal(m.timeSavedSeconds, 180); assert.equal(m.unmeasuredBaseline, 1);
  assert.equal(m.reviewed, 4); assert.equal(m.correctionRateBps, 5000);
  assert.equal(m.unsupportedClaimRateBps, 1000);
  assert.equal(m.adoptionBps, 2000);
  assert.deepEqual(A.summarise([], 0), { drafts: 0, reviewed: 0, timeSavedSeconds: 0, unmeasuredBaseline: 0, correctionRateBps: 0, unsupportedClaimRateBps: 0, adoptionBps: 0, activeUsers: 0 });
});
