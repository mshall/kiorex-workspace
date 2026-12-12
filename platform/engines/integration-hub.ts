// V5 Integration Hub (Part 15): the adapter lifecycle, the honest status shown to people, connection health and the message gate. Pure.
// An adapter is "live" only at AUTHORIZED_LIVE; every step needs evidence of its own kind and cannot be skipped. A connection is never healthy because
// a configuration call succeeded: health comes from the last successful communication. Duplicate, out-of-order and invalid messages are handled
// without loss; replay is explicit and authorised. Nothing here talks to a device or a vendor.

export const LIFECYCLE = ["DISCOVERED", "DOCUMENTED", "IMPLEMENTED", "FIXTURE_TESTED", "SANDBOX_QUALIFIED", "PARTNER_VERIFIED", "AUTHORIZED_LIVE"] as const;
export type Lifecycle = (typeof LIFECYCLE)[number];
/** The evidence kind a step must carry. */
export const REQUIRED_EVIDENCE: Record<Exclude<Lifecycle, "DISCOVERED">, string> = {
  DOCUMENTED: "VENDOR_DOCUMENT", IMPLEMENTED: "SOURCE_REFERENCE", FIXTURE_TESTED: "CI_RUN", SANDBOX_QUALIFIED: "SANDBOX_TRANSCRIPT",
  PARTNER_VERIFIED: "PARTNER_CONFIRMATION", AUTHORIZED_LIVE: "FOUNDER_AUTHORISATION",
};
export interface Evidence { kind: string; ref: string }
export interface AdapterRecord { id: string; category: string; vendor: string; protocol: string; version: string; state: Lifecycle; evidence: Partial<Record<Lifecycle, Evidence>> }

import { findViolations } from "./tax-boundary.ts";
export type AdvanceResult = { ok: true; adapter: AdapterRecord } | { ok: false; code: "PROHIBITED_BY_FOUNDER_POLICY" | "SKIPPED_STEP" | "MISSING_EVIDENCE" | "WRONG_EVIDENCE_KIND" | "ALREADY_THERE" };
export function advance(a: AdapterRecord, to: Lifecycle, evidence: Evidence | undefined): AdvanceResult {
  if ([a.id, a.category, a.vendor, a.protocol].some((x) => findViolations(x, "ADAPTER").length)) return { ok: false, code: "PROHIBITED_BY_FOUNDER_POLICY" };
  const from = LIFECYCLE.indexOf(a.state), target = LIFECYCLE.indexOf(to);
  if (target <= from) return { ok: false, code: "ALREADY_THERE" };
  if (target !== from + 1) return { ok: false, code: "SKIPPED_STEP" };
  if (!evidence || !evidence.ref.trim()) return { ok: false, code: "MISSING_EVIDENCE" };
  if (evidence.kind !== REQUIRED_EVIDENCE[to as Exclude<Lifecycle, "DISCOVERED">]) return { ok: false, code: "WRONG_EVIDENCE_KIND" };
  return { ok: true, adapter: { ...a, state: to, evidence: { ...a.evidence, [to]: evidence } } };
}
/** A failed qualification moves an adapter back one step; its older evidence is kept for audit. */
export function regress(a: AdapterRecord, reason: string): AdapterRecord { const i = LIFECYCLE.indexOf(a.state); return i === 0 ? a : { ...a, state: LIFECYCLE[i - 1], evidence: { ...a.evidence, [a.state]: { kind: "REGRESSED", ref: reason } } }; }

/** What a screen or a sales page may say. */
export function publicLabel(a: AdapterRecord): "LIVE" | "PILOT" | "SANDBOX" | "PLANNED" {
  switch (a.state) { case "AUTHORIZED_LIVE": return "LIVE"; case "PARTNER_VERIFIED": return "PILOT"; case "SANDBOX_QUALIFIED": return "SANDBOX"; default: return "PLANNED"; }
}
export function claimAllowed(a: AdapterRecord, claim: "LIVE" | "TESTED_WITH_FIXTURES" | "SANDBOX"): boolean {
  const i = LIFECYCLE.indexOf(a.state);
  return claim === "LIVE" ? a.state === "AUTHORIZED_LIVE" : claim === "SANDBOX" ? i >= LIFECYCLE.indexOf("SANDBOX_QUALIFIED") : i >= LIFECYCLE.indexOf("FIXTURE_TESTED");
}

export type Health = "HEALTHY" | "DEGRADED" | "DOWN" | "UNKNOWN";
export interface HealthInput { now: number; lastSuccessAt: number | null; expectedIntervalMs: number; backlog: number; recentFailures: number; credentialExpiresAt: number | null; backlogLimit: number }
export function connectionHealth(i: HealthInput): { health: Health; reasons: string[] } {
  const reasons: string[] = [];
  if (i.credentialExpiresAt !== null && i.credentialExpiresAt <= i.now) return { health: "DOWN", reasons: ["credential expired"] };
  if (i.lastSuccessAt === null) return { health: "UNKNOWN", reasons: ["no successful communication yet; a saved configuration is not a working connection"] };
  const silence = i.now - i.lastSuccessAt;
  if (silence > i.expectedIntervalMs * 5) return { health: "DOWN", reasons: [`no successful communication for ${Math.round(silence / 1000)} s`] };
  if (silence > i.expectedIntervalMs * 2) reasons.push("communication is late");
  if (i.backlog > i.backlogLimit) reasons.push("message backlog above the limit");
  if (i.recentFailures >= 3) reasons.push("repeated failures");
  if (i.credentialExpiresAt !== null && i.credentialExpiresAt - i.now < 7 * 86_400_000) reasons.push("credential expires within 7 days");
  return { health: reasons.length ? "DEGRADED" : "HEALTHY", reasons };
}

export interface Inbound { id: string; sequence: number; payload: unknown }
export type Disposition = "APPLY" | "DUPLICATE" | "BUFFER_OUT_OF_ORDER" | "QUARANTINE_INVALID";
export class MessageGate {
  private readonly applied = new Set<string>();
  private readonly quarantined = new Map<string, Inbound>();
  private expected: number;
  private readonly validate: (payload: unknown) => boolean;
  constructor(validate: (payload: unknown) => boolean, firstSequence = 1) { this.validate = validate; this.expected = firstSequence; }
  receive(m: Inbound): Disposition {
    if (this.applied.has(m.id)) return "DUPLICATE";
    if (!this.validate(m.payload)) { this.quarantined.set(m.id, m); return "QUARANTINE_INVALID"; }
    if (m.sequence > this.expected) return "BUFFER_OUT_OF_ORDER";
    if (m.sequence < this.expected) return "DUPLICATE";
    this.applied.add(m.id); this.expected += 1; return "APPLY";
  }
  quarantine(): Inbound[] { return [...this.quarantined.values()]; }
  /** Replay of a quarantined message only by an authorised operator, and only if it now validates; the message is removed once replayed. */
  replay(id: string, operator: { authorised: boolean }): { ok: true; message: Inbound } | { ok: false; code: "NOT_AUTHORISED" | "NOT_QUARANTINED" | "STILL_INVALID" } {
    if (!operator.authorised) return { ok: false, code: "NOT_AUTHORISED" };
    const m = this.quarantined.get(id);
    if (!m) return { ok: false, code: "NOT_QUARANTINED" };
    if (!this.validate(m.payload)) return { ok: false, code: "STILL_INVALID" };
    this.quarantined.delete(id);
    return { ok: true, message: m };
  }
}
