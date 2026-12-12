// E22 Clinical Safety: clinical rules are versioned and need maker-checker approval (a different person, a clinical role) before they can fire.
export type RuleState = "DRAFT" | "APPROVED" | "RETIRED";
export interface Rule { id: string; version: number; kind: "INTERACTION" | "ALLERGY" | "DOSE"; a: string; b?: string; severity: "INFO" | "WARN" | "BLOCK"; state: RuleState; author: string; approver?: string; approvedAt?: number }
export class RuleBook {
  private rules: Rule[] = [];
  draft(r: Omit<Rule, "state" | "version">): Rule { const v = Math.max(0, ...this.rules.filter((x) => x.id === r.id).map((x) => x.version)) + 1; const rule: Rule = { ...r, version: v, state: "DRAFT" }; this.rules.push(rule); return rule; }
  approve(id: string, version: number, approver: string, approverIsClinical: boolean, now: number): Rule {
    const r = this.rules.find((x) => x.id === id && x.version === version); if (!r) throw new Error("unknown rule version");
    if (r.state !== "DRAFT") throw new Error("only a draft can be approved");
    if (!approverIsClinical) throw new Error("approver must hold a clinical role");
    if (approver === r.author) throw new Error("author cannot approve own rule (maker-checker)");
    r.state = "APPROVED"; r.approver = approver; r.approvedAt = now;
    for (const o of this.rules) if (o.id === id && o.version < version && o.state === "APPROVED") o.state = "RETIRED"; // newest approved version wins
    return r;
  }
  active(): Rule[] { return this.rules.filter((r) => r.state === "APPROVED"); }
  check(items: string[]): Array<{ ruleId: string; version: number; severity: Rule["severity"] }> {
    const set = new Set(items.map((x) => x.toLowerCase())); const out: Array<{ ruleId: string; version: number; severity: Rule["severity"] }> = [];
    for (const r of this.active()) { const hit = r.kind === "INTERACTION" ? set.has(r.a.toLowerCase()) && !!r.b && set.has(r.b.toLowerCase()) : set.has(r.a.toLowerCase()); if (hit) out.push({ ruleId: r.id, version: r.version, severity: r.severity }); }
    return out;
  }
}

// ---------------------------------------------------------------------------
// WP3 (e-Prescription / Digital Trust, CS-02..CS-04, PH-08): unified alert model.
// Pure and additive: the RuleBook above is unchanged. Rule data stays SYNTHETIC / UNREVIEWED until Gate C
// (human clinical review). Nothing here claims clinical or legal approval.
// ---------------------------------------------------------------------------

