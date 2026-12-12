// V5.1 Part 16 workforce automation: pure planning. Clinical eligibility is a HARD constraint, never traded for cost. It proposes; people approve.
// Payroll preparation yields a draft only: it never pays, files payroll tax or decides a disciplinary outcome. Uses credential-expiry for validity.
import { effectiveStatus, type Credential } from "./credential-expiry.ts";

export interface StaffMember { id: string; orgRef: string; qualifications: readonly string[]; credentials: readonly Credential[]; maxWeeklyMinutes: number; availability: ReadonlyArray<{ day: string; fromMin: number; toMin: number }>; leaveDays?: readonly string[]; assignedMinutesThisWeek?: number; region?: string }
export interface Task { id: string; orgRef: string; day: string; startMin: number; endMin: number; requiredQualification: string; requiredCredentialKinds: readonly string[]; region?: string; continuityStaffId?: string }
export interface Candidate { staffId: string; score: number; why: string[] }
export interface AssignmentResult { status: "ASSIGNABLE" | "NO_SAFE_CANDIDATE"; candidates: Candidate[]; excluded: Array<{ staffId: string; reason: string }>; autoAssign: false }

/** Eligibility checks; each failure excludes the person. Cost and workload only rank people who are already eligible. */
export function eligible(t: Task, s: StaffMember): string | null {
  if (s.orgRef !== t.orgRef) return "not a member of this organisation";
  if (!s.qualifications.includes(t.requiredQualification)) return "lacks the required qualification";
  for (const kind of t.requiredCredentialKinds) {
    const c = s.credentials.find((x) => x.kind === kind && effectiveStatus(x, t.day) === "VERIFIED");
    if (!c) return `no currently valid ${kind}`;
  }
  if (s.leaveDays?.includes(t.day)) return "on leave";
  if (!s.availability.some((a) => a.day === t.day && a.fromMin <= t.startMin && a.toMin >= t.endMin)) return "not available at that time";
  if ((s.assignedMinutesThisWeek ?? 0) + (t.endMin - t.startMin) > s.maxWeeklyMinutes) return "would exceed weekly hours";
  return null;
}
export function candidates(t: Task, staff: readonly StaffMember[]): AssignmentResult {
  const excluded: AssignmentResult["excluded"] = []; const c: Candidate[] = [];
  for (const s of staff) {
    const why = eligible(t, s); if (why) { excluded.push({ staffId: s.id, reason: why }); continue; }
    const load = (s.assignedMinutesThisWeek ?? 0) / s.maxWeeklyMinutes; const notes: string[] = [];
    let score = 1_000 - Math.round(load * 500); if (t.continuityStaffId === s.id) { score += 300; notes.push("continuity of care"); }
    if (t.region && s.region === t.region) { score += 100; notes.push("same region"); }
    c.push({ staffId: s.id, score, why: notes });
  }
  c.sort((a, b) => b.score - a.score || a.staffId.localeCompare(b.staffId));
  return { status: c.length ? "ASSIGNABLE" : "NO_SAFE_CANDIDATE", candidates: c, excluded, autoAssign: false };
}
/** Replacement for a task that lost its person. No safe replacement means escalate, never fill with an unqualified person. */
export function replacement(t: Task, absentId: string, staff: readonly StaffMember[]): AssignmentResult & { escalate: boolean } {
  const r = candidates(t, staff.filter((s) => s.id !== absentId)); return { ...r, escalate: r.status === "NO_SAFE_CANDIDATE" };
}

export interface ShiftNeed { day: string; fromMin: number; toMin: number; qualification: string; minCoverage: number }
export interface CoverageGap { need: ShiftNeed; have: number; missing: number }
/** Reports infeasible demand honestly; it does not invent coverage. */
export function coverageGaps(needs: readonly ShiftNeed[], staff: readonly StaffMember[], orgRef: string): CoverageGap[] {
  const gaps: CoverageGap[] = [];
  for (const n of needs) {
    const have = staff.filter((s) => s.orgRef === orgRef && s.qualifications.includes(n.qualification) && !s.leaveDays?.includes(n.day) && s.availability.some((a) => a.day === n.day && a.fromMin <= n.fromMin && a.toMin >= n.toMin)).length;
    if (have < n.minCoverage) gaps.push({ need: n, have, missing: n.minCoverage - have });
  }
  return gaps;
}
/** Staff needed from scheduled work; demand is an estimate and is labelled as such. */
export const staffNeeded = (scheduledMinutes: number, perStaffMinutes: number): { needed: number; basis: "ESTIMATE" } => ({ needed: perStaffMinutes > 0 ? Math.ceil(scheduledMinutes / perStaffMinutes) : 0, basis: "ESTIMATE" });

export interface Attendance { staffId: string; approvedMinutes: number; workedMinutes: number; completedVisits?: number }
export interface PayRule { hourlyMinor: number; overtimeAfterMinutes: number; overtimeBps: number; allowancesMinor?: number }
export interface PayDraftLine { staffId: string; regularMinutes: number; overtimeMinutes: number; grossMinor: number; flags: string[] }
export interface PayDraft { status: "DRAFT"; executesPayment: false; filesPayrollTax: false; lines: PayDraftLine[]; totalGrossMinor: number }
/** Draft only. Worked time beyond the approved shift is flagged for review, not silently paid or dropped. */
export function payrollDraft(rows: readonly Attendance[], rule: PayRule): PayDraft {
  const lines = rows.map((a) => {
    const flags: string[] = []; const paid = Math.min(a.workedMinutes, a.approvedMinutes);
    if (a.workedMinutes > a.approvedMinutes) flags.push(`worked ${a.workedMinutes - a.approvedMinutes} min beyond approved shift: review`);
    if (a.workedMinutes === 0 && a.approvedMinutes > 0) flags.push("approved shift with no recorded attendance");
    const ot = Math.max(0, paid - rule.overtimeAfterMinutes), reg = paid - ot;
    const gross = Math.round((reg * rule.hourlyMinor) / 60) + Math.round((ot * rule.hourlyMinor * rule.overtimeBps) / 60 / 10_000) + (rule.allowancesMinor ?? 0);
    return { staffId: a.staffId, regularMinutes: reg, overtimeMinutes: ot, grossMinor: gross, flags };
  });
  return { status: "DRAFT", executesPayment: false, filesPayrollTax: false, lines, totalGrossMinor: lines.reduce((s, l) => s + l.grossMinor, 0) };
}
