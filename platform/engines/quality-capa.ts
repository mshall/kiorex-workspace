// V5 Quality and Compliance Center (Part 16): the CAPA lifecycle. Pure; a product stores the record and the event history.
// A task being created is not a resolution: an incident closes only after every corrective action is done AND an effectiveness review by a person
// other than the action owner found it EFFECTIVE. An ineffective result reopens the action plan. Incident records are confidential by default.

export const CAPA_STATES = ["OPEN", "INVESTIGATING", "ROOT_CAUSE_DONE", "ACTION_PLANNED", "ACTION_APPROVED", "IN_PROGRESS", "EFFECTIVENESS_REVIEW", "CLOSED"] as const;
export type CapaState = (typeof CAPA_STATES)[number];
export interface CapaAction { id: string; ownerId: string; done: boolean; dueOn: string }
export interface Capa {
  id: string; state: CapaState; ownerId: string; severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  rootCause?: string; actions: CapaAction[]; approvedBy?: string; reviewedBy?: string; reviewOutcome?: "EFFECTIVE" | "INEFFECTIVE";
  reopenCount: number; confidential: true;
}
export type CapaEvent =
  | { type: "START_INVESTIGATION" } | { type: "RECORD_ROOT_CAUSE"; rootCause: string } | { type: "PLAN_ACTIONS"; actions: CapaAction[] }
  | { type: "APPROVE_PLAN"; approverId: string } | { type: "START_WORK" } | { type: "COMPLETE_ACTION"; actionId: string }
  | { type: "REVIEW_EFFECTIVENESS"; reviewerId: string; outcome: "EFFECTIVE" | "INEFFECTIVE" } | { type: "CLOSE" };
export type CapaCode = "BAD_STATE" | "NO_ROOT_CAUSE" | "NO_ACTIONS" | "APPROVER_IS_OWNER" | "ACTIONS_NOT_DONE" | "REVIEWER_IS_ACTION_OWNER" | "NOT_EFFECTIVE" | "UNKNOWN_ACTION" | "NO_REVIEW";
export type CapaResult = { ok: true; capa: Capa } | { ok: false; code: CapaCode };

export function newCapa(id: string, ownerId: string, severity: Capa["severity"]): Capa { return { id, state: "OPEN", ownerId, severity, actions: [], reopenCount: 0, confidential: true }; }
const bad = (code: CapaCode): CapaResult => ({ ok: false, code });

export function step(c: Capa, e: CapaEvent): CapaResult {
  switch (e.type) {
    case "START_INVESTIGATION": return c.state === "OPEN" ? { ok: true, capa: { ...c, state: "INVESTIGATING" } } : bad("BAD_STATE");
    case "RECORD_ROOT_CAUSE":
      if (c.state !== "INVESTIGATING") return bad("BAD_STATE");
      return e.rootCause.trim() ? { ok: true, capa: { ...c, state: "ROOT_CAUSE_DONE", rootCause: e.rootCause } } : bad("NO_ROOT_CAUSE");
    case "PLAN_ACTIONS":
      if (c.state !== "ROOT_CAUSE_DONE" && c.state !== "ACTION_PLANNED") return bad("BAD_STATE");
      return e.actions.length ? { ok: true, capa: { ...c, state: "ACTION_PLANNED", actions: e.actions.map((a) => ({ ...a, done: false })), approvedBy: undefined, reviewedBy: undefined, reviewOutcome: undefined } } : bad("NO_ACTIONS");
    case "APPROVE_PLAN":
      if (c.state !== "ACTION_PLANNED") return bad("BAD_STATE");
      return e.approverId === c.ownerId ? bad("APPROVER_IS_OWNER") : { ok: true, capa: { ...c, state: "ACTION_APPROVED", approvedBy: e.approverId } };
    case "START_WORK": return c.state === "ACTION_APPROVED" ? { ok: true, capa: { ...c, state: "IN_PROGRESS" } } : bad("BAD_STATE");
    case "COMPLETE_ACTION": {
      if (c.state !== "IN_PROGRESS") return bad("BAD_STATE");
      if (!c.actions.some((a) => a.id === e.actionId)) return bad("UNKNOWN_ACTION");
      const actions = c.actions.map((a) => (a.id === e.actionId ? { ...a, done: true } : a));
      return { ok: true, capa: { ...c, actions, state: actions.every((a) => a.done) ? "EFFECTIVENESS_REVIEW" : "IN_PROGRESS" } };
    }
    case "REVIEW_EFFECTIVENESS":
      if (c.state !== "EFFECTIVENESS_REVIEW") return bad("BAD_STATE");
      if (c.actions.some((a) => a.ownerId === e.reviewerId) || e.reviewerId === c.ownerId) return bad("REVIEWER_IS_ACTION_OWNER");
      if (e.outcome === "INEFFECTIVE") return { ok: true, capa: { ...c, state: "ACTION_PLANNED", reviewedBy: e.reviewerId, reviewOutcome: "INEFFECTIVE", reopenCount: c.reopenCount + 1, approvedBy: undefined } };
      return { ok: true, capa: { ...c, reviewedBy: e.reviewerId, reviewOutcome: "EFFECTIVE" } };
    case "CLOSE":
      if (c.state !== "EFFECTIVENESS_REVIEW") return bad("BAD_STATE");
      if (c.actions.some((a) => !a.done)) return bad("ACTIONS_NOT_DONE");
      if (!c.reviewOutcome) return bad("NO_REVIEW");
      return c.reviewOutcome === "EFFECTIVE" ? { ok: true, capa: { ...c, state: "CLOSED" } } : bad("NOT_EFFECTIVE");
  }
}

/** Incident records are visible to the owner, assigned action owners and holders of the quality role of the same organisation; nobody else (no marketing, no partners, no patients). */
export function canViewCapa(c: Capa, actor: { id: string; orgRef: string; capaOrgRef: string; hasQualityRole: boolean }): boolean {
  if (actor.orgRef !== actor.capaOrgRef) return false;
  return actor.hasQualityRole || actor.id === c.ownerId || c.actions.some((a) => a.ownerId === actor.id);
}
export function overdue(c: Capa, today: string): CapaAction[] { return c.state === "CLOSED" ? [] : c.actions.filter((a) => !a.done && a.dueOn < today); }
