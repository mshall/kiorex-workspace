// Minimal jest-compatible describe/it/expect over node:test, so the provider-layer specs moved from kiorex-platform run unchanged in this suite (no dependency).
import { describe as nd, it as nit } from "node:test";
import assert from "node:assert/strict";
export const describe = (name: string, fn: () => void) => nd(name, fn);
export const it = (name: string, fn: () => unknown) => nit(name, async () => { await fn(); });
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
/** jest toEqual: recursive, undefined properties are ignored. */
function looseEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Buffer.isBuffer(a) && Buffer.isBuffer(b)) return a.equals(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => looseEqual(x, b[i]));
  if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => looseEqual(a[k], b[k]));
  }
  return false;
}
function subset(actual: unknown, want: unknown): boolean {
  if (isObj(want) && !Array.isArray(want)) return isObj(actual) && Object.keys(want).every((k) => subset((actual as Record<string, unknown>)[k], want[k]));
  if (Array.isArray(want)) return Array.isArray(actual) && actual.length === want.length && want.every((w, i) => subset(actual[i], w));
  return looseEqual(actual, want);
}
const show = (x: unknown) => { try { return JSON.stringify(x, (_k, v) => (typeof v === "bigint" ? String(v) : v)); } catch { return String(x); } };
function matchers(actual: unknown, neg: boolean) {
  const ok = (pass: boolean, msg: string) => { if (neg ? pass : !pass) assert.fail(`${neg ? "NOT " : ""}${msg}`); };
  return {
    toBe: (e: unknown) => ok(Object.is(actual, e), `expected ${show(actual)} toBe ${show(e)}`),
    toEqual: (e: unknown) => ok(looseEqual(actual, e), `expected ${show(actual)} toEqual ${show(e)}`),
    toMatchObject: (e: unknown) => ok(subset(actual, e), `expected ${show(actual)} toMatchObject ${show(e)}`),
    toHaveLength: (n: number) => ok((actual as { length: number }).length === n, `expected length ${n}, got ${(actual as { length: number })?.length}`),
    toContain: (e: unknown) => ok(typeof actual === "string" ? actual.includes(e as string) : (actual as unknown[]).includes(e), `expected ${show(actual)} toContain ${show(e)}`),
    toMatch: (re: RegExp | string) => ok(typeof re === "string" ? String(actual).includes(re) : re.test(String(actual)), `expected ${show(actual)} toMatch ${String(re)}`),
    toBeUndefined: () => ok(actual === undefined, `expected ${show(actual)} toBeUndefined`),
    toBeTruthy: () => ok(!!actual, `expected ${show(actual)} toBeTruthy`),
    toThrow: (e?: RegExp | string) => { let thrown: unknown = undefined, did = false; try { (actual as () => unknown)(); } catch (x) { did = true; thrown = x; } const m = !e ? true : typeof e === "string" ? String((thrown as Error)?.message).includes(e) : e.test(String((thrown as Error)?.message)); ok(did && m, `expected function toThrow ${e ?? ""}`); },
  };
}
export function expect(actual: unknown) {
  const base = { ...matchers(actual, false), not: matchers(actual, true) };
  return Object.assign(base, {
    rejects: new Proxy({}, { get: (_t, name: string) => async (...a: unknown[]) => { let err: unknown, did = false; try { await actual; } catch (e) { did = true; err = e; } if (!did) assert.fail("expected promise to reject"); (matchers(err, false) as Record<string, (...x: unknown[]) => unknown>)[name]!(...a); } }),
    resolves: new Proxy({}, { get: (_t, name: string) => async (...a: unknown[]) => { (matchers(await actual, false) as Record<string, (...x: unknown[]) => unknown>)[name]!(...a); } }),
  });
}
