// E02/E22/E24 Maker-checker: one decision for "somebody proposes, a different qualified person approves". Pure; the product adds its storage and its own state checks.
export type MakerCheckerCode = "NOT_PENDING" | "CHECKER_LACKS_ROLE" | "MAKER_CANNOT_CHECK";
export type MakerCheckerVerdict = { ok: true } | { ok: false; code: MakerCheckerCode };
/** `pendingState` is the state an item must be in to be approved (e.g. "DRAFT" for a rule version, "PENDING" for a price request). */
export function decideMakerChecker(item: { state: string; makerId: string }, checker: { id: string; qualified: boolean }, pendingState: string): MakerCheckerVerdict {
  if (item.state !== pendingState) return { ok: false, code: "NOT_PENDING" };
  if (!checker.qualified) return { ok: false, code: "CHECKER_LACKS_ROLE" };
  if (checker.id === item.makerId) return { ok: false, code: "MAKER_CANNOT_CHECK" };
  return { ok: true };
}
