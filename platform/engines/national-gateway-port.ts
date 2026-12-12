// WP7 / NG-01 (spec 26): National Healthcare Integration Gateway port, a mock, and the mandatory-acknowledgment transition gate (scenario 30).
// No real endpoint exists or is assumed: every operation is UNAVAILABLE until an official agreement for THAT operation is recorded. No scraping, no impersonation.
export type GatewayOperation = "submit" | "validate" | "acknowledge" | "syncStatus" | "syncCatalogue" | "verifyLicence" | "reportDispensing" | "cancel" | "revoke" | "checkDuplicateDispensing" | "exchangeAuditEvidence";
export const GATEWAY_OPERATIONS: readonly GatewayOperation[] = ["submit", "validate", "acknowledge", "syncStatus", "syncCatalogue", "verifyLicence", "reportDispensing", "cancel", "revoke", "checkDuplicateDispensing", "exchangeAuditEvidence"];
export type GatewayStatus = "OK" | "UNAVAILABLE" | "REJECTED" | "ERROR";
export interface GatewayResult<T = unknown> { status: GatewayStatus; operation: GatewayOperation; code?: string; message?: string; data?: T; /** The national identifier / external reference when the authority issued one (configurable, never invented). */ nationalRef?: string }
export interface GatewayRequest { prescriptionId: string; idempotencyKey: string; payload?: Record<string, unknown> }
export interface NationalGatewayPort { call(op: GatewayOperation, req: GatewayRequest): Promise<GatewayResult> }
/** Agreements by operation. Only an operation with a verified agreement reference may be active. */
export type AgreementRegistry = Partial<Record<GatewayOperation, { agreementRef: string; verified: boolean }>>;
export const activeOperations = (a: AgreementRegistry): GatewayOperation[] => GATEWAY_OPERATIONS.filter((o) => a[o]?.verified && !!a[o]?.agreementRef?.trim());

export type MockBehavior = (op: GatewayOperation, req: GatewayRequest) => Omit<GatewayResult, "operation">;
/** Mock national gateway: every operation UNAVAILABLE (NO_AGREEMENT) unless enabled in the agreement registry AND given a scripted behaviour. Records calls; idempotent per key. */
export class MockNationalGateway implements NationalGatewayPort {
  readonly calls: { op: GatewayOperation; req: GatewayRequest }[] = [];
  private readonly seen = new Map<string, GatewayResult>();
  private readonly agreements: AgreementRegistry; private readonly behaviours: Partial<Record<GatewayOperation, MockBehavior>>; private readonly down: boolean;
  constructor(agreements: AgreementRegistry = {}, behaviours: Partial<Record<GatewayOperation, MockBehavior>> = {}, down = false) { this.agreements = agreements; this.behaviours = behaviours; this.down = down; }
  async call(op: GatewayOperation, req: GatewayRequest): Promise<GatewayResult> {
    this.calls.push({ op, req });
    const a = this.agreements[op];
    if (!a || !a.verified || !a.agreementRef.trim()) return { status: "UNAVAILABLE", operation: op, code: "NO_AGREEMENT", message: `${op} is unavailable: no verified official agreement` };
    if (this.down) return { status: "UNAVAILABLE", operation: op, code: "GATEWAY_DOWN", message: "gateway unreachable" };
    const key = `${op}:${req.idempotencyKey}`; const prior = this.seen.get(key); if (prior) return prior;
    const b = this.behaviours[op]; const res: GatewayResult = b ? { ...b(op, req), operation: op } : { status: "UNAVAILABLE", operation: op, code: "NO_BEHAVIOUR", message: "no mock behaviour scripted" };
    this.seen.set(key, res); return res;
  }
}

// ---- Mandatory acknowledgment gate ------------------------------------------------------------------------------------------------------------------
export type AckStatus = "NONE" | "PENDING" | "ACCEPTED" | "REJECTED";
export interface AckGateInput { ackRequired: boolean; submissionRequired: boolean; offlineFallbackAllowed: boolean; ack: AckStatus; gatewayAvailable: boolean }
export type AckGateOutcome = { transition: "ISSUED"; reason: string; queueSubmission?: boolean } | { transition: "HOLD_PENDING_NATIONAL_ACK" | "BLOCKED"; reason: string };
/**
 * Whether a signed prescription may become ISSUED. If the (approved) policy requires national acknowledgment, ISSUED needs an ACCEPTED ack: an unavailable
 * gateway or a pending ack HOLDS it (never issued, never silently skipped), a rejected one BLOCKS it. Scenario 30. If policy requires submission only, issuance
 * proceeds when offline fallback is allowed and the submission is queued; otherwise it holds.
 */
export function ackGate(i: AckGateInput): AckGateOutcome {
  if (i.ackRequired) {
    if (i.ack === "ACCEPTED") return { transition: "ISSUED", reason: "national acknowledgment accepted" };
    if (i.ack === "REJECTED") return { transition: "BLOCKED", reason: "national acknowledgment rejected" };
    return { transition: "HOLD_PENDING_NATIONAL_ACK", reason: i.gatewayAvailable ? "awaiting national acknowledgment" : "national gateway unavailable: acknowledgment cannot be obtained, prescription is not issued" };
  }
  if (i.submissionRequired && !i.gatewayAvailable) return i.offlineFallbackAllowed ? { transition: "ISSUED", reason: "submission queued under offline fallback", queueSubmission: true } : { transition: "HOLD_PENDING_NATIONAL_ACK", reason: "submission required, gateway unavailable, no offline fallback" };
  return { transition: "ISSUED", reason: "no mandatory national acknowledgment" };
}
/** Fail closed adapter: derive the gate input from an approved policy version's flags and a gateway probe. */
export const ackGateFromPolicy = (p: { nationalAck: { required: boolean }; nationalSubmission: { required: boolean }; offlineFallback: { allowed: boolean } }, ack: AckStatus, gatewayAvailable: boolean): AckGateOutcome =>
  ackGate({ ackRequired: p.nationalAck.required, submissionRequired: p.nationalSubmission.required, offlineFallbackAllowed: p.offlineFallback.allowed, ack, gatewayAvailable });
