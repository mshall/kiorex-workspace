// Phase 0 wave 7: deterministic mock providers behind narrow ports. No network, no credentials, no real money, no real messages.
// Purpose: prove a provider can be swapped without touching domain code, and give tests a safe stand-in.

export interface PaymentPort { charge(i: { orgId: string; idempotencyKey: string; amountMinor: number; currency: string }): { id: string; status: "SUCCEEDED" | "DECLINED" | "FAILED"; replayed: boolean } }
export interface NotificationPort { send(i: { to: string; channel: "SMS" | "WHATSAPP" | "EMAIL"; body: string }): { id: string; status: "SENT" | "SUPPRESSED" } }
export interface ModelPort { complete(i: { prompt: string; containsPhi: boolean }): { text: string; model: string } }

/** Magic amounts mimic provider test cards: ending 0002 declines, 0003 fails. Replays by (orgId, idempotencyKey) never double-charge. */
export class MockPayment implements PaymentPort {
  private seen = new Map<string, { id: string; status: "SUCCEEDED" | "DECLINED" | "FAILED" }>();
  private n = 0;
  charges = 0;
  charge(i: { orgId: string; idempotencyKey: string; amountMinor: number; currency: string }) {
    const k = `${i.orgId}:${i.idempotencyKey}`;
    const prior = this.seen.get(k);
    if (prior) return { ...prior, replayed: true };
    if (!Number.isInteger(i.amountMinor) || i.amountMinor <= 0) throw new Error("amount must be a positive integer in minor units");
    const status = i.amountMinor % 10000 === 2 ? "DECLINED" : i.amountMinor % 10000 === 3 ? "FAILED" : "SUCCEEDED";
    const rec = { id: `mockpay_${++this.n}`, status } as const;
    if (status === "SUCCEEDED") this.charges++;
    this.seen.set(k, rec);
    return { ...rec, replayed: false };
  }
}

/** Opt-out list is honoured before anything is "sent". Outbox is inspectable by tests. */
export class MockNotifier implements NotificationPort {
  outbox: { id: string; to: string; channel: string; body: string }[] = [];
  private optedOut: Set<string>;
  constructor(optedOut: Set<string> = new Set()) { this.optedOut = optedOut; }
  send(i: { to: string; channel: "SMS" | "WHATSAPP" | "EMAIL"; body: string }) {
    if (this.optedOut.has(i.to)) return { id: "", status: "SUPPRESSED" as const };
    const id = `mocknote_${this.outbox.length + 1}`;
    this.outbox.push({ id, ...i });
    return { id, status: "SENT" as const };
  }
}

/** Fail-closed on PHI: a prompt flagged as containing PHI is refused unless the caller is wired to an approved in-region model. */
export class MockModel implements ModelPort {
  private phiApproved: boolean;
  constructor(phiApproved = false) { this.phiApproved = phiApproved; }
  complete(i: { prompt: string; containsPhi: boolean }) {
    if (i.containsPhi && !this.phiApproved) throw new Error("PHI_NOT_ALLOWED_FOR_THIS_MODEL");
    return { text: `mock:${i.prompt.length}`, model: "mock-model-1" };
  }
}
