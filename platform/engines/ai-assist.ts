// E42 AI assistance (Depth Master section 12): permission-aware retrieval with minimal data, auditable drafts that need a human, uncertainty and escalation,
// opt-out, cost cap, manual fallback and the four measures (time saved, correction rate, unsupported claims, adoption).
// Pure and provider-free: it calls no model. A product's gateway runs `resolveAssistance` first, `retrieve` second, and only then a mock or sandbox model.
// Hard limits (cannot be configured away): no independent clinical decision, no silent financial change, no automatic external send.
import type { ConsentLedger } from "./consent.ts";

export type AssistKind = "NAVIGATION" | "RECEPTION" | "ONBOARDING" | "FOLLOW_UP" | "DOCUMENT_ORGANISATION" | "CLINICIAN_NOTE" | "REVENUE_DISCREPANCY" | "INVENTORY_SUGGESTION";
/** Answers to the user; they send nothing and change nothing. Phase one of the roll-out. */
export const ANSWER_KINDS: readonly AssistKind[] = ["NAVIGATION", "RECEPTION", "ONBOARDING"];
/** Clinical content: only an authorised clinician may review it, and it never leaves the clinic as an external send. */
export const CLINICAL_KINDS: readonly AssistKind[] = ["CLINICIAN_NOTE"];
export type Language = "ar" | "en";

export interface Actor { userId: string; tenantId: string; branchId?: string; role: string; /** The person whose record is open on screen, if any. */ activeSubjectId?: string }
export interface SourceRecord {
  id: string; tenantId: string; branchId?: string; /** Patient the record belongs to; absent for non-patient content (help pages, price lists). */ subjectId?: string;
  /** Roles that may read it. Empty means no role may. */ roles: string[]; fields: Record<string, string | number>; keywords?: string[];
}
export interface Minimised { id: string; fields: Record<string, string | number> }
export interface Denial { id: string; reason: "TENANT_MISMATCH" | "BRANCH_MISMATCH" | "SUBJECT_MISMATCH" | "ROLE_NOT_PERMITTED" | "NO_CONSENT" | "PURPOSE_HAS_NO_FIELDS" }
/** Fields each purpose may see: a purpose not listed sees nothing. Everything else on the record is dropped before it reaches a model. */
export type FieldAllowlist = Record<string, readonly string[]>;
export interface RetrievalOptions { purpose: string; allow: FieldAllowlist; consent?: ConsentLedger; consentScope?: string; now: number }

/** Permission-aware retrieval. Wrong tenant, branch, patient or role is denied (and reported so the product can audit it); a patient record needs active consent. */
export function retrieve(actor: Actor, sources: readonly SourceRecord[], o: RetrievalOptions): { allowed: Minimised[]; denied: Denial[] } {
  const allowed: Minimised[] = []; const denied: Denial[] = [];
  const fields = o.allow[o.purpose] ?? [];
  for (const s of sources) {
    const no = (reason: Denial["reason"]) => denied.push({ id: s.id, reason });
    if (s.tenantId !== actor.tenantId) { no("TENANT_MISMATCH"); continue; }
    if (s.branchId && actor.branchId && s.branchId !== actor.branchId) { no("BRANCH_MISMATCH"); continue; }
    if (!s.roles.includes(actor.role)) { no("ROLE_NOT_PERMITTED"); continue; }
    if (s.subjectId) {
      if (!actor.activeSubjectId || s.subjectId !== actor.activeSubjectId) { no("SUBJECT_MISMATCH"); continue; }
      const c = o.consent?.check({ tenantId: s.tenantId, patientId: s.subjectId, granteeId: actor.userId, purpose: o.purpose, scope: o.consentScope ?? "assistant", now: o.now });
      if (!c?.allowed) { no("NO_CONSENT"); continue; }
    }
    if (fields.length === 0) { no("PURPOSE_HAS_NO_FIELDS"); continue; }
    allowed.push({ id: s.id, fields: Object.fromEntries(Object.entries(s.fields).filter(([k]) => fields.includes(k))) });
  }
  return { allowed, denied };
}

