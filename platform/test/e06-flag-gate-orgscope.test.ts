// E06 parity with @kiorex/contracts evaluateFlag over the whole 1.57.0 catalogue, including the 1.56.0 orgScope rule (Nurse edition and physiotherapy pack
// flags are OFF for general clinics and for a call with no organisation context). Contracts source is read from kiorex-contracts commit fbc3b47 (1.57.0).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { WORKSPACE } from "../registry/facts.ts";
import { evaluate, inOrgScope, type FlagContext, type FlagDefinition, type FlagSnapshot } from "../engines/flag-gate.ts";

const REPO = join(WORKSPACE, "kiorex-contracts"); const PIN = "fbc3b47";
const show = (rel: string): string | null => { try { return execFileSync("git", ["-C", REPO, "show", `${PIN}:${rel}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 }); } catch { return null; } };
const pkg = existsSync(REPO) ? show("package.json") : null;
const skip = pkg && JSON.parse(pkg).version === "1.57.0" ? false : "kiorex-contracts commit fbc3b47 (1.57.0) not available";

async function loadContracts(): Promise<{ evaluateFlag: (s: unknown, k: string, c?: object) => { enabled: boolean; reason: string }; FLAG_CATALOGUE: Array<{ key: string; dependsOn: string[]; launchLocked: boolean; orgScope?: { editions?: string[]; packs?: string[] } }> }> {
  const dir = mkdtempSync(join(tmpdir(), "contracts-flags-")); execFileSync("mkdir", ["-p", join(dir, "generated")]);
  writeFileSync(join(dir, "generated", "flags.ts"), show("src/generated/flags.ts")!);
  writeFileSync(join(dir, "flags.ts"), show("src/flags.ts")!.replace(/from "\.\/generated\/flags\.js"/, 'from "./generated/flags.ts"'));
  const flags = await import(pathToFileURL(join(dir, "flags.ts")).href); const gen = await import(pathToFileURL(join(dir, "generated", "flags.ts")).href);
  return { evaluateFlag: flags.evaluateFlag, FLAG_CATALOGUE: gen.FLAG_CATALOGUE };
}

const CONTEXTS: Record<string, FlagContext> = {
  "no context": {},
  "general clinic": { orgId: "org_general", market: "EG", edition: "CLINIC", packs: [] },
  "nurse agency": { orgId: "org_nurse", market: "EG", edition: "NURSE" },
  "nurse agency, lower-case edition": { orgId: "org_nurse", market: "eg", edition: "nurse" },
  "clinic with physio pack": { orgId: "org_physio", market: "EG", edition: "CLINIC", packs: ["pack_physio"] },
  "nurse agency with physio pack": { orgId: "org_both", market: "SA", edition: "NURSE", packs: ["pack_physio"] },
  "Dr Ahmed-shaped live org (general clinic, no packs)": { orgId: "org_live", market: "EG", edition: "CLINIC" },
};

test("E06 orgScope parity: flagGate.evaluate equals contracts evaluateFlag (enabled, and out_of_org_scope reason) for every 1.57.0 flag, snapshot and organisation", { skip }, async () => {
  const { evaluateFlag, FLAG_CATALOGUE } = await loadContracts();
  const defs: FlagDefinition[] = FLAG_CATALOGUE.map((f) => ({ key: f.key, dependsOn: f.dependsOn, launchLocked: f.launchLocked, ...(f.orgScope ? { orgScope: f.orgScope } : {}) }));
  const scoped = FLAG_CATALOGUE.filter((f) => f.orgScope && ((f.orgScope.editions?.length ?? 0) + (f.orgScope.packs?.length ?? 0)) > 0);
  assert.ok(FLAG_CATALOGUE.length > 200 && scoped.length >= 37, `catalogue ${FLAG_CATALOGUE.length}, org-scoped ${scoped.length}`);
  const row = (f: (typeof FLAG_CATALOGUE)[number], values: object = {}, extra: object = {}) => ({ key: f.key, class: "Module", scopes: ["global", "market", "org"], dependsOn: f.dependsOn, launchLocked: f.launchLocked, gateSatisfied: true, values, ...extra });
  const SNAPSHOTS: Record<string, FlagSnapshot | null> = {
    "no snapshot (code defaults)": null,
    "every gate satisfied": { product: "kiorly-clinic", version: 1, generatedAt: "2026-12-04T00:00:00Z", flags: FLAG_CATALOGUE.map((f) => row(f)) } as unknown as FlagSnapshot,
    "mixed OFF values, expired overrides, gates pending": { product: "kiorly-clinic", version: 2, generatedAt: "2026-12-04T00:00:00Z", flags: FLAG_CATALOGUE.map((f, i) => row(f,
      i % 7 === 0 ? { global: "OFF" } : i % 7 === 1 ? { markets: { eg: "OFF" } } : i % 7 === 2 ? { orgs: { org_nurse: "OFF", org_physio: "OFF" } } : i % 7 === 3 ? { global: "OFF" } : {},
      i % 7 === 3 ? { expiresAt: "2026-01-01T00:00:00Z" } : i % 5 === 0 ? { gateSatisfied: false } : {})) } as unknown as FlagSnapshot,
  };
  let compared = 0; const mismatches: string[] = []; let outOfScope = 0;
  for (const [sn, snap] of Object.entries(SNAPSHOTS)) for (const [cn, ctx] of Object.entries(CONTEXTS)) for (const f of FLAG_CATALOGUE) {
    const c = evaluateFlag(snap, f.key, { ...ctx, now: Date.parse("2026-12-04T12:00:00Z") });
    const e = evaluate(snap, defs, f.key, ctx, { now: () => Date.parse("2026-12-04T12:00:00Z") });
    compared++;
    if (c.enabled !== e.enabled) mismatches.push(`${sn} | ${cn} | ${f.key}: contracts ${c.enabled} (${c.reason}), engines ${e.enabled} (${e.scope ?? ""})`);
    if (c.reason === "out_of_org_scope") { outOfScope++; if (e.reason !== "out_of_org_scope") mismatches.push(`${sn} | ${cn} | ${f.key}: contracts out_of_org_scope, engines ${e.reason ?? e.scope}`); }
  }
  assert.deepEqual(mismatches.slice(0, 20), [], `${mismatches.length} mismatches of ${compared}`);
  assert.ok(outOfScope > 0, "the matrix exercises out_of_org_scope");
});

test("E06 orgScope: general clinics and calls without context never see Nurse or Physio flags; existing flags unchanged", () => {
  const defs: FlagDefinition[] = [
    { key: "nurse.visit_notes", dependsOn: [], launchLocked: false, orgScope: { editions: ["NURSE"] } },
    { key: "physio.home_programme", dependsOn: [], launchLocked: false, orgScope: { packs: ["pack_physio"] } },
    { key: "physio.child", dependsOn: ["physio.home_programme"], launchLocked: false },
    { key: "clinic.billing", dependsOn: [], launchLocked: false },
    { key: "clinic.empty_scope", dependsOn: [], launchLocked: false, orgScope: {} },
  ];
  const general = { orgId: "o1", edition: "CLINIC", packs: [] };
  assert.deepEqual(evaluate(null, defs, "nurse.visit_notes", general), { key: "nurse.visit_notes", enabled: false, scope: "org", reason: "out_of_org_scope" });
  assert.equal(evaluate(null, defs, "nurse.visit_notes").enabled, false, "no context fails closed");
  assert.equal(evaluate(null, defs, "nurse.visit_notes", { edition: "nurse" }).enabled, true);
  assert.equal(evaluate(null, defs, "physio.home_programme", general).enabled, false);
  assert.equal(evaluate(null, defs, "physio.home_programme", { packs: ["pack_physio"] }).enabled, true);
  assert.deepEqual(evaluate(null, defs, "physio.child", general), { key: "physio.child", enabled: false, scope: "dependency" }, "a child of an out-of-scope parent is OFF");
  assert.deepEqual(evaluate(null, defs, "clinic.billing"), { key: "clinic.billing", enabled: true }, "unscoped flags evaluate as before");
  assert.equal(evaluate(null, defs, "clinic.empty_scope").enabled, true, "an empty orgScope restricts nothing");
  const snap: FlagSnapshot = { product: "kiorly-clinic", version: 1, generatedAt: "2026-12-04T00:00:00Z", flags: [{ key: "nurse.visit_notes", values: { global: "ON" } }] };
  assert.equal(evaluate(snap, defs, "nurse.visit_notes", general).enabled, false, "a snapshot ON never brings a scoped flag to a general clinic");
  assert.equal(inOrgScope({ editions: ["NURSE"], packs: ["pack_physio"] }, { edition: "CLINIC", packs: ["pack_physio"] }), true);
});
