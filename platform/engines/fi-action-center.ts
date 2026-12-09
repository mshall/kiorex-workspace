// V4.2 Business Action Center: Detect-Investigate-Analyze-Recommend-Approve-Assign-Execute-Measure-Verify. Pure state machine; storage is fi-action-store.
// Nothing is executed by the engine. Realised value exists only on a VERIFIED item and comes from its measurement, never from the estimate.
import { decideMakerChecker } from "./maker-checker.ts";
import type { Finding } from "./fi-detectors.ts";
import type { SourceRef } from "./fi-metrics.ts";

export type ActionState =
  | "DETECTED" | "INVESTIGATING" | "ANALYZED" | "RECOMMENDED" | "APPROVED" | "ASSIGNED" | "EXECUTING" | "EXECUTED" | "MEASURED" | "VERIFIED"
  | "DISMISSED" | "COMPENSATED";
export type Permission = "fi.view" | "fi.action.investigate" | "fi.action.approve" | "fi.action.assign" | "fi.action.execute" | "fi.action.verify";
export interface Actor { id: string; orgRef: string; permissions: readonly Permission[]; branchRefs?: readonly string[] }
/** `direction` says which way is better: DECREASE for a cost, loss or delay amount; INCREASE (default) for money gained. */
export interface Measurement { method: string; direction?: "INCREASE" | "DECREASE"; baselineMinor: number; observedMinor: number; currency: string; sources: SourceRef[] }

export interface ActionItem {
  id: string; orgRef: string; branchRef: string | null; dedupeKey: string; ruleId: string; ownerRole: string;
  status: ActionState; version: number; autoExecute: false;
  facts: string[]; possibleCauses: string[]; recommendation: string | null; evidence: SourceRef[];
  currency: string | null; estimatedImpactMinor: number | null; realisedMinor: number | null;
  recommenderId: string | null; approverId: string | null; assigneeId: string | null; executorId: string | null; verifierId: string | null;
  dueAt: string | null; escalationLevel: number; escalatedOn: string | null; reopenCount: number; measurement: Measurement | null;
  createdAt: string; updatedAt: string;
}

export type Command =
  | { type: "investigate"; note?: string }
  | { type: "analyze"; facts: string[]; causes: string[] }
  | { type: "recommend"; recommendation: string }
  | { type: "approve" }
  | { type: "assign"; assigneeId: string; dueAt?: string }
  | { type: "start" }
  | { type: "complete"; evidence: SourceRef[] }
  | { type: "measure"; measurement: Measurement }
  | { type: "verify" }
  | { type: "dismiss"; reason: string }
  | { type: "reopen"; reason: string }
  | { type: "compensate"; reason: string; compensation: string };

export interface ActionEvent { actionId: string; orgRef: string; seq: number; type: string; actorId: string; at: string; from: ActionState | null; to: ActionState; data: Record<string, unknown> }
export type ActionErrorCode =
  | "NOT_FOUND" | "ILLEGAL_TRANSITION" | "FORBIDDEN" | "WRONG_ORGANISATION" | "WRONG_BRANCH" | "MAKER_CANNOT_CHECK" | "NOT_ASSIGNEE"
  | "EXECUTOR_CANNOT_VERIFY" | "EVIDENCE_REQUIRED" | "REASON_REQUIRED" | "CURRENCY_MISMATCH" | "VERSION_CONFLICT";
export class ActionError extends Error {
  readonly code: ActionErrorCode;
  constructor(code: ActionErrorCode, detail = "") { super(detail ? `${code}: ${detail}` : code); this.name = "ActionError"; this.code = code; }
}

