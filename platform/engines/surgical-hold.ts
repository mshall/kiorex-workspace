// Facility / travel reservation hold expiry — pure rules.
// Do not claim real-time availability when holds are manual or stale.

export class SurgicalHoldError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalHoldError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalHoldError(code, message);
};

export type HoldStatus = "HOLD" | "CONFIRMED" | "EXPIRED" | "CANCELLED" | "REQUESTED";

export interface HoldRecord {
  holdId: string;
  status: HoldStatus;
  /** ISO timestamp when the hold expires; required for HOLD. */
  expiresAt?: string;
  resourceKey: string; // e.g. facilitySlot:… or hotel:…
}

/** Expire a hold when now >= expiresAt. Idempotent for already EXPIRED. */
export function expireHoldIfDue(h: HoldRecord, nowIso: string): HoldRecord {
  if (h.status === "EXPIRED" || h.status === "CANCELLED" || h.status === "CONFIRMED") return h;
  if (h.status !== "HOLD") return h;
  if (h.expiresAt === undefined || h.expiresAt === "") fail("HOLD_EXPIRES_REQUIRED", "HOLD requires expiresAt");
  if (nowIso < h.expiresAt!) return h;
  return { ...h, status: "EXPIRED" };
}

/**
 * Concurrent hold attempts on the same resource: only one active HOLD may exist.
 * Returns which holder wins (first non-expired) and losers to expire/reject.
 */
export function resolveConcurrentHolds(holds: HoldRecord[], resourceKey: string, nowIso: string): {
  winner: HoldRecord | null;
  losers: HoldRecord[];
} {
  const active = holds
    .filter((h) => h.resourceKey === resourceKey)
    .map((h) => expireHoldIfDue(h, nowIso))
    .filter((h) => h.status === "HOLD");
  if (active.length === 0) return { winner: null, losers: [] };
  const sorted = [...active].sort((a, b) => (a.expiresAt ?? "").localeCompare(b.expiresAt ?? ""));
  const winner = sorted[0]!;
  return { winner, losers: sorted.slice(1) };
}

export function assertConfirmHold(h: HoldRecord, nowIso: string): HoldRecord {
  const cur = expireHoldIfDue(h, nowIso);
  if (cur.status === "EXPIRED") fail("HOLD_EXPIRED", "cannot confirm an expired hold");
  if (cur.status === "CANCELLED") fail("HOLD_CANCELLED", "cannot confirm a cancelled hold");
  if (cur.status !== "HOLD" && cur.status !== "REQUESTED") fail("HOLD_NOT_CONFIRMABLE", cur.status);
  return { ...cur, status: "CONFIRMED" };
}
