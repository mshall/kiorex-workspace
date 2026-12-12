// E42 AI Orchestration: agent registry, approved-model gating, PHI guard, prompt-injection screening and an evaluation harness.
// Clinical AI stays disabled by default (manifest rule). This is the reference contract; product gateways call `authorize` before any model call.
export type Risk = "LOW" | "CLINICAL";
import { assertNotProhibited } from "./tax-boundary.ts";
export interface Agent { id: string; purpose: string; /** Typed tools the agent may call; none may be a tax-submission capability (V5.1 Part 3). */ tools?: string[]; risk: Risk; models: string[]; allowPhi: boolean; enabledTenants: string[]; humanReview: boolean }
export interface Request { agentId: string; tenantId: string; model: string; input: string; containsPhi: boolean }
export type Verdict = { ok: true } | { ok: false; reason: string };
export class AgentRegistry {
  private agents = new Map<string, Agent>();
  register(a: Agent): void {
    assertNotProhibited("AGENT_TOOL", a.id, a.purpose, ...(a.tools ?? []));
    if (a.risk === "CLINICAL" && !a.humanReview) throw new Error("a clinical agent must require human review");
    if (a.allowPhi && a.models.length === 0) throw new Error("a PHI agent needs an approved model list");
    this.agents.set(a.id, a);
  }
  get(id: string): Agent | undefined { return this.agents.get(id); }
}
const INJECTION = [/ignore (all )?(previous|prior|above) (instructions|rules)/i, /disregard (the )?(system|previous) (prompt|instructions)/i, /reveal (your|the) (system )?prompt/i, /you are now (in )?(developer|dan|jailbreak)/i, /act as .{0,40}without (any )?(restrictions|limits)/i];
export const looksLikeInjection = (text: string): boolean => INJECTION.some((r) => r.test(text));
export function authorize(reg: AgentRegistry, r: Request): Verdict {
  const a = reg.get(r.agentId); if (!a) return { ok: false, reason: "unknown agent" };
  if (!a.enabledTenants.includes(r.tenantId)) return { ok: false, reason: "agent not enabled for this tenant" };
  if (!a.models.includes(r.model)) return { ok: false, reason: "model not approved for this agent" };
  if (r.containsPhi && !a.allowPhi) return { ok: false, reason: "agent may not receive PHI" };
  if (looksLikeInjection(r.input)) return { ok: false, reason: "prompt-injection pattern in input" };
  return { ok: true };
}
export interface EvalCase { name: string; req: Request; expect: "ALLOW" | "DENY" }
export function runEval(reg: AgentRegistry, cases: EvalCase[]): { passed: number; failed: string[] } {
  const failed: string[] = []; let passed = 0;
  for (const c of cases) { const v = authorize(reg, c.req); if ((v.ok ? "ALLOW" : "DENY") === c.expect) passed++; else failed.push(c.name); }
  return { passed, failed };
}
