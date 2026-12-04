#!/usr/bin/env node
// Builds the nine traceability registries from scanned evidence + curated inputs. Read-only on every audited repo.
//   TRACE_SNAPSHOT=<dir from snapshot.mjs> node platform/traceability/build.mjs
// Inputs : evidence/*.json (scan-*.mjs), curated/*.mjs, _docs/phase0/engine-inventory.json, kiorex-contracts (events index, flags, schemas)
// Outputs: platform/traceability/*.json (committed) and evidence/discrepancies.json
// Nothing here marks anything complete: every status carries one of the evidence labels PLANNED, BUILT, FIXTURE_TESTED, SIMULATED,
// LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE and defaults to UNVERIFIED.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { WORKSPACE, SNAP, SNAPSHOT_MANIFEST, CONTRACTS_DIR, REPOS } from "./lib/repos.mjs";
import { ENGINES, ALL, PRODUCT_NAMES } from "./curated/engine-defs.mjs";
import { EVENT_OWNERS, EXPECTED_CONSUMER_ENGINES } from "./curated/event-owners.mjs";
import { FLOWS, STATE_MODELS } from "./curated/flows.mjs";
import { CLASSIFICATION } from "./curated/adoption-classification.mjs";
import { READINESS, DEPLOYMENT, EVENT_DISPOSITIONS, GAPS, E2E_HISTORY, LABELS } from "./curated/readiness.mjs";
import { tarjan } from "./lib/graph.mjs";
import { FAILURE_RUNS } from "./curated/failure-runs.mjs";

const OUT = join(WORKSPACE, "platform/traceability");
const ev = (n) => JSON.parse(readFileSync(join(OUT, "evidence", n), "utf8"));
const E = ev("event-scan.json"), AD = ev("adoption-scan.json"), RT = ev("routes.json").routes, PG = ev("package-graph.json"), TI = ev("test-index.json").tests;
const wsRoot = SNAP ? join(SNAP, "workspace-root") : WORKSPACE;
const inventory = JSON.parse(readFileSync(join(wsRoot, "_docs/phase0/engine-inventory.json"), "utf8"));
const index = JSON.parse(readFileSync(join(CONTRACTS_DIR, "events/index.json"), "utf8")).events;
const flagsCat = JSON.parse(readFileSync(join(CONTRACTS_DIR, "flags/catalogue.json"), "utf8"));
const snapOf = (id) => SNAPSHOT_MANIFEST?.find((m) => m.id === id) ?? null;
const commitOf = (id) => { const m = snapOf(id); return m ? { sha: m.short, ref: m.ref, localHead: m.localHead } : null; };
const AUDIT = { auditDate: "2026-12-01", mode: SNAP ? "remote-tip snapshot (git archive of origin/main; working trees untouched)" : "working checkouts", commits: Object.fromEntries((SNAPSHOT_MANIFEST ?? []).map((m) => [m.id, { sha: m.short, ref: m.ref, localHead: m.localHead }])), labels: LABELS, note: "Static analysis of source at the listed commits. No test, deployment or runtime was exercised by this audit unless a field says so; every unlisted claim is UNVERIFIED." };
const write = (name, obj) => writeFileSync(join(OUT, name), JSON.stringify({ _audit: AUDIT, ...obj }, null, 1) + "\n");
const fileText = (repoId, rel) => { const m = REPOS.find((r) => r.id === repoId); if (!m) return null; const p = join(m.path, rel); return existsSync(p) ? readFileSync(p, "utf8") : null; };
const lineOf = (t, i) => { let n = 1; for (let k = 0; k < i; k++) if (t.charCodeAt(k) === 10) n++; return n; };
const uniq = (a) => [...new Set(a)];
const REPO_OF_PRODUCER = { "kiorly-clinic": "kiorly-clinic", kiorex: "kiorex-platform", "kiorex-control-plane": "kiorex-platform", "kiorly-pharmacy": "kiorly-pharmacy", "kiorly-lab": "kiorly-lab", "kiorex-account": "kiorex-account", "kiorly-radiology": "kiorly-radiology", "kiorly-dental": "kiorly-dental" };
const GENERIC = new Set(["APPOINTMENT_CONFIRMED", "RESCHEDULED", "CANCELLED_BY_CLINIC", "CANCELLED_BY_PATIENT", "CHECKED_IN", "CHECK_IN_REVERTED", "COMPLETED", "NO_SHOW", "SLOTS_CHANGED", "WAITLIST_OFFER", "WAITLIST_OFFER_CREATED", "WAITLIST_OFFER_EXPIRED"]);
const UI = /(^|\/)(apps\/(web|mobile|ops|widget|dental-web)|components|hooks|theme)\//;
const discrepancies = [];
const disc = (d) => discrepancies.push(d);

// ---------- engine ownership of events
const ownerOf = {};
for (const [eng, evs] of Object.entries(EVENT_OWNERS)) for (const t of evs) { if (ownerOf[t]) disc({ kind: "duplicate-owner", event: t, engines: [ownerOf[t], eng] }); ownerOf[t] = eng; }
for (const e of index) if (!ownerOf[e.type]) disc({ kind: "event-without-owner-engine", event: e.type });
for (const t of Object.keys(ownerOf)) if (!index.some((e) => e.type === t)) disc({ kind: "owner-map-names-unregistered-event", event: t });

// ---------- webhook route table (Kiorex consumer): HANDLED vs ACK_ONLY
const wh = fileText("kiorex-platform", "apps/api/src/webhooks/webhooks.service.ts") ?? "";
const whRoute = { handled: new Map(), ackOnly: new Map(), bookingSet: new Set() };
{
  const bs = wh.match(/const BOOKING_EVENTS = new Set\(\[([^\]]*)\]\)/);
  if (bs) for (const m of bs[1].matchAll(/'([^']+)'/g)) whRoute.bookingSet.add(m[1]);
  const start = wh.indexOf("private async route(");
  const body = wh.slice(start);
  const re = /\n\s{6}((?:case '[^']+':\s*(?:\/\/[^\n]*)?\s*)+)([\s\S]*?)(?=\n\s{6}(?:case '|default:)|\n\s{4}\})/g;
  for (const m of body.matchAll(re)) {
    const labels = [...m[1].matchAll(/case '([^']+)'/g)].map((x) => x[1]);
    const text = m[2].replace(/\/\/[^\n]*/g, "").trim();
    const ack = /^return 'IGNORED';?$/.test(text);
    const lineNo = lineOf(wh, start + m.index);
    for (const l of labels) (ack ? whRoute.ackOnly : whRoute.handled).set(l, { line: lineNo, file: "apps/api/src/webhooks/webhooks.service.ts" });
  }
}
const PI_FILE = fileText("kiorex-platform", "apps/api/src/webhooks/patient-identity-events.ts") ?? "";

