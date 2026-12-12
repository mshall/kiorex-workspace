// V5.1 Part 12 (Parts 63-68): the Exception Management Center. One taxonomy, routing by product/organisation/branch/qualification/severity, de-duplication that
// can never suppress a critical clinical or security alert, role-limited visibility, and exception-first workspaces. Financial findings already live in the Business
// Action Center (fi-action-center); an exception links to that item (`actionRef`) instead of duplicating its state machine.
export type ExceptionKind =
  | "IDENTITY" | "REGISTRATION" | "BOOKING" | "CLINICAL_WORKFLOW" | "MEDICATION" | "INVENTORY" | "LAB_SAMPLE" | "IMAGING_STUDY" | "STERILIZATION" | "WORKFORCE"
  | "FINANCIAL" | "INSURANCE" | "INTEGRATION" | "COMMUNICATION" | "SURGICAL" | "MEDICAL_TRAVEL" | "SECURITY" | "DATA_QUALITY";
export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type ExState = "DETECTED" | "CLASSIFIED" | "ASSIGNED" | "INVESTIGATING" | "ACTION_REQUIRED" | "RESOLVED" | "VERIFIED" | "CLOSED" | "CANCELLED";
const FLOW: Record<ExState, ExState[]> = {
  DETECTED: ["CLASSIFIED", "CANCELLED"], CLASSIFIED: ["ASSIGNED", "CANCELLED"], ASSIGNED: ["INVESTIGATING", "ASSIGNED", "CANCELLED"], INVESTIGATING: ["ACTION_REQUIRED", "RESOLVED", "ASSIGNED"],
  ACTION_REQUIRED: ["RESOLVED", "INVESTIGATING", "ASSIGNED"], RESOLVED: ["VERIFIED", "INVESTIGATING"], VERIFIED: ["CLOSED", "INVESTIGATING"], CLOSED: ["INVESTIGATING"], CANCELLED: [],
};
/** Responsible role per kind (Part 66). Clinical-sensitive kinds are visible only to clinical and compliance roles, never to unrelated administrators. */
export const ROUTING: Record<ExceptionKind, { role: string; clinicalSensitive: boolean }> = {
  IDENTITY: { role: "identity-resolution-officer", clinicalSensitive: false }, REGISTRATION: { role: "front-desk-supervisor", clinicalSensitive: false }, BOOKING: { role: "scheduling-coordinator", clinicalSensitive: false },
  CLINICAL_WORKFLOW: { role: "clinical-lead", clinicalSensitive: true }, MEDICATION: { role: "pharmacist", clinicalSensitive: true }, INVENTORY: { role: "inventory-manager", clinicalSensitive: false },
  LAB_SAMPLE: { role: "laboratory-professional", clinicalSensitive: true }, IMAGING_STUDY: { role: "radiology-coordinator", clinicalSensitive: true }, STERILIZATION: { role: "dental-quality-lead", clinicalSensitive: true },
  WORKFORCE: { role: "nursing-coordinator", clinicalSensitive: false }, FINANCIAL: { role: "accountant", clinicalSensitive: false }, INSURANCE: { role: "rcm-officer", clinicalSensitive: false },
  INTEGRATION: { role: "integration-admin", clinicalSensitive: false }, COMMUNICATION: { role: "customer-care-lead", clinicalSensitive: false }, SURGICAL: { role: "clinical-administrator", clinicalSensitive: true },
  MEDICAL_TRAVEL: { role: "travel-coordinator", clinicalSensitive: false }, SECURITY: { role: "security-officer", clinicalSensitive: false }, DATA_QUALITY: { role: "data-steward", clinicalSensitive: false },
};
export interface ExceptionRecord {
  id: string; tenant: string; product: string; branch: string | null; kind: ExceptionKind; severity: Severity; dedupeKey: string; summary: string; evidenceRefs: string[]; // ids only, no clinical content
  state: ExState; assigneeId: string | null; responsibleRole: string; occurrences: number; firstSeen: string; lastSeen: string; slaDueAt: string; escalationLevel: number; actionRef: string | null;
  history: Array<{ at: string; actor: string; from: ExState | null; to: ExState; note?: string }>; suppressedRepeats: number; reopenCount: number; groupId: string | null;
}
const SLA_HOURS: Record<Severity, number> = { CRITICAL: 1, HIGH: 4, MEDIUM: 24, LOW: 72 };
const SEV_ORDER: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
export interface RaiseInput { tenant: string; product: string; branch?: string | null; kind: ExceptionKind; severity: Severity; dedupeKey: string; summary: string; evidenceRefs?: string[]; actionRef?: string | null }
export interface Viewer { id: string; tenant: string; roles: string[]; branches?: string[] }
const CLINICAL_ROLES = new Set(["clinical-lead", "pharmacist", "laboratory-professional", "radiology-coordinator", "dental-quality-lead", "clinical-administrator", "compliance-officer", "physician"]);

