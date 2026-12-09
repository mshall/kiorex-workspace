// Phase 0 vertical registry (ADR-074, ADR-096). Every vertical is registered through the same KVF registry and must pass
// the conformance suite for the four operating modes. Facts are read from product sources, so drift fails here.
import test from "node:test";
import { manifestEventName } from "../registry/manifests/common.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runConformance, resolveOperatingMode, validateManifest } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import type { OperatingContext, VerticalManifest } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { ALL_MANIFESTS, PHASE0_MANIFESTS, buildRegistry } from "../registry/index.ts";
import { catalogueFlags, indexedEvents, productFlags, siblingsPresent } from "../registry/facts.ts";

const sib = siblingsPresent();
const skip = sib.ok ? false : `sibling repos missing: ${sib.missing.join(", ")}`;

/** Flags filed under a product in the catalogue that belong to a SHARED engine (gap G-03, ADR-096). New entries need an ADR. */
const SHARED_CAPABILITY_FLAGS_FILED_UNDER_CLINIC = new Set([
  "whatsapp_reminders", "instapay", "fawry", "card_payments", "ai_assistant", "growth.provider_links", "growth.provider_marketing_v2",
  // Patient identity engine (shared package @kiorex/patient-identity, ADR-097): filed under the Clinic product, used by Lab, Pharmacy and Radiology hosts too.
  "patients.identity_match", "patients.self_registration", "patients.voice_draft", "patients.id_ocr_draft", "patients.kiosk",
  "patients.whatsapp_onboarding", "patients.offline_drafts", "patients.onboarding_analytics",
  // Marketplace patient-acquisition engine (shared platform/engines/patient-marketplace-acquisition.ts; Clinic hosts the invite permission API, flag OFF, ADR-110 evaluate-only).
  "patients.marketplace_acquisition",
]);

test("every Phase 0 manifest validates and passes the four-mode conformance suite", { skip }, () => {
  for (const m of PHASE0_MANIFESTS) {
    assert.deepEqual(validateManifest(m), [], `${m.id} invalid`);
    const r = runConformance(m);
    assert.equal(r.passed, true, `${m.id}: ${r.failures.join("; ")}`);
    assert.ok(r.checks >= 40, `${m.id}: only ${r.checks} conformance checks ran`);
  }
});

test("registry: all verticals register, dependencies resolve, no event is declared by two verticals", { skip }, () => {
  const r = buildRegistry();
  assert.deepEqual(r.resolveOrder().sort(), ALL_MANIFESTS.map((m) => m.id).sort());
  assert.deepEqual(r.crossCheck(), []);
});

test("one hospital, five verticals, mixed Kiorex connectivity (brief section 8 example)", { skip }, () => {
  const byId = Object.fromEntries(PHASE0_MANIFESTS.map((m) => [m.id, m])) as Record<string, VerticalManifest>;
  const connected: Record<string, boolean> = { clinic: true, pharmacy: false, lab: true, radiology: true, dental: false };
  const host = Object.keys(connected);
  for (const [id, on] of Object.entries(connected)) {
    const m = byId[id] as VerticalManifest;
    const ctx: OperatingContext = {
      structure: "INTEGRATED_DEPARTMENT", kiorex: "CONNECTED", country: "EG",
      grantedEntitlements: m.entitlements.map((e) => e.key), enabledFlags: m.featureFlags.map((f) => f.key),
      hostOrganizationVerticals: host,
      marketplaceSwitches: { organization: true, branch: true, department: on, service: true }, kiorexReachable: true,
    };
    const r = resolveOperatingMode(m, ctx);
    assert.equal(r.verticalAvailable, true, `${id}: ${r.unavailableReasons.join(",")}`);
    assert.equal(r.marketplaceActive, on, `${id}: department switch not honoured`);
    assert.equal(r.patientRegistry, "HOST_ORGANIZATION_SHARED");
    assert.equal(r.billing, "HOST_CONSOLIDATABLE");
    const down = resolveOperatingMode(m, { ...ctx, kiorexReachable: false });
    assert.equal(down.marketplaceActive, false, `${id}: accepting marketplace work during Kiorex downtime`);
    assert.equal(down.verticalAvailable, true, `${id}: Kiorex downtime made the vertical unavailable`);
  }
});

test("independent organisations stay separate: an independent vertical never resolves to a shared registry or billing", { skip }, () => {
  for (const m of PHASE0_MANIFESTS) {
    const r = resolveOperatingMode(m, {
      structure: "INDEPENDENT_ORGANIZATION", kiorex: "DISCONNECTED", country: "EG",
      grantedEntitlements: m.entitlements.map((e) => e.key), enabledFlags: m.featureFlags.map((f) => f.key),
      marketplaceSwitches: { organization: true, branch: true, department: true, service: true },
    });
    assert.equal(r.patientRegistry, "OWN"); assert.equal(r.billing, "OWN"); assert.equal(r.staffAdministration, "OWN");
  }
});