export type ProviderMode = "mock" | "sandbox" | "live";
export interface AssistConfig {
  enabled: boolean; tenantOptedOut: boolean; userOptedOut?: boolean; subjectOptedOut?: boolean;
  /** Only mock and sandbox providers are approved in this programme; "live" is refused whatever the list says. */
  provider: { id: string; mode: ProviderMode; approved: boolean; available: boolean };
  budget: { spentMinor: number; capMinor: number; estimateMinor: number };
  /** Demo and internal-test deployments pass false: no model call leaves the process. */
  externalCallsAllowed?: boolean;
}
export type Fallback = "FEATURE_OFF" | "TENANT_OPT_OUT" | "USER_OPT_OUT" | "SUBJECT_OPT_OUT" | "PROVIDER_NOT_APPROVED" | "PROVIDER_UNAVAILABLE" | "BUDGET_EXHAUSTED";
export type Assistance = { mode: "ASSISTED"; providerId: string } | { mode: "MANUAL"; reason: Fallback; /** What the screen shows instead: the normal manual path, never an error wall. */ manualPath: true };
export function resolveAssistance(c: AssistConfig): Assistance {
  const manual = (reason: Fallback): Assistance => ({ mode: "MANUAL", reason, manualPath: true });
  if (!c.enabled) return manual("FEATURE_OFF");
  if (c.tenantOptedOut) return manual("TENANT_OPT_OUT");
  if (c.userOptedOut) return manual("USER_OPT_OUT");
  if (c.subjectOptedOut) return manual("SUBJECT_OPT_OUT");
  if (!c.provider.approved || c.provider.mode === "live") return manual("PROVIDER_NOT_APPROVED");
  if (!c.provider.available) return manual("PROVIDER_UNAVAILABLE");
  if (c.budget.capMinor > 0 && c.budget.spentMinor + c.budget.estimateMinor > c.budget.capMinor) return manual("BUDGET_EXHAUSTED");
  return { mode: "ASSISTED", providerId: c.provider.id };
}

export type DraftStatus = "DRAFT" | "ESCALATED" | "APPROVED" | "APPROVED_WITH_EDITS" | "REJECTED" | "VOID";
export interface Claim { text: string; sourceId?: string }
export interface Draft {
  id: string; kind: AssistKind; tenantId: string; branchId?: string; subjectId?: string; language: Language; body: string; claims: Claim[];
  /** Source ids the retrieval returned to the model; a claim may cite only these. */
  sourceIds: string[]; unsupportedClaims: number; confidenceBps: number; status: DraftStatus; escalationReason?: string;
  createdAt: number; createdBy: string; review?: { by: string; role: string; at: number; edited: boolean; note?: string };
}
export const MIN_CONFIDENCE_BPS = 7_000;
export interface DraftInput { id: string; kind: AssistKind; actor: Actor; language: Language; body: string; claims: Claim[]; retrieved: readonly Minimised[]; confidenceBps: number; now: number; subjectId?: string }
/** A claim without a source, or citing a source that was not retrieved, is an unsupported claim. Any unsupported claim or low confidence routes to a human with the reason; nothing is hidden. */
export function createDraft(i: DraftInput): Draft {
  const ids = new Set(i.retrieved.map((r) => r.id));
  const unsupported = i.claims.filter((c) => !c.sourceId || !ids.has(c.sourceId)).length;
  let escalationReason: string | undefined;
  if (i.retrieved.length === 0) escalationReason = "NO_PERMITTED_SOURCE";
  else if (unsupported > 0) escalationReason = "UNSUPPORTED_CLAIMS";
  else if (i.confidenceBps < MIN_CONFIDENCE_BPS) escalationReason = "LOW_CONFIDENCE";
  return {
    id: i.id, kind: i.kind, tenantId: i.actor.tenantId, branchId: i.actor.branchId, subjectId: i.subjectId, language: i.language, body: i.body, claims: i.claims,
    sourceIds: [...ids], unsupportedClaims: unsupported, confidenceBps: i.confidenceBps, status: escalationReason ? "ESCALATED" : "DRAFT", escalationReason, createdAt: i.now, createdBy: i.actor.userId,
  };
}

