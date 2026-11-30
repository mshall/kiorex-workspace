// Kiorly Pharmacy Management (Kiorly PM): descriptive KVF manifest of the Pharmacy product (ADR-096). No Pharmacy behaviour changes.
import type { VerticalManifest } from "../../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { pharmacyPermissions } from "../facts.ts";
import { eventsFor, flagsFor, namespaced } from "./common.ts";

const STATUS = "BUILD" as const; // built and tested locally, not deployed

export const pharmacyManifest: VerticalManifest = {
  manifestSchemaVersion: 1,
  id: "pharmacy",
  productKey: "kiorly-pharmacy",
  displayName: { en: "Kiorly Pharmacy Management", ar: "كيورلي لإدارة الصيدليات" },
  version: "0.0.1",
  frameworkRange: ">=1.1.0 <2.0.0",
  status: STATUS,
  organizationTypes: ["INDEPENDENT_ORGANIZATION", "INTEGRATED_DEPARTMENT"],
  countries: ["EG"],
  departmentTypes: ["community-pharmacy", "hospital-pharmacy"],
  permissions: namespaced("pharmacy", pharmacyPermissions(), "Pharmacy permission"),
  capabilities: ["patient-management", "staff-management", "organization-management", "branch-management", "department-management", "service-catalog", "digital-orders", "inventory-management", "billing", "payments", "insurance", "notifications", "marketplace-publishing", "audit-logging", "reporting", "subscription-management", "consent"],
  entitlements: [
    { key: "pharmacy.access", description: "Base access", plans: [] },
    { key: "pharmacy.marketplace", description: "Kiorex orders", plans: [] },
  ],
  featureFlags: flagsFor("kiorly-pharmacy", "pharmacy", STATUS),
  flagBindings: { enabled: "pharmacy.module", marketplace: "pharmacy.kiorex_orders" },
  navigation: [],
  dashboardWidgets: [],
  serviceCatalogTypes: ["medication_order", "prescription_fulfilment"],
  resourceTypes: ["dispensing_counter"],
  marketplace: { eligible: true, serviceTypes: ["medication_order", "prescription_fulfilment"], requiresProviderVerification: true },
  integrations: [
    { id: "erx-verification", kind: "prescriptions", required: false, validationStatus: "PROTOCOL_TESTED" },
    { id: "kiorly-pay", kind: "payments", required: false, validationStatus: "SIMULATED" },
  ],
  configSchemas: [],
  events: eventsFor("kiorly-pharmacy"),
  reportingCapabilities: ["sales", "stock_value", "expiry"],
  dependsOn: [],
  safety: { clinicalAiDefault: "DISABLED", requiresCredentialedSignoff: true },
};
