// Architecture fitness (ADR-100): the rules that keep every vertical a loosely coupled modular monolith with NO engine code repeated.
//   E1  engines import nothing but other engines and an allow-list of std-lib modules (no framework, ORM, HTTP, fs, env)
//   P1  products reach engines only through the package index (`@kiorex/engines`, `@kiorex/engines/testkit`), never a deep path or a relative path into the engine sources
//   M1  a module of a product talks to another module only through that module's public surface (index.ts, *.module.ts, *.service.ts, *.port.ts, *.types.ts, *.contract.ts)
//   D1  no source file contains a function whose body matches a known engine function (token-hash, and identifier-erased structure hash)
// Rules E1/P1/M1/D1 return violation lists; `ratchet` compares them with a checked-in baseline so a NEW violation fails while old ones stay visible until fixed.
// Run it from any repo: see README of @kiorex/engines. Needs `typescript` only for D1 (every product already has it).
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const SKIP_DIRS = new Set(["node_modules", "dist", "dist-seed", "build", "generated", "cdk.out", "coverage", ".expo", ".next", "test-results", "playwright-report", "vendor", ".turbo"]);
export function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (SKIP_DIRS.has(f) || f.startsWith(".")) continue;
    const p = join(dir, f); const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(ts|tsx|mts|js|mjs)$/.test(f) && !f.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
