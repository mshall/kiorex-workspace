// E07 Configuration: one precedence rule for every product. Most specific wins: user > branch > org > country > global.
// Locked values (set at a broader level with lock=true) cannot be overridden below, so a regulatory setting stays regulatory.
export type Level = "global" | "country" | "org" | "branch" | "user";
export const ORDER: Level[] = ["global", "country", "org", "branch", "user"];
export interface Entry { key: string; level: Level; scope: string; value: unknown; lock?: boolean }
export interface Context { country?: string; orgId?: string; branchId?: string; userId?: string }
export interface Resolved { value: unknown; level: Level | "default"; scope: string; locked: boolean }
const scopeOf = (l: Level, c: Context): string | undefined => l === "global" ? "*" : l === "country" ? c.country : l === "org" ? c.orgId : l === "branch" ? c.branchId : c.userId;
export function resolve(entries: Entry[], key: string, ctx: Context, fallback?: unknown): Resolved {
  let out: Resolved = { value: fallback, level: "default", scope: "-", locked: false };
  for (const level of ORDER) {
    const scope = scopeOf(level, ctx); if (scope === undefined) continue;
    const e = entries.find((x) => x.key === key && x.level === level && x.scope === scope); if (!e) continue;
    if (out.locked) continue; // a broader lock stops every narrower override
    out = { value: e.value, level, scope, locked: e.lock === true };
  }
  return out;
}
/** Writing below a lock is rejected up front so an admin sees the error, not a silent no-op. */
export function canSet(entries: Entry[], key: string, level: Level, ctx: Context): boolean {
  for (const l of ORDER) { if (ORDER.indexOf(l) >= ORDER.indexOf(level)) break; const s = scopeOf(l, ctx); if (s !== undefined && entries.some((x) => x.key === key && x.level === l && x.scope === s && x.lock)) return false; }
  return true;
}
