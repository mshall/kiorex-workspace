// Engine / event / flow traceability fitness (additive, flag-free). The check lives in platform/traceability/check.mjs;
// this suite runs it on the committed registries and proves it FAILS on each class of violation (mutation tests on in-memory copies).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runChecks } from "../traceability/check.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const T = join(HERE, "../traceability");
const NAMES = ["engine-registry", "engine-product-map", "engine-readiness-matrix", "engine-dependency-graph", "event-producer-registry", "event-consumer-registry", "event-contract-matrix", "user-flow-registry", "e2e-coverage-matrix", "inbound-route-registry", "fitness-baseline"].map((n) => `${n}.json`);
const load = () => ({ ...Object.fromEntries(NAMES.map((n) => [n, JSON.parse(readFileSync(join(T, n), "utf8"))])), ...(existsSync(join(T, "xp-run-results.json")) ? { "xp-run-results.json": JSON.parse(readFileSync(join(T, "xp-run-results.json"), "utf8")) } : {}) });
const failed = (data: any, rule: string) => runChecks({ live: false, data }).failures.some((f: string) => f.startsWith(rule + ":"));

test("committed registries pass the traceability fitness check (live against the contracts index and inventory)", () => {
  const { failures } = runChecks({ live: true });
  assert.deepEqual(failures, []);
});
test("all fifty engines are present in every registry with eight product rows each", () => {
  const d = load();
  assert.equal(d["engine-registry.json"].engines.length, 50);
  assert.equal(d["engine-product-map.json"].rows.length, 400);
  assert.equal(d["engine-readiness-matrix.json"].engines.length, 50);
});
test("R1 fails when an engine is missing from the registry", () => {
  const d = load(); d["engine-registry.json"].engines = d["engine-registry.json"].engines.filter((e: any) => e.engineId !== "E27");
  assert.ok(failed(d, "R1"));
});
test("R1 fails on an unknown status label", () => {
  const d = load(); d["engine-readiness-matrix.json"].engines[0].dimensions.build = "DONE";
  assert.ok(failed(d, "R1"));
});
test("R2 fails when a registered event is missing from the consumer registry", () => {
  const d = load(); d["event-consumer-registry.json"].events.pop();
  assert.ok(failed(d, "R2"));
});
test("R2 fails when an event has no owner engine", () => {
  const d = load(); d["event-producer-registry.json"].events[3].ownerEngine = null;
  assert.ok(failed(d, "R2"));
});
test("R3 fails when an emitted-but-unregistered name has no classification", () => {
  const d = load(); d["event-producer-registry.json"].unregisteredEmitted.push({ type: "NewThing", repo: "kiorly-lab", noise: false, classification: "UNCLASSIFIED_NEEDS_REVIEW" });
  assert.ok(failed(d, "R3"));
});
test("R4 fails on a new wire-live event with no Kiorex handler", () => {
  const d = load(); const e = d["event-consumer-registry.json"].events.find((x: any) => x.eventType === "COMPLETED"); e.requiredConsumerMissing = ["kiorex-platform"];
  assert.ok(failed(d, "R4"));
});
test("R4 fails on a stale baseline entry (a fixed violation must be removed from the ratchet)", () => {
  const d = load(); d["fitness-baseline.json"].requiredConsumerWithoutHandler.push("COMPLETED");
  assert.ok(failed(d, "R4"));
});
test("R5 fails when a registered event loses its emission site", () => {
  const d = load(); d["event-producer-registry.json"].events.find((x: any) => x.eventType === "PrescriptionIssued").emissionStatus = "NO_EMISSION_SITE_FOUND";
  assert.ok(failed(d, "R5"));
});
test("R6 fails when a package cycle is recorded", () => {
  const d = load(); d["engine-dependency-graph.json"].cycles.packageCyclesRuntime = [["@kiorex/a", "@kiorex/b"]];
  assert.ok(failed(d, "R6"));
});
test("flows: six flows, every stage endpoint resolved to a source location", () => {
  const d = load(); const f = d["user-flow-registry.json"].flows;
  assert.equal(f.length, 6);
  for (const x of f) for (const s of x.stages) for (const ep of s.endpoints) assert.ok(ep.resolved && ep.source, `${x.flowId}/${s.id} ${ep.method} ${ep.path}`);
});
test("independent status dimensions: nothing is SIGNED_IN_VERIFIED or LOCAL_E2E_TESTED without evidence", () => {
  const d = load();
  for (const e of d["engine-readiness-matrix.json"].engines) { assert.notEqual(e.dimensions.signedInVerified, "SIGNED_IN_VERIFIED", e.engineId); assert.notEqual(e.dimensions.e2e, "LOCAL_E2E_TESTED", e.engineId); }
});

