#!/usr/bin/env node
// Architecture fitness check for the engine / event / flow traceability registries (additive, flag-free, no network, no dependencies).
//   node platform/traceability/check.mjs          -> exit 1 on any violation
// It fails when:
//   R1 an engine E01..E50 is missing from the Phase 0 inventory or from any of the registries
//   R2 a registered event (contracts index on disk) is missing from the producer/consumer/contract registries, or has no owner engine
//   R3 an emitted-but-unregistered name has no documented classification
//   R4 a wire-live event has no consumer handler and is not in the ratchet baseline (new violation)
//   R5 a registered event has no emission site and is not in the ratchet baseline (new violation)
//   R6 a package or module cycle exists (live recompute of platform/engines imports; recorded package graph)
//   R7 the committed registries are stale against the contracts index or the inventory on disk
//   R8 an emitted-but-unregistered event name (not noise) is new against the ratchet (fitness-baseline.json unregisteredEmitted), or a ratchet entry is stale
//   R9 contract pin drift regresses: a product's @kiorex/contracts pin is older than its ratchet entry, a product is missing from the ratchet, or a pin is newer than the index
//   R11 a cross-product inbound route (inbound-route-registry.json) has no signature verification on its call path and is not in the
//       ratchet (fitness-baseline.json inboundWithoutSignature), a ratchet entry is stale, or a manifest product is missing from the registry
//   R12 engine adoption: a required engine x product cell is missing without a REAL_GAP classification (curated/adoption-classification.mjs),
//       a cell recorded as adopted in fitness-baseline.json `adoption` is no longer adopted (regression) or a new adoption is not yet
//       recorded (ratchet up), or a NEW local re-implementation of a shared @kiorex/engines function appears (`localDuplicates`)
//   R10 runtime e2e results are inconsistent: the matrix's xpRun is not the committed xp-run-results.json run, a flow label disagrees with its tests, or a scenario claims
//       LOCAL_E2E_TESTED with failed or skipped tests (a skipped or failed test is never a pass)
// The baseline (fitness-baseline.json) is a RATCHET of the present, documented state with gap ids. It may only shrink: an entry that
// is no longer a violation must be removed (the check fails on a stale baseline entry), and a new violation fails. It is not a waiver.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tarjan } from "./lib/graph.mjs";
import { flowVerdicts } from "./lib/xp-results.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WS = join(HERE, "../..");
const j = (p) => JSON.parse(readFileSync(p, "utf8"));


