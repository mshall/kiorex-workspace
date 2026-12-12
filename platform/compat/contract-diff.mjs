// Breaking-change rules for @kiorex/contracts OpenAPI specs and event schemas (same rules as test/contracts-compat.test.ts, but between any two
// extracted package roots, so a consumer's pinned tarball can be compared with the current source). Additive changes pass.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function schemaBreaks(path, a, b, out) {
  if (!a || typeof a !== "object") return;
  if (!b || typeof b !== "object") { out.push(`${path}: removed`); return; }
  if (a.type !== undefined && b.type !== undefined && JSON.stringify(a.type) !== JSON.stringify(b.type)) out.push(`${path}: type ${JSON.stringify(a.type)} -> ${JSON.stringify(b.type)}`);
  if (a.const !== undefined && b.const !== undefined && a.const !== b.const) out.push(`${path}: const ${a.const} -> ${b.const}`);
  if (Array.isArray(a.enum) && Array.isArray(b.enum)) for (const v of a.enum) if (!b.enum.includes(v)) out.push(`${path}: enum value ${JSON.stringify(v)} removed`);
  const ra = new Set(a.required ?? []);
  for (const r of b.required ?? []) if (!ra.has(r)) out.push(`${path}: property ${r} newly required`);
  for (const [k, v] of Object.entries(a.properties ?? {})) schemaBreaks(`${path}.${k}`, v, b.properties?.[k], out);
  if (a.items) schemaBreaks(`${path}[]`, a.items, b.items, out);
}
const json = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);
const list = (d, suffix) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(suffix)) : []);

/** Breaks that a consumer built against package root `oldRoot` would meet when the server speaks `newRoot`. */
export function contractBreaks(oldRoot, newRoot) {
  const out = [];
  for (const f of list(join(oldRoot, "openapi"), ".json")) {
    const a = json(join(oldRoot, "openapi", f)); const b = json(join(newRoot, "openapi", f));
    if (!b) { out.push(`${f}: spec removed`); continue; }
    for (const [p, item] of Object.entries(a.paths ?? {})) {
      const bi = b.paths?.[p]; if (!bi) { out.push(`${f} ${p}: path removed`); continue; }
      for (const [m, op] of Object.entries(item)) {
        if (!["get", "post", "put", "patch", "delete"].includes(m)) continue;
        const bo = bi[m]; if (!bo) { out.push(`${f} ${m.toUpperCase()} ${p}: method removed`); continue; }
        if (op.operationId && bo.operationId !== op.operationId) out.push(`${f} ${m.toUpperCase()} ${p}: operationId ${op.operationId} -> ${bo.operationId}`);
        const reqA = new Set((op.parameters ?? []).filter((x) => x.required).map((x) => `${x.in}:${x.name}`));
        for (const x of bo.parameters ?? []) if (x.required && !reqA.has(`${x.in}:${x.name}`)) out.push(`${f} ${m.toUpperCase()} ${p}: parameter ${x.name} newly required`);
      }
    }
    for (const [n, s] of Object.entries(a.components?.schemas ?? {})) schemaBreaks(`${f}#${n}`, s, b.components?.schemas?.[n], out);
  }
  for (const f of list(join(oldRoot, "events"), ".schema.json")) {
    const a = json(join(oldRoot, "events", f)); const b = json(join(newRoot, "events", f));
    if (!b) { out.push(`${f}: event removed`); continue; }
    schemaBreaks(f, a, b, out);
  }
  return out;
}
