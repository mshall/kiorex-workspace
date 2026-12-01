// E03 test kit: cross-tenant isolation sweep. Framework-neutral: a product supplies fixtures (two seeded tenants, an id inventory of tenant A, a `call` per actor)
// and the OpenAPI document; the kit expands every route, calls it as tenant B and reports any response that carries a row id or marker of A.
// Uses only the std lib. Nothing here imports a web framework, an ORM or a test runner.
import assert from "node:assert/strict";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";
export interface SweepRoute { method: HttpMethod; path: string; params: string[] }
export interface CallResult { status: number; body: unknown }
/** A bound caller: the product binds the actor's credentials (a token, an HMAC key) and its HTTP client. `body` is sent for non-GET methods. */
export type Caller = (method: HttpMethod, url: string, opts?: { headers?: Record<string, string>; body?: unknown }) => Promise<CallResult>;

const METHODS = ["get", "post", "put", "patch", "delete"];
export function routesFromOpenApi(doc: { paths: Record<string, Record<string, { parameters?: Array<{ name: string; in: string }> }>> }): SweepRoute[] {
  const out: SweepRoute[] = [];
  for (const [path, methods] of Object.entries(doc.paths)) for (const [method, op] of Object.entries(methods)) {
    if (!METHODS.includes(method)) continue;
    out.push({ method: method as HttpMethod, path, params: (op.parameters ?? []).filter((p) => p.in === "path").map((p) => p.name) });
  }
  return out;
}

/** What tenant A owns: ids per table (for the by-id probes), every id flat, and A's branch ids (used for params named like "branch..."). */
export interface IdInventory { idsByTable: Map<string, string[]>; allIds: string[]; branchIds: string[] }
export function buildInventory(idsByTable: Map<string, string[]>, extra: string[], branchIds: string[]): IdInventory {
  return { idsByTable, allIds: [...new Set([...idsByTable.values()].flat().concat(extra))].filter((x) => x.length >= 8), branchIds };
}
/** Candidate ids of A for one path param, chosen by the resource segment before it ("/suppliers/{id}" -> tables whose name contains "supplier"). */
export function candidates(inv: IdInventory, path: string, param: string): string[] {
  if (/branch/i.test(param)) return inv.branchIds;
  const before = path.slice(0, path.indexOf(`{${param}}`)).split("/").filter(Boolean).pop() ?? "";
  const stem = before.replace(/[^a-z]/gi, "").toLowerCase().replace(/(ies)$/, "y").replace(/s$/, "");
  const hit = stem.length >= 3 ? [...inv.idsByTable.entries()].filter(([name]) => name.toLowerCase().includes(stem)).flatMap(([, v]) => v) : [];
  return [...new Set(hit.length ? hit : inv.allIds)].slice(0, 12);
}
/** Concrete URLs for one route: path params replaced by A's candidate ids. */
export function expandRoute(inv: IdInventory, r: SweepRoute): string[] {
  if (!r.params.length) return [r.path];
  const lists = r.params.map((p) => candidates(inv, r.path, p));
  const n = Math.max(...lists.map((l) => l.length));
  return Array.from({ length: n }, (_, i) => r.params.reduce((p, name, k) => p.replace(`{${name}}`, lists[k]![i % lists[k]!.length] ?? "x"), r.path));
}

/** Finds A's markers and ids in a response body; an id that is part of the URL itself is not a leak (the caller asked for it). */
export function makeLeakDetector(markers: string[], inv: IdInventory): (body: unknown, url: string) => string[] {
  return (body, url) => {
    const text = JSON.stringify(body ?? "");
    const hits = markers.filter((m) => text.includes(m));
    for (const id of inv.allIds) if (text.includes(id) && !url.includes(id)) hits.push(id);
    return hits;
  };
}

export const EXPORT_OR_PRINT = /export|print|receipt|csv|pdf|z-report|statement|label/i;
export function sweepClasses(routes: SweepRoute[]) {
  return {
    routes: routes.length, read: routes.filter((r) => r.method === "get").length, write: routes.filter((r) => r.method !== "get").length,
    list: routes.filter((r) => r.method === "get" && !r.params.length).length, byId: routes.filter((r) => r.params.length).length,
    exportOrPrint: routes.filter((r) => EXPORT_OR_PRINT.test(r.path)).length,
  };
}
export interface SweepConfig { routes: SweepRoute[]; skip: RegExp; inventory: IdInventory; leaks: (body: unknown, url: string) => string[] }
const swept = (c: SweepConfig) => c.routes.filter((r) => !c.skip.test(r.path));

