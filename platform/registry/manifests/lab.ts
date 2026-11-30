// Kiorly Laboratory Management (Kiorly LM): descriptive KVF manifest of the Lab product (ADR-096). No Lab behaviour changes.
import type { VerticalManifest } from "../../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { labPermissions } from "../facts.ts";
import { eventsFor, flagsFor, namespaced } from "./common.ts";

const STATUS = "BUILD" as const; // built and tested locally, not deployed

export const labManifest: VerticalManifest = {
  manifestSchemaVersion: 1,
  id: "lab",
  productKey: "kiorly-lab",
  displayName: { en: "Kiorly Laboratory Management", ar: "كيورلي لإدارة المعامل" },
  version: "0.0.1",
  frameworkRange: ">=1.1.0 <2.0.0",
  status: STATUS,
  organizationTypes: ["INDEPENDENT_ORGANIZATION", "INTEGRATED_DEPARTMENT"],
  countries: ["EG"],
  departmentTypes: ["clinical-laboratory", "collection-centre"],
  permissions: namespaced("lab", labPermissions(), "Lab permission"),
  capabilities: ["patient-management", "staff-management", "organization-management", "branch-management", "department-management", "appointment-scheduling", "service-catalog", "digital-orders", "digital-referrals", "clinical-documentation", "inventory-management", "equipment-management", "billing", "payments", "notifications", "marketplace-publishing", "secure-documents", "audit-logging", "reporting", "subscription-management", "consent", "patient-results-access"],
  entitlements: [
    { key: "lab.access", description: "Base access", plans: [] },
    { key: "lab.marketplace", description: "Kiorex bookings", plans: [] },
  ],
  featureFlags: flagsFor("kiorly-lab", "lab", STATUS),
  flagBindings: { enabled: "lab.module", marketplace: "lab.kiorex_bookings" },
  navigation: [],
  dashboardWidgets: [],
  serviceCatalogTypes: ["lab_test", "lab_panel", "home_collection"],
  resourceTypes: ["analyzer", "collection_slot"],
  marketplace: { eligible: true, serviceTypes: ["lab_test", "lab_panel", "home_collection"], requiresProviderVerification: true },
  integrations: [
    { id: "lab-gateway-astm-hl7", kind: "analyzer", required: false, validationStatus: "SIMULATED" },
    { id: "fhir-r4-export", kind: "interoperability", required: false, validationStatus: "NOT_VALIDATED" },
    { id: "kiorly-pay", kind: "payments", required: false, validationStatus: "SIMULATED" },
  ],
  configSchemas: [],
  events: eventsFor("kiorly-lab"),
  reportingCapabilities: ["tat", "volume", "qc"],
  dependsOn: [],
  safety: { clinicalAiDefault: "DISABLED", requiresCredentialedSignoff: true },
};