export const isTestFile = (f: string) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(f) || f.includes(`${sep}__tests__${sep}`) || f.includes(`${sep}test${sep}`) || f.includes(`${sep}e2e${sep}`);
const posix = (p: string) => p.split(sep).join("/");
export const importsOf = (src: string): string[] => [...src.matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1] as string);
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ---------------------------------------------------------------------------------------------------- E1
export const DEFAULT_ENGINE_STD_ALLOW = ["node:crypto"];
/** Engines import only sibling engines (`./x` or `./x.ts`) and allow-listed std-lib modules, and touch no process, env, fetch or require. */
export function engineViolations(engineDir: string, stdAllow: string[] = DEFAULT_ENGINE_STD_ALLOW): string[] {
  const out: string[] = [];
  for (const f of readdirSync(engineDir).filter((x) => x.endsWith(".ts") && !x.endsWith(".d.ts"))) {
    const src = stripComments(readFileSync(join(engineDir, f), "utf8"));
    for (const i of importsOf(src)) {
      if (i.startsWith("./") && !i.slice(2).includes("/") && existsSync(join(engineDir, `${i.slice(2).replace(/\.ts$/, "")}.ts`))) continue;
      if (stdAllow.includes(i)) continue;
      out.push(`${f}: imports "${i}" (engines may import only other engines and ${stdAllow.join(", ") || "nothing"})`);
    }
    if (/\bprocess\.(env|argv|cwd|exit)\b/.test(src)) out.push(`${f}: touches process (env/argv/cwd/exit)`);
    if (/\b(fetch|XMLHttpRequest|require)\s*\(/.test(src.replace(/["'`][^"'`\n]*["'`]/g, '""'))) out.push(`${f}: calls fetch/XMLHttpRequest/require`);
  }
  return out.sort();
}

// ---------------------------------------------------------------------------------------------------- P1
export interface ProductScan { root: string; sourceDirs?: string[]; includeTests?: boolean }
export function productSources(p: ProductScan): string[] {
  const dirs = p.sourceDirs ?? ["apps", "packages"]; const files: string[] = [];
  for (const d of dirs) {
    const base = join(p.root, d); if (!existsSync(base)) continue;
    // apps/<x>/src and packages/<x>/src, or the directory itself when it already is a source dir
    const subs = readdirSync(base).filter((a) => existsSync(join(base, a, "src")));
    if (subs.length) for (const a of subs) walk(join(base, a, "src"), files); else walk(base, files);
  }
  return p.includeTests ? files : files.filter((f) => !isTestFile(f));
}
const ALLOWED_ENGINE_SPECIFIERS = new Set(["@kiorex/engines", "@kiorex/engines/testkit"]);
export function engineImportViolations(files: string[], root: string): string[] {
  const out: string[] = [];
  for (const f of files) for (const i of importsOf(stripComments(readFileSync(f, "utf8")))) {
    if (i.startsWith("@kiorex/engines") && !ALLOWED_ENGINE_SPECIFIERS.has(i)) out.push(`${posix(relative(root, f))}: deep import "${i}" (use "@kiorex/engines")`);
    else if (i.startsWith(".") && /(^|\/)(platform\/engines|kiorex-engines)(\/|$)/.test(i)) out.push(`${posix(relative(root, f))}: relative import into the engine sources "${i}"`);
  }
  return out.sort();
}

// ---------------------------------------------------------------------------------------------------- M1
export const PUBLIC_MODULE_FILE = /(^|\/)(index|[^/]+\.module|[^/]+\.service|[^/]+\.port|[^/]+\.types|[^/]+\.contract)\.[cm]?[jt]s$/;
/** moduleRoot: a directory whose direct children are modules (e.g. apps/api/src/modules). A relative import from module X that lands inside module Y must hit Y's public surface. */
export const DEFAULT_KERNEL = ["common", "prisma", "config", "auth", "audit", "generated", "platform", "kernel-adapter", "feature-flags", "health", "tenancy", "providers", "seed", "outbox", "subscription", "plan-prices"];
/** `kernel`: sibling directories that are shared infrastructure, not modules (importable from anywhere); only relevant when the module root also holds them (e.g. src/). */
export function moduleViolations(moduleRoot: string, root: string, opts: { publicFile?: RegExp; kernel?: string[] } = {}): string[] {
  const publicFile = opts.publicFile ?? PUBLIC_MODULE_FILE; const kernel = new Set(opts.kernel ?? []);
  if (!existsSync(moduleRoot)) return [];
  const out: string[] = []; const modules = readdirSync(moduleRoot).filter((m) => statSync(join(moduleRoot, m)).isDirectory() && !kernel.has(m));
  const owner = (abs: string) => { const rel = relative(moduleRoot, abs); return rel.startsWith("..") ? null : rel.split(sep)[0]!; };
  for (const m of modules) for (const f of walk(join(moduleRoot, m)).filter((x) => !isTestFile(x))) {
    for (const i of importsOf(stripComments(readFileSync(f, "utf8")))) {
      if (!i.startsWith(".")) continue;
      const target = resolve(dirname(f), i); const other = owner(target);
      if (!other || other === m || kernel.has(other)) continue;
      const rel = posix(relative(join(moduleRoot, other), target)); // "" (the module dir itself, an index), "pos.service", "internal/x"
      const file = rel === "" ? "index.ts" : /\.[cm]?[jt]s$/.test(rel) ? rel : `${rel}.ts`;
      if (!publicFile.test(file)) out.push(`${posix(relative(root, f))}: ${m} -> ${other}/${rel} (not a public surface of ${other})`);
    }
  }
  return out.sort();
}

// ---------------------------------------------------------------------------------------------------- D1
export interface Fingerprint { engine: string; name: string; hash: string; shape: string; tokens: number }
const MIN_TOKENS = 40;
const MIN_SHAPE_TOKENS = 80; // a structure-only match (identifiers erased) needs a body this big to count as a copy, so short generic helpers do not collide
function loadTs(from: string[]): any { // typescript is a dev dependency of every product; resolved lazily so rules E1/P1/M1 run without it
  for (const base of from) { try { return createRequire(join(base, "noop.js"))("typescript"); } catch { /* try next */ } }
  throw new Error(`typescript not found from: ${from.join(", ")} (rule D1 needs it)`);
}
function hashText(s: string): string { return `${s.length.toString(36)}-${[...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36)}-${[...s].reduce((h, c) => (Math.imul(h, 131) + c.charCodeAt(0)) >>> 0, 11).toString(36)}`; }
/** Every function-like body of a source file, type-erased: exact token hash (names kept) and shape hash (identifiers erased). Bodies under MIN_TOKENS tokens are ignored. */
export function functionFingerprints(source: string, fileName: string, searchFrom: string[] = [process.cwd()]): Array<{ name: string; hash: string; shape: string; tokens: number }> {
  const ts = loadTs(searchFrom);
  const js: string = ts.transpileModule(source, { fileName, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true, verbatimModuleSyntax: false } }).outputText;
  const sf = ts.createSourceFile("x.js", js, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const out: Array<{ name: string; hash: string; shape: string; tokens: number }> = [];
  const nameOf = (n: any): string => {
    if (n.name && n.name.getText) return n.name.getText(sf);
    const p = n.parent; return p && p.name && p.name.getText ? p.name.getText(sf) : "(anonymous)";
  };
  const visit = (n: any) => {
    if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
      if (n.body) {
        const text = js.slice(n.parameters.pos, n.end); const sc = ts.createScanner(ts.ScriptTarget.ES2022, true, ts.LanguageVariant.Standard, text);
        const toks: string[] = [], shape: string[] = [];
        for (let k = sc.scan(); k !== ts.SyntaxKind.EndOfFileToken; k = sc.scan()) { const t = sc.getTokenText(); toks.push(t); shape.push(k === ts.SyntaxKind.Identifier ? "_" : t); }
        if (toks.length >= MIN_TOKENS) out.push({ name: nameOf(n), hash: hashText(toks.join(" ")), shape: hashText(shape.join(" ")), tokens: toks.length });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
/** Fingerprints of every function in the engine sources; the package build writes them to dist/fingerprints.json so products can scan without the sources. */
export function engineFingerprints(engineDir: string, searchFrom?: string[]): Fingerprint[] {
  const out: Fingerprint[] = [];
  for (const f of readdirSync(engineDir).filter((x) => x.endsWith(".ts") && !x.endsWith(".d.ts"))) {
    for (const fp of functionFingerprints(readFileSync(join(engineDir, f), "utf8"), f, searchFrom)) out.push({ engine: f.replace(/\.ts$/, ""), ...fp });
  }
  return out;
}
export const writeFingerprints = (engineDir: string, outFile: string, searchFrom?: string[]) => writeFileSync(outFile, JSON.stringify(engineFingerprints(engineDir, searchFrom), null, 1));
export function loadFingerprints(file: string): Fingerprint[] { return JSON.parse(readFileSync(file, "utf8")) as Fingerprint[]; }

export function duplicateViolations(files: string[], root: string, known: Fingerprint[], searchFrom?: string[]): string[] {
  const byHash = new Map<string, Fingerprint>(), byShape = new Map<string, Fingerprint>();
  for (const k of known) { byHash.set(k.hash, k); if (k.tokens >= MIN_SHAPE_TOKENS) byShape.set(k.shape, k); }
  const out: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    if (!/function|=>|\)\s*\{/.test(src)) continue;
    for (const fp of functionFingerprints(src, f, searchFrom)) {
      const hit = byHash.get(fp.hash) ?? (fp.tokens >= MIN_SHAPE_TOKENS ? byShape.get(fp.shape) : undefined);
      if (hit) out.push(`${posix(relative(root, f))}: ${fp.name} repeats engine ${hit.engine}.${hit.name} (${byHash.has(fp.hash) ? "same tokens" : "same structure"}); import it from "@kiorex/engines" instead`);
    }
  }
  return [...new Set(out)].sort();
}

// ---------------------------------------------------------------------------------------------------- ratchet
export interface Ratchet { fresh: string[]; fixed: string[] }
/** `known` is the checked-in baseline of violations that still exist. New ones fail; baseline entries that no longer occur must be removed (so the list only shrinks). */
export function ratchet(found: string[], known: string[]): Ratchet {
  const k = new Set(known), f = new Set(found);
  return { fresh: found.filter((x) => !k.has(x)), fixed: known.filter((x) => !f.has(x)) };
}

// ---------------------------------------------------------------------------------------------------- one call for a product repo
export interface ProductFitnessConfig {
  root: string;                      // repo root
  sourceDirs?: string[];             // default ["apps","packages"]
  moduleRoots?: Array<string | { dir: string; kernel?: string[] }>; // directories (relative to root) whose children are modules
  fingerprints?: string;             // path to dist/fingerprints.json (default: node_modules/@kiorex/engines/dist/fingerprints.json under root or apps/*/)
  baseline?: { engineImports?: string[]; modules?: string[]; duplicates?: string[] };
  typescriptFrom?: string[];
}
export function productFitness(c: ProductFitnessConfig) {
  const files = productSources({ root: c.root, sourceDirs: c.sourceDirs });
  const fpCandidates = [c.fingerprints, ...["", ...["apps", "packages"].flatMap((g) => (existsSync(join(c.root, g)) ? readdirSync(join(c.root, g)).map((a) => join(g, a)) : []))].map((d) => join(c.root, d, "node_modules/@kiorex/engines/dist/fingerprints.json"))].filter(Boolean) as string[];
  const fpFile = fpCandidates.find((p) => existsSync(p));
  const engineImports = engineImportViolations(files, c.root);
  const modules = (c.moduleRoots ?? []).flatMap((m) => (typeof m === "string" ? moduleViolations(join(c.root, m), c.root) : moduleViolations(join(c.root, m.dir), c.root, { kernel: m.kernel })));
  const duplicates = fpFile ? duplicateViolations(files, c.root, loadFingerprints(fpFile), c.typescriptFrom ?? [c.root, ...fpCandidates.map((p) => dirname(dirname(dirname(dirname(p)))))]) : [`(no fingerprints.json found; install @kiorex/engines >= 0.2.0)`];
  const b = c.baseline ?? {};
  return {
    files: files.length,
    engineImports: { found: engineImports, ...ratchet(engineImports, b.engineImports ?? []) },
    modules: { found: modules, ...ratchet(modules, b.modules ?? []) },
    duplicates: { found: duplicates, ...ratchet(duplicates, b.duplicates ?? []) },
  };
}