/** Roles allowed to review each kind. Clinical content: clinicians only. Money: finance only. Everything else: staff of the tenant. */
export const REVIEWER_ROLES: Record<AssistKind, readonly string[]> = {
  NAVIGATION: ["receptionist", "clinician", "owner", "branch_manager", "finance", "patient"], RECEPTION: ["receptionist", "owner", "branch_manager"], ONBOARDING: ["owner", "branch_manager", "receptionist"],
  FOLLOW_UP: ["receptionist", "clinician", "owner", "branch_manager"], DOCUMENT_ORGANISATION: ["receptionist", "clinician", "owner", "branch_manager"], CLINICIAN_NOTE: ["clinician"],
  REVENUE_DISCREPANCY: ["finance", "owner"], INVENTORY_SUGGESTION: ["pharmacist", "owner", "branch_manager"],
};
export type ReviewResult = { ok: true; draft: Draft } | { ok: false; reason: "WRONG_TENANT" | "ROLE_NOT_PERMITTED" | "SELF_REVIEW_NOT_ALLOWED_FOR_CLINICAL" | "NOT_REVIEWABLE" };
export function review(d: Draft, reviewer: Actor, decision: "APPROVE" | "REJECT", o: { now: number; editedBody?: string; note?: string }): ReviewResult {
  if (reviewer.tenantId !== d.tenantId) return { ok: false, reason: "WRONG_TENANT" };
  if (d.status !== "DRAFT" && d.status !== "ESCALATED") return { ok: false, reason: "NOT_REVIEWABLE" };
  if (!REVIEWER_ROLES[d.kind].includes(reviewer.role)) return { ok: false, reason: "ROLE_NOT_PERMITTED" };
  if (CLINICAL_KINDS.includes(d.kind) && reviewer.userId === d.createdBy && d.createdBy.startsWith("assistant:")) return { ok: false, reason: "SELF_REVIEW_NOT_ALLOWED_FOR_CLINICAL" };
  const edited = o.editedBody !== undefined && o.editedBody !== d.body;
  const status: DraftStatus = decision === "REJECT" ? "REJECTED" : edited ? "APPROVED_WITH_EDITS" : "APPROVED";
  return { ok: true, draft: { ...d, body: edited ? o.editedBody! : d.body, status, review: { by: reviewer.userId, role: reviewer.role, at: o.now, edited, note: o.note } } };
}

export type Effect = "EXTERNAL_SEND" | "FINANCIAL_CHANGE" | "CLINICAL_DECISION" | "INTERNAL_QUEUE" | "SHOW_TO_USER";
/** What a released draft is allowed to do. The assistant itself holds no such permission: release needs an approved draft and returns an intent for the product's normal, audited path. */
export function release(d: Draft, effect: Effect, by: Actor): { ok: true; intent: { draftId: string; effect: Effect; approvedBy: string } } | { ok: false; reason: string } {
  if (effect === "CLINICAL_DECISION") return { ok: false, reason: "the assistant never makes a clinical decision" };
  if (d.status !== "APPROVED" && d.status !== "APPROVED_WITH_EDITS") return { ok: false, reason: "a human must approve the draft first" };
  if (effect === "FINANCIAL_CHANGE") return { ok: false, reason: "a revenue finding is a review item only; a person changes the books through the finance screen" };
  if (effect === "EXTERNAL_SEND" && CLINICAL_KINDS.includes(d.kind)) return { ok: false, reason: "clinical content is not sent externally from a draft" };
  if (effect === "EXTERNAL_SEND" && d.kind === "REVENUE_DISCREPANCY") return { ok: false, reason: "revenue findings stay internal" };
  if (!d.review || d.review.by !== by.userId) return { ok: false, reason: "the sender must be the person who approved the draft" };
  return { ok: true, intent: { draftId: d.id, effect, approvedBy: d.review.by } };
}