test("flag drift: every catalogue flag of a product is in its manifest, templated, or a listed shared-capability exception", { skip }, () => {
  for (const m of PHASE0_MANIFESTS.filter((x) => x.productKey && x.id !== "radiology")) {
    const split = productFlags(m.productKey as string, m.id);
    const declared = new Set(m.featureFlags.map((f) => f.key));
    for (const f of split.namespaced) {
      assert.ok(declared.has(f.key), `${m.id}: catalogue flag ${f.key} missing from manifest`);
      const mf = m.featureFlags.find((x) => x.key === f.key);
      assert.equal(mf?.launchLocked, f.launchLocked, `${m.id}: ${f.key} launchLocked differs from the catalogue`);
    }
    for (const f of split.unNamespaced) {
      const ok = /^nurse\./.test(f.key) || f.key.includes("<") || (m.id === "clinic" && SHARED_CAPABILITY_FLAGS_FILED_UNDER_CLINIC.has(f.key));
      assert.ok(ok, `${m.id}: catalogue flag ${f.key} is neither ${m.id}-namespaced nor a recorded exception (write an ADR)`);
    }
  }
  // Radiology keeps most of its flags in its own manifest only; the ones that cross products are catalogued (ADR-101 radiology.comms_via_hub, contracts 1.28.0;
  // G-XP-01 radiology.partner_api, 1.35.0). Each catalogued radiology flag must be declared by the Radiology manifest with the same launch lock.
  const rad = PHASE0_MANIFESTS.find((x) => x.id === "radiology")!;
  for (const f of catalogueFlags().filter((x) => x.product === "kiorly-radiology")) {
    const mf = rad.featureFlags.find((x) => x.key === f.key);
    assert.ok(mf, `radiology: catalogue flag ${f.key} missing from the manifest`); assert.equal(mf!.launchLocked, f.launchLocked, `radiology: ${f.key} launchLocked differs`);
  }
});

/** Contract events whose producer does not emit them under that name yet (gap G-07, ADR-096). Fix the producer, then delete the entry. */
const KNOWN_EVENT_GAPS: Record<string, Record<string, string>> = {
  // G-07 (Radiology critical-finding name) fixed 30 Nov 2026: the engine now emits RadiologyCriticalFindingEscalated with escalatedAt.
  // contracts 1.56.0 lists dental (primary), radiology and clinic as producers of VerticalVisitOutcome, but no product emits it yet (only Kiorex consumes it, reliability.service.ts).
  // Declaring it in a manifest would claim an emission that does not exist, so it is a recorded gap until a product emits it (then declare it and delete the entry).
  dental: { VerticalVisitOutcome: "contract lists Dental as a producer; Dental does not emit it yet" },
};

test("event drift: every integration event a vertical produces in kiorex-contracts is declared in its manifest", { skip }, () => {
  for (const m of PHASE0_MANIFESTS) {
    const key = m.productKey ?? `kiorly-${m.id}`;
    const declared = new Set(m.events.map((e) => e.name));
    const gaps = KNOWN_EVENT_GAPS[m.id] ?? {};
    for (const e of indexedEvents().filter((x) => x.producer === key)) {
      const name = manifestEventName(e); // the type, or its PascalCase alias for a dotted wire name (contracts 1.31.0)
      if (gaps[e.type]) { assert.ok(!declared.has(name), `${m.id}: ${e.type} is now declared: delete its KNOWN_EVENT_GAPS entry`); continue; }
      assert.ok(declared.has(name), `${m.id}: produces ${e.type} but the manifest does not declare it`);
    }
  }
});

test("registry snapshot: permissions, flags and events of every vertical match the reviewed snapshot (run npm run snapshot after review)", { skip }, () => {
  const file = join(import.meta.dirname, "..", "registry", "snapshot.json");
  const now = ALL_MANIFESTS.map((m) => ({
    id: m.id, version: m.version, status: m.status,
    permissions: m.permissions.map((p) => p.key).sort(),
    flags: m.featureFlags.map((f) => `${f.key}${f.launchLocked ? " [locked]" : ""}${f.defaultOn ? " [on]" : ""}`).sort(),
    events: m.events.map((e) => `${e.name}@${e.version}`).sort(),
    capabilities: [...m.capabilities].sort(),
  }));
  const text = `${JSON.stringify(now, null, 2)}\n`;
  if (process.env.UPDATE_SNAPSHOT === "1" || !existsSync(file)) { writeFileSync(file, text); return; }
  assert.equal(readFileSync(file, "utf8"), text, "a vertical's permissions, flags, events or capabilities changed: review, then npm run snapshot");
});
