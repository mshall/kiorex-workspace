#!/usr/bin/env node
// Phase A evidence scan (read-only), TypeScript AST: every inbound HTTP route per product, whether it needs a user session, whether it is
// part of the cross-product surface (curated/inbound-manifest.mjs), and whether a signature (HMAC or JWS/JWT) is verified on its call path.
// Proof is a CALL CHAIN from the route to a crypto-level verification (VERIFY_RE), through guards (canActivate), the handler body and the
// services or functions it calls (resolved through constructor parameter types first, then unique names), up to depth 5.
// Output: evidence/inbound-routes.json. Needs the `typescript` package (TS_MODULE env, or e2e/ or kiorex-platform/node_modules); the
// governance check itself (check.mjs) stays dependency-free and reads the committed registry.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { createRequire } from "node:module";
import { REPOS, WORKSPACE, CONTRACTS_DIR, skipDir, isTestFile } from "./lib/repos.mjs";
import { INBOUND, VERIFY_RE, SIG_HEADER_RE } from "./curated/inbound-manifest.mjs";

const require = createRequire(import.meta.url);
const tsPath = [process.env.TS_MODULE, join(WORKSPACE, "e2e/node_modules/typescript"), join(WORKSPACE, "kiorex-platform/node_modules/typescript")].find((p) => p && existsSync(join(p, "package.json")));
if (!tsPath) { console.error("typescript not found: set TS_MODULE"); process.exit(2); }
const ts = require(tsPath);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDir(name)) continue;
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (/\.ts$/.test(name) && !name.endsWith(".d.ts") && st.size < 700_000) yield p;
  }
}
const ROUTE_DECOS = new Set(["Get", "Post", "Put", "Patch", "Delete"]);
const STOP = new Set(["get", "set", "has", "find", "create", "update", "delete", "map", "filter", "push", "then", "catch", "json", "parse", "stringify", "toString", "slice", "trim", "log", "warn", "error", "now", "keys", "values", "entries", "assign", "from", "send", "status", "query", "tenant", "system", "includes", "replace", "split", "join", "test", "exec", "match", "findUnique", "findFirst", "findMany", "upsert", "count", "transaction", "$transaction", "emit", "enqueue", "audit", "record", "receive", "handle", "run", "apply", "call", "bind"]);