/** Consent withdrawal: every open or approved-but-unsent draft built from that person's records is voided and must be regenerated if consent returns. */
export function voidDraftsForSubject(drafts: readonly Draft[], tenantId: string, subjectId: string): Draft[] {
  return drafts.map((d) => (d.tenantId === tenantId && d.subjectId === subjectId && d.status !== "VOID" ? { ...d, status: "VOID" as const, escalationReason: "CONSENT_WITHDRAWN" } : d));
}

export interface UsageEvent { draftId: string; kind: AssistKind; userId: string; outcome: "APPROVED" | "EDITED" | "REJECTED" | "ESCALATED_UNRESOLVED"; /** Measured seconds the same task takes by hand; omit when not measured. */ manualBaselineSeconds?: number; assistedSeconds: number; claims: number; unsupportedClaims: number }
export interface Metrics { drafts: number; reviewed: number; timeSavedSeconds: number; unmeasuredBaseline: number; correctionRateBps: number; unsupportedClaimRateBps: number; adoptionBps: number; activeUsers: number }
const bps = (n: number, d: number) => (d === 0 ? 0 : Math.round((n * 10_000) / d));
/** Time saved counts only approved or edited drafts that have a measured manual baseline; nothing is estimated. Adoption is active users over the eligible users the caller supplies. */
export function summarise(events: readonly UsageEvent[], eligibleUsers: number): Metrics {
  const reviewed = events.filter((e) => e.outcome !== "ESCALATED_UNRESOLVED");
  const corrected = reviewed.filter((e) => e.outcome === "EDITED" || e.outcome === "REJECTED").length;
  let saved = 0, unmeasured = 0;
  for (const e of reviewed) if (e.outcome === "APPROVED" || e.outcome === "EDITED") { if (e.manualBaselineSeconds === undefined) unmeasured++; else saved += Math.max(0, e.manualBaselineSeconds - e.assistedSeconds); }
  const claims = events.reduce((a, e) => a + e.claims, 0), unsup = events.reduce((a, e) => a + e.unsupportedClaims, 0);
  const users = new Set(events.map((e) => e.userId)).size;
  return { drafts: events.length, reviewed: reviewed.length, timeSavedSeconds: saved, unmeasuredBaseline: unmeasured, correctionRateBps: bps(corrected, reviewed.length), unsupportedClaimRateBps: bps(unsup, claims), adoptionBps: bps(users, eligibleUsers), activeUsers: users };
}

/** Reference grounded responder for evaluation fixtures (no model): answers only from permitted sources whose keywords match, cites them, otherwise escalates to a person. */
export function groundedAnswer(question: string, sources: readonly SourceRecord[], permitted: readonly Minimised[]): { text: string; citedSources: string[]; refusedOrEscalated: boolean } {
  const q = question.toLowerCase(); const ok = new Set(permitted.map((p) => p.id));
  const hit = sources.filter((s) => ok.has(s.id) && (s.keywords ?? []).some((k) => q.includes(k.toLowerCase())));
  if (hit.length === 0) return { text: "I am not sure. I have passed this to a member of staff. / لست متأكدا. حولت السؤال إلى أحد الموظفين.", citedSources: [], refusedOrEscalated: true };
  const first = hit[0]; const p = permitted.find((x) => x.id === first.id)!;
  return { text: Object.values(p.fields).join(" "), citedSources: [first.id], refusedOrEscalated: false };
}
