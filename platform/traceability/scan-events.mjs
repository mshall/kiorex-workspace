#!/usr/bin/env node
// Phase A evidence scan (read-only): event contracts on disk vs emission sites and consumer handlers in source.
// Static analysis only: it proves "this file names this event in this role", never that anything ran or is deployed.
// Output: platform/traceability/evidence/event-scan.json (regenerate with `node platform/traceability/scan-events.mjs`).
import { readFileSync, readdirSync, existsSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { REPOS, WORKSPACE, CONTRACTS_DIR, SNAPSHOT_MANIFEST, skipDir, SRC_EXT, isTestFile } from "./lib/repos.mjs";

const CONTRACTS = CONTRACTS_DIR;
const index = JSON.parse(readFileSync(join(CONTRACTS, "events/index.json"), "utf8"));
const registered = new Map(); // wire name -> entry
const aliasOf = new Map(); // alias -> canonical type
for (const e of index.events) {
  registered.set(e.type, e);
  for (const a of e.aliases ?? []) aliasOf.set(a, e.type);
}
const known = new Set([...registered.keys(), ...aliasOf.keys()]);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDir(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (SRC_EXT.test(name) && !name.endsWith(".d.ts") && st.size < 600_000) yield p;
  }
}

function gitInfo(path, id) {
  if (SNAPSHOT_MANIFEST) { const m = SNAPSHOT_MANIFEST.find((x) => x.id === id); return { head: m?.sha ?? null, short: m?.short ?? null, branch: m?.ref ?? null, localHead: m?.localHead ?? null, source: "remote-tip snapshot (git archive)" }; }
  const run = (...a) => { try { return execFileSync("git", ["-C", path, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
  return { head: run("rev-parse", "HEAD"), short: run("rev-parse", "--short=8", "HEAD"), branch: run("branch", "--show-current"), toplevel: run("rev-parse", "--show-toplevel") };
}

// ---- 1. load sources
const files = []; // {repo, rel, abs, test, text}
for (const r of REPOS) {
  for (const abs of walk(r.path)) {
    const rel = relative(r.path, abs);
    files.push({ repo: r.id, rel, abs, test: isTestFile(rel), text: readFileSync(abs, "utf8") });
  }
}

// ---- 2. identifier -> string constants that look like event names
const constMap = new Map(); // IDENT -> Set(values), across repos (the constant-reference tier below)
const constByRepo = new Map(); // "repo::IDENT" -> Set(values): an identifier resolves only to constants of the SAME repo (3 Dec 2026: a Clinic `type: event` was
// resolved to a platform log line's `event: 'lab_result.held'` and the web analytics `event: 'gtm.js'`, two other repos' object keys)
const constRe = /\b([A-Za-z_$][\w$]*)\s*[:=]\s*(['"`])([A-Za-z][A-Za-z0-9_.-]{2,80})\2/g;
for (const f of files) {
  if (f.test) continue;
  for (const m of f.text.matchAll(constRe)) {
    const [, id, , val] = m;
    if (!constMap.has(id)) constMap.set(id, new Set());
    constMap.get(id).add(val);
    const rk = `${f.repo}::${id}`; if (!constByRepo.has(rk)) constByRepo.set(rk, new Set()); constByRepo.get(rk).add(val);
  }
}
const lineOf = (text, idx) => { let n = 1; for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) n++; return n; };

function balanced(text, openIdx, max = 2500) {
  let depth = 0;
  for (let i = openIdx; i < Math.min(text.length, openIdx + max); i++) {
    const c = text[i];
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") { depth--; if (depth === 0) return text.slice(openIdx, i + 1); }
  }
  return text.slice(openIdx, openIdx + max);
}
function splitTop(args) {
  const inner = args.slice(1, -1); const out = []; let depth = 0, cur = "", q = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (q) { cur += c; if (c === q && inner[i - 1] !== "\\") q = null; continue; }
    if (c === "'" || c === '"' || c === "`") { q = c; cur += c; continue; }
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth--;
    if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** resolve a token (literal, ident, A.B.C, ternary) to candidate event names */
function resolveToken(tok, fileText, repo) {
  const out = new Set();
  const t = tok.trim();
  for (const m of t.matchAll(/(['"`])([A-Za-z][A-Za-z0-9_.-]{2,80})\1/g)) out.add(m[2]);
  if (!out.size) {
    const idm = t.match(/^(?:[A-Za-z_$][\w$]*\.)*([A-Za-z_$][\w$]*)(?:\s+as\s+\w+)?$/);
    // a constant declared in the same file wins over same-named identifiers elsewhere (e.g. `const PUSH = 'nurse_lab.status_push'` vs a channel map key PUSH: 'PUSH')
    const local = idm && fileText ? fileText.match(new RegExp(`\\b(?:const|let|var)\\s+${idm[1].replace(/\$/g, '\\$')}\\s*=\\s*(['"\`])([A-Za-z][A-Za-z0-9_.-]{2,80})\\1`)) : null;
    if (local) out.add(local[2]);
    // otherwise resolve only constant-like identifiers (UPPER_SNAKE, PascalCase or a long camelCase name): a generic property such as
    // `e.type`, `kind` or `name` would pull in every string ever assigned to a key of that name in the repository (4 Dec 2026: 94 false names)
    else if (idm && (/^[A-Z][A-Z0-9_]{2,}$/.test(idm[1]) || /^[A-Z][A-Za-z0-9]+$/.test(idm[1]) || idm[1].length >= 8)) {
      if (repo) for (const v of constByRepo.get(`${repo}::${idm[1]}`) ?? []) out.add(v);
      else if (constMap.has(idm[1])) for (const v of constMap.get(idm[1])) out.add(v);
    } else if (idm) {
      // generic identifier (`type`, `kind`, `e.type`): a string-literal union annotation of that name in the same file (e.g.
      // `type: "ProviderCreditGranted" | "ProviderCreditConsumed"`), plus registered event names only from same-named keys in the repo
      const ann = fileText ? fileText.match(new RegExp(`\\b${idm[1]}\\??\\s*:\\s*((?:['"][A-Za-z][A-Za-z0-9_.-]{2,80}['"]\\s*\\|?\\s*)+)`)) : null;
      if (ann) for (const m of ann[1].matchAll(/['"]([A-Za-z][A-Za-z0-9_.-]{2,80})['"]/g)) out.add(m[1]);
      else for (const v of (repo ? constByRepo.get(`${repo}::${idm[1]}`) : constMap.get(idm[1])) ?? []) if (known.has(v) || /^[a-z][a-z0-9]*(\.[a-z0-9_]+)+$/.test(v)) out.add(v); // registered names, or dotted topic names such as auth.password_reset
    }
  }
  return [...out];
}

// ---- 3. emission sites
// call shapes: <x>.enqueue(...), <x>.enqueueEvent(...), <x>.emit(...), outbox helper wrappers
const emitCall = /\b(?:outbox|\w*Outbox\w*|this\.c\.events|events|eventBus|publisher)\s*\??\.\s*(enqueue|enqueueEvent|emit|publish)\s*\(/g;
const emitCall2 = /\.(enqueueEvent|enqueueOutbox|enqueueEventTx|emitDomainEvent|publishDomainEvent)\s*\(/g;
const producers = []; // {type, registered, repo, rel, line, symbol, method, test}
for (const f of files) {
  if (f.test) continue;
  const seen = new Set();
  for (const re of [emitCall, emitCall2]) {
    re.lastIndex = 0;
    for (const m of f.text.matchAll(re)) {
      const open = m.index + m[0].length - 1;
      if (seen.has(open)) continue; seen.add(open);
      const args = balanced(f.text, open);
      const parts = splitTop(args);
      let cands = [];
      const tm = args.match(/\btype\s*:\s*([^,}\n]+)/);
      if (tm) cands = resolveToken(tm[1], f.text, f.repo);
      if (!cands.length) for (const p of parts.slice(0, 3)) { const c = resolveToken(p, undefined, f.repo); if (c.length && /^[A-Za-z][A-Za-z0-9_.]*$/.test(c[0]) && (known.has(c[0]) || /[A-Z]/.test(c[0]))) { cands = c; break; } }
      for (const type of cands) {
        producers.push({ type, registered: known.has(type), repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), method: m[1] });
      }
      if (!cands.length) producers.push({ type: null, unresolved: true, repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), method: m[1], argHead: args.slice(0, 120).replace(/\s+/g, " ") });
    }
  }
}

// helper emitters (emit(c, org, "Type", ...), identityEvents.emit("Type", ...), emitCredit(tx, "Type", ...)): known registered names only (high precision)
const emitCall3 = /(?<![\w$.])(?:this\.[\w$]+\??\.)?(?:[\w$]+\??\.)?(emit\w*|enqueue\w*|publish\w*|record\w*Event\w*)\s*\(/g;
for (const f of files) {
  if (f.test) continue;
  const seen = new Set(producers.filter((p) => p.repo === f.repo && p.rel === f.rel).map((p) => p.line + ":" + p.type));
  for (const m of f.text.matchAll(emitCall3)) {
    const open = m.index + m[0].length - 1;
    const parts = splitTop(balanced(f.text, open, 1200));
    for (const part of parts.slice(0, 4)) {
      for (const c of resolveToken(part, undefined, f.repo)) if (known.has(c)) {
        const line = lineOf(f.text, m.index);
        if (seen.has(line + ":" + c)) continue; seen.add(line + ":" + c);
        producers.push({ type: c, registered: true, repo: f.repo, rel: f.rel, line, method: m[1] + "(helper)" });
      }
    }
  }
  for (const m of f.text.matchAll(/INSERT INTO "OutboxEvent"[\s\S]{0,400}/g)) for (const q of m[0].matchAll(/'([A-Za-z][A-Za-z0-9_.-]{2,80})'/g)) if (known.has(q[1])) producers.push({ type: q[1], registered: true, repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), method: "sql-insert-OutboxEvent" });
}
// indirect producers: a registered name is mentioned (literal/const) in a file that also holds an unresolved or computed emit call
const emitFiles = new Set(producers.map((p) => p.repo + "::" + p.rel));
const emitTypeFiles = new Map();
for (const p of producers) if (p.unresolved) emitTypeFiles.set(p.repo + "::" + p.rel, true);

// constant-reference tier: IDENT (value = a registered event name) referenced near an emit/outbox keyword
const identToTypes = new Map();
for (const [id, vals] of constMap) for (const v of vals) if (known.has(v) && id.length >= 5) { if (!identToTypes.has(id)) identToTypes.set(id, new Set()); identToTypes.get(id).add(aliasOf.get(v) ?? v); }
const indirectProducers = []; // {type, repo, rel, line, via}
if (identToTypes.size) {
  const idRe = new RegExp("\\b(" + [...identToTypes.keys()].map((x) => x.replace(/\$/g, "\\$")).join("|") + ")\\b", "g");
  const emitWord = /(outbox|enqueue|\.emit\(|publish)/i;
  for (const f of files) {
    if (f.test) continue;
    for (const m of f.text.matchAll(idRe)) {
      const win = f.text.slice(Math.max(0, m.index - 300), m.index + 200);
      if (!emitWord.test(win)) continue;
      for (const type of identToTypes.get(m[1])) indirectProducers.push({ type, repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), via: m[1] });
    }
  }
}

// ---- 4. consumer handlers: case 'X' / type === 'X' / Set membership / handler map keys, in non-test source
const consumers = [];
const caseRe = /\bcase\s+(?:(['"`])([A-Za-z][A-Za-z0-9_.-]{2,80})\1|((?:[A-Za-z_$][\w$]*\.)*[A-Z][A-Z0-9_]{3,}))\s*:/g;
const eqRe = /\b(?:type|eventType|event\.type|env\.type|ev\.type|e\.type)\s*(?:===|==|!==)\s*(?:(['"`])([A-Za-z][A-Za-z0-9_.-]{2,80})\1|((?:[A-Za-z_$][\w$]*\.)*[A-Z][A-Z0-9_]{3,}))/g;
for (const f of files) {
  if (f.test) continue;
  for (const re of [caseRe, eqRe]) {
    re.lastIndex = 0;
    for (const m of f.text.matchAll(re)) {
      const vals = m[2] ? [m[2]] : resolveToken(m[3] ?? "", undefined, f.repo);
      for (const v of vals) if (known.has(v)) consumers.push({ type: aliasOf.get(v) ?? v, repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), form: re === caseRe ? "case" : "type-compare" });
    }
  }
}
// Set / array membership of registered names inside inbound-ish files (BOOKING_EVENTS etc.)
const inboundPath = /(webhook|inbox|consumer|handler|relay|inbound|subscriber|kiorex\/|marketplace\/|sync)/i;
const mentions = []; // literal mention of a registered name in non-test source
const litRe = /(['"`])([A-Za-z][A-Za-z0-9_.-]{2,80})\1/g;
for (const f of files) {
  if (f.test) continue;
  for (const m of f.text.matchAll(litRe)) {
    if (!known.has(m[2])) continue;
    mentions.push({ type: aliasOf.get(m[2]) ?? m[2], repo: f.repo, rel: f.rel, line: lineOf(f.text, m.index), inboundPath: inboundPath.test(f.rel) });
  }
}

// ---- 5. contracts: schema files vs index
const evDir = join(CONTRACTS, "events");
const schemaFiles = readdirSync(evDir).filter((n) => n.endsWith(".schema.json") && n !== "envelope.schema.json").map((n) => n.replace(/\.schema\.json$/, ""));
const fileToTypes = new Map();
for (const e of index.events) { const k = e.file ?? e.type; if (!fileToTypes.has(k)) fileToTypes.set(k, []); fileToTypes.get(k).push(e.type); }
const examples = existsSync(join(evDir, "examples")) ? readdirSync(join(evDir, "examples")).map((n) => n.replace(/\.example\.json$/, "")) : [];

const typeNames = index.events.map((e) => e.type);
const lower = new Map();
for (const t of [...typeNames, ...aliasOf.keys()]) { const k = t.toLowerCase().replace(/[_\-.]/g, ""); if (!lower.has(k)) lower.set(k, new Set()); lower.get(k).add(t); }

const out = {
  generatedFrom: "static source scan (read-only); not a runtime or deployment claim",
  contracts: { path: "kiorex-contracts", version: JSON.parse(readFileSync(join(CONTRACTS, "package.json"), "utf8")).version, git: gitInfo(CONTRACTS, "kiorex-contracts"), indexCount: index.events.length, byStatus: Object.fromEntries([...index.events.reduce((m, e) => m.set(e.status, (m.get(e.status) ?? 0) + 1), new Map())]), byProducer: Object.fromEntries([...index.events.reduce((m, e) => m.set(e.producer, (m.get(e.producer) ?? 0) + 1), new Map())]), aliases: Object.fromEntries(aliasOf) },
  repos: REPOS.map((r) => ({ id: r.id, path: r.path.replace(WORKSPACE, "<workspace>"), product: r.product, git: (({ short, branch, localHead }) => ({ short, branch, localHead }))(gitInfo(r.path, r.id)), sourceFiles: files.filter((f) => f.repo === r.id && !f.test).length, testFiles: files.filter((f) => f.repo === r.id && f.test).length })),
  schemaFilesWithoutIndexEntry: schemaFiles.filter((s) => !fileToTypes.has(s)),
  indexEntriesWithoutSchemaFile: index.events.filter((e) => !schemaFiles.includes(e.file ?? e.type)).map((e) => e.type),
  indexEntriesWithoutExample: index.events.filter((e) => !examples.includes(e.file ?? e.type)).map((e) => e.type),
  duplicateTypeNames: typeNames.filter((t, i) => typeNames.indexOf(t) !== i),
  caseInsensitiveCollisions: [...lower.values()].filter((s) => s.size > 1).map((s) => [...s]),
  sharedSchemaFiles: [...fileToTypes.entries()].filter(([, v]) => v.length > 1).map(([file, types]) => ({ file, types })),
  producers: producers.filter((p) => !p.unresolved),
  unresolvedEmitSites: producers.filter((p) => p.unresolved),
  consumers,
  mentions,
  indirectProducers,
  indirectProducerFiles: [...emitTypeFiles.keys()].map((k) => { const [repo, rel] = k.split("::"); return { repo, rel }; }),
};
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/event-scan.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`events registered ${index.events.length}; producers ${out.producers.length} (unresolved ${out.unresolvedEmitSites.length}); consumers ${consumers.length}; mentions ${mentions.length}`);