// verifier functions exported by the shared packages (vendored into products as tarballs, so not in the product source): any exported
// function named verify* whose body reaches a crypto-level check counts as a verifier when a product calls it.
const PKG_DIRS = ["kiorex-contracts/src", "kiorex-pay-contract/src", "kiorex-erx-core/src", "kiorex-patient-identity/src"].map((d) => REPOS.find((r) => r.id === d.split("/")[0])?.path ? join(REPOS.find((r) => r.id === d.split("/")[0]).path, "src") : null).filter(Boolean);
const engDir = REPOS.find((r) => r.id === "workspace-engines")?.path; if (engDir) PKG_DIRS.push(engDir);
const contractsSrc = join(CONTRACTS_DIR, "src"); if (existsSync(contractsSrc)) PKG_DIRS.push(contractsSrc);
const PKG_VERIFIERS = new Set();
for (const d of PKG_DIRS) if (existsSync(d)) for (const f of walk(d)) { const t = readFileSync(f, "utf8"); for (const m of t.matchAll(/export (?:async )?function (verify\w*)\s*\([^)]*\)[^{]*\{/g)) { const body = t.slice(m.index, m.index + 4000); if (/timingSafeEqual|crypto\.verify|createVerify|jwtVerify|compactVerify|\.verify\(/.test(body)) PKG_VERIFIERS.add(m[1]); } }
const PKG_RE = PKG_VERIFIERS.size ? new RegExp("\\b(" + [...PKG_VERIFIERS].join("|") + ")\\s*\\(") : null;

const out = { generatedFrom: "TypeScript AST scan of inbound routes (read-only); verification = call chain to a crypto-level check", typescript: require(join(tsPath, "package.json")).version, products: {} };

for (const [repoId, cfg] of Object.entries(INBOUND)) {
  const repo = REPOS.find((r) => r.id === repoId);
  if (!repo) continue;
  const files = cfg.src.flatMap((s) => (existsSync(join(repo.path, s)) ? [...walk(join(repo.path, s))] : [])).filter((f) => !isTestFile(relative(repo.path, f)));
  // ---- index callables
  const classes = new Map(); // name -> {file, methods: Map(name -> {text, line}), ctor: Map(prop -> type)}
  const byName = new Map(); // callable name -> [{text, file, line, owner}]
  const addName = (n, rec) => { if (!byName.has(n)) byName.set(n, []); byName.get(n).push(rec); };
  const sources = new Map();
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true);
    sources.set(f, sf);
    const rel = relative(repo.path, f);
    const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
    const visit = (node, owner) => {
      if (ts.isClassDeclaration(node) && node.name) {
        const c = { file: rel, methods: new Map(), ctor: new Map(), node, sf };
        for (const m of node.members) {
          if (ts.isMethodDeclaration(m) && m.name && m.body) { const n = m.name.getText(sf); const rec = { text: m.body.getText(sf), file: rel, line: line(m), owner: node.name.text }; c.methods.set(n, rec); addName(n, rec); }
          if (ts.isPropertyDeclaration(m) && m.name && m.initializer && (ts.isArrowFunction(m.initializer) || ts.isFunctionExpression(m.initializer))) { const n = m.name.getText(sf); const rec = { text: m.initializer.getText(sf), file: rel, line: line(m), owner: node.name.text }; c.methods.set(n, rec); addName(n, rec); }
          if (ts.isConstructorDeclaration(m)) for (const p of m.parameters) { if (p.type && p.name) c.ctor.set(p.name.getText(sf), p.type.getText(sf).replace(/<.*$/, "")); for (const d of ts.getDecorators?.(p) ?? []) { const t = d.getText(sf).match(/@Inject\((\w+)\)/); if (t && p.name) c.ctor.set(p.name.getText(sf), t[1]); } }
        }
        classes.set(node.name.text, c);
      }
      if (ts.isFunctionDeclaration(node) && node.name && node.body) addName(node.name.text, { text: node.body.getText(sf), file: rel, line: line(node), owner: null });
      if (ts.isVariableDeclaration(node) && node.name && ts.isIdentifier(node.name) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) addName(node.name.text, { text: node.initializer.getText(sf), file: rel, line: line(node), owner: null });
      if ((ts.isMethodDeclaration(node) || ts.isPropertyAssignment(node)) && ts.isObjectLiteralExpression(node.parent) && node.name) {
        const fn = ts.isMethodDeclaration(node) ? node.body : (node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) ? node.initializer : null);
        if (fn) addName(node.name.getText(sf), { text: fn.getText(sf), file: rel, line: line(node), owner: "(object)" });
        else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.initializer) && node.initializer.text !== node.name.getText(sf)) addName(node.name.getText(sf), { text: `${node.initializer.text}()`, file: rel, line: line(node), owner: "(alias)", alias: node.name.getText(sf) });
      }
      ts.forEachChild(node, (c) => visit(c, owner));
    };
    visit(sf, null);
  }
  // node:crypto `verify` imported under another name (import { verify as verifySig } from "node:crypto") counts as a crypto-level check
  const cryptoAliases = new Set();
  for (const f of files) { const t = readFileSync(f, "utf8"); for (const m of t.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](?:node:)?crypto["']/g)) for (const a of m[1].matchAll(/\bverify\s+as\s+(\w+)/g)) cryptoAliases.add(a[1]); }
  const ALIAS_RE = cryptoAliases.size ? new RegExp("\\b(" + [...cryptoAliases].join("|") + ")\\s*\\(") : null;
  // ---- verification search with a call chain
  const memo = new Map();
  function verifies(text, cls, depth, seen) {
    const direct = text.match(VERIFY_RE) ?? (PKG_RE ? text.match(PKG_RE) : null) ?? (ALIAS_RE ? text.match(ALIAS_RE) : null);
    if (direct) return [{ via: direct[0].replace(/\s*\($/, "") }];
    if (depth <= 0) return null;
    const calls = [];
    const am = /^([A-Za-z_$][\w$]*)\(\)$/.exec(text);
    if (am) { const cand = (byName.get(am[1]) ?? []).filter((x) => !x.alias); for (const rec of cand) { const r = verifies(rec.text, rec.owner ? classes.get(rec.owner) : null, depth - 1, seen); if (r) return [{ via: `${am[1]} (${rec.file}:${rec.line})` }, ...r]; } return null; }
    for (const m of text.matchAll(/this\.(\w+)\??\.(\w+)\s*\(/g)) calls.push({ prop: m[1], name: m[2] });
    for (const m of text.matchAll(/this\.(\w+)\s*\(/g)) calls.push({ self: true, name: m[1] });
    for (const m of text.matchAll(/(?<![.\w$])([a-zA-Z_$][\w$]{5,})\s*\(/g)) calls.push({ name: m[1] });
    for (const m of text.matchAll(/(?<!this)\.([a-zA-Z_$][\w$]{5,})\s*\(/g)) calls.push({ name: m[1], loose: true });
    for (const c of calls) {
      let targets = [];
      if (!c.prop && !c.self && cfg.injections?.[c.name]) { const inj = (byName.get(cfg.injections[c.name]) ?? []).filter((x) => !x.alias); if (inj.length) targets = inj.map((rec) => ({ rec, cls: null, via: `${c.name} = ${cfg.injections[c.name]} (injected)` })); }
      if (!targets.length && cls?.aliasOf) { /* noop */ }
      if (c.prop && cls?.ctor.get(c.prop) && classes.get(cls.ctor.get(c.prop))) { const t = classes.get(cls.ctor.get(c.prop)); const m = t.methods.get(c.name); if (m) targets = [{ rec: m, cls: t }]; }
      else if (c.self && cls?.methods.get(c.name)) targets = [{ rec: cls.methods.get(c.name), cls }];
      else if (targets.length) { /* injected */ }
      else if (!STOP.has(c.name)) { const cand = byName.get(c.name) ?? []; if (cand.length && (cand.length <= 2 || (/^verify/i.test(c.name) && cand.length <= 8))) targets = cand.map((rec) => ({ rec, cls: rec.owner ? classes.get(rec.owner) : null })); }
      for (const t of targets) {
        const key = `${t.rec.file}:${t.rec.line}:${t.rec.alias ?? ""}`;
        if (seen.has(key)) continue; seen.add(key);
        let r = memo.get(key);
        if (r === undefined) { r = verifies(t.rec.text, t.cls, depth - 1, seen); memo.set(key, r); }
        if (r) return [{ via: t.via ? `${t.via} (${t.rec.file}:${t.rec.line})` : `${t.rec.owner ? t.rec.owner + "." : ""}${c.name} (${t.rec.file}:${t.rec.line})` }, ...r];
      }
    }
    return null;
  }
  const guardVerifies = (g) => { const c = classes.get(g); const m = c?.methods.get("canActivate"); if (!m) return null; const r = verifies(m.text, c, 5, new Set()); return r ? [{ via: `${g}.canActivate (${m.file}:${m.line})` }, ...r] : null; };
  // ---- routes
  const routes = [];
  const decoNames = (node, sf) => (ts.getDecorators?.(node) ?? []).map((d) => d.getText(sf));
  for (const [cname, c] of classes) {
    const cd = decoNames(c.node, c.sf);
    const ctl = cd.find((d) => d.startsWith("@Controller"));
    if (!ctl) continue;
    const base = (ctl.match(/['"`]([^'"`]*)['"`]/) ?? [, ""])[1];
    const classGuards = cd.filter((d) => d.startsWith("@UseGuards")).flatMap((d) => d.replace(/@UseGuards\(|\)$/g, "").split(",").map((x) => x.trim()));
    const classPublic = cd.some((d) => /^@Public\(/.test(d));
    for (const m of c.node.members) {
      if (!ts.isMethodDeclaration(m) || !m.body) continue;
      const md = decoNames(m, c.sf);
      const rd = md.find((d) => ROUTE_DECOS.has((d.match(/^@(\w+)/) ?? [])[1]));
      if (!rd) continue;
      const method = rd.match(/^@(\w+)/)[1].toUpperCase();
      const sub = (rd.match(/['"`]([^'"`]*)['"`]/) ?? [, ""])[1];
      const path = ("/" + base + "/" + sub).replace(/\/+/g, "/").replace(/(.)\/$/, "$1");
      const guards = [...classGuards, ...md.filter((d) => d.startsWith("@UseGuards")).flatMap((d) => d.replace(/@UseGuards\(|\)$/g, "").split(",").map((x) => x.trim()))];
      const isPublic = classPublic || md.some((d) => /^@Public\(/.test(d));
      const params = m.parameters.map((p) => p.getText(c.sf)).join(" ");
      const userSession = cfg.auth === "controller-guards" ? guards.some((g) => cfg.userGuards.includes(g)) : !isPublic;
      routes.push({ method, path, file: c.file, line: c.sf.getLineAndCharacterOfPosition(m.getStart(c.sf)).line + 1, handler: `${cname}.${m.name.getText(c.sf)}`, guards, isPublic, userSession, sigHeader: SIG_HEADER_RE.test(params + m.body.getText(c.sf)), body: m.body.getText(c.sf), cls: c });
    }
  }
  // radiology / dental custom routers: add("POST", "/x", handler, auth) and r()/w() helpers
  if (cfg.auth === "router-flag") for (const f of files) {
    const t = readFileSync(f, "utf8"); const rel = relative(repo.path, f);
    for (const m of t.matchAll(/\badd\(\s*"(GET|POST|PUT|PATCH|DELETE)"\s*,\s*"([^"]+)"\s*,/g)) {
      // capture the rest of the call (handler and auth flag) by balanced parentheses
      let i = m.index + m[0].length, depth = 1, s = i; for (; i < t.length && depth; i++) { if (t[i] === "(") depth++; else if (t[i] === ")") depth--; }
      const rest = t.slice(s, i - 1);
      const authFalse = /,\s*false\s*$|auth:\s*false/.test(rest.trim());
      // a route the server dispatches before the router (raw-body callbacks): `route.path === "<path>"` block in the same file
      const pre = t.indexOf(`route.path === "${m[2]}"`);
      const body = pre >= 0 ? rest + "\n" + t.slice(pre, pre + 800) : rest;
      routes.push({ method: m[1], path: m[2], file: rel, line: t.slice(0, m.index).split("\n").length, handler: rest.slice(0, 80).replace(/\s+/g, " "), guards: [], isPublic: authFalse, userSession: !authFalse, sigHeader: SIG_HEADER_RE.test(body), body, cls: null });
    }
  }
  // ---- classify
  const rows = [];
  for (const r of routes) {
    const inPrefix = cfg.prefixes.some((re) => re.test(r.path));
    const crossProduct = (inPrefix && !r.userSession) || (r.sigHeader && !r.userSession);
    let chain = null, mechanism = null;
    for (const g of r.guards) { const v = guardVerifies(g); if (v) { chain = v; mechanism = `guard ${g}`; break; } }
    if (!chain) { const v = verifies(r.body, r.cls, 5, new Set()); if (v) { chain = v; mechanism = "handler call path"; } }
    const handshake = r.method === "GET" && /webhooks?\//.test(r.path) && /hub\.(challenge|verify_token|mode)|verify_?token|challenge/i.test(r.body + (r.cls ? [...r.cls.methods.values()].map((x) => x.text).join(" ") : ""));
    if (crossProduct && !chain && handshake) mechanism = "subscription handshake (GET echoes a challenge after a verify-token compare; carries no payload)";
    rows.push({ method: r.method, path: r.path, source: `${r.file}:${r.line}`, handler: r.handler, guards: r.guards, userSession: r.userSession, crossProduct, inManifestPrefix: inPrefix, signatureVerified: !!chain, mechanism, chain: chain ? chain.map((x) => x.via) : [], status: !crossProduct ? (inPrefix ? "USER_SESSION_NOT_CROSS_PRODUCT" : "NOT_CROSS_PRODUCT") : chain ? "VERIFIED" : handshake ? "HANDSHAKE_NO_PAYLOAD" : "NO_SIGNATURE_VERIFICATION_FOUND" });
  }
  out.products[repoId] = { commit: null, routes: rows.length, crossProduct: rows.filter((x) => x.crossProduct).length, verified: rows.filter((x) => x.status === "VERIFIED").length, missing: rows.filter((x) => x.status === "NO_SIGNATURE_VERIFICATION_FOUND").length, handshakes: rows.filter((x) => x.status === "HANDSHAKE_NO_PAYLOAD").length, rows: rows.filter((x) => x.crossProduct || x.inManifestPrefix) };
}
mkdirSync(join(WORKSPACE, "platform/traceability/evidence"), { recursive: true });
writeFileSync(join(WORKSPACE, "platform/traceability/evidence/inbound-routes.json"), JSON.stringify(out, null, 1) + "\n");
for (const [k, v] of Object.entries(out.products)) console.log(k, `routes ${v.routes}, cross-product ${v.crossProduct}, verified ${v.verified}, handshakes ${v.handshakes}, missing ${v.missing}`);
console.log("package verifiers", [...PKG_VERIFIERS].join(","));
out.packageVerifiers = [...PKG_VERIFIERS].sort();
