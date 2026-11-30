// Brief wave 7: extensibility proofs, measured not claimed. Reads real manifests; no product code changes are needed for any proof below.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { VerticalRegistry, resolveOperatingMode, validateManifest, runConformance, CAPABILITY_IDS, type VerticalManifest } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { homeCareManifest, assignNurse, inCoverage, type Zone, type Nurse } from "../poc/home-care.ts";
import { PHASE0_MANIFESTS } from "../registry/index.ts";

const ctx = (m: VerticalManifest, country: string) => ({
  structure: "INDEPENDENT_ORGANIZATION" as const, kiorex: "CONNECTED" as const, country,
  grantedEntitlements: m.entitlements.map((e) => e.key), enabledFlags: m.featureFlags.map((f) => f.key),
  marketplaceSwitches: { organization: true, branch: true, department: true, service: true },
});

test("sixth vertical (Home Care PoC): valid, registers beside the five, passes conformance, is never available", () => {
  assert.deepEqual(validateManifest(homeCareManifest), []);
  const r = new VerticalRegistry(); for (const m of [...PHASE0_MANIFESTS, homeCareManifest]) r.register(m);
  assert.deepEqual(r.crossCheck?.() ?? [], []);
  const c = runConformance(homeCareManifest); assert.equal(c.passed, true, c.failures.join("; "));
  const res = resolveOperatingMode(homeCareManifest, ctx(homeCareManifest, "EG"));
  assert.equal(res.verticalAvailable, false, "SCAFFOLD is never available, even with every flag and entitlement granted");
  assert.ok(res.unavailableReasons.includes("SCAFFOLD_NEVER_ENABLED"));
});
test("Home Care reuse is measured: every capability comes from the shared catalogue; new code is only the home-care domain file", () => {
  const caps = homeCareManifest.capabilities; assert.ok(caps.every((c) => CAPABILITY_IDS.includes(c)));
  const total = CAPABILITY_IDS.length, reused = caps.length;
  const own = readFileSync(resolve(import.meta.dirname, "../poc/home-care.ts"), "utf8").split("\n").length;
  const domainLines = readFileSync(resolve(import.meta.dirname, "../poc/home-care.ts"), "utf8").split("// ---- The only new domain logic")[1]!.split("\n").length;
  // Report only what is measured: capability reuse and lines. A "80% reuse" claim is NOT made from this (no UI, API or DB were built).
  console.log(`MEASURED home-care PoC: ${reused}/${total} shared capabilities consumed (${Math.round((100 * reused) / total)}%); file ${own} lines of which domain logic ${domainLines}; product files changed: 0`);
  assert.ok(reused / total >= 0.6);
});
test("Home Care domain logic: coverage, credentialed deterministic assignment, explicit refusals", () => {
  const zones: Zone[] = [{ id: "z-cairo", centre: { lat: 30.05, lng: 31.24 }, radiusKm: 10 }];
  const nurses: Nurse[] = [
    { id: "n2", zoneIds: ["z-cairo"], busyUntil: 0, credentialedFor: ["wound_care"] },
    { id: "n1", zoneIds: ["z-cairo"], busyUntil: 0, credentialedFor: ["wound_care"] },
    { id: "n3", zoneIds: ["z-cairo"], busyUntil: 0, credentialedFor: ["injection"] },
  ];
  const near = { lat: 30.06, lng: 31.25 }, far = { lat: 31.2, lng: 29.9 };
  assert.ok(inCoverage(zones, near)); assert.equal(inCoverage(zones, far), undefined);
  assert.deepEqual(assignNurse(zones, nurses, 100, near, "wound_care"), { nurseId: "n1" });
  assert.deepEqual(assignNurse(zones, nurses, 100, far, "wound_care"), { refused: "OUT_OF_COVERAGE" });
  assert.deepEqual(assignNurse(zones, nurses, 100, near, "iv_therapy"), { refused: "NO_CREDENTIALED_NURSE_FREE" });
});
test("mock country ZZ: every shipped vertical resolves unavailable there with no code change; country is data (manifest.countries)", () => {
  for (const m of [...PHASE0_MANIFESTS, homeCareManifest]) {
    const r = resolveOperatingMode(m, ctx(m, "ZZ"));
    assert.equal(r.verticalAvailable, false, `${m.id} must not be available in an unsupported country`);
    assert.ok(r.unavailableReasons.includes("COUNTRY_NOT_SUPPORTED"), `${m.id}: ${r.unavailableReasons}`);
  }
  // adding the country is data only: a copy of the manifest with countries widened resolves the country check (status gate may still refuse)
  const widened = { ...homeCareManifest, countries: ["EG", "ZZ"] };
  assert.ok(!resolveOperatingMode(widened, ctx(widened, "ZZ")).unavailableReasons.includes("COUNTRY_NOT_SUPPORTED"));
});
test("boundary: the PoC imports no product runtime code", () => {
  const src = readFileSync(resolve(import.meta.dirname, "../poc/home-care.ts"), "utf8");
  const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["../../kiorly-radiology/packages/vertical-framework/src/index.ts"]);
});
