// Feature-gate drift (ADR-096): a flag's default and launch lock must match the approved state in registry/feature-gates.json. Unlike the
// registry snapshot this file is never regenerated: turning a gate on, or unlocking it, needs a hand edit that records the approval.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_MANIFESTS } from "../registry/index.ts";
import { siblingsPresent } from "../registry/facts.ts";

type Gate = { defaultOn: boolean; launchLocked: boolean; approval: { status: string; evidence: string } };
const sib = siblingsPresent();
const skip = sib.ok ? false : `sibling repos missing: ${sib.missing.join(", ")}`;
const approved = JSON.parse(readFileSync(join(import.meta.dirname, "..", "registry", "feature-gates.json"), "utf8")) as Record<string, unknown>;
const WATCHED = ["radiology.enabled", "radiology.queue", "radiology.pacs.dicomweb", "radiology.safety.rule_approval"];

test("feature gates: every Radiology flag matches its approved default and launch lock", { skip }, () => {
  const gates = approved.radiology as Record<string, Gate>;
  const flags = ALL_MANIFESTS.find((m) => m.id === "radiology")!.featureFlags;
  const drift: string[] = [];
  for (const f of flags) {
    const g = gates[f.key];
    if (!g) { drift.push(`${f.key}: no approval entry`); continue; }
    if (!!f.defaultOn !== g.defaultOn) drift.push(`${f.key}: defaultOn is ${!!f.defaultOn}, approved ${g.defaultOn}`);
    if (!!f.launchLocked !== g.launchLocked) drift.push(`${f.key}: launchLocked is ${!!f.launchLocked}, approved ${g.launchLocked}`);
  }
  for (const k of Object.keys(gates)) if (!flags.some((f) => f.key === k)) drift.push(`${k}: approved but no longer declared`);
  assert.deepEqual(drift, [], "feature gate drift: record the founder approval in registry/feature-gates.json or revert the manifest");
  for (const k of WATCHED) assert.ok(gates[k]?.approval.evidence, `${k}: approval evidence required`);
  for (const [k, g] of Object.entries(gates)) if (g.approval.status === "FOUNDER_CONFIRMATION_PENDING") console.warn(`feature gate awaiting founder confirmation: ${k}`);
});