export function runChecks({ live = true, data = null } = {}) {
  const reg = (n) => data?.[n] ?? j(join(HERE, n));
  const failures = [], notes = [];
  const fail = (rule, msg) => failures.push(`${rule}: ${msg}`);
  const engines = reg("engine-registry.json"), prod = reg("engine-product-map.json"), ready = reg("engine-readiness-matrix.json"), graph = reg("engine-dependency-graph.json");
  const producers = reg("event-producer-registry.json"), consumers = reg("event-consumer-registry.json"), matrix = reg("event-contract-matrix.json"), flows = reg("user-flow-registry.json"), e2e = reg("e2e-coverage-matrix.json");
  const baseline = reg("fitness-baseline.json");
  const wanted = Array.from({ length: 50 }, (_, i) => `E${String(i + 1).padStart(2, "0")}`);

  // R1 engines
  const invPath = join(WS, "_docs/phase0/engine-inventory.json");
  const inv = existsSync(invPath) ? j(invPath).engines.map((e) => e.id) : null;
  for (const id of wanted) {
    if (inv && !inv.includes(id)) fail("R1", `${id} missing from _docs/phase0/engine-inventory.json`);
    if (!engines.engines.some((e) => e.engineId === id)) fail("R1", `${id} missing from engine-registry.json`);
    if (!ready.engines.some((e) => e.engineId === id)) fail("R1", `${id} missing from engine-readiness-matrix.json`);
    const rows = prod.rows.filter((r) => r.engineId === id);
    if (rows.length !== 8) fail("R1", `${id} has ${rows.length} product rows in engine-product-map.json (expected 8)`);
    if (!graph.nodes.includes(id)) fail("R1", `${id} missing from engine-dependency-graph.json`);
  }
  for (const e of engines.engines) { if (!wanted.includes(e.engineId)) fail("R1", `registry has unknown engine ${e.engineId}`); if (!e.owner) fail("R1", `${e.engineId} has no owner field (use NEEDS_HUMAN rather than empty)`); }
  const LABELS = new Set(ready._audit.labels);
  for (const e of ready.engines) for (const [k, v] of Object.entries(e.dimensions)) { const label = typeof v === "string" ? v : v?.label; if (label && !LABELS.has(label)) fail("R1", `${e.engineId} dimension ${k} uses unknown label ${label}`); }
  for (const r of prod.rows) if (r.adoptionStatus === "BUILT" && !(r.adapterPath?.length)) fail("R1", `${r.engineId}/${r.productId} says BUILT with no adapter path`);

  // R2 events vs contracts index on disk
  const idxPath = [join(WS, "kiorex-contracts/events/index.json")].find(existsSync);
  // Remote-tip mode (G-P2-03): when the shared contracts checkout lags its upstream, read the index and schema list from @{u} with git
  // (read-only, the working tree is never touched), so a stale checkout cannot fail or pass R2/R7/R9.
  const cdir = join(WS, "kiorex-contracts");
  let idxJson = null, schemaFiles = null, idxSource = "working tree";
  if (idxPath) {
    try {
      const git = (...a) => execFileSync("git", ["-C", cdir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 });
      if (Number(git("rev-list", "--count", "HEAD..@{u}").trim()) > 0) { idxJson = JSON.parse(git("show", "@{u}:events/index.json")); schemaFiles = new Set(git("ls-tree", "--name-only", "@{u}", "events/").split("\n").filter((f) => f.endsWith(".schema.json")).map((f) => f.replace(/^events\//, "").replace(".schema.json", ""))); idxSource = "upstream @{u} (local checkout lags)"; }
    } catch { /* not a git checkout or no upstream: use the working tree */ }
    idxJson ??= j(idxPath);
    schemaFiles ??= new Set(readdirSync(join(WS, "kiorex-contracts/events")).filter((f) => f.endsWith(".schema.json")).map((f) => f.replace(".schema.json", "")));
    notes.push(`contracts index read from the ${idxSource}`);
  }
  const names = (r) => new Set(r.events.map((e) => e.eventType));
  const regNames = names(producers);
  for (const [label, r] of [["consumer", consumers], ["contract-matrix", matrix]]) { const n = names(r); for (const t of regNames) if (!n.has(t)) fail("R2", `${t} missing from event-${label}-registry`); }
  if (idxPath && live) {
    const idx = idxJson.events.map((e) => e.type);
    for (const t of idx) if (!regNames.has(t)) fail("R7", `contracts index has ${t} but the registries do not (rerun platform/traceability/build.mjs)`);
    for (const t of regNames) if (!idx.includes(t)) fail("R7", `registries list ${t} but the contracts index on disk does not`);
    const dup = idx.filter((t, i) => idx.indexOf(t) !== i); for (const t of dup) fail("R2", `duplicate event name ${t} in contracts index`);
    for (const e of idxJson.events) if (!schemaFiles.has(e.file ?? e.type)) fail("R2", `${e.type} has no schema file`);
  } else notes.push("contracts index not on disk: live R2/R7 skipped");
  for (const e of producers.events) if (!e.ownerEngine) fail("R2", `${e.eventType} has no owner engine`);
  if (inv && live) { const invNow = j(invPath).engines.filter((e) => /^E\d\d$/.test(e.id)).map((e) => `${e.id}:${e.name}`).sort().join("|"); const regNow = engines.engines.map((e) => `${e.engineId}:${e.canonicalName}`).sort().join("|"); if (invNow !== regNow) fail("R7", "engine names differ from the inventory (rerun build.mjs)"); }

  // R3 unregistered emissions
  for (const u of producers.unregisteredEmitted) if (!u.noise && /UNCLASSIFIED/.test(u.classification)) fail("R3", `${u.repo} emits unregistered ${u.type} with no documented classification`);

  // R4 required consumer without handler, R5 no emission (ratchet)
  const miss = new Set(consumers.events.filter((e) => e.requiredConsumerMissing?.length).map((e) => e.eventType));
  for (const t of miss) if (!baseline.requiredConsumerWithoutHandler.includes(t)) fail("R4", `${t} is wire-live with no Kiorex handler and is not in fitness-baseline.json`);
  for (const t of baseline.requiredConsumerWithoutHandler) if (!miss.has(t)) fail("R4", `stale baseline entry ${t}: no longer a violation, remove it from fitness-baseline.json`);
  const noEmit = new Set(producers.events.filter((e) => e.emissionStatus === "NO_EMISSION_SITE_FOUND").map((e) => e.eventType));
  for (const t of noEmit) if (!baseline.registeredWithoutEmissionSite.includes(t)) fail("R5", `${t} is registered with no emission site and is not in fitness-baseline.json`);
  for (const t of baseline.registeredWithoutEmissionSite) if (!noEmit.has(t)) fail("R5", `stale baseline entry ${t}: it now has an emission site, remove it from fitness-baseline.json`);

  // R6 cycles
  const c = graph.cycles;
  for (const k of ["packageCyclesRuntime", "packageCyclesIncludingDev", "engineModuleImportCycles", "radiologyFamilyPackageCycles"]) if ((c[k] ?? []).length) fail("R6", `${k}: ${JSON.stringify(c[k])}`);
  const engDir = join(WS, "platform/engines");
  if (live && existsSync(engDir)) {
    const mods = readdirSync(engDir).filter((f) => f.endsWith(".ts")).map((f) => f.replace(/\.ts$/, ""));
    const edges = [];
    for (const m of mods) for (const x of readFileSync(join(engDir, m + ".ts"), "utf8").matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']\.\/([\w-]+)(?:\.ts)?["']/g)) if (x[1] !== m) edges.push([m, x[1]]);
    for (const cyc of tarjan(mods, edges)) fail("R6", `import cycle among platform/engines modules: ${cyc.join(" <-> ")}`);
  }
  // R8 unregistered emitted events: ratchet
  if (baseline.unregisteredEmitted) {
    const now = new Set(producers.unregisteredEmitted.filter((u) => !u.noise).map((u) => `${u.repo}:${u.type}`));
    for (const k of now) if (!baseline.unregisteredEmitted.includes(k)) fail("R8", `${k} is emitted but not registered in kiorex-contracts and not in the fitness-baseline ratchet (register it or record an ADR)`);
    for (const k of baseline.unregisteredEmitted) if (!now.has(k)) fail("R8", `stale baseline entry ${k}: it is registered or no longer emitted, remove it from fitness-baseline.json`);
  }
  // R9 contract pin drift: ratchet per product (a pin may move forward, never back)
  if (baseline.contractPins) {
    const ver = (s) => (String(s ?? "").match(/(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number);
    const cmp = (a, b) => { for (let i = 0; i < 3; i++) { if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0); } return 0; };
    const idxVer = idxJson ? ver(idxJson.version) : null;
    for (const [product, deps] of Object.entries(prod.pinned ?? {})) {
      const pin = deps?.["@kiorex/contracts"]; if (!pin) continue;
      const v = ver(pin); const base = baseline.contractPins[product];
      if (!base) { fail("R9", `${product} pins @kiorex/contracts ${v.join(".")} and has no ratchet entry in fitness-baseline.json contractPins`); continue; }
      if (cmp(v, ver(base)) < 0) fail("R9", `${product} contracts pin went BACK from ${base} to ${v.join(".")}`);
      if (idxVer?.length && cmp(v, idxVer) > 0) fail("R9", `${product} pins contracts ${v.join(".")}, newer than the index on disk ${idxVer.join(".")}`);
      if (idxVer?.length && cmp(v, idxVer) < 0) notes.push(`contracts pin drift: ${product} ${v.join(".")} < index ${idxVer.join(".")}`);
    }
  }
  // R10 runtime results integrity
  const xpPath = join(HERE, "xp-run-results.json");
  const run = data ? data["xp-run-results.json"] ?? null : existsSync(xpPath) ? j(xpPath) : null;
  if (run) {
    if (e2e.xpRun?.runId !== run.runId) fail("R10", `e2e-coverage-matrix xpRun (${e2e.xpRun?.runId ?? "none"}) is not the committed run ${run.runId} (rerun e2e/xp/report.mjs or build.mjs)`);
    const t = run.totals; if (t.tests !== t.passed + t.failed + t.skipped || t.tests !== run.tests.length) fail("R10", "xp-run-results totals do not add up");
    const fv = flowVerdicts(run);
    for (const [f, x] of Object.entries(fv)) if (e2e.xpRun && e2e.xpRun.flows?.[f]?.label !== x.label) fail("R10", `${f} is labelled ${e2e.xpRun.flows?.[f]?.label} in the matrix but ${x.label} by its tests`);
    for (const s of e2e.scenarios) if (s.evidenceLabel === "LOCAL_E2E_TESTED" && (!s.runtime || s.runtime.failed || s.runtime.skipped)) fail("R10", `${s.flow} "${s.scenario}" claims LOCAL_E2E_TESTED without a clean runtime row`);
    for (const e of ready.engines) { const c = e.dimensions.crossProductE2E; if (c && c.label === "LOCAL_E2E_TESTED" && c.flowsNotPassed?.length) fail("R10", `${e.engineId} crossProductE2E claims LOCAL_E2E_TESTED with flows not passed`); }
    notes.push(`xp run ${run.runId}: ${t.passed}/${t.tests} passed, ${t.failed} failed, ${t.skipped} skipped`);
  }

  // flows sanity: every stage endpoint resolved, every flow event registered
  for (const f of flows.flows) for (const s of f.stages) { for (const ep of s.endpoints) if (!ep.resolved) fail("R2", `${f.flowId}/${s.id} endpoint ${ep.method} ${ep.path} did not resolve`); for (const ev of s.events) if (!regNames.has(ev)) fail("R2", `${f.flowId}/${s.id} names unregistered event ${ev}`); }
  if (flows.flows.length !== 6) fail("R2", `expected six flows, found ${flows.flows.length}`);
  if (!e2e.scenarios.length) fail("R2", "e2e-coverage-matrix has no scenarios");
  // R11 inbound signature verification
  const inbound = data?.["inbound-route-registry.json"] ?? (existsSync(join(HERE, "inbound-route-registry.json")) ? j(join(HERE, "inbound-route-registry.json")) : null);
  if (!inbound) fail("R11", "inbound-route-registry.json is missing (run scan-inbound.mjs then build.mjs)");
  else {
    const allowed = new Set(baseline.inboundWithoutSignature ?? []);
    const seen = new Set();
    for (const id of ["kiorly-clinic", "kiorex-platform", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental"]) if (!inbound.products[id]) fail("R11", `${id} missing from inbound-route-registry.json`);
    let n = 0;
    for (const [id, p] of Object.entries(inbound.products)) for (const r of p.rows) {
      if (!r.crossProduct) continue; n++;
      const key = `${id} ${r.method} ${r.path}`;
      if (r.status === "VERIFIED" && !(r.chain?.length)) fail("R11", `${key} says VERIFIED without a call chain`);
      if (r.status === "NO_SIGNATURE_VERIFICATION_FOUND") { seen.add(key); if (!allowed.has(key)) fail("R11", `${key} (${r.source}) is a cross-product route with no signature verification on its call path`); }
      if (r.status === "HANDSHAKE_NO_PAYLOAD" && r.method !== "GET") fail("R11", `${key} is classed as a handshake but is not a GET`);
    }
    for (const k of allowed) if (!seen.has(k)) fail("R11", `stale baseline entry ${k}: it now verifies a signature, remove it from fitness-baseline.json inboundWithoutSignature`);
    notes.push(`inbound cross-product routes ${n}, without signature (ratchet) ${seen.size}`);
  }
  // R12 adoption ratchet
  {
    const adoptedNow = {}; const missingUnclassified = [];
    for (const e of ready.engines) { const a = e.dimensions.adoption; adoptedNow[e.engineId] = [...(a.adoptedProducts ?? [])].sort(); for (const g of a.realGaps ?? []) if (g.class !== "REAL_GAP") missingUnclassified.push(`${e.engineId}:${g.product}`); }
    for (const k of missingUnclassified) fail("R12", `${k} is a required engine cell with no adoption and no REAL_GAP or NOT_REQUIRED classification (curated/adoption-classification.mjs)`);
    const base = baseline.adoption;
    if (!base) fail("R12", "fitness-baseline.json has no `adoption` ratchet");
    else for (const [eng, now] of Object.entries(adoptedNow)) {
      const was = base[eng] ?? [];
      for (const p of was) if (!now.includes(p)) fail("R12", `${eng}:${p} regressed: it was adopted and is not any more`);
      for (const p of now) if (!was.includes(p)) fail("R12", `${eng}:${p} is newly adopted: record it in fitness-baseline.json adoption (ratchet up)`);
    }
    const dupNow = new Set(Object.entries(prod.localDuplicates ?? {}).flatMap(([p, xs]) => xs.map((x) => `${p}:${x.module}.${x.name}:${x.file}`)));
    const dupBase = new Set(baseline.localDuplicates ?? []);
    for (const k of dupNow) if (!dupBase.has(k)) fail("R12", `new local re-implementation of a shared engine function: ${k} (adopt @kiorex/engines instead, or record a reviewed exception with an ADR)`);
    for (const k of dupBase) if (!dupNow.has(k)) fail("R12", `stale localDuplicates entry ${k}: it is gone, remove it from fitness-baseline.json`);
    // role signatures: local code that does a shared engine's job under any name (CSV and XLSX writers today)
    const roleNow = new Set(Object.entries(prod.localRoleDuplicates ?? {}).flatMap(([p, xs]) => xs.map((x) => `${p}:${x.role}:${x.file}`)));
    const roleBase = new Set(baseline.localRoleDuplicates ?? []);
    for (const k of roleNow) if (!roleBase.has(k)) fail("R12", `new local ${k.split(":")[1]} (role signature) at ${k}: use @kiorex/engines instead, or record a reviewed exception with an ADR`);
    for (const k of roleBase) if (!roleNow.has(k)) fail("R12", `stale localRoleDuplicates entry ${k}: it is gone, remove it from fitness-baseline.json`);
    notes.push(`adoption cells ${Object.values(adoptedNow).reduce((a, x) => a + x.length, 0)}, REAL_GAP ${ready.engines.reduce((a, e) => a + (e.dimensions.adoption.realGaps?.length ?? 0), 0)}, local duplicates ${dupNow.size}`);
  }
  notes.push(`engines ${engines.engines.length}/50, events ${producers.events.length}, flows ${flows.flows.length}, baseline: ${baseline.requiredConsumerWithoutHandler.length} required-consumer, ${baseline.registeredWithoutEmissionSite.length} no-emission`);
  return { failures, notes };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { failures, notes } = runChecks({ live: true });
  for (const n of notes) console.log("note:", n);
  if (failures.length) { console.error(`FAIL (${failures.length})`); for (const f of failures) console.error(" -", f); process.exit(1); }
  console.log("traceability fitness: OK");
}
