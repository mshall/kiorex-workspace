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
  return producedEvents(productKey).map((e) => ({ name: e.type, version: "1.0.0", description: `${e.aggregateType ?? "event"} (${e.status}) from kiorex-contracts` }));
}

export const namespaced = (id: string, keys: string[], what: string): PermissionDef[] =>
  keys.map((k) => ({ key: `${id}.${k}`, description: `${what} ${k}` }));
