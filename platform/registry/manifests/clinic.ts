// Kiorly Clinics Management (Kiorly CM): descriptive KVF manifest of the LIVE Clinic product (ADR-096).
// Lives in the workspace registry until FD-R09 lets it move into clinics-management; it changes no Clinic behaviour.
import type { VerticalManifest } from "../../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { clinicTenantRoles } from "../facts.ts";
import { eventsFor, flagsFor } from "./common.ts";

const STATUS = "BETA" as const; // deployed on kx-test with one real organisation; not generally available
const roles = clinicTenantRoles();

export const clinicManifest: VerticalManifest = {
  manifestSchemaVersion: 1,
  id: "clinic",
  productKey: "kiorly-clinic",
  displayName: { en: "Kiorly Clinics Management", ar: "كيورلي لإدارة العيادات" },
  version: "0.1.0",
  frameworkRange: ">=1.1.0 <2.0.0",
  status: STATUS,
  organizationTypes: ["INDEPENDENT_ORGANIZATION", "INTEGRATED_DEPARTMENT"],
  countries: ["EG"],
  departmentTypes: ["outpatient-clinic", "nursing", "home-care", "physiotherapy"],
  // Clinic authorises by tenant role (@Roles), not by fine-grained permission: one key per role (gap G-04 in ADR-096).
  permissions: roles.map((r) => ({ key: `clinic.role.${r.toLowerCase()}`, description: `Tenant role ${r}` })),
  capabilities: ["patient-management", "staff-management", "organization-management", "branch-management", "department-management", "appointment-scheduling", "resource-scheduling", "service-catalog", "digital-orders", "digital-referrals", "clinical-documentation", "billing", "payments", "insurance", "notifications", "marketplace-publishing", "secure-documents", "audit-logging", "reporting", "ai-integration", "subscription-management", "consent", "patient-results-access"],
  entitlements: [
    { key: "clinic.access", description: "Base access (subscription kernel plan key not yet named in code)", plans: [] },
    { key: "clinic.marketplace", description: "Kiorex listing", plans: [] },
  ],
  featureFlags: flagsFor("kiorly-clinic", "clinic", STATUS),
  // Clinic is the base product: no master switch; the listing flag is its marketplace switch.
  flagBindings: { enabled: null, marketplace: "clinic.kiorex_listing" },
  navigation: [],
  dashboardWidgets: [],
  serviceCatalogTypes: ["consultation", "telemedicine_consultation", "home_visit"],
  resourceTypes: ["consultation_room", "practitioner"],
  marketplace: { eligible: true, serviceTypes: ["consultation", "telemedicine_consultation"], requiresProviderVerification: true },
  integrations: [
    { id: "kiorex-marketplace-hmac", kind: "marketplace", required: false, validationStatus: "PROTOCOL_TESTED" },
    { id: "kiorly-pay", kind: "payments", required: false, validationStatus: "SIMULATED" },
    { id: "messaging", kind: "notifications", required: false, validationStatus: "SIMULATED" },
  ],
  configSchemas: [],
  events: eventsFor("kiorly-clinic"),
  reportingCapabilities: ["appointments", "revenue", "no_show_rate"],
  dependsOn: [],
  safety: { clinicalAiDefault: "DISABLED", requiresCredentialedSignoff: true },
};
