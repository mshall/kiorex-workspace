// V5 Customer Success (Part 13, 148-149): a transparent customer health score. Pure. Inputs are counts and rates about product use, never clinical
// content. The score explains every component; a component that is not measured is left out and disclosed (never scored as zero); with too little
// measured weight the score is INSUFFICIENT_DATA. Login frequency alone never produces usage credit. A churn-risk label never restricts service.

export interface HealthInputs {
  /** Workflow completions in the period divided by the completions the organisation's plan implies, in basis points (capped at 10000). Null when not measured. */
  workflowCompletionBps: number | null;
  activeUsersBps: number | null;
  /** Share of enabled features used at least once, in basis points. */
  featureAdoptionBps: number | null;
  /** Open technical issues older than the agreed time, count. */
  unresolvedIssues: number | null;
  supportTicketsPer100Users: number | null;
  /** Authorised feedback score 0..10000 (for example CSAT mapped to basis points). */
  feedbackBps: number | null;
  subscription: "ACTIVE" | "TRIAL" | "PAST_DUE" | "CANCELLED" | null;
  /** Verified value delivered divided by subscription cost, in basis points of a multiple; null when no verified value report exists. */
  verifiedValueMultipleBps: number | null;
  /** Logins alone. Accepted so a caller can pass it, but it never earns credit. */
  loginsPerUser?: number | null;
}
export interface Component { id: string; weightBps: number; scoreBps: number | null; note: string }
export interface HealthScore { status: "OK" | "INSUFFICIENT_DATA"; scoreBps: number | null; band: "HEALTHY" | "WATCH" | "AT_RISK" | null; components: Component[]; missing: string[]; coverageBps: number; restrictsService: false }

const W = { usage: 2500, adoption: 1500, issues: 1500, support: 1000, feedback: 1500, subscription: 1000, value: 1000 };
const clamp = (v: number) => Math.max(0, Math.min(10_000, Math.round(v)));

export function customerHealth(i: HealthInputs): HealthScore {
  const usageBps = i.workflowCompletionBps === null && i.activeUsersBps === null ? null : clamp(((i.workflowCompletionBps ?? 0) * 7 + (i.activeUsersBps ?? 0) * 3) / 10 * (i.workflowCompletionBps === null ? 0.5 : 1));
  const cs: Component[] = [
    { id: "usage", weightBps: W.usage, scoreBps: usageBps, note: "workflow completion (70%) and active users (30%); logins alone earn nothing" },
    { id: "adoption", weightBps: W.adoption, scoreBps: i.featureAdoptionBps === null ? null : clamp(i.featureAdoptionBps), note: "share of enabled features used" },
    { id: "issues", weightBps: W.issues, scoreBps: i.unresolvedIssues === null ? null : clamp(10_000 - i.unresolvedIssues * 2_000), note: "each overdue technical issue costs 20 points" },
    { id: "support", weightBps: W.support, scoreBps: i.supportTicketsPer100Users === null ? null : clamp(10_000 - i.supportTicketsPer100Users * 500), note: "support burden per 100 users" },
    { id: "feedback", weightBps: W.feedback, scoreBps: i.feedbackBps === null ? null : clamp(i.feedbackBps), note: "authorised customer feedback" },
    { id: "subscription", weightBps: W.subscription, scoreBps: i.subscription === null ? null : { ACTIVE: 10_000, TRIAL: 6_000, PAST_DUE: 2_000, CANCELLED: 0 }[i.subscription], note: "subscription status" },
    { id: "value", weightBps: W.value, scoreBps: i.verifiedValueMultipleBps === null ? null : clamp(Math.min(i.verifiedValueMultipleBps, 30_000) / 3), note: "verified value delivered against the subscription (a 3x multiple scores 100)" },
  ];
  const measured = cs.filter((c) => c.scoreBps !== null);
  const coverageBps = measured.reduce((s, c) => s + c.weightBps, 0);
  const missing = cs.filter((c) => c.scoreBps === null).map((c) => c.id);
  if (coverageBps < 6_000) return { status: "INSUFFICIENT_DATA", scoreBps: null, band: null, components: cs, missing, coverageBps, restrictsService: false };
  const scoreBps = Math.round(measured.reduce((s, c) => s + (c.scoreBps as number) * c.weightBps, 0) / coverageBps);
  return { status: "OK", scoreBps, band: scoreBps >= 7_000 ? "HEALTHY" : scoreBps >= 4_500 ? "WATCH" : "AT_RISK", components: cs, missing, coverageBps, restrictsService: false };
}
