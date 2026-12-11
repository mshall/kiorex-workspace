// Workspace architecture fitness functions (ADR-074 R1-R14, backlog A-P0-3, ADR-096). Read-only static analysis of every
// product repo next to this workspace: it changes no product code. Known violations are listed by name with a gap id, so a
// NEW violation fails while the existing ones stay visible until fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
import { PHASE0_MANIFESTS } from "../registry/index.ts";

/** Product repos and the database each one owns (KX-08: products never share a DB). */
export const PRODUCTS: Record<string, { db: string | null; kind: "vertical" | "platform" | "identity" | "app" | "library" }> = {
  "clinics-management": { db: "cms", kind: "vertical" },
  "kiorly-pharmacy": { db: "kiorly_pharmacy", kind: "vertical" },
  "kiorly-lab": { db: "kiorly_lab", kind: "vertical" },
  "kiorly-radiology": { db: "kiorly_radiology", kind: "vertical" },
  "kiorly-dental": { db: "kiorly_dental", kind: "vertical" },
  "kiorex-platform": { db: "kiorex_platform", kind: "platform" },
  "kiorex-account": { db: "kiorex_account", kind: "identity" },
  "kiorly": { db: null, kind: "app" },
  "kiorex-patient-identity": { db: null, kind: "library" },
  "kiorex-erx-core": { db: null, kind: "library" },
};
const present = Object.keys(PRODUCTS).filter((p) => existsSync(join(WORKSPACE, p)));
const skip = present.length < 4 ? `only ${present.length} product repos next to the workspace` : false;

const SKIP_DIRS = new Set(["node_modules", "dist", "build", "generated", "cdk.out", "coverage", ".expo", ".next", "test-results", "playwright-report", "vendor", ".turbo"]);
function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (SKIP_DIRS.has(f) || f.startsWith(".")) continue;
    const p = join(dir, f); const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(ts|tsx|mts|js|mjs)$/.test(f) && !f.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
/** Runtime source of a product: apps/<x>/src and packages/<x>/src (not tests, infra or scripts). */
function runtimeSources(repo: string): string[] {
  const root = join(WORKSPACE, repo); const files: string[] = [];
  for (const group of ["apps", "packages"]) {
    const g = join(root, group); if (!existsSync(g)) continue;
    for (const a of readdirSync(g)) walk(join(g, a, "src"), files);
  }
  return files.filter((f) => !/\.(spec|test)\.[cm]?[jt]sx?$/.test(f) && !f.includes(`${sep}__tests__${sep}`) && !f.includes(`${sep}test${sep}`));
}
const allTests = (repo: string) => walk(join(WORKSPACE, repo)).filter((f) => /\.(spec|test|e2e-spec)\.[cm]?[jt]sx?$/.test(f) || f.includes(`${sep}test${sep}`) || f.includes(`${sep}e2e${sep}`));
const importsOf = (src: string) => [...src.matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*)["']([^"']+)["']/g)].map((m) => m[1] as string);

const cache = new Map<string, string[]>();
const sourcesOf = (repo: string) => { if (!cache.has(repo)) cache.set(repo, runtimeSources(repo)); return cache.get(repo) as string[]; };

test("R2: no product imports another product's source (relative path escaping its repo)", { skip }, () => {
  const bad: string[] = [];
  for (const repo of present) {
    const root = join(WORKSPACE, repo);
    for (const f of sourcesOf(repo)) for (const i of importsOf(readFileSync(f, "utf8"))) {
      if (!i.startsWith(".")) continue;
      const target = resolve(dirname(f), i);
      if (!target.startsWith(root + sep)) bad.push(`${relative(WORKSPACE, f)} -> ${i}`);
    }
  }
  assert.deepEqual(bad, []);
});

/** Products that may name another product's npm package: only published contract/kernel packages, never internals.
 *  @kiorex/health-twin is a shared engine (E51, ADR-111), reached through its package exports only.
 *  @kiorly/mobile-foundation is the two mobile apps' shared kernel (identifiers, build variants, environment isolation: pure rules, no I/O at runtime), vendored as a tarball. */