export class ExceptionCenter {
  private items = new Map<string, ExceptionRecord>(); private seq = 0; private now: () => string; private lowRiskWindowMs: number;
  constructor(now: () => string, opts: { lowRiskSuppressionMs?: number } = {}) { this.now = now; this.lowRiskWindowMs = opts.lowRiskSuppressionMs ?? 15 * 60_000; }
  /** Same dedupe key => one open record with a counter. Redundant LOW/MEDIUM repeats inside the window are counted, not re-alerted. CRITICAL and every clinical/security
   *  exception always raises a fresh alert (`alert:true`): a metric must never hide a safety signal. */
  raise(i: RaiseInput): { record: ExceptionRecord; alert: boolean; deduped: boolean } {
    const open = [...this.items.values()].find((x) => x.tenant === i.tenant && x.dedupeKey === i.dedupeKey && x.state !== "CLOSED" && x.state !== "CANCELLED");
    const at = this.now(), route = ROUTING[i.kind], mustAlert = i.severity === "CRITICAL" || i.kind === "SECURITY" || route.clinicalSensitive;
    if (open) {
      open.occurrences++; open.lastSeen = at;
      if (SEV_ORDER.indexOf(i.severity) < SEV_ORDER.indexOf(open.severity)) { open.severity = i.severity; open.slaDueAt = this.sla(i.severity, at); }
      const quiet = Date.parse(at) - Date.parse(open.history.at(-1)!.at) < this.lowRiskWindowMs;
      if (!mustAlert && quiet) { open.suppressedRepeats++; return { record: open, alert: false, deduped: true }; }
      return { record: open, alert: true, deduped: true };
    }
    const r: ExceptionRecord = {
      id: `exc-${++this.seq}`, tenant: i.tenant, product: i.product, branch: i.branch ?? null, kind: i.kind, severity: i.severity, dedupeKey: i.dedupeKey, summary: i.summary, evidenceRefs: i.evidenceRefs ?? [],
      state: "DETECTED", assigneeId: null, responsibleRole: route.role, occurrences: 1, firstSeen: at, lastSeen: at, slaDueAt: this.sla(i.severity, at), escalationLevel: 0, actionRef: i.actionRef ?? null,
      history: [{ at, actor: "system", from: null, to: "DETECTED" }], suppressedRepeats: 0, reopenCount: 0, groupId: null,
    };
    this.items.set(r.id, r); this.move(r, "CLASSIFIED", "system", `routed to ${route.role}`); return { record: r, alert: true, deduped: false };
  }
  private sla(s: Severity, at: string) { return new Date(Date.parse(at) + SLA_HOURS[s] * 3_600_000).toISOString(); }
  private move(r: ExceptionRecord, to: ExState, actor: string, note?: string) {
    if (!FLOW[r.state].includes(to)) throw new Error(`BAD_TRANSITION ${r.state}->${to}`);
    r.history.push({ at: this.now(), actor, from: r.state, to, note }); r.state = to;
  }
  get(id: string, tenant: string) { const r = this.items.get(id); return r && r.tenant === tenant ? r : undefined; }
  assign(id: string, tenant: string, assigneeId: string, actor: string, qualifiedRoles: string[]) {
    const r = this.get(id, tenant); if (!r) throw new Error("UNKNOWN"); if (!qualifiedRoles.includes(r.responsibleRole)) throw new Error("ASSIGNEE_NOT_QUALIFIED");   // a clinical exception cannot go to an unqualified person
    if (r.state === "CLASSIFIED" || r.state === "ASSIGNED") { r.assigneeId = assigneeId; this.move(r, "ASSIGNED", actor); } else { r.assigneeId = assigneeId; r.history.push({ at: this.now(), actor, from: r.state, to: r.state, note: `reassigned to ${assigneeId}` }); }
    return r;
  }
  step(id: string, tenant: string, to: ExState, actor: string, note?: string) {
    const r = this.get(id, tenant); if (!r) throw new Error("UNKNOWN");
    if (to === "VERIFIED" && r.history.some((h) => h.to === "RESOLVED" && h.actor === actor)) throw new Error("VERIFIER_MUST_DIFFER_FROM_RESOLVER");
    if (to === "CLOSED" && r.state !== "VERIFIED") throw new Error("CLOSE_NEEDS_VERIFICATION");
    if (r.state === "CLOSED" && to === "INVESTIGATING") r.reopenCount++;
    this.move(r, to, actor, note); return r;
  }
  /** Escalate anything past its SLA one level; never silently drops a record. */
  escalateOverdue(): ExceptionRecord[] {
    const now = Date.parse(this.now()), out: ExceptionRecord[] = [];
    for (const r of this.items.values()) if (!["RESOLVED", "VERIFIED", "CLOSED", "CANCELLED"].includes(r.state) && Date.parse(r.slaDueAt) <= now) { r.escalationLevel++; r.slaDueAt = this.sla(r.severity, this.now()); r.history.push({ at: this.now(), actor: "system", from: r.state, to: r.state, note: `escalated to level ${r.escalationLevel}` }); out.push(r); }
    return out;
  }
  /** Related exceptions share a group so one problem is worked once. */
  group(ids: string[], tenant: string, groupId: string) { for (const id of ids) { const r = this.get(id, tenant); if (r) r.groupId = groupId; } }
  visibleTo(v: Viewer): ExceptionRecord[] {
    return [...this.items.values()].filter((r) => r.tenant === v.tenant && (!v.branches || !r.branch || v.branches.includes(r.branch))
      && (v.roles.includes(r.responsibleRole) || v.roles.includes("owner") && !ROUTING[r.kind].clinicalSensitive || ROUTING[r.kind].clinicalSensitive && v.roles.some((x) => CLINICAL_ROLES.has(x))));
  }
  /** Exception-first workspace: urgent first, then SLA, with the recommended next action and what the viewer may do. */
  workspace(v: Viewer) {
    return this.visibleTo(v).filter((r) => r.state !== "CLOSED" && r.state !== "CANCELLED")
      .sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity) || Date.parse(a.slaDueAt) - Date.parse(b.slaDueAt))
      .map((r) => ({ id: r.id, kind: r.kind, severity: r.severity, state: r.state, summary: r.summary, slaDueAt: r.slaDueAt, overdue: Date.parse(r.slaDueAt) < Date.parse(this.now()), occurrences: r.occurrences, nextAction: NEXT[r.state], canAct: v.roles.includes(r.responsibleRole) }));
  }
  /** Bulk resolution only for non-clinical, non-critical records, each one individually authorised, transitioned and audited. */
  bulkResolve(ids: string[], v: Viewer, actor: string): { resolved: string[]; refused: Array<{ id: string; why: string }> } {
    const resolved: string[] = [], refused: Array<{ id: string; why: string }> = [];
    for (const id of ids) {
      const r = this.get(id, v.tenant); if (!r) { refused.push({ id, why: "UNKNOWN" }); continue; }
      if (!v.roles.includes(r.responsibleRole)) { refused.push({ id, why: "NOT_RESPONSIBLE_ROLE" }); continue; }
      if (r.severity === "CRITICAL" || ROUTING[r.kind].clinicalSensitive || r.kind === "SECURITY" || r.kind === "FINANCIAL") { refused.push({ id, why: "NOT_BULK_SAFE" }); continue; }
      try { if (r.state === "CLASSIFIED") this.move(r, "ASSIGNED", actor); if (r.state === "ASSIGNED") this.move(r, "INVESTIGATING", actor); this.move(r, "RESOLVED", actor, "bulk"); resolved.push(id); } catch (e) { refused.push({ id, why: (e as Error).message }); }
    }
    return { resolved, refused };
  }
  list(tenant: string) { return [...this.items.values()].filter((r) => r.tenant === tenant); }
}
const NEXT: Record<ExState, string> = { DETECTED: "classify", CLASSIFIED: "assign to the responsible role", ASSIGNED: "start investigation", INVESTIGATING: "decide the corrective action", ACTION_REQUIRED: "complete the action", RESOLVED: "have a different person verify", VERIFIED: "close", CLOSED: "none", CANCELLED: "none" };