const RULES: Record<Command["type"], { from: readonly ActionState[]; to: ActionState; needs: Permission }> = {
  investigate: { from: ["DETECTED"], to: "INVESTIGATING", needs: "fi.action.investigate" },
  analyze: { from: ["INVESTIGATING"], to: "ANALYZED", needs: "fi.action.investigate" },
  recommend: { from: ["ANALYZED"], to: "RECOMMENDED", needs: "fi.action.investigate" },
  approve: { from: ["RECOMMENDED"], to: "APPROVED", needs: "fi.action.approve" },
  assign: { from: ["APPROVED", "ASSIGNED"], to: "ASSIGNED", needs: "fi.action.assign" },
  start: { from: ["ASSIGNED"], to: "EXECUTING", needs: "fi.action.execute" },
  complete: { from: ["EXECUTING"], to: "EXECUTED", needs: "fi.action.execute" },
  measure: { from: ["EXECUTED", "MEASURED"], to: "MEASURED", needs: "fi.action.execute" },
  verify: { from: ["MEASURED"], to: "VERIFIED", needs: "fi.action.verify" },
  dismiss: { from: ["DETECTED", "INVESTIGATING", "ANALYZED", "RECOMMENDED", "APPROVED", "ASSIGNED"], to: "DISMISSED", needs: "fi.action.approve" },
  reopen: { from: ["VERIFIED", "MEASURED", "EXECUTED", "DISMISSED", "COMPENSATED"], to: "INVESTIGATING", needs: "fi.action.verify" },
  compensate: { from: ["EXECUTING", "EXECUTED", "MEASURED", "VERIFIED"], to: "COMPENSATED", needs: "fi.action.approve" },
};
const CLOSED: ReadonlySet<ActionState> = new Set<ActionState>(["VERIFIED", "DISMISSED", "COMPENSATED"]);

export function openAction(f: Finding, o: { id: string; orgRef: string; now: string }): ActionItem {
  return {
    id: o.id, orgRef: o.orgRef, branchRef: f.branchRef ?? null, dedupeKey: f.dedupeKey, ruleId: f.ruleId, ownerRole: f.ownerRole, status: "DETECTED", version: 1, autoExecute: false,
    facts: [...f.facts], possibleCauses: [...f.possibleCauses], recommendation: null, evidence: [...f.evidence],
    currency: f.impact?.currency ?? null, estimatedImpactMinor: f.impact?.amountMinor ?? null, realisedMinor: null,
    recommenderId: null, approverId: null, assigneeId: null, executorId: null, verifierId: null,
    dueAt: null, escalationLevel: 0, escalatedOn: null, reopenCount: 0, measurement: null, createdAt: o.now, updatedAt: o.now,
  };
}
export const detectionEvent = (item: ActionItem, actorId = "system"): ActionEvent => ({ actionId: item.id, orgRef: item.orgRef, seq: item.version, type: "detect", actorId, at: item.createdAt, from: null, to: "DETECTED", data: { ruleId: item.ruleId, evidence: item.evidence } });

const blank = (s: string | undefined) => !s || !s.trim();
/** Reopening withdraws every downstream decision: it has to be re-approved, re-executed, re-measured and re-verified. */
const cleared = { realisedMinor: null, recommendation: null, recommenderId: null, approverId: null, assigneeId: null, executorId: null, verifierId: null, dueAt: null, measurement: null, escalationLevel: 0, escalatedOn: null };