test("R8 fails on a NEW emitted-but-unregistered event (ratchet), and on a stale ratchet entry", () => {
  const d = load(); d["event-producer-registry.json"].unregisteredEmitted.push({ type: "BrandNewTopic", repo: "kiorly-lab", noise: false, classification: "LOCAL_TOPIC (documented)" });
  assert.ok(failed(d, "R8"));
  const d2 = load(); d2["fitness-baseline.json"].unregisteredEmitted.push("kiorly-lab:GoneTopic");
  assert.ok(failed(d2, "R8"));
});
test("R9 fails when a product's contracts pin goes back, or a product has no pin ratchet", () => {
  const d = load(); const [prod] = Object.keys(d["fitness-baseline.json"].contractPins); d["engine-product-map.json"].pinned[prod]["@kiorex/contracts"] = "file:../../vendor/kiorex-contracts-1.0.0.tgz";
  assert.ok(failed(d, "R9"));
  const d2 = load(); delete d2["fitness-baseline.json"].contractPins[prod];
  assert.ok(failed(d2, "R9"));
});
test("R10 fails when a scenario claims LOCAL_E2E_TESTED with a failed or skipped runtime row, or a flow label disagrees with its tests", { skip: !existsSync(join(T, "xp-run-results.json")) }, () => {
  const d = load(); const s = d["e2e-coverage-matrix.json"].scenarios.find((x: any) => x.runtime) ?? d["e2e-coverage-matrix.json"].scenarios[0];
  s.evidenceLabel = "LOCAL_E2E_TESTED"; s.runtime = { ...(s.runtime ?? {}), failed: 1, skipped: 0 };
  assert.ok(failed(d, "R10"));
  const d2 = load(); d2["xp-run-results.json"].tests.find((t: any) => t.flows.includes("F1-registration")).status = "skipped"; d2["xp-run-results.json"].totals.passed--; d2["xp-run-results.json"].totals.skipped++;
  if (d2["e2e-coverage-matrix.json"].xpRun?.flows["F1-registration"].label === "LOCAL_E2E_TESTED") assert.ok(failed(d2, "R10"));
});

test("R11: every cross-product inbound route verifies a signature (or is a GET handshake), with a call chain", () => {
  const d = load(); const reg = d["inbound-route-registry.json"];
  let n = 0;
  const allowed = new Set(d["fitness-baseline.json"].inboundWithoutSignature ?? []);
  for (const [id, p] of Object.entries<any>(reg.products)) for (const r of p.rows) if (r.crossProduct) { n++; assert.ok(["VERIFIED", "HANDSHAKE_NO_PAYLOAD"].includes(r.status) || allowed.has(`${id} ${r.method} ${r.path}`), `${r.method} ${r.path} ${r.status}`); if (r.status === "VERIFIED") assert.ok(r.chain.length > 0); }
  assert.ok(n > 100, `expected the cross-product surface to be scanned, found ${n}`);
});
test("R11 fails when a cross-product route loses its signature verification", () => {
  const d = load(); const row = d["inbound-route-registry.json"].products["kiorly-clinic"].rows.find((r: any) => r.crossProduct && r.status === "VERIFIED");
  row.status = "NO_SIGNATURE_VERIFICATION_FOUND"; row.chain = [];
  assert.ok(failed(d, "R11"));
});
test("R11 fails on VERIFIED without a chain, and on a stale ratchet entry", () => {
  const d = load(); const row = d["inbound-route-registry.json"].products["kiorex-platform"].rows.find((r: any) => r.crossProduct && r.status === "VERIFIED"); row.chain = [];
  assert.ok(failed(d, "R11"));
  const e = load(); e["fitness-baseline.json"].inboundWithoutSignature = ["kiorly-lab POST /integration/v1/nothing"];
  assert.ok(failed(e, "R11"));
});

test("R12: every missing required engine cell is a classified REAL_GAP, and adoption is mostly import-proven", () => {
  const d = load();
  for (const e of d["engine-readiness-matrix.json"].engines) for (const g of e.dimensions.adoption.realGaps) assert.equal(g.class, "REAL_GAP", `${e.engineId}:${g.product}`);
  const built = d["engine-product-map.json"].rows.filter((r: any) => r.adoptionStatus === "BUILT");
  assert.ok(built.filter((r: any) => /IMPORT_PROVEN/.test(r.basis)).length > built.length / 3, "import-proven share collapsed");
  for (const r of built.filter((r: any) => r.productId === "N")) assert.match(r.basis, /INHERITED_FROM_CLINIC|IMPORT_PROVEN|PATH|CONTENT/);
});
test("R12 fails when adoption regresses, when a new adoption is not ratcheted, or when a missing cell is unclassified", () => {
  const a = load(); const e = a["engine-readiness-matrix.json"].engines.find((x: any) => x.dimensions.adoption.adoptedProducts.length > 1); e.dimensions.adoption.adoptedProducts = e.dimensions.adoption.adoptedProducts.slice(1);
  assert.ok(failed(a, "R12"));
  const b = load(); b["fitness-baseline.json"].adoption.E01 = b["fitness-baseline.json"].adoption.E01.slice(1);
  assert.ok(failed(b, "R12"));
  const c = load(); c["engine-readiness-matrix.json"].engines[0].dimensions.adoption.realGaps.push({ product: "KX", class: "UNCLASSIFIED" });
  assert.ok(failed(c, "R12"));
});
test("R12 fails on a new local re-implementation of a shared engine function", () => {
  const d = load(); (d["engine-product-map.json"].localDuplicates.P ??= []).push({ name: "shapeArabic", module: "arabic-text", file: "apps/api/src/x.ts" });
  assert.ok(failed(d, "R12"));
});
test("R12 fails on a new local CSV or XLSX writer found by role signature (any function name)", () => {
  const d = load(); (d["engine-product-map.json"].localRoleDuplicates.P ??= []).push({ role: "csv-writer", file: "apps/api/src/new-export.ts", why: "x", modules: ["csv-writer"] });
  assert.ok(failed(d, "R12"));
  const e = load(); e["fitness-baseline.json"].localRoleDuplicates = [...(e["fitness-baseline.json"].localRoleDuplicates ?? []), "L:csv-writer:apps/api/src/gone.ts"];
  assert.ok(failed(e, "R12"));
});