const ALLOWED_CROSS_PACKAGES = [/^@kiorex\/contracts(\/|$)/, /^@kiorex\/pay-contract(\/|$)/, /^@kiorly\/commerce-kernel(\/|$)/, /^@kiorly\/field-visit(\/|$)/, /^@kiorex\/patient-identity(\/|$)/, /^@kiorex\/erx-core(\/|$)/, /^@kiorex\/engines$/, /^@kiorly\/vertical-framework$/, /^@kiorex\/health-twin(\/|$)/, /^@kiorly\/mobile-foundation$/];
test("R2: cross-product package imports are limited to published contract and kernel packages", { skip }, () => {
  const own: Record<string, RegExp> = { "kiorly-radiology": /^@kiorly\/(radiology|vertical-framework|edge-gateway|interop-fhir)/, "kiorly-dental": /^@kiorly\/(dental|vertical-framework)/ };
  const bad: string[] = [];
  for (const repo of present) for (const f of sourcesOf(repo)) for (const i of importsOf(readFileSync(f, "utf8"))) {
    if (!/^@(kiorex|kiorly)\//.test(i)) continue;
    if (ALLOWED_CROSS_PACKAGES.some((r) => r.test(i)) || own[repo]?.test(i)) continue;
    // a product's own workspace packages (for example @kiorly/lab-shared inside kiorly-lab) are fine
    const pkgName = i.split("/").slice(0, 2).join("/");
    const ownPkgs = ["apps", "packages"].flatMap((g) => { const d = join(WORKSPACE, repo, g); return existsSync(d) ? readdirSync(d).map((a) => { try { return JSON.parse(readFileSync(join(d, a, "package.json"), "utf8")).name as string; } catch { return ""; } }) : []; });
    if (!ownPkgs.includes(pkgName)) bad.push(`${relative(WORKSPACE, f)} -> ${i}`);
  }
  assert.deepEqual(bad, []);
});

test("R2: no product's runtime code names another product's database", { skip }, () => {
  const dbs = Object.entries(PRODUCTS).filter(([, v]) => v.db).map(([k, v]) => [k, v.db as string] as const);
  const bad: string[] = [];
  for (const repo of present) for (const f of sourcesOf(repo)) {
    const s = readFileSync(f, "utf8");
    for (const [other, db] of dbs) if (other !== repo && new RegExp(`postgres(ql)?://[^"'\\s]*/${db}\\b`).test(s)) bad.push(`${relative(WORKSPACE, f)} names ${db}`);
  }
  assert.deepEqual(bad, []);
});

test("R2: each product's .env.example points at its own database only", { skip }, () => {
  const seen = new Map<string, string>();
  for (const repo of present) {
    const env = join(WORKSPACE, repo, "apps", "api", ".env.example"); if (!existsSync(env)) continue;
    const m = readFileSync(env, "utf8").match(/^DATABASE_URL="?postgres(?:ql)?:\/\/[^/]+\/([a-z_]+)/m); if (!m) continue;
    const db = m[1] as string;
    assert.ok(!seen.has(db), `${repo} and ${seen.get(db)} share the database ${db}`);
    seen.set(db, repo);
  }
});

test("binding rule: @aws-sdk only inside src/platform/adapters (cloud portability, KX-21)", { skip }, () => {
  const bad: string[] = [];
  for (const repo of present) for (const f of sourcesOf(repo)) {
    if (f.includes(`${sep}platform${sep}adapters${sep}`)) continue;
    if (importsOf(readFileSync(f, "utf8")).some((i) => i.startsWith("@aws-sdk/"))) bad.push(relative(WORKSPACE, f));
  }
  assert.deepEqual(bad, []);
});

test("R10: no tax-authority integration in any product's runtime code (ADR-011)", { skip }, () => {
  const bad: string[] = [];
  for (const repo of present) for (const f of sourcesOf(repo)) {
    if (/\b(ZATCA|fatoora|e-?invoic(e|ing)\s+submi\w*|invoicing\.eta\.gov|ETA\s+portal)\b/i.test(readFileSync(f, "utf8"))) bad.push(relative(WORKSPACE, f));
  }
  assert.deepEqual(bad, []);
});

test("R7: no runtime code turns clinical AI on by default", { skip }, () => {
  const bad: string[] = [];
  for (const repo of present) for (const f of sourcesOf(repo)) if (/clinicalAiDefault\s*:\s*["']ENABLED["']/.test(readFileSync(f, "utf8"))) bad.push(relative(WORKSPACE, f));
  assert.deepEqual(bad, []);
});

test("every scanned product has runtime sources (guards against a silently empty scan)", { skip }, () => {
  for (const repo of present.filter((r) => existsSync(join(WORKSPACE, r, "apps")))) assert.ok(sourcesOf(repo).length > 0, `${repo}: 0 runtime source files scanned`);
});

test("tenant-isolation and authorization tests exist in every product that owns a database", { skip }, () => {
  for (const repo of present.filter((r) => PRODUCTS[r]?.db)) {
    // Passport (kiorex-account) holds person identities, not organisation tenants: tenant isolation does not apply, authorization does.
    const tenantScoped = PRODUCTS[repo]?.kind !== "identity";
    const tests = allTests(repo);
    const text = (re: RegExp) => tests.some((f) => re.test(f) || re.test(readFileSync(f, "utf8").slice(0, 200_000)));
    assert.ok(tests.length > 0, `${repo}: no tests found`);
    if (tenantScoped) assert.ok(text(/cross[-_ ]?tenant|tenant[-_ ]?isolation|\bRLS\b|row level security|other tenant|another tenant/i), `${repo}: no tenant-isolation test`);
    assert.ok(text(/\b403\b|forbidden|permission|unauthori[sz]ed|\brbac\b/i), `${repo}: no authorization test`);
  }
});

test("R4: every vertical product repo has a registered KVF manifest", { skip }, () => {
  const ids = new Set(PHASE0_MANIFESTS.map((m) => m.productKey ?? `kiorly-${m.id}`));
  const repoToProduct: Record<string, string> = { "clinics-management": "kiorly-clinic", "kiorly-pharmacy": "kiorly-pharmacy", "kiorly-lab": "kiorly-lab", "kiorly-radiology": "kiorly-radiology", "kiorly-dental": "kiorly-dental" };
  for (const repo of present.filter((r) => PRODUCTS[r]?.kind === "vertical")) assert.ok(ids.has(repoToProduct[repo] as string), `${repo}: no manifest in platform/registry`);
});

/** The 066 and 069 duplicates found on 30 Nov 2026 were renumbered the same day, so no exception remains. */
const KNOWN_DUPLICATE_ADRS = new Set<string>();
test("R14: ADR numbers are unique", () => {
  const dir = join(WORKSPACE, "_docs", "adr");
  const nums = readdirSync(dir).map((f) => f.match(/^ADR-\d+/)?.[0]).filter(Boolean) as string[];
  const dup = [...new Set(nums.filter((n, i) => nums.indexOf(n) !== i))];
  assert.deepEqual(dup.filter((d) => !KNOWN_DUPLICATE_ADRS.has(d)), [], "new duplicate ADR number: use scripts/adr-new.sh");
});

test("R11: products pin @kiorex/contracts at major 1 (additive contract policy)", { skip }, () => {
  for (const repo of present) {
    const files = ["package.json", "apps/api/package.json", "apps/web/package.json"].map((p) => join(WORKSPACE, repo, p)).filter(existsSync);
    for (const f of files) {
      const j = JSON.parse(readFileSync(f, "utf8"));
      const v = { ...j.dependencies, ...j.devDependencies }["@kiorex/contracts"] as string | undefined;
      if (!v) continue;
      const major = v.match(/(\d+)\.\d+\.\d+/)?.[1];
      assert.ok(major === undefined || major === "1", `${relative(WORKSPACE, f)} pins @kiorex/contracts ${v}`);
    }
  }
});

/**
 * Import cycles inside each product's runtime code (ADR-096 A-P0-3b): a ratchet, because the first measurement (30 Nov 2026)
 * found existing cycles. The count of files inside cycles may go down, never up. Lower the number when you break a cycle.
 * Type-only imports are ignored (they vanish at runtime).
 */
const CYCLE_RATCHET: Record<string, number> = { "clinics-management": 4, "kiorex-platform": 69, "kiorex-account": 2, "kiorly-lab": 0, "kiorly-pharmacy": 0 };
function filesInCycles(repo: string): number {
  const files = sourcesOf(repo).filter((f) => /\.tsx?$/.test(f)); const set = new Set(files); const g = new Map<string, string[]>();
  const res = (from: string, i: string) => { const b = resolve(dirname(from), i); for (const c of [b, `${b}.ts`, `${b}.tsx`, join(b, "index.ts"), join(b, "index.tsx")]) if (set.has(c)) return c; return null; };
  for (const f of files) { const s = readFileSync(f, "utf8").replace(/^\s*import\s+type\s[^;]+;/gm, ""); g.set(f, [...s.matchAll(/(?:from|import)\s+["'](\.[^"']+)["']/g)].map((m) => res(f, m[1] as string)).filter((x): x is string => x !== null)); }
  let i = 0; let inCycle = 0; const st: string[] = []; const on = new Set<string>(); const ix = new Map<string, number>(); const lo = new Map<string, number>();
  // iterative Tarjan (recursion overflows on large repos)
  for (const root of files) {
    if (ix.has(root)) continue;
    const work: Array<[string, number]> = [[root, 0]];
    while (work.length) {
      const top = work[work.length - 1] as [string, number]; const [v, k] = top;
      if (k === 0) { ix.set(v, i); lo.set(v, i); i++; st.push(v); on.add(v); }
      const next = (g.get(v) ?? [])[k];
      if (next !== undefined) {
        top[1] = k + 1;
        if (!ix.has(next)) work.push([next, 0]); else if (on.has(next)) lo.set(v, Math.min(lo.get(v) as number, ix.get(next) as number));
        continue;
      }
      work.pop();
      if (work.length) { const p = (work[work.length - 1] as [string, number])[0]; lo.set(p, Math.min(lo.get(p) as number, lo.get(v) as number)); }
      if (lo.get(v) === ix.get(v)) { let n = 0; let w: string; do { w = st.pop() as string; on.delete(w); n++; } while (w !== v); if (n > 1) inCycle += n; }
    }
  }
  return inCycle;
}
test("import cycles inside each product do not grow (ratchet)", { skip }, () => {
  for (const repo of present.filter((r) => r in CYCLE_RATCHET)) {
    const n = filesInCycles(repo); const max = CYCLE_RATCHET[repo] as number;
    assert.ok(n <= max, `${repo}: ${n} files in import cycles, ratchet is ${max}: break the new cycle`);
    if (n < max) console.log(`# ${repo}: ${n} files in cycles, below the ratchet ${max}: lower CYCLE_RATCHET`);
  }
});