// ---------- schema facts
const PII_RE = /(name|phone|email|address|birth|dob|nationalid|ssn|diagnos|finding|note|comment|result|value|impression|body|text|message)/i;
const schemaInfo = (e) => {
  const p = join(CONTRACTS_DIR, "events", `${e.file ?? e.type}.schema.json`);
  if (!existsSync(p)) return { exists: false };
  const s = JSON.parse(readFileSync(p, "utf8"));
  const props = new Set();
  const walk = (o, d = 0) => { if (!o || typeof o !== "object" || d > 6) return; if (o.properties) for (const [k, v] of Object.entries(o.properties)) { props.add(k); walk(v, d + 1); } for (const k of ["items", "allOf", "anyOf", "oneOf", "then", "else"]) if (o[k]) (Array.isArray(o[k]) ? o[k] : [o[k]]).forEach((x) => walk(x, d + 1)); };
  walk(s);
  const names = [...props].filter((k) => !["aggregateType", "aggregateId"].includes(k));
  const risky = names.filter((k) => PII_RE.test(k));
  const strictness = JSON.stringify(s).includes('"additionalProperties":false') ? "closed (additionalProperties:false somewhere)" : "open";
  return { exists: true, id: s.$id ?? null, title: s.title ?? null, propertyCount: names.length, fieldsFlaggedForPrivacyReview: risky, strictness, hasExample: existsSync(join(CONTRACTS_DIR, "events/examples", `${e.file ?? e.type}.example.json`)) };
};

