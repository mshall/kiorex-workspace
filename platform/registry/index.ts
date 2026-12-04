// Workspace vertical registry (ADR-096): every Phase 0 vertical registered through the same KVF registry, validated and conformance-checked.
import { VerticalRegistry } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import type { VerticalManifest } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { referenceVerticalManifest } from "../../kiorly-radiology/packages/vertical-framework/reference/reference-vertical.ts";
import { radiologyManifest } from "../../kiorly-radiology/packages/radiology-domain/src/manifest.ts";
import { dentalManifest } from "../../kiorly-dental/packages/dental-domain/src/manifest.ts"; // own repository since ADR-107
import { clinicManifest } from "./manifests/clinic.ts";
import { labManifest } from "./manifests/lab.ts";
import { pharmacyManifest } from "./manifests/pharmacy.ts";

export const PHASE0_MANIFESTS: VerticalManifest[] = [clinicManifest, pharmacyManifest, labManifest, radiologyManifest, dentalManifest];
export const ALL_MANIFESTS: VerticalManifest[] = [...PHASE0_MANIFESTS, referenceVerticalManifest];

export function buildRegistry(): VerticalRegistry {
  const r = new VerticalRegistry();
  for (const m of ALL_MANIFESTS) r.register(m);
  return r;
}
