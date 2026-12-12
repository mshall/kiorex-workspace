// V5.1 Part 20 continuous quality monitoring: versioned rules over evidence the product supplies. Missing evidence is NEVER compliance.
// A passing check is not proof of legal or accreditation compliance and says so. Findings feed CAPA (quality-capa); nothing here files or declares anything.

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export interface QualityRule { id: string; version: number; product: string; title: string; severity: Severity; requiresEvidence: string; maxAgeDays?: number; ownerRole: string }
export interface Evidence { ruleId: string; ref: string; on: string; passed: boolean }
export type CheckResult = "PASS" | "FAIL" | "MISSING_EVIDENCE" | "STALE_EVIDENCE";
export interface Finding { ruleId: string; ruleVersion: number; result: CheckResult; severity: Severity; ownerRole: string; evidenceRef?: string; dueOn: string; note: string; proofOfCompliance: false }

const addDays = (d: string, n: number): string => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const ageDays = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const DUE: Record<Severity, number> = { CRITICAL: 1, HIGH: 7, MEDIUM: 30, LOW: 90 };

export function check(rule: QualityRule, evidence: readonly Evidence[], today: string): Finding {
  const e = evidence.filter((x) => x.ruleId === rule.id).sort((a, b) => b.on.localeCompare(a.on))[0];
  const base = { ruleId: rule.id, ruleVersion: rule.version, severity: rule.severity, ownerRole: rule.ownerRole, dueOn: addDays(today, DUE[rule.severity]), proofOfCompliance: false as const };
  if (!e) return { ...base, result: "MISSING_EVIDENCE", note: `no ${rule.requiresEvidence} on file` };
  if (rule.maxAgeDays !== undefined && ageDays(e.on, today) > rule.maxAgeDays) return { ...base, result: "STALE_EVIDENCE", evidenceRef: e.ref, note: `${rule.requiresEvidence} older than ${rule.maxAgeDays} days` };
  return { ...base, result: e.passed ? "PASS" : "FAIL", evidenceRef: e.ref, note: e.passed ? "check passed; not proof of compliance" : "check failed" };
}
export const runChecks = (rules: readonly QualityRule[], evidence: readonly Evidence[], today: string): Finding[] => rules.map((r) => check(r, evidence, today));
/** Anything not PASS opens a CAPA candidate. Critical findings are never suppressed or merged away to improve a metric. */
export function capaCandidates(findings: readonly Finding[]): Finding[] {
  const open = findings.filter((f) => f.result !== "PASS"); const seen = new Set<string>(); const out: Finding[] = [];
  for (const f of open) { const k = `${f.ruleId}`; if (f.severity !== "CRITICAL" && seen.has(k)) continue; seen.add(k); out.push(f); }
  return out.sort((a, b) => ["CRITICAL", "HIGH", "MEDIUM", "LOW"].indexOf(a.severity) - ["CRITICAL", "HIGH", "MEDIUM", "LOW"].indexOf(b.severity) || a.ruleId.localeCompare(b.ruleId));
}
export const summary = (f: readonly Finding[]): { pass: number; open: number; critical: number } => ({ pass: f.filter((x) => x.result === "PASS").length, open: f.filter((x) => x.result !== "PASS").length, critical: f.filter((x) => x.result !== "PASS" && x.severity === "CRITICAL").length });
