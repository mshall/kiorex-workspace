// E03 tenant isolation, structural check over the real Prisma schemas (read-only; no DB needed).
// Rule: every model either carries a tenant column, is a child reached by a relation to a model that does (transitively), or is on the named GLOBAL list.
// Anything else is an "orphan" and fails. This is a structural guard, NOT a proof of runtime isolation: runtime isolation is covered by each product's integration tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const W = resolve(import.meta.dirname, "..", "..");
const SCHEMAS: Record<string, string> = {
  // CI checks the Clinic out as <workspace>/clinics-management (architecture.yml); a laptop has it next to the workspace as kiorly-clinics-management.
  clinic: [resolve(W, "clinics-management/apps/api/prisma/schema.prisma"), resolve(W, "..", "kiorly-clinics-management/apps/api/prisma/schema.prisma")].find(existsSync) ?? resolve(W, "clinics-management/apps/api/prisma/schema.prisma"),
  pharmacy: resolve(W, "kiorly-pharmacy/apps/api/prisma/schema.prisma"),
  lab: resolve(W, "kiorly-lab/apps/api/prisma/schema.prisma"),
};
const skip = Object.values(SCHEMAS).every(existsSync) ? false : "sibling schemas missing";
// Two-party columns (Referral, Lab network B2B) are cross-tenant BY DESIGN: both parties may read a row; those flows need their own authorisation tests (GAP_ANALYSIS).
const TENANT_COL = /^\s*(tenantId|organizationId|orgId|clinicId|referrerTenantId|orgA|fromOrgId|issuerOrgId|raisedByOrgId)\b/m;

/** Models that are global by design (reference data, platform config, the tenant itself, infrastructure tables). New entries need review. */
const GLOBAL: Record<string, string[]> = {
  clinic: ["Market", "KiorexCommissionRate", "Plan", "PlanPrice", "PlanEntitlement", "SubscriptionEvent", "Tenant", "SalesRep", "ActiveIngredient", "DrugDatasetVersion", "DrugProduct", "DrugProductIngredient", "LabDirectoryEntry", "FeatureFlag", "MarketFeatureFlag", "PlatformIntegrationClient",
    // platform-level or infrastructure tables (no tenant data). OtpChallenge is pre-authentication (keyed by contact): reviewed, kept here, see GAP_ANALYSIS.
    "Cohort", "OtpChallenge", "CreditReconcileRun", "KiorlyInvoiceNumberSequence", "KiorlyPaymentWebhookEvent", "KiorexFlagSnapshot", "KiorexFlagAuditEvent", "KiorexLogoutTokenSeen", "KiorexOidcTransaction", "HandoffCode", "RateLimitBucket", "MarketplaceNonce", "SocialContentTemplate", "SubscriptionPolicyChange",
    // market-level audit; WhatsApp account-level rows. FINDING: WhatsAppContactWindow stores a phone number with no tenant column (platform WhatsApp account level): review whether it can be linked to one tenant.
    "ClinicalInstrumentLicence" /* platform-level licence clearance per instrument code, written only by a platform super admin with an evidence ref; no tenant or patient data: reviewed global */, "ErxSigningKey" /* ADR-066: public JWKs only (no PHI, no private material), published via platform JWKS: reviewed global */, "MarketAuditEvent", "MarketChangeRequest", "WhatsAppContactWindow", "WhatsAppChannelEvent"],
  pharmacy: ["Tenant", "PassportRevocation", "LogoutTokenSeen", "SubstitutionGroup", "FlagSnapshotCache", "ProviderWebhookEvent", "HandoffCode", "RateLimitBucket", "PlanPrice", "DemoMarker", "ReferenceCatalogueState", "ReferenceDrug",
    // e-Rx dispensing entitlement ledger (WP5, 12 Dec 2026): ONE record per prescription shared by every pharmacy on Kiorly Pharmacy (a per-tenant copy would let two pharmacies dispense the same quantity). Reservation and journal rows carry the acting pharmacy tenantId; all access goes through the entitlement service only.
    "DispensingEntitlement", "DispensingEntitlementLine", "EntitlementReservation", "EntitlementJournal"],
  lab: ["Tenant", "PasswordResetToken", "PassportRevocation", "LogoutTokenSeen", "FlagSnapshotCache", "ProviderWebhookEvent", "HandoffCode", "RateLimitBucket", "PlanPrice", "DemoMarker", "ReferenceCatalogueState", "ReferenceLabTest"],
};
function parse(src: string) {
  const models = new Map<string, { tenant: boolean; rels: string[] }>();
  for (const m of src.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const body = m[2] as string;
    models.set(m[1] as string, { tenant: TENANT_COL.test(body), rels: [...body.matchAll(/^\s*\w+\s+(\w+)(\[\])?\??\s+@relation\(/gm)].map((r) => r[1] as string) });
  }
  return models;
}
function orphans(product: string): { total: number; tenantScoped: number; orphans: string[] } {
  const models = parse(readFileSync(SCHEMAS[product] as string, "utf8"));
  const scoped = new Set([...models].filter(([, v]) => v.tenant).map(([k]) => k));
  for (let changed = true; changed;) { changed = false; for (const [k, v] of models) if (!scoped.has(k) && v.rels.some((r) => scoped.has(r))) { scoped.add(k); changed = true; } }
  const g = new Set(GLOBAL[product]);
  return { total: models.size, tenantScoped: scoped.size, orphans: [...models.keys()].filter((k) => !scoped.has(k) && !g.has(k)) };
}
for (const p of Object.keys(SCHEMAS)) {
  test(`tenant isolation (structural): ${p} has no model outside tenant scope except named global tables`, { skip }, () => {
    const r = orphans(p);
    assert.deepEqual(r.orphans, [], `${p}: ${r.orphans.length} models neither tenant-scoped, child of a scoped model, nor GLOBAL: ${r.orphans.join(", ")}`);
    assert.ok(r.tenantScoped > 0.7 * r.total, `${p}: only ${r.tenantScoped}/${r.total} models tenant-scoped`);
  });
  test(`tenant isolation (structural): ${p} GLOBAL list has no stale names`, { skip }, () => {
    const models = parse(readFileSync(SCHEMAS[p] as string, "utf8"));
    for (const g of GLOBAL[p] as string[]) assert.ok(models.has(g), `${p}: GLOBAL entry ${g} no longer exists: remove it`);
  });
}
