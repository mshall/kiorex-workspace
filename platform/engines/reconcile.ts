// E32 Reconciliation and Settlement: match bank-statement lines to ledger entries (exact, then tolerance), flag the rest, and release settlement only with maker-checker.
export interface LedgerEntry { id: string; amountMinor: number; reference: string; date: string }
export interface StatementLine { id: string; amountMinor: number; reference: string; date: string }
export interface Match { ledgerId: string; lineId: string; kind: "EXACT" | "REFERENCE" | "AMOUNT_DATE" }
export interface Result { matches: Match[]; unmatchedLedger: string[]; unmatchedLines: string[] }
const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, "");
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
export function reconcile(ledger: LedgerEntry[], lines: StatementLine[], toleranceDays = 2): Result {
  const L = new Set(ledger.map((x) => x.id)); const S = new Set(lines.map((x) => x.id)); const matches: Match[] = [];
  const take = (kind: Match["kind"], ok: (l: LedgerEntry, s: StatementLine) => boolean) => {
    for (const l of ledger) { if (!L.has(l.id)) continue; const hits = lines.filter((s) => S.has(s.id) && ok(l, s)); if (hits.length !== 1) continue; // ambiguous = leave for a human
      if (ledger.filter((o) => L.has(o.id) && ok(o, hits[0])).length !== 1) continue; // ... also when several ledger rows fit the same line
      matches.push({ ledgerId: l.id, lineId: hits[0].id, kind }); L.delete(l.id); S.delete(hits[0].id); }
  };
  take("EXACT", (l, s) => l.amountMinor === s.amountMinor && norm(l.reference) !== "" && norm(l.reference) === norm(s.reference) && l.date === s.date);
  take("REFERENCE", (l, s) => l.amountMinor === s.amountMinor && norm(l.reference) !== "" && norm(l.reference) === norm(s.reference));
  take("AMOUNT_DATE", (l, s) => l.amountMinor === s.amountMinor && dayDiff(l.date, s.date) <= toleranceDays);
  return { matches, unmatchedLedger: [...L], unmatchedLines: [...S] };
}
export interface Settlement { id: string; amountMinor: number; preparedBy: string; approvedBy?: string; state: "PREPARED" | "APPROVED" | "RELEASED" }
export function approve(s: Settlement, approver: string): Settlement { if (approver === s.preparedBy) throw new Error("maker cannot be checker"); if (s.state !== "PREPARED") throw new Error("not awaiting approval"); return { ...s, approvedBy: approver, state: "APPROVED" }; }
export function release(s: Settlement, openExceptions: number): Settlement { if (s.state !== "APPROVED") throw new Error("not approved"); if (openExceptions > 0) throw new Error("unresolved reconciliation exceptions block release"); return { ...s, state: "RELEASED" }; }