export const ALERT_SEVERITIES = ["INFORMATIONAL", "LOW", "MODERATE", "HIGH", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export const severityRank = (s: AlertSeverity): number => ALERT_SEVERITIES.indexOf(s);

export const ALERT_TYPES = [
  "INTERACTION", "ALLERGY", "DUPLICATE_INGREDIENT", "DUPLICATE_CLASS", "CONTRAINDICATION", "AGE_RESTRICTION", "PEDIATRIC_DOSE",
  "MAX_DOSE", "PREGNANCY_LACTATION", "RENAL", "HEPATIC", "CONTROLLED_RESTRICTION", "RECALL", "DUPLICATE_PRESCRIPTION",
  "RECONCILIATION", "DATA_UNAVAILABLE",
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

/** HARD_STOP blocks issuing. SOFT_ALERT may be overridden by a prescriber with a documented justification. */
export type AlertMode = "HARD_STOP" | "SOFT_ALERT";
/** REGULATORY stops can never be overridden by anyone, including administrators. */
export type AlertOrigin = "CLINICAL" | "REGULATORY";
export type ResolutionStatus = "OPEN" | "ACCEPTED" | "OVERRIDDEN" | "PRESCRIPTION_CHANGED" | "CANCELLED";

export interface KnowledgeSource { sourceId: string; kbVersion: string; reviewStatus: ReviewStatus; synthetic: boolean }

export interface SafetyAlert {
  alertId: string;
  type: AlertType;
  severity: AlertSeverity;
  mode: AlertMode;
  origin: AlertOrigin;
  source: KnowledgeSource;
  /** Minimal trigger info (item ids, rule ids). No free-text PHI. */
  trigger: Record<string, string | number | boolean>;
  message: string;
}

export type ReviewStatus = "UNREVIEWED" | "IN_REVIEW" | "REVIEWED" | "REJECTED";
export interface RuleSetReview { reviewerId: string; reviewerRole: string; reviewedAt: number; evidenceRef: string }
export interface RuleSetMeta { id: string; kbVersion: string; authorId: string; reviewStatus: ReviewStatus; synthetic: boolean; review?: RuleSetReview }

export type RuntimeEnvironment = "DEV" | "TEST" | "PRODUCTION";
/** Production policy: only a human-reviewed, non-synthetic rule set with a review record from someone other than the author. */
export function assertRuleSetAllowed(rs: RuleSetMeta, env: RuntimeEnvironment): void {
  if (env !== "PRODUCTION") return;
  if (rs.reviewStatus !== "REVIEWED") throw new Error(`rule set ${rs.id}@${rs.kbVersion} is ${rs.reviewStatus}: production requires REVIEWED (Gate C)`);
  if (rs.synthetic) throw new Error(`rule set ${rs.id}@${rs.kbVersion} is SYNTHETIC and cannot run in production`);
  if (!rs.review || !rs.review.reviewerId || !rs.review.evidenceRef) throw new Error(`rule set ${rs.id} has no named clinical review record`);
  if (rs.review.reviewerId === rs.authorId) throw new Error(`rule set ${rs.id}: reviewer cannot be the author`);
}

/** Per check family: was the reference data there? UNAVAILABLE and STALE must never read as "no problems". */
export type DataStatus = "AVAILABLE" | "UNAVAILABLE" | "STALE";
export interface CheckResult { type: AlertType; dataStatus: DataStatus; alerts: SafetyAlert[] }
export type SafetyOutcome = "BLOCKED" | "ALERTS" | "UNKNOWN" | "NO_ALERTS_FOUND";
export interface SafetySummary {
  outcome: SafetyOutcome;
  alerts: SafetyAlert[];
  unknownChecks: AlertType[];
  /** Neutral wording. Never says "no interactions" or "safe" unless every check had data, and even then says only that nothing was found. */
  display: string;
  canIssue: boolean;
}

export function summariseChecks(checks: CheckResult[], source: KnowledgeSource): SafetySummary {
  const alerts: SafetyAlert[] = checks.flatMap((c) => c.alerts);
  const unknownChecks = checks.filter((c) => c.dataStatus !== "AVAILABLE").map((c) => c.type);
  for (const t of unknownChecks) {
    alerts.push({
      alertId: `unknown:${t}`, type: "DATA_UNAVAILABLE", severity: "MODERATE", mode: "SOFT_ALERT", origin: "CLINICAL", source,
      trigger: { check: t }, message: `Reference data for the ${t} check is unavailable or stale. This is NOT a clear result; verify manually.`,
    });
  }
  if (checks.length === 0) unknownChecks.push("DATA_UNAVAILABLE"); // nothing was checked at all
  const blocked = alerts.some((a) => a.mode === "HARD_STOP");
  const outcome: SafetyOutcome = blocked ? "BLOCKED" : unknownChecks.length ? "UNKNOWN" : alerts.length ? "ALERTS" : "NO_ALERTS_FOUND";
  const display =
    outcome === "BLOCKED" ? "Blocked by a hard stop." :
    outcome === "UNKNOWN" ? `Safety status UNKNOWN: reference data unavailable for ${unknownChecks.join(", ")}. This is not a clear result.` :
    outcome === "ALERTS" ? `${alerts.length} alert(s) need a response.` :
    "No alerts found by the checks that ran (not a guarantee of safety).";
  return { outcome, alerts, unknownChecks, display, canIssue: !blocked };
}

export interface OverrideActor { id: string; role: string; licensedPrescriber: boolean }
export const MIN_OVERRIDE_JUSTIFICATION = 15;

export interface ClinicalOverrideRecord {
  alertId: string; alertType: AlertType; severity: AlertSeverity; knowledgeSourceId: string; kbVersion: string;
  trigger: Record<string, string | number | boolean>;
  clinicianId: string; clinicianResponse: "OVERRIDE" | "ACCEPT_ALERT" | "CHANGE_PRESCRIPTION" | "CANCEL";
  justification: string; timestamp: number; resolutionStatus: ResolutionStatus;
}

/** Hard stops and regulatory stops are never overridable; only a licensed prescriber may override a soft alert, with a real justification. */
export function canOverride(alert: SafetyAlert, actor: OverrideActor): { ok: boolean; reason?: string } {
  if (alert.origin === "REGULATORY") return { ok: false, reason: "regulatory stop: no override by anyone" };
  if (alert.mode === "HARD_STOP") return { ok: false, reason: "hard stop: not overridable" };
  if (alert.type === "DATA_UNAVAILABLE") return { ok: true }; // acknowledging unknown data is allowed, still recorded
  if (!actor.licensedPrescriber || actor.role !== "PRESCRIBER") return { ok: false, reason: "only a licensed prescriber may override" };
  return { ok: true };
}

export function recordResponse(
  alert: SafetyAlert, actor: OverrideActor, response: ClinicalOverrideRecord["clinicianResponse"], justification: string, now: number,
): ClinicalOverrideRecord {
  if (response === "OVERRIDE") {
    const c = canOverride(alert, actor);
    if (!c.ok) throw new Error(c.reason);
    if (justification.trim().length < MIN_OVERRIDE_JUSTIFICATION) throw new Error(`override needs a justification of at least ${MIN_OVERRIDE_JUSTIFICATION} characters`);
  }
  const resolutionStatus: ResolutionStatus = response === "OVERRIDE" ? "OVERRIDDEN" : response === "ACCEPT_ALERT" ? "ACCEPTED" : response === "CHANGE_PRESCRIPTION" ? "PRESCRIPTION_CHANGED" : "CANCELLED";
  return {
    alertId: alert.alertId, alertType: alert.type, severity: alert.severity, knowledgeSourceId: alert.source.sourceId, kbVersion: alert.source.kbVersion,
    trigger: { ...alert.trigger }, clinicianId: actor.id, clinicianResponse: response, justification: justification.trim(), timestamp: now, resolutionStatus,
  };
}

/** Every soft alert and hard stop must be resolved (hard stops only by changing/cancelling) before issue. */
export function openAlertsBlockingIssue(alerts: SafetyAlert[], records: ClinicalOverrideRecord[]): SafetyAlert[] {
  return alerts.filter((a) => {
    const r = records.filter((x) => x.alertId === a.alertId).at(-1);
    if (a.mode === "HARD_STOP") return true; // hard stops block until the prescription itself changes and is re-evaluated
    if (a.severity === "INFORMATIONAL") return false;
    return !r || r.resolutionStatus === "OPEN";
  });
}

// --- Medication classes (PH-08): deny by default ---------------------------------------------------------------
export const MEDICATION_CLASSES = [
  "ORDINARY", "PRESCRIPTION_ONLY", "RESTRICTED", "CONTROLLED", "NARCOTIC", "PSYCHOTROPIC", "SPECIAL_FORM", "ADDITIONAL_APPROVAL", "UNKNOWN",
] as const;
export type MedicationClass = (typeof MEDICATION_CLASSES)[number];

export interface ClassPolicyDecision { allowed: boolean; mode?: AlertMode; origin?: AlertOrigin; severity?: AlertSeverity; reason: string }
export function parseMedicationClass(v: unknown): MedicationClass {
  return typeof v === "string" && (MEDICATION_CLASSES as readonly string[]).includes(v) ? (v as MedicationClass) : "UNKNOWN";
}
/**
 * Ordinary digital flow is allowed only for ORDINARY and PRESCRIPTION_ONLY. Every other class, and any unknown or
 * unparseable class, is a non-overridable regulatory hard stop unless the caller supplies a formally approved workflow id
 * (that workflow is a WP7 policy item and is never invented here).
 */
export function classPolicy(cls: unknown, approvedWorkflowId?: string): ClassPolicyDecision {
  const c = parseMedicationClass(cls);
  if (c === "ORDINARY" || c === "PRESCRIPTION_ONLY") return { allowed: true, reason: `${c}: ordinary flow` };
  if (c !== "UNKNOWN" && approvedWorkflowId) return { allowed: true, reason: `${c}: formally approved workflow ${approvedWorkflowId}` };
  return {
    allowed: false, mode: "HARD_STOP", origin: "REGULATORY", severity: "CRITICAL",
    reason: c === "UNKNOWN" ? "classification unknown: default deny" : `${c}: excluded from ordinary digital flow without an approved workflow`,
  };
}
