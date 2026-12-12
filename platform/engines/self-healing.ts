// V5.1 Part 18 (106-110): self-healing operations. Each failure kind has ONE approved recovery; a recovery is only counted when the authoritative effect is verified
// (a transport-level retry that "succeeded" is not a resolved incident). Part 108 prohibitions are enforced as data: a recovery that names a prohibited step is refused.
export type FailureKind = "NOTIFICATION_FAILED" | "DUPLICATE_WEBHOOK" | "INTEGRATION_TIMEOUT" | "PAYMENT_INTERRUPTED" | "ANALYZER_DISCONNECTED" | "WORKFLOW_STUCK" | "SYNC_FAILED" | "CREDENTIAL_EXPIRED" | "MISSING_DATA" | "API_FAILURE";
export type RecoveryStep =
  | "BOUNDED_RETRY" | "PROVIDER_FALLBACK" | "DEDUPLICATE" | "RECONCILE_AUTHORITATIVE_STATUS" | "SAFE_RECONNECT" | "ESCALATE" | "RESUME_FROM_CHECKPOINT" | "REPLAY_ELIGIBLE_EVENTS"
  | "DISABLE_INTEGRATION_USE" | "CREATE_CORRECTION_TASK" | "CIRCUIT_BREAK" | "USE_FALLBACK";
export const RECOVERY: Record<FailureKind, { steps: RecoveryStep[]; needsIdempotency: boolean; blindRetryAllowed: boolean }> = {
  NOTIFICATION_FAILED: { steps: ["BOUNDED_RETRY", "PROVIDER_FALLBACK", "ESCALATE"], needsIdempotency: true, blindRetryAllowed: true },
  DUPLICATE_WEBHOOK: { steps: ["DEDUPLICATE"], needsIdempotency: false, blindRetryAllowed: false },
  INTEGRATION_TIMEOUT: { steps: ["RECONCILE_AUTHORITATIVE_STATUS", "BOUNDED_RETRY", "ESCALATE"], needsIdempotency: true, blindRetryAllowed: false },
  PAYMENT_INTERRUPTED: { steps: ["RECONCILE_AUTHORITATIVE_STATUS", "ESCALATE"], needsIdempotency: true, blindRetryAllowed: false },
  ANALYZER_DISCONNECTED: { steps: ["SAFE_RECONNECT", "ESCALATE"], needsIdempotency: false, blindRetryAllowed: false },
  WORKFLOW_STUCK: { steps: ["RESUME_FROM_CHECKPOINT", "ESCALATE"], needsIdempotency: true, blindRetryAllowed: false },
  SYNC_FAILED: { steps: ["REPLAY_ELIGIBLE_EVENTS", "RECONCILE_AUTHORITATIVE_STATUS", "ESCALATE"], needsIdempotency: true, blindRetryAllowed: false },
  CREDENTIAL_EXPIRED: { steps: ["DISABLE_INTEGRATION_USE", "ESCALATE"], needsIdempotency: false, blindRetryAllowed: false },
  MISSING_DATA: { steps: ["CREATE_CORRECTION_TASK"], needsIdempotency: false, blindRetryAllowed: false },
  API_FAILURE: { steps: ["CIRCUIT_BREAK", "USE_FALLBACK", "ESCALATE"], needsIdempotency: false, blindRetryAllowed: false },
};
/** Things recovery must never do (Part 108). Matching is on the proposed action text so a custom playbook cannot smuggle one in. */
const PROHIBITED = /(delete[-_ ]?patient|modify[-_ ]?signed|rewrite[-_ ]?financial|remove[-_ ]?(unresolved[-_ ]?)?discrepanc|reset[-_ ]?security|expand[-_ ]?(access|permission)|bypass[-_ ]?(clinical[-_ ]?)?approval|unsafe[-_ ]?device|repeat[-_ ]?payment|blind[-_ ]?retry[-_ ]?payment)/i;
export const isProhibitedRecovery = (text: string) => PROHIBITED.test(text);

export interface Incident { id: string; kind: FailureKind; tenant: string; hasIdempotencyKey: boolean; attempts: number; maxAttempts: number; proposed?: string[] }
export interface Verification { authoritativeStatusConfirmed: boolean; dataConsistent: boolean; expectedEffectPresent: boolean; noDuplicate: boolean; workflowCompleted: boolean; relatedExceptionClosed: boolean }
export type RecoveryPlan = { ok: true; next: RecoveryStep; remaining: RecoveryStep[] } | { ok: false; code: "PROHIBITED_RECOVERY" | "IDEMPOTENCY_REQUIRED" | "ATTEMPTS_EXHAUSTED"; detail: string };
/** Picks the next approved step. Refuses unsafe repetition: a kind that needs idempotency is not retried without a key, and attempts are bounded. */
export function planRecovery(i: Incident, done: RecoveryStep[] = []): RecoveryPlan {
  const bad = i.proposed?.find(isProhibitedRecovery); if (bad) return { ok: false, code: "PROHIBITED_RECOVERY", detail: bad };
  const r = RECOVERY[i.kind], remaining = r.steps.filter((s) => !done.includes(s) || (s === "BOUNDED_RETRY" && i.attempts < i.maxAttempts));
  if (r.needsIdempotency && !i.hasIdempotencyKey && remaining[0] === "BOUNDED_RETRY") return { ok: false, code: "IDEMPOTENCY_REQUIRED", detail: i.kind };
  if (remaining[0] === "BOUNDED_RETRY" && i.attempts >= i.maxAttempts) { const rest = remaining.filter((x) => x !== "BOUNDED_RETRY"); return rest.length ? { ok: true, next: rest[0]!, remaining: rest.slice(1) } : { ok: false, code: "ATTEMPTS_EXHAUSTED", detail: String(i.attempts) }; }
  return remaining.length ? { ok: true, next: remaining[0]!, remaining: remaining.slice(1) } : { ok: false, code: "ATTEMPTS_EXHAUSTED", detail: "no steps left" };
}
/** An incident is RESOLVED only when every authoritative check holds; anything less stays open with the missing checks named. */
export function verifyRecovery(v: Verification, transportSucceeded: boolean): { resolved: boolean; missing: string[] } {
  const missing: string[] = (Object.keys(v) as Array<keyof Verification>).filter((k) => !v[k]);
  if (transportSucceeded && missing.length) missing.push("transport success alone is not resolution");
  return { resolved: missing.length === 0, missing };
}
/** Pausing automation must not abandon a consequential operation whose outcome is unknown. */
export function pauseSafety(inflight: Array<{ id: string; consequential: boolean; outcomeKnown: boolean }>) {
  const hold = inflight.filter((x) => x.consequential && !x.outcomeKnown).map((x) => x.id);
  return { canPauseAll: hold.length === 0, mustReconcileFirst: hold, safeToStopNow: inflight.filter((x) => !hold.includes(x.id)).map((x) => x.id) };
}
