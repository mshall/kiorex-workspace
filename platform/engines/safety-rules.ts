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
