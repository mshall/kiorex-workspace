// NON-PRODUCTION proof of concept (brief section 11): Kiorly Home Care, a sixth vertical. Status SCAFFOLD, every flag launch-locked and default off.
// It adds ONLY home-care specifics: nurse dispatch, geographic coverage, visit-resource assignment. Everything else is a shared capability selected in the manifest.
import type { VerticalManifest } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";

export const homeCareManifest: VerticalManifest = {
  manifestSchemaVersion: 1,
  id: "home-care-poc",
  displayName: { en: "Kiorly Home Care (proof of concept)", ar: "كيورلي للرعاية المنزلية (نموذج تجريبي)" },
  version: "0.0.1",
  frameworkRange: ">=1.0.0 <2.0.0",
  status: "SCAFFOLD",
  organizationTypes: ["INDEPENDENT_ORGANIZATION", "INTEGRATED_DEPARTMENT"],
  countries: ["EG"],
  departmentTypes: ["home_care"],
  permissions: [
    { key: "home-care-poc.view", description: "View home visits" },
    { key: "home-care-poc.dispatch", description: "Dispatch a nurse to a visit" },
    { key: "home-care-poc.coverage.manage", description: "Manage geographic coverage zones" },
  ],
  capabilities: ["patient-management", "staff-management", "organization-management", "branch-management", "department-management", "appointment-scheduling", "resource-scheduling", "service-catalog", "digital-orders", "clinical-documentation", "billing", "payments", "notifications", "consent", "marketplace-publishing", "patient-results-access", "reporting", "audit-logging", "subscription-management", "secure-documents"],
  entitlements: [
    { key: "home-care-poc.access", description: "Base access", plans: ["pro"] },
    { key: "home-care-poc.marketplace", description: "Marketplace publishing", plans: ["pro"] },
  ],
  featureFlags: [
    { key: "home-care-poc.enabled", description: "Master switch", defaultOn: false, launchLocked: true },
    { key: "home-care-poc.marketplace", description: "Kiorex marketplace publishing", defaultOn: false, launchLocked: true },
  ],
  navigation: [{ id: "visits", labelKey: "home-care-poc.nav.visits", route: "/home-care/visits", permission: "home-care-poc.view" }],
  dashboardWidgets: [{ id: "todays-visits", labelKey: "home-care-poc.widget.today", permission: "home-care-poc.view" }],
  serviceCatalogTypes: ["home_nursing_visit"],
  resourceTypes: ["nurse", "visit_vehicle"],
  marketplace: { eligible: true, serviceTypes: ["home_nursing_visit"], requiresProviderVerification: true },
  integrations: [],
  configSchemas: [{ key: "home-care-poc.coverage", description: "Coverage defaults", fields: { maxRadiusKm: "number", zones: "string[]" } }],
  events: [{ name: "HomeCarePocVisitAssigned", version: "1.0.0", description: "A nurse was assigned to a visit (PoC event)" }],
  reportingCapabilities: ["visits_per_nurse"],
  dependsOn: [],
  safety: { clinicalAiDefault: "DISABLED", requiresCredentialedSignoff: true },
};

// ---- The only new domain logic: coverage and assignment (pure, typed, no EAV) ----
export interface Zone { id: string; centre: { lat: number; lng: number }; radiusKm: number }
export interface Nurse { id: string; zoneIds: string[]; busyUntil: number; credentialedFor: string[] }
const R = 6371;
export function distanceKm(a: Zone["centre"], b: Zone["centre"]): number {
  const t = (d: number) => (d * Math.PI) / 180, dLat = t(b.lat - a.lat), dLng = t(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export function inCoverage(zones: Zone[], p: Zone["centre"]): Zone | undefined { return zones.find((z) => distanceKm(z.centre, p) <= z.radiusKm); }
/** Picks a free, credentialed nurse of the zone covering the patient; the earliest-free wins, ties by id (deterministic). Returns a refusal reason instead of guessing. */
export function assignNurse(zones: Zone[], nurses: Nurse[], at: number, patient: Zone["centre"], service: string): { nurseId: string } | { refused: "OUT_OF_COVERAGE" | "NO_CREDENTIALED_NURSE_FREE" } {
  const z = inCoverage(zones, patient);
  if (!z) return { refused: "OUT_OF_COVERAGE" };
  const ok = nurses.filter((n) => n.zoneIds.includes(z.id) && n.busyUntil <= at && n.credentialedFor.includes(service)).sort((a, b) => a.busyUntil - b.busyUntil || a.id.localeCompare(b.id));
  return ok[0] ? { nurseId: ok[0].id } : { refused: "NO_CREDENTIALED_NURSE_FREE" };
}