export function applyCommand(item: ActionItem, cmd: Command, actor: Actor, now: string): { item: ActionItem; event: ActionEvent } {
  if (actor.orgRef !== item.orgRef) throw new ActionError("WRONG_ORGANISATION");
  if (actor.branchRefs && (item.branchRef === null || !actor.branchRefs.includes(item.branchRef))) throw new ActionError("WRONG_BRANCH");
  const rule = RULES[cmd.type];
  if (!rule) throw new ActionError("ILLEGAL_TRANSITION", "unknown command");
  if (!actor.permissions.includes(rule.needs)) throw new ActionError("FORBIDDEN", rule.needs);
  if (!rule.from.includes(item.status)) throw new ActionError("ILLEGAL_TRANSITION", `${cmd.type} from ${item.status}`);
  const next: ActionItem = { ...item, status: rule.to, version: item.version + 1, updatedAt: now };
  const data: Record<string, unknown> = {};
  switch (cmd.type) {
    case "investigate": data.note = cmd.note ?? null; break;
    case "analyze":
      if (!cmd.facts.length) throw new ActionError("EVIDENCE_REQUIRED", "analysis needs observed facts");
      next.facts = [...item.facts, ...cmd.facts]; next.possibleCauses = [...cmd.causes]; data.facts = cmd.facts; data.possibleCauses = cmd.causes; break;
    case "recommend":
      if (blank(cmd.recommendation)) throw new ActionError("REASON_REQUIRED");
      next.recommendation = cmd.recommendation; next.recommenderId = actor.id; data.recommendation = cmd.recommendation; break;
    case "approve": {
      const v = decideMakerChecker({ state: item.status, makerId: item.recommenderId ?? "" }, { id: actor.id, qualified: true }, "RECOMMENDED");
      if (!v.ok) throw new ActionError("MAKER_CANNOT_CHECK");
      next.approverId = actor.id; break;
    }
    case "assign":
      if (blank(cmd.assigneeId)) throw new ActionError("REASON_REQUIRED", "assignee");
      next.assigneeId = cmd.assigneeId; next.dueAt = cmd.dueAt ?? null; data.assigneeId = cmd.assigneeId; data.dueAt = next.dueAt; break;
    case "start":
      if (actor.id !== item.assigneeId) throw new ActionError("NOT_ASSIGNEE");
      next.executorId = actor.id; break;
    case "complete":
      if (actor.id !== item.executorId) throw new ActionError("NOT_ASSIGNEE");
      if (!cmd.evidence.length) throw new ActionError("EVIDENCE_REQUIRED");
      next.evidence = [...item.evidence, ...cmd.evidence]; data.evidence = cmd.evidence; break;
    case "measure": {
      const m = cmd.measurement;
      if (!m.sources.length || blank(m.method)) throw new ActionError("EVIDENCE_REQUIRED", "method and source records");
      if (!Number.isSafeInteger(m.baselineMinor) || !Number.isSafeInteger(m.observedMinor)) throw new ActionError("EVIDENCE_REQUIRED", "integer minor units");
      if (item.currency && m.currency !== item.currency) throw new ActionError("CURRENCY_MISMATCH");
      next.currency = m.currency; next.measurement = m; data.measurement = m; break;
    }
    case "verify":
      if (actor.id === item.executorId) throw new ActionError("EXECUTOR_CANNOT_VERIFY");
      next.verifierId = actor.id; next.realisedMinor = (item.measurement!.observedMinor - item.measurement!.baselineMinor) * (item.measurement!.direction === "DECREASE" ? -1 : 1); data.realisedMinor = next.realisedMinor; break;
    case "dismiss":
      if (blank(cmd.reason)) throw new ActionError("REASON_REQUIRED");
      data.reason = cmd.reason; break;
    case "reopen":
      if (blank(cmd.reason)) throw new ActionError("REASON_REQUIRED");
      data.reason = cmd.reason; data.withdrawnRealisedMinor = item.realisedMinor; Object.assign(next, cleared); next.reopenCount = item.reopenCount + 1; break;
    case "compensate":
      if (blank(cmd.reason) || blank(cmd.compensation)) throw new ActionError("REASON_REQUIRED");
      data.reason = cmd.reason; data.compensation = cmd.compensation; data.withdrawnRealisedMinor = item.realisedMinor; next.realisedMinor = null; break;
  }
  return { item: next, event: { actionId: item.id, orgRef: item.orgRef, seq: next.version, type: cmd.type, actorId: actor.id, at: now, from: item.status, to: next.status, data } };
}

/** One escalation step per day while open work is past its due date. Never changes the work state. */
export function escalateIfOverdue(item: ActionItem, now: string): { item: ActionItem; event: ActionEvent } | null {
  const today = now.slice(0, 10);
  if (CLOSED.has(item.status) || !item.dueAt || item.dueAt >= now || item.escalatedOn === today) return null;
  const next: ActionItem = { ...item, version: item.version + 1, escalationLevel: item.escalationLevel + 1, escalatedOn: today, updatedAt: now };
  return { item: next, event: { actionId: item.id, orgRef: item.orgRef, seq: next.version, type: "escalate", actorId: "system", at: now, from: item.status, to: item.status, data: { level: next.escalationLevel, dueAt: item.dueAt } } };
}

/** Estimates and realised value are reported separately and never added together. */
export function valueSummary(items: readonly ActionItem[], currency: string) {
  const mine = items.filter((i) => i.currency === null || i.currency === currency);
  const verified = mine.filter((i) => i.status === "VERIFIED");
  return {
    openEstimatedMinor: mine.filter((i) => !CLOSED.has(i.status)).reduce((a, i) => a + (i.estimatedImpactMinor ?? 0), 0),
    awaitingVerificationCount: mine.filter((i) => i.status === "MEASURED").length,
    verifiedRealisedMinor: verified.reduce((a, i) => a + (i.realisedMinor ?? 0), 0),
    verifiedCount: verified.length,
  };
}
