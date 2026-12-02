// Shared helpers for the live-product manifests. Facts (permissions, flags, events) come from facts.ts; only the
// descriptive parts (capabilities, organisation types, catalogue labels) are written by hand, and those are reviewed in ADR-096.
import type { FeatureFlagDef, EventDef, PermissionDef, VerticalStatus } from "../../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { producedEvents, productFlags } from "../facts.ts";

/** Manifest flags mirror the catalogue. BETA/GA: default = catalogue code default (ON unless launch-locked, ADR-023).
 *  BUILD: every flag defaults OFF in the manifest (stricter than the catalogue while the product is not deployed). */
export function flagsFor(productKey: string, id: string, status: VerticalStatus): FeatureFlagDef[] {
  return productFlags(productKey, id).namespaced.map((f) => ({
    key: f.key,
    description: `${f.class} flag from the control-plane catalogue`,
    defaultOn: status === "BETA" || status === "GA" ? !f.launchLocked : false,
    launchLocked: f.launchLocked,
  }));
}

/** Integration events this product publishes, from kiorex-contracts/events/index.json (contracts carry one envelope version, so 1.0.0). */
export function eventsFor(productKey: string): EventDef[] {
  return producedEvents(productKey).map((e) => ({ name: manifestEventName(e), version: "1.0.0", description: `${e.aggregateType ?? "event"} (${e.status}) from kiorex-contracts${manifestEventName(e) === e.type ? "" : ` (wire name ${e.type})`}` }));
}

const MANIFEST_NAME = /^[A-Z][A-Za-z0-9]+$|^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/;
/** The name a manifest declares: the contract type when the framework accepts it, otherwise its first PascalCase alias (contracts 1.31.0:
 *  the Clinic's dotted telehealth.session.* wire names are declared as TelehealthSession*). The wire name itself never changes. */
export function manifestEventName(e: { type: string; aliases?: string[] }): string {
  if (MANIFEST_NAME.test(e.type)) return e.type;
  return (e.aliases ?? []).find((a) => /^[A-Z][A-Za-z0-9]+$/.test(a)) ?? e.type;
}

export const namespaced = (id: string, keys: string[], what: string): PermissionDef[] =>
  keys.map((k) => ({ key: `${id}.${k}`, description: `${what} ${k}` }));