/** Coverage guard: the sweep must reach a minimum of every route class, or a green run proves nothing. */
export function assertCoverage(c: SweepConfig, min: { routes: number; exportOrPrint: number; byId: number; list: number; tables: number; ids: number }) {
  const k = sweepClasses(swept(c));
  assert.ok(k.routes > min.routes && k.exportOrPrint >= min.exportOrPrint && k.byId > min.byId && k.list > min.list, `sweep classes too small: ${JSON.stringify(k)}`);
  assert.ok(c.inventory.idsByTable.size > min.tables && c.inventory.allIds.length > min.ids, `tenant A seeded across ${c.inventory.idsByTable.size} tables, ${c.inventory.allIds.length} ids`);
  return k;
}

/** Detector sensitivity: A's own caller must "leak" A's data on the same GET list routes, otherwise a clean sweep is vacuous. */
export async function detectorSeesOwnData(c: SweepConfig, asA: Caller): Promise<number> {
  let seen = 0;
  for (const r of swept(c).filter((x) => x.method === "get" && !x.params.length)) {
    const res = await asA("get", r.path);
    if (res.status < 300 && c.leaks(res.body, "").length) seen++;
  }
  return seen;
}

/** B calls EVERY route (every expanded id of A). Returns failures: 500s while probing and any leak of A. */
export async function crossTenantSweep(c: SweepConfig, asB: Caller): Promise<{ calls: number; failures: string[] }> {
  const failures: string[] = []; let calls = 0;
  for (const r of swept(c)) for (const url of expandRoute(c.inventory, r)) {
    calls++;
    const res = await asB(r.method, url, r.method === "get" || r.method === "delete" ? {} : { body: {} });
    if (res.status === 500) failures.push(`${r.method.toUpperCase()} ${url} -> 500 (server error while probing)`);
    const h = c.leaks(res.status < 300 ? res.body : (res.body as { message?: unknown } | null)?.message ?? "", url);
    if (h.length) failures.push(`${r.method.toUpperCase()} ${url} -> ${res.status} leaked ${h.slice(0, 3).join(",")}`);
  }
  return { calls, failures };
}

/** Lower-privilege roles of B (GET only, first `perRoute` expansions) must be equally blind to A. */
export async function lowPrivilegeSweep(c: SweepConfig, who: Array<{ name: string; call: Caller }>, perRoute = 4): Promise<string[]> {
  const failures: string[] = [];
  for (const w of who) for (const r of swept(c).filter((x) => x.method === "get")) for (const url of expandRoute(c.inventory, r).slice(0, perRoute)) {
    const res = await w.call("get", url);
    if (res.status === 500) failures.push(`${url} (${w.name}) -> 500`);
    const h = c.leaks(res.status < 300 ? res.body : "", url);
    if (h.length) failures.push(`${url} (${w.name}) -> ${res.status} leaked ${h.join(",")}`);
  }
  return failures;
}

/** Query/header widening: tenant ids in the query string never switch tenant on list routes. `headers` carry B's credentials plus A's ids in x-org-id style headers. */
export async function wideningSweep(c: SweepConfig, asB: Caller, query: string, headers: Record<string, string>): Promise<string[]> {
  const failures: string[] = [];
  for (const r of swept(c).filter((x) => x.method === "get" && !x.params.length)) {
    const res = await asB("get", `${r.path}?${query}`, { headers });
    const h = c.leaks(res.status < 300 ? res.body : "", "");
    if (h.length) failures.push(`${r.path} -> ${res.status} leaked ${h.join(",")}`);
  }
  return failures;
}

/** Every route outside the public allow-list must answer 401 without credentials. Returns the routes that did not. */
export async function unauthenticatedSweep(c: SweepConfig, anonymous: Caller, isPublic: RegExp): Promise<string[]> {
  const open: string[] = [];
  for (const r of c.routes.filter((x) => !isPublic.test(x.path))) {
    const res = await anonymous(r.method, expandRoute(c.inventory, r)[0]!);
    if (res.status !== 401) open.push(`${r.method.toUpperCase()} ${r.path} -> ${res.status}`);
  }
  return open;
}

/** Row-change guard: the product supplies `snapshot()` (e.g. per-table count and md5 of A's rows); the kit compares before and after. */
export async function assertUnchanged<T>(snapshot: () => Promise<T>, during: () => Promise<void>, message = "no row of tenant A changed") {
  const before = await snapshot(); await during(); assert.deepEqual(await snapshot(), before, message);
}
