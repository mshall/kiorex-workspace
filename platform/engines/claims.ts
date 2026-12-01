// E34 Insurance and Claims: claim state machine, idempotent submission through an insurer port, and a claim that never loses its trail.
// No insurer is connected: the port is implemented by a mock here and by a real adapter only after a signed integration.
export type ClaimState = "DRAFT" | "SUBMITTED" | "ACCEPTED" | "REJECTED" | "PAID" | "APPEALED" | "CLOSED";
const NEXT: Record<ClaimState, ClaimState[]> = { DRAFT: ["SUBMITTED"], SUBMITTED: ["ACCEPTED", "REJECTED"], ACCEPTED: ["PAID"], REJECTED: ["APPEALED", "CLOSED"], APPEALED: ["ACCEPTED", "REJECTED"], PAID: ["CLOSED"], CLOSED: [] };
export interface Claim { id: string; tenantId: string; patientId: string; policyNo: string; amountMinor: number; state: ClaimState; history: Array<{ from: ClaimState; to: ClaimState; at: number; note?: string }>; idempotencyKey: string }
export interface InsurerPort { submit(c: Claim): { insurerRef: string; accepted: boolean; reason?: string } }
export function transition(c: Claim, to: ClaimState, at: number, note?: string): Claim {
  if (!NEXT[c.state].includes(to)) throw new Error(`illegal claim transition ${c.state} -> ${to}`);
  return { ...c, state: to, history: [...c.history, { from: c.state, to, at, note }] };
}
export class ClaimDesk {
  private byKey = new Map<string, Claim>(); private port: InsurerPort;
  constructor(port: InsurerPort) { this.port = port; }
  create(c: Omit<Claim, "state" | "history">): Claim {
    if (!Number.isInteger(c.amountMinor) || c.amountMinor <= 0) throw new Error("amount must be a positive integer in minor units");
    const k = `${c.tenantId}:${c.idempotencyKey}`; const prev = this.byKey.get(k); if (prev) return prev; // same key, same claim
    const claim: Claim = { ...c, state: "DRAFT", history: [] }; this.byKey.set(k, claim); return claim;
  }
  submit(c: Claim, at: number): Claim {
    if (c.state !== "DRAFT") return c; // a second submit never reaches the insurer twice
    const sent = transition(c, "SUBMITTED", at); const r = this.port.submit(sent);
    const done = transition(sent, r.accepted ? "ACCEPTED" : "REJECTED", at, r.accepted ? r.insurerRef : r.reason); this.byKey.set(`${c.tenantId}:${c.idempotencyKey}`, done); return done;
  }
}