// ---------- producer / consumer evidence per event
const events = [];
const producerRows = [], consumerRows = [], matrixRows = [];
const loc = (s) => `${s.repo}:${s.rel}:${s.line}`;
for (const e of index) {
  const t = e.type;
  const declaredRepo = REPO_OF_PRODUCER[e.producer];
  const allDirect = E.producers.filter((p) => p.type === t || E.contracts.aliases[p.type] === t);
  const allInd = E.indirectProducers.filter((p) => p.type === t);
  const keep = (p) => !UI.test(p.rel);
  let direct = allDirect.filter((p) => p.repo === declaredRepo && keep(p));
  let ind = allInd.filter((p) => p.repo === declaredRepo && keep(p));
  if (GENERIC.has(t)) { // plain status words: accept only Clinic outbox mapper files (verified by hand)
    direct = direct.filter((p) => /messaging\/(appointment-outbox|outbox-event)|scheduling\/slot|waitlist|marketplace\//.test(p.rel));
    ind = ind.filter((p) => /messaging\/(appointment-outbox|outbox-event)|waitlist|scheduling\//.test(p.rel));
  }
  const other = uniq([...allDirect, ...allInd].filter((p) => p.repo !== declaredRepo && keep(p)).map((p) => p.repo)).sort();
  let status = direct.length ? "EMITTED_DIRECT_SITE" : ind.length ? "EMITTED_VIA_CONSTANT_OR_MAPPER" : other.length && !GENERIC.has(t) ? "OTHER_REPO_ONLY_UNVERIFIED_ROLE" : "NO_EMISSION_SITE_FOUND";
  const disp = EVENT_DISPOSITIONS[t];
  // consumers
  const cons = [];
  const reg = (c) => cons.push(c);
  for (const c of E.consumers.filter((x) => x.type === t && !UI.test(x.rel))) {
    if (GENERIC.has(t) && !/webhooks\/webhooks\.service/.test(c.rel)) continue; // status switches elsewhere are not event handlers
    if (c.repo === "kiorex-platform" && c.rel.endsWith("webhooks/webhooks.service.ts")) continue; // classified below
    reg({ consumerProduct: c.repo, handler: `${c.rel}:${c.line}`, form: c.form, disposition: "HANDLER_STATIC", verification: "STATIC_GREP" });
  }
  if (whRoute.bookingSet.has(t)) reg({ consumerProduct: "kiorex-platform", handler: "apps/api/src/webhooks/webhooks.service.ts BOOKING_EVENTS -> booking.applyEvent (booking-state.ts targetForEvent)", disposition: "HANDLED", verification: "STATIC_READ" });
  if (whRoute.handled.has(t)) reg({ consumerProduct: "kiorex-platform", handler: `apps/api/src/webhooks/webhooks.service.ts:${whRoute.handled.get(t).line} case '${t}'`, disposition: "HANDLED", verification: "STATIC_READ" });
  if (whRoute.ackOnly.has(t)) reg({ consumerProduct: "kiorex-platform", handler: `apps/api/src/webhooks/webhooks.service.ts:${whRoute.ackOnly.get(t).line} case '${t}' returns IGNORED`, disposition: PI_FILE.includes(`'${t}'`) ? "ACK_ONLY_CONTRACT_VALIDATED" : "ACK_ONLY", verification: "STATIC_READ" });
  const wireLive = e.status === "emitted" || e.status === "kiorly-extra";
  const hasHandled = cons.some((c) => /^(HANDLED|HANDLER_STATIC)$/.test(c.disposition));
  const hasAck = cons.some((c) => /^ACK/.test(c.disposition));
  const requiredConsumers = wireLive && declaredRepo !== "kiorex-platform" ? ["kiorex-platform"] : [];
  const reqMissing = requiredConsumers.filter((rc) => !cons.some((c) => c.consumerProduct === rc));
  const owner = ownerOf[t];
  const sch = schemaInfo(e);
  const row = { eventType: t, aliases: e.aliases ?? [], ownerEngine: owner, registryProducer: e.producer, contractStatus: e.status, aggregateType: e.aggregateType };
  producerRows.push({ ...row, schemaRef: `kiorex-contracts/events/${e.file ?? t}.schema.json`, contractVersion: E.contracts.version, productProducerRepo: declaredRepo, emissionStatus: status, sites: direct.slice(0, 6).map(loc), constantOrMapperSites: ind.slice(0, 4).map(loc), otherReposMentioningEmission: other, transactionBoundary: status.startsWith("EMITTED") ? (declaredRepo === "kiorex-account" ? "Passport event emitter (events.emit)" : "transactional outbox in the producing product (tx argument passed at the enqueue site where present)") : "UNVERIFIED", disposition: disp ?? null, evidenceLevel: status === "NO_EMISSION_SITE_FOUND" ? "UNVERIFIED" : "BUILT" });
  consumerRows.push({ ...row, requiredConsumers, consumers: cons, requiredConsumerMissing: reqMissing, expectedConsumerEngines: EXPECTED_CONSUMER_ENGINES[owner] ?? [], inboxDedupe: cons.some((c) => c.consumerProduct === "kiorex-platform") ? "KX: WebhookReceipt by eventId (webhooks.service receive); verified by static read" : "UNVERIFIED", failureHandling: cons.some((c) => c.consumerProduct === "kiorex-platform") ? "processing error drops the receipt so the producer retries; unknown types acknowledged (default IGNORED)" : "UNVERIFIED", disposition: disp ?? null });
  matrixRows.push({ ...row, schema: sch, actualProducerStatus: status, actualConsumers: uniq(cons.map((c) => `${c.consumerProduct}:${c.disposition}`)), expectedConsumerEngines: EXPECTED_CONSUMER_ENGINES[owner] ?? [], compatibility: e.aliases?.length ? `alias(es) ${e.aliases.join(",")} preserved` : "additive-only policy (contracts CHANGELOG)", piiClassification: sch.exists ? (sch.fieldsFlaggedForPrivacyReview.length ? `REVIEW: ${sch.fieldsFlaggedForPrivacyReview.join(",")}` : "NO_RISKY_FIELD_NAMES_DETECTED (name heuristic only)") : "UNVERIFIED", wireLive, restrictedBy: ["consent", "scope", "tenant routing"] });
  // discrepancy classification
  if (!sch.exists) disc({ kind: "missing-schema", event: t });
  if (status === "NO_EMISSION_SITE_FOUND" || status === "OTHER_REPO_ONLY_UNVERIFIED_ROLE") disc({ kind: "registered-without-emission-site", event: t, registryStatus: e.status, registryProducer: e.producer, otherRepos: other, disposition: disp ?? null });
  if (!cons.length) disc({ kind: "registered-without-consumer", event: t, registryStatus: e.status, registryProducer: e.producer, emission: status, wireLive, disposition: disp ?? null });
  if (reqMissing.length) disc({ kind: "required-consumer-without-handler", event: t, consumers: reqMissing, disposition: disp ?? null });
  const KIORLY = new Set(["kiorly-clinic", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental"]);
  const otherKiorlyDirect = uniq(allDirect.filter((p) => KIORLY.has(p.repo) && p.repo !== declaredRepo && !(e.producers ?? []).includes(p.repo) && keep(p) && p.method !== "(helper)" && !/helper/.test(p.method)).map((p) => p.repo));
  if (!GENERIC.has(t) && KIORLY.has(declaredRepo) && otherKiorlyDirect.length) disc({ kind: "producer-metadata-incomplete", event: t, registryProducer: e.producer, alsoEmittedBy: otherKiorlyDirect, note: "another Kiorly product has an emit site for this registered name (verify the producer list in the contracts index)" });
  events.push(t);
}

// duplicates / schema orphans
for (const d of E.duplicateTypeNames) disc({ kind: "duplicate-event-name", event: d });
for (const f of E.schemaFilesWithoutIndexEntry) disc({ kind: "orphan-schema-file", file: f });
for (const c of E.caseInsensitiveCollisions) disc({ kind: "case-insensitive-name-collision", names: c });
for (const s of E.sharedSchemaFiles) disc({ kind: "shared-schema-file", file: s.file, types: s.types });
if (Object.keys(E.contracts.aliases).length) disc({ kind: "alias-in-use", aliases: E.contracts.aliases, note: "wire alias preserved; consumers must accept both" });

// emitted but unregistered
const regSet = new Set(index.map((e) => e.type).concat(Object.keys(E.contracts.aliases)));
const unregMap = new Map();
for (const p of E.producers.filter((x) => !x.registered && x.type && !UI.test(x.rel))) { const k = `${p.repo}::${p.type}`; if (!unregMap.has(k)) unregMap.set(k, { type: p.type, repo: p.repo, sites: [] }); unregMap.get(k).sites.push(loc(p)); }
const unregistered = [];
for (const u of unregMap.values()) {
  const d = EVENT_DISPOSITIONS[u.type] ?? EVENT_DISPOSITIONS[`pattern:${u.repo}`] ?? null;
  // not events (3 Dec 2026): gtm.js is the Google Tag Manager dataLayer marker (kiorex-platform apps/web analytics); lab_result.held is the event field of a structured log line (lab-identity.service)
  if (!/^[A-Za-z][A-Za-z0-9_.]*$/.test(u.type) || /^(gtm\.js|lab_result\.held|start|complete|confirm|check_in|error|seat|authorized|error|push|REQUEST|REGISTERED|GATE|EXPIRY|TOGGLE|OTHER|REVIEW|APPROVE|STANDALONE|mark_incomplete|complete_acquisition|password_changed|rx_verify_access|demo_bk_dx|Appointment|CorporateAccount|CreditWallet|BookingAttended|BookingCancelled|BookingConfirmed|BookingInitiated|COUNSEL_BLOCKED|ComplaintFiled|MessageOptOut|PROVIDER_CHOSEN|PageError|PageSlow|PatientRegistered|ReferralInviteShared|SIGNUP_COMPLETED|STAGE_DORMANT|VISIT_COMPLETED|safety_alert\..*)$/.test(u.type)) { u.noise = true; }
  unregistered.push({ ...u, sites: u.sites.slice(0, 3), classification: u.noise ? "NOT_AN_EVENT_NAME (value matched near an enqueue call: status, action, aggregate or hook label)" : (d?.class ?? "UNCLASSIFIED_NEEDS_REVIEW"), rationale: d?.rationale ?? null });
}
const realUnreg = unregistered.filter((u) => !u.noise);
for (const u of realUnreg) disc({ kind: "emitted-but-unregistered", event: u.type, repo: u.repo, classification: u.classification, sites: u.sites });
// local-only domain events (declared in domain packages, never in contracts)
const localDomain = [];
for (const [pkgRepo, rel, label] of [["kiorly-radiology", "packages/radiology-domain/src/events.ts", "RADIOLOGY_EVENTS"], ["kiorly-dental", "packages/dental-domain/src/events.ts", "DENTAL_EVENTS"]]) {
  const t = fileText(pkgRepo, rel) ?? "";
  const body = t.slice(t.indexOf(`export const ${label}`));
  const names = [...body.slice(0, body.indexOf("} as const")).matchAll(/^\s{2}([A-Z][A-Za-z]+):/gm)].map((m) => m[1]);
  for (const n of names) localDomain.push({ event: n, declaredIn: `${pkgRepo}:${rel}`, registeredInContracts: regSet.has(n) });
}
for (const l of localDomain.filter((x) => !x.registeredInContracts)) disc({ kind: "domain-event-local-only-unregistered", event: l.event, declaredIn: l.declaredIn, note: "declared in the product domain package, emitted to the product outbox only; no contract and no Kiorex consumer (documented Phase 0 choice)" });
// platform outbox job types (signed REST commands)
const jobTypes = unregistered.filter((u) => u.repo === "kiorex-platform" && /^(kiorly|pay|nurse_lab)\./.test(u.type));

// ---------- tests by title (static pointers)
const testIdx = TI.map((t) => ({ ...t, file: t.file }));
const findTests = (re, pathRe, limit = 3) => testIdx.filter((t) => !t.skipped && re.test(t.title) && pathRe.test(t.file)).slice(0, limit).map((t) => `${t.file}:${t.line} "${t.title.slice(0, 90)}"`);

// ---------- routes resolution for flows
const routeKey = (r) => `${r.repo} ${r.method} ${r.path}`;
const routeMap = new Map(RT.map((r) => [routeKey(r), r]));
const flows = FLOWS.map((f) => {
  const stages = f.stages.map((s) => ({ ...s, anchors: undefined, endpoints: s.anchors.map((a) => { const r = routeMap.get(routeKey(a)); if (!r) { disc({ kind: "flow-anchor-unresolved", flow: f.flowId, stage: s.id, anchor: a }); return { ...a, resolved: false }; } return { repo: a.repo, method: a.method, path: a.path, source: `${r.file}:${r.line}`, resolved: true }; }), events: s.events.map((n) => { if (!regSet.has(n)) disc({ kind: "flow-event-unregistered", flow: f.flowId, event: n }); return n; }) }));
  const failurePaths = f.failures.map((x) => {
    const tests = findTests(x.test, x.paths);
    // G-P1-06: owner-reviewed pointers with a recorded run; each must resolve in the test index at the audited commit
    const runs = (FAILURE_RUNS[x.id] ?? []).flatMap((r) => {
      const hit = testIdx.find((t) => t.file === `${r.repo}:${r.file}` && t.title.startsWith(r.title));
      if (!hit) { disc({ kind: "failure-run-unresolved", flow: f.flowId, failurePath: x.id, repo: r.repo, file: r.file, title: r.title }); return []; }
      return [{ pointer: `${hit.file}:${hit.line} "${hit.title.slice(0, 90)}"`, repo: r.repo, commit: r.commit, ranAt: r.ranAt, result: r.result, suite: r.suite }];
    });
    const reviewed = runs.map((r) => r.pointer);
    const pointers = [...new Set([...reviewed, ...tests])];
    return { id: x.id, scenario: x.title, testPointers: pointers, reviewedPointers: reviewed, recordedRuns: runs,
      coverage: runs.length ? "REVIEWED_AND_RUN (owner-reviewed pointers with a recorded run; other products' parts may still be candidates)" : tests.length ? "CANDIDATE_POINTERS_UNREVIEWED (keyword match on titles; relevance not reviewed, nothing executed)" : "NO_CANDIDATE_TEST_FOUND",
      relevanceReview: runs.length ? `REVIEWED (${[...new Set(runs.map((r) => r.repo))].join(", ")})` : "NOT_DONE", status: runs.length && runs.every((r) => r.result === "PASS") ? "LOCAL_E2E_TESTED" : "UNVERIFIED" };
  });
  return { flowId: f.flowId, name: f.name, actors: f.actors, modes: f.modes, engines: f.engines, stages, transitions: stages.slice(1).map((s, i) => ({ from: stages[i].id, to: s.id })), events: uniq(stages.flatMap((s) => s.events)), failurePaths, safetyGates: f.safetyGates, intendedDiagram: f.intended.replace(/;/g, ","), asBuiltDiagram: f.asBuilt.replace(/;/g, ","), differencesAsBuiltVsIntended: f.differences, flags: [] };
});
const flowFlags = {
  "F2-appointment-booking": ["kiorex.marketplace", "clinic.kiorex_listing", "kiorex.pay_deposits"],
  "F3-erx": flagsCat.flags.filter((x) => /erx|rx/i.test(x.key)).map((x) => x.key),
  "F4-lab": flagsCat.flags.filter((x) => /^lab\./.test(x.key)).slice(0, 12).map((x) => x.key),
  "F5-radiology": flagsCat.flags.filter((x) => /radiology/i.test(x.key)).map((x) => x.key),
  "F6-payment": flagsCat.flags.filter((x) => /(pay|commission|credit)/i.test(x.key)).slice(0, 14).map((x) => x.key),
  "F1-registration": flagsCat.flags.filter((x) => /(identity|registration|onboarding|passport)/i.test(x.key)).map((x) => x.key),
};
for (const f of flows) { const have = new Set(flagsCat.flags.map((x) => x.key)); f.flags = (flowFlags[f.flowId] ?? []).filter((k) => have.has(k)).map((k) => { const d = flagsCat.flags.find((x) => x.key === k); return { key: k, class: d.class, launchLocked: d.launchLocked, defaultStateRef: "kiorex-contracts flags/catalogue.json defaultState" }; }); }
write("user-flow-registry.json", { flows, stateModels: STATE_MODELS, flagCatalogue: { count: flagsCat.flags.length, defaultState: flagsCat.defaultState } });

// ---------- engines
const invById = Object.fromEntries(inventory.engines.map((x) => [x.id, x]));
const engineExists = (m) => existsSync(join(wsRoot, "platform/engines", `${m}.ts`));
const pins = (repo) => AD.pinned[repo] ?? {};
const productRepo = { C: "kiorly-clinic", N: "kiorly-clinic", P: "kiorly-pharmacy", L: "kiorly-lab", R: "kiorly-radiology", D: "kiorly-dental", KX: "kiorex-platform", PP: "kiorex-account" };
const enginesPkgVersion = JSON.parse(readFileSync(join(wsRoot, "kiorex-engines/package.json") && existsSync(join(wsRoot, "kiorex-engines/package.json")) ? join(wsRoot, "kiorex-engines/package.json") : join(WORKSPACE, "kiorex-engines/package.json"), "utf8")).version;
const PKG_OF = { E16: "@kiorex/erx-core", E10: "@kiorex/patient-identity", E30: "@kiorex/pay-contract", E45: "@kiorex/contracts", E46: "@kiorex/contracts", E28: "@kiorly/field-visit" };
const pinVer = (repo, pkg) => { const v = (pins(repo)[pkg] ?? ""); return v ? v.replace(/.*-([0-9][0-9.]*)\.tgz/, "$1") : null; };
const registry = [], productMap = [], graphNodes = [], readiness = [];
for (const d of ENGINES) {
  const inv = invById[d.id];
  if (!inv) { disc({ kind: "engine-missing-from-inventory", engine: d.id }); continue; }
  const per = AD.engines[d.id] ?? {};
  const owned = Object.entries(EVENT_OWNERS[d.id] ? { x: EVENT_OWNERS[d.id] } : {}).flatMap(([, v]) => v);
  const sharedExisting = d.shared.filter(engineExists);
  for (const m of d.shared) if (!engineExists(m)) disc({ kind: "shared-module-missing", engine: d.id, module: m });
  const inventoryPathsFound = inv.paths.map((p) => ({ path: p, exists: !!(SNAP ? existsAny(p) : existsSync(join(WORKSPACE, p.replace(/^kiorly-clinics-management/, "../kiorly-clinics-management").replace(/^clinics-management/, "clinics-management")))) }));
  function existsAny(p) { const first = p.split("/")[0]; const alias = { "kiorly-clinics-management": "kiorly-clinic", "clinics-management": "kiorly-clinic" }[first] ?? first; const base = join(SNAP, alias); return existsSync(join(base, p.split("/").slice(1).join("/"))) || existsSync(join(SNAP, "workspace-root", p)); }
  registry.push({ engineId: d.id, canonicalName: inv.name, owningPackage: d.owner, codePaths: inv.paths, codePathsExistAtAuditedCommit: inventoryPathsFound, detectedLocations: Object.fromEntries(Object.entries(per).filter(([, c]) => c.srcApi + c.srcUi > 0).map(([p, c]) => [p, c.topDirs.map((x) => `${x.dir} (${x.files})`)])), interfaces: d.ports, ports: d.ports, stateOwner: d.stateOwner, persistenceBoundary: d.persistence, owner: "NEEDS_HUMAN (no named engineer owner is recorded in the repository)", phase: inv.phase, implementationStatus: inv.status, maturitySnapshot: { score: inv.finalScore, evidenceClass: inv.evidenceLevel }, referenceDependencies: d.deps, sharedModules: { names: sharedExisting, package: "@kiorex/engines", sourceVersion: enginesPkgVersion }, eventsOwned: EVENT_OWNERS[d.id] ?? [], eventsEmitsEvidence: (EVENT_OWNERS[d.id] ?? []).map((t) => ({ event: t, emission: producerRows.find((r) => r.eventType === t)?.emissionStatus })), eventNote: (EVENT_OWNERS[d.id] ?? []).length ? null : "No registered domain event is mapped to this engine: synchronous API / local contracts (master prompt section 6)", intendedFlows: d.flows, evidence: { inventoryNote: inv.note, testEvidence: inv.testEvidence, scanConfidence: "PATH_SIGNATURE (static; counts include noise)" }, labels: { implementation: inv.status === "MISSING" ? "PLANNED" : "BUILT", note: d.id === "E43" ? "reference primitive (@kiorex/engines rag) only; no indexed access-controlled RAG found" : undefined } });
  // product map: IMPORT_PROVEN (runtime import of a shared engine, KVF module or shared package) > PATH_SIGNATURE (>= 2 files) > missing.
  // Nurse is an edition of Clinic (ADR-031): its cell inherits the Clinic cell.
  const cellOf = (p) => {
    if (p === "N") { const c = cellOf("C"); return { ...c, basis: c.adoption === "BUILT" ? `INHERITED_FROM_CLINIC (ADR-031) / ${c.basis}` : c.basis, why: `Nurse is an edition of Clinic (ADR-031): ${c.why}` }; }
    const pr = AD.proven?.[d.id]?.[p]; const c = per[p]; const src = c ? c.srcApi + c.srcUi : 0; const repo = productRepo[p];
    if (pr) {
      const vers = new Set();
      for (const v of pr.via) { const pkg = v.startsWith("KVF:") ? "@kiorly/vertical-framework" : v.split(":")[0].replace(/^(@[^/]+\/[^/]+)\/.*$/, "$1"); const ver = pinVer(repo, pkg); vers.add(`${pkg} ${ver && ver !== "*" ? ver : pkg === "@kiorly/vertical-framework" && repo === "kiorly-radiology" ? AD.kvfVersion + " (workspace source)" : ver ?? "UNVERIFIED"}`); }
      return { adoption: "BUILT", basis: "IMPORT_PROVEN", why: `imports ${pr.via.join(", ")} in ${pr.files} file(s)`, version: [...vers].join("; "), files: pr.sample, src };
    }
    if (d.id === "E05" && AD.workspaceManifests?.[p]) return { adoption: "BUILT", basis: "WORKSPACE_MANIFEST", why: `vertical manifest registered in the workspace KVF registry (${AD.workspaceManifests[p]}, ADR-096)`, version: null, files: [AD.workspaceManifests[p]], src };
    if (src >= 2) return { adoption: "BUILT", basis: "PATH_SIGNATURE", why: `${src} source file(s) match the engine signature (no shared-package import)`, version: null, files: c.topDirs.slice(0, 3).map((x) => x.dir), src };
    const ct = AD.content?.[d.id]?.[p];
    if (ct && ct.files >= 2) return { adoption: "BUILT", basis: "CONTENT_SIGNATURE", why: `${ct.files} source file(s) carry the engine's code identifiers (product-local by design)`, version: null, files: ct.sample, src };
    if (src > 0) return { adoption: "UNVERIFIED", basis: "WEAK_PATH_SIGNATURE", why: `only ${src} matching file(s): weak signal, not counted as adoption`, version: null, files: c.topDirs.slice(0, 2).map((x) => x.dir), src };
    return { adoption: "UNVERIFIED", basis: "NONE", why: "no shared-package import and no path-signature match", version: null, files: [], src };
  };
  const cls = (p) => CLASSIFICATION[`${d.id}:${p}`] ?? null;
  const required = (p) => d.products.includes(p) && cls(p)?.class !== "NOT_REQUIRED";
  const cells = {};
  for (const p of ALL) {
    const c = per[p]; const x = (cells[p] = cellOf(p));
    let adoption = x.adoption;
    if (adoption !== "BUILT" && !required(p)) adoption = "NOT_APPLICABLE";
    const depl = DEPLOYMENT[p] ?? { status: "UNVERIFIED" };
    productMap.push({ engineId: d.id, productId: p, productName: PRODUCT_NAMES[p], required: required(p), adoptionStatus: adoption, adoptionBasis: x.why, basis: x.basis, confidence: x.basis.includes("IMPORT_PROVEN") ? "IMPORT_PROVEN" : x.basis.includes("PATH_SIGNATURE") ? "PATH_SIGNATURE" : "NONE", classification: cls(p), adapterPath: x.files, version: x.version, flag: null, deployedSha: depl.sha ?? "UNVERIFIED", deployment: depl.status, proof: { sourceFiles: c?.srcApi ?? 0, uiFiles: c?.srcUi ?? 0, testFiles: c?.tests ?? 0, testSample: c?.testSample ?? [], testsRun: "NOT_RUN_BY_THIS_AUDIT" } });
  }
  // readiness
  const rd = READINESS[d.id] ?? {};
  const reqProducts = d.products.filter((p) => required(p));
  const built = reqProducts.filter((p) => cells[p].adoption === "BUILT");
  const testsFound = reqProducts.reduce((a, p) => a + (per[p]?.tests ?? 0), 0);
  const testBacked = /^TESTED/.test(inv.evidenceLevel ?? "");
  const deployedProducts = built.filter((p) => ["DEPLOYED"].includes(DEPLOYMENT[p]?.status));
  readiness.push({ engineId: d.id, name: inv.name, dimensions: { build: d.id === "E43" ? "PLANNED" : built.length ? "BUILT" : "UNVERIFIED", adoption: { label: built.length === reqProducts.length ? "BUILT" : built.length ? "BUILT" : "PLANNED", adoptedProducts: built, requiredProducts: reqProducts, missingProducts: reqProducts.filter((p) => !built.includes(p)), notRequired: d.products.filter((p) => cls(p)?.class === "NOT_REQUIRED").map((p) => ({ product: p, reason: cls(p).reason })), realGaps: reqProducts.filter((p) => !built.includes(p)).map((p) => ({ product: p, ...(cls(p) ?? { class: "UNCLASSIFIED" }) })), basisByProduct: Object.fromEntries(reqProducts.map((p) => [p, cells[p].basis])) }, tests: testBacked ? "FIXTURE_TESTED" : testsFound ? "UNVERIFIED" : "PLANNED", testBasis: { inventoryEvidence: inv.evidenceLevel, testFilesFoundStatic: testsFound, ranByThisAudit: false }, e2e: rd.e2e ?? (d.flows.length ? "UNVERIFIED" : "NOT_APPLICABLE"), deployment: deployedProducts.length ? "DEPLOYED" : built.length ? "PLANNED" : "NOT_APPLICABLE", deployedIn: deployedProducts, signedInVerified: "UNVERIFIED", activation: rd.activation ?? "UNVERIFIED", clinical: rd.clinical ?? "NOT_APPLICABLE", vendor: rd.vendor ?? "NOT_APPLICABLE", legal: rd.legal ?? "NOT_APPLICABLE", ops: rd.ops ?? "UNVERIFIED" }, blockers: rd.blockers ?? [], nextAction: rd.next ?? "Run the engine's own suites in an isolated stack and record result, commit and timestamp", snapshotMaturity: inv.finalScore, notes: rd.notes ?? null });
}
write("engine-registry.json", { count: registry.length, engines: registry });
write("engine-product-map.json", { products: PRODUCT_NAMES, basisOrder: "IMPORT_PROVEN (runtime import of a shared engine module, KVF module or shared package) > WORKSPACE_MANIFEST (E05) > PATH_SIGNATURE (>= 2 files) > CONTENT_SIGNATURE (>= 2 files, product-local by design); Nurse inherits Clinic (ADR-031)", localDuplicates: AD.localDuplicates ?? {}, localRoleDuplicates: AD.localRoleDuplicates ?? {}, nameCollisions: AD.nameCollisions ?? {}, localDuplicatesNote: "Functions defined in product source under the exact name of an exported @kiorex/engines function (10+ characters): candidate re-implementations of a shared engine. Some are name collisions; each needs a look before it is moved. Ratchet: fitness-baseline.json localDuplicates.", kvfVersion: AD.kvfVersion, pinned: AD.pinned, enginesPackageSource: enginesPkgVersion, rows: productMap });
write("engine-readiness-matrix.json", { dimensionsNote: "Independent dimensions, never collapsed. build/adoption are static code findings; tests uses the Phase 0 inventory evidence class (the audit ran no product suite); deployment counts only products the handbook records as deployed (kx-test or live Clinic) and never states a deployed SHA unless the DEPLOY_LOG gives one; signedInVerified is UNVERIFIED everywhere because this audit signed in nowhere.", engines: readiness });

// ---------- dependency graph
const refEdges = ENGINES.flatMap((d) => d.deps.map((t) => ({ sourceEngine: d.id, targetEngine: t, edgeType: "depends", direction: `${d.id} -> ${t}`, contract: "reference design (master prompt section 4), not a literal import", rationale: "declared reference dependency", verified: "REFERENCE_ONLY" })));
const engNodes = ENGINES.map((d) => d.id);
const refCycles = tarjan(engNodes, refEdges.map((e) => [e.sourceEngine, e.targetEngine]));
// observed edges: engine A's shared modules import engine B's shared modules in platform/engines
const modOwner = {}; for (const d of ENGINES) for (const m of d.shared) (modOwner[m] ??= []).push(d.id);
const engDir = join(wsRoot, "platform/engines");
const observed = [];
for (const [m, owners] of Object.entries(modOwner)) {
  const p = join(engDir, m + ".ts"); if (!existsSync(p)) continue;
  const t = readFileSync(p, "utf8");
  for (const x of t.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']\.\/([\w-]+)(?:\.ts)?["']/g)) for (const to of modOwner[x[1]] ?? []) for (const from of owners) if (from !== to) observed.push({ sourceEngine: from, targetEngine: to, edgeType: "depends", direction: `${from} -> ${to}`, contract: `platform/engines/${m}.ts imports ./${x[1]}`, rationale: "shared-module import", verified: "STATIC_IMPORT" });
}
const observedUniq = [...new Map(observed.map((e) => [e.direction, e])).values()];
const observedCycles = tarjan(engNodes, observedUniq.map((e) => [e.sourceEngine, e.targetEngine]));
const refSet = new Set(refEdges.map((e) => e.direction));
for (const o of observedUniq) { if (/providers\.ts imports/.test(o.contract)) { o.rationale = "aggregator import: providers.ts registers the provider families (not a runtime dependency of the engine on E45 logic)"; o.verified = "STATIC_IMPORT_AGGREGATOR"; continue; } if (!refSet.has(o.direction)) disc({ kind: "observed-edge-not-in-reference-design", edge: o.direction, via: o.contract }); }
write("engine-dependency-graph.json", { nodes: engNodes, edges: [...refEdges, ...observedUniq], referenceEdgeCount: refEdges.length, observedEdgeCount: observedUniq.length, cycles: { referenceDesignEngineCycles: refCycles, observedSharedModuleEngineCycles: observedCycles, packageCyclesRuntime: PG.packageCyclesRuntime, packageCyclesIncludingDev: PG.packageCyclesIncludingDev, engineModuleImportCycles: PG.engineModuleGraph.cycles, radiologyFamilyPackageCycles: PG.radiologyFamilyPackageGraph.cycles }, cycleNote: "Business workflows interact bidirectionally, so reference-design engine cycles are expected and are NOT package cycles. The gate that matters (and that the fitness check enforces) is zero PACKAGE and MODULE cycles.", packageGraph: { packages: PG.packages.length, runtimeEdges: PG.runtimeEdges, devEdges: PG.devEdges, repoToSharedPackage: PG.repoToSharedPackage, engineModuleGraph: { modules: PG.engineModuleGraph.modules, edges: PG.engineModuleGraph.edges }, radiologyFamilyEdges: PG.radiologyFamilyPackageGraph.edges } });

// ---------- events
write("event-producer-registry.json", { contracts: E.contracts, count: producerRows.length, byEmissionStatus: Object.fromEntries(producerRows.reduce((m, r) => m.set(r.emissionStatus, (m.get(r.emissionStatus) ?? 0) + 1), new Map())), events: producerRows, unregisteredEmitted: unregistered, localDomainEvents: localDomain, platformOutboxJobTypes: jobTypes.map((j) => ({ type: j.type, sites: j.sites })), unresolvedEmitSites: E.unresolvedEmitSites.filter((u) => !UI.test(u.rel)).map((u) => ({ site: `${u.repo}:${u.rel}:${u.line}`, note: "type computed at runtime; covered by constant/mapper evidence or UNVERIFIED" })) });
write("event-consumer-registry.json", { count: consumerRows.length, route: { source: "kiorex-platform apps/api/src/webhooks/webhooks.service.ts route()", handledCases: [...whRoute.handled.keys()].length, ackOnlyCases: [...whRoute.ackOnly.keys()].length, bookingEvents: [...whRoute.bookingSet], defaultDisposition: "IGNORED (unknown or v2 events acknowledged for forward compatibility)" }, events: consumerRows });
write("event-contract-matrix.json", { contracts: E.contracts, rule: "wireLive = registry status emitted or kiorly-extra; required consumer = Kiorex webhook route for wire-live events produced by a Kiorly product", events: matrixRows });
// ---------- e2e matrix
const e2eFiles = [...new Set(TI.filter((t) => t.file.startsWith("workspace-e2e:")).map((t) => t.file))].sort();
const e2eRows = [];
const scen = (flowId, mode, scenario, fileRe, titleRe) => { const files = e2eFiles.filter((f) => fileRe.test(f)); const tests = TI.filter((t) => files.includes(t.file) && (!titleRe || titleRe.test(t.title))).slice(0, 3).map((t) => `${t.file.replace("workspace-e2e:", "e2e/test/")}:${t.line}`); e2eRows.push({ flow: flowId, mode, scenario, testPath: files.map((f) => f.replace("workspace-e2e:", "e2e/test/")), titlePointers: tests, result: "NOT_RUN_BY_THIS_AUDIT", lastKnownResult: E2E_HISTORY.lastKnown, runTimestamp: null, commit: AUDIT.commits["workspace-root"]?.sha ?? null, environment: "local multi-service stack (not deployed); required services: Passport 4400, Clinic 3010, Kiorex 4000, Pharmacy 3100, Lab 3200, Postgres 5433", flags: "see flow flags", evidenceLabel: files.length ? "UNVERIFIED" : "PLANNED" }); };
scen("F1-registration", "marketplace-linked", "Passport phone-OTP login and Kiorex session", /01-passport|20-staff-passport|43-edge-identity/, null);
scen("F1-registration", "standalone", "edge identity cases", /43-edge-identity|47-edge-import/, null);
scen("F2-appointment-booking", "marketplace", "hold, confirm, webhook CONFIRMED, slot race", /03-booking-golden|41-edge-booking/, null);
scen("F2-appointment-booking", "marketplace", "lifecycle: check-in, completed, review invitation", /06-lifecycle-review/, null);
scen("F2-appointment-booking", "marketplace", "cancellation and refund", /07-cancellation-refund/, null);
scen("F2-appointment-booking", "marketplace", "waitlist autofill", /12-waitlist/, null);
scen("F2-appointment-booking", "marketplace", "Kiorly outage and recovery", /10-resilience/, null);
scen("F2-appointment-booking", "standalone", "Kiorex flags off, safety controls refused", /08-flags|22-standalone-connect/, null);
scen("F2-appointment-booking", "marketplace", "home visits (HOME slots, unsafe abort holds deposit)", /13-home-visit|14-care-plan/, null);
scen("F3-erx", "marketplace", "Clinic eRx relay to the chosen pharmacy", /58-erx-relay/, null);
scen("F3-erx", "marketplace", "pharmacy order lifecycle", /04-pharmacy|23-multi-partner-routing/, null);
scen("F3-erx", "standalone", "staff mobile pharmacy: Rx validate, FEFO dispense, controlled dispense", /17-staff-mobile-pharmacy/, null);
scen("F4-lab", "marketplace", "lab order, results and release", /05-lab|41-lab-orders-cross-product/, null);
scen("F4-lab", "marketplace", "nurse sample custody", /11-nurse-lab/, null);
scen("F4-lab", "standalone", "staff mobile lab", /18-staff-mobile-lab/, null);
scen("F5-radiology", "marketplace", "radiology referral to report (cross-product)", /radiology|imaging|44-edge-vertical/, null);
scen("F6-payment", "marketplace", "edge money cases", /40-edge-money/, null);
scen("F6-payment", "marketplace", "credit ledgers and redteam", /50-credit-ledgers|52-redteam-credit/, null);
scen("F6-payment", "marketplace", "commission statement chain", /57-commission-statement-chain|39b-corporate-pay/, null);
scen("F6-payment", "marketplace", "cross-product with the real Clinic", /40-cross-product-real-clinic/, null);
write("e2e-coverage-matrix.json", { note: "Rows point to scenario files that exist at the audited commit. This audit executed none of them; lastKnownResult is a documentation reference, not a result of this session.", scenarios: e2eRows, flowFailureCoverage: flows.map((f) => ({ flow: f.flowId, failureScenarios: f.failurePaths.length, withCandidatePointer: f.failurePaths.filter((x) => x.testPointers.length).length, withoutCandidate: f.failurePaths.filter((x) => !x.testPointers.length).map((x) => x.id), reviewedAsRelevant: f.failurePaths.filter((x) => x.reviewedPointers.length).length, withRecordedRun: f.failurePaths.filter((x) => x.recordedRuns.length).map((x) => x.id) })), packageSuites: E2E_HISTORY.packageSuites });
// ---------- gaps
// ---------- inbound cross-product routes (scan-inbound.mjs, TypeScript AST): signature verification proven by a call chain
{
  const ip = join(OUT, "evidence/inbound-routes.json");
  if (existsSync(ip)) {
    const I = JSON.parse(readFileSync(ip, "utf8"));
    for (const [id, p] of Object.entries(I.products)) p.commit = AUDIT.commits[id]?.sha ?? null;
    write("inbound-route-registry.json", { note: "Every route a product exposes to another product (curated/inbound-manifest.mjs prefixes with no user session, or a signature header). VERIFIED = a call chain from the route (guard canActivate, handler, called services, injected verifiers) reaches a crypto-level check (HMAC timingSafeEqual, JWS/JWT verify, or a verifier exported by a @kiorex package). Static reachability: it proves a verification exists on some path from the route, not that every branch takes it.", typescript: I.typescript, packageVerifiers: I.packageVerifiers ?? [], products: I.products });
  }
}
write("gap-list.json", { note: "Prioritised from this audit's evidence. P0 = blocks a safe or truthful statement about launch readiness or can harm a patient or money; P1 = integrity or contract gap; P2 = hygiene.", gaps: GAPS });
writeFileSync(join(OUT, "evidence/discrepancies.json"), JSON.stringify({ count: discrepancies.length, discrepancies }, null, 1) + "\n");
const byKind = {}; for (const d of discrepancies) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
write("event-discrepancies.json", { contracts: { version: E.contracts.version, count: index.length, byStatus: E.contracts.byStatus, byProducer: E.contracts.byProducer }, counts: byKind, discrepancies });
// ---------- runtime results of the cross-product harness (e2e/scripts/xp-run.sh): merged so a regeneration never drops or invents them
{
  const { loadXpResults, mergeXpRun } = await import("./lib/xp-results.mjs");
  const run = loadXpResults(OUT);
  if (run) {
    const rd = (n) => JSON.parse(readFileSync(join(OUT, n), "utf8"));
    const e2eM = rd("e2e-coverage-matrix.json"), rdM = rd("engine-readiness-matrix.json");
    mergeXpRun(e2eM, rdM, rd("user-flow-registry.json"), run);
    writeFileSync(join(OUT, "e2e-coverage-matrix.json"), JSON.stringify(e2eM, null, 1) + "\n");
    writeFileSync(join(OUT, "engine-readiness-matrix.json"), JSON.stringify(rdM, null, 1) + "\n");
  }
}
console.log("built", { engines: registry.length, productRows: productMap.length, events: events.length, flows: flows.length, discrepancies: byKind });
