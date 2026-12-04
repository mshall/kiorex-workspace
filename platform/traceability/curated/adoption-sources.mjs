// Import-proven adoption (4 Dec 2026): which shared package, module or symbol proves that a product consumes an engine.
// A product cell is IMPORT_PROVEN when its non-test source imports one of these (from a vendored package or, inside the
// kiorly-radiology monorepo, from the KVF source). Otherwise the build falls back to PATH_SIGNATURE (engine-defs `sig`).

/** @kiorex/engines module (file in platform/engines, imported as its camelCase namespace) -> engines it implements. */
export const ENGINE_MODULES = {
  "policy": ["E02"], "flag-gate": ["E06"], "config-resolver": ["E07"], "config-store": ["E07"], "secret-store": ["E07", "E45"],
  "arabic-text": ["E08"], "credential-expiry": ["E09"], "provider-onboarding": ["E09"], "provider-policy-packs": ["E09"], "provider-onboarding-workflow": ["E09", "E44"], "provider-ocr": ["E09", "E47"], "provider-risk-signals": ["E09"], "provider-sanctions": ["E09"], "provider-kyc": ["E09"], "provider-nid": ["E10"], "qr-code": ["E47"],
  "day-math": ["E13"], "provider-esign": ["E16"], "consent": ["E19"], "data-protection": ["E19", "E48"], "terminology": ["E20"],
  "pathway": ["E21"], "followup-reminders": ["E21", "E40"], "safety-rules": ["E22"], "inventory-core": ["E26"],
  "procurement": ["E27"], "maker-checker": ["E27", "E44"], "route-planner": ["E28"], "provider-maps": ["E28"], "provider-maps-amazon": ["E28"],
  "ledger-export": ["E29", "E31"], "csv-writer": ["E49"], "xlsx-writer": ["E49"], "pdf-document": ["E47"],
  "reconcile": ["E32"], "provider-bank": ["E32"], "claims": ["E34"], "insurance-core": ["E34"], "provider-insurance": ["E34"],
  "comms-client": ["E38", "E39"], "provider-push": ["E38"], "provider-apns": ["E38"], "provider-push-sender": ["E38"], "provider-otp": ["E01", "E38"], "provider-otp-store": ["E01"],
  "telehealth-session": ["E39"], "engagement": ["E40"], "feedback": ["E40", "E41"], "ai-orchestration": ["E42"], "provider-speech": ["E42"], "rag": ["E43"],
  "providers": ["E45"], "provider-runtime": ["E45"], "provider-harness": ["E45"], "provider-host": ["E45"], "provider-pacs": ["E45"], "provider-lab": ["E45"], "provider-transport": ["E45"], "provider-webhook": ["E45"], "provider-webhook-port": ["E45"], "provider-family": ["E45"], "provider-families": ["E45"], "provider-retry": ["E45"], "provider-breaker": ["E45"], "provider-idempotency": ["E45"], "provider-sigv4": ["E45"], "provider-types": ["E45"], "provider-scenario": ["E45"], "provider-fixture-transport": ["E45"],
  "event-inbox": ["E46"], "inbox-runner": ["E46"], "outbox-runner": ["E46"], "object-store": ["E47"], "provider-malware": ["E47"],
  "audit-chain": ["E48"], "provider-audit": ["E48"], "slo": ["E50"], "request-stats": ["E50"],
};

/** Kiorly Vertical Framework module (packages/vertical-framework/src/<file>.ts) -> engines it carries for Radiology and Dental. */
export const KVF_MODULES = {
  "semver": ["E05"], "capabilities": ["E05"], "manifest": ["E05"], "validate": ["E05"], "registry": ["E05"], "operating-mode": ["E05", "E07"], "scaffold": ["E05"], "conformance": ["E05"],
  "state-machine": ["E44"], "charting": ["E12"], "plans": ["E21"], "work-orders": ["E15"],
  "outbox-wire": ["E46"], "inbox-store": ["E46"], "sql-outbox": ["E46"], "outbox-emit": ["E46"], "comms-outbox-store": ["E38"],
  "ledger": ["E31"], "online-pay": ["E30"], "pay-redirect-allowlist": ["E30"], "instalments": ["E29"],
  "passport-signin": ["E01"], "staff-access": ["E01", "E02"], "vertical-features": ["E06"], "scheduling": ["E13"], "waitlist": ["E13"],
  "forms": ["E19", "E12"], "reporting": ["E49"], "assets": ["E26"], "referrals": ["E18"], "queue": ["E14"], "audit-chain-store": ["E48"], "vertical-api": ["E36", "E45"],
};

/** Other shared packages: package -> engines, optionally refined by imported symbol. */
export const PACKAGE_ENGINES = {
  "@kiorex/erx-core": () => ["E16"],
  "@kiorex/patient-identity": (sym) => (/canActFor|Relationship|guardian/i.test(sym) ? ["E10", "E11"] : ["E10"]),
  "@kiorex/pay-contract": (sym) => (/match|rollup|ipn|reconcil|settle/i.test(sym) ? ["E32"] : /commission/i.test(sym) ? ["E35"] : /fraud/i.test(sym) ? ["E30"] : ["E30"]),
  "@kiorex/contracts": (sym) => (/^(FLAGS|evaluateFlag|flag|isFlag)/i.test(sym) ? ["E06"] : /notify|comms/i.test(sym) ? ["E38"] : /commission/i.test(sym) ? ["E35"] : /sign|verify|hmac|canonical/i.test(sym) ? ["E46", "E45"] : ["E45"]),
  "@kiorly/field-visit": () => ["E28"],
  // workspace kiorly-commerce-kernel 0.1.0: entitlements/plans -> E06, price book -> E24, ledger/wallet/settlement -> E31, lifecycle and billing -> E33
  "@kiorly/commerce-kernel": (sym) => (/Entitlement|PlanCatalog|checkLimit/.test(sym) ? ["E06", "E33"] : /resolvePrice|nextPrice|PriceEntry|PriceList/.test(sym) ? ["E24"] : /ledger|Wallet|Settlement|orderFee/i.test(sym) ? ["E31"] : ["E33"]),
};

/** Content signatures (CONTENT_SIGNATURE basis, >= 2 non-test source files): for engines a product owns locally BY DESIGN (owner "per product"),
 *  where neither an import nor a path name shows the code. Code identifiers, not words. Used only when IMPORT_PROVEN and PATH_SIGNATURE fail. */
export const CONTENT_SIGNATURES = {
  E02: /\b(hasPermission|requirePermission|RequiresPerm(ission)?|ROLE_PERMISSIONS)\b|permissions\s*:\s*\[/,
  E03: /db\.tenant\(|\btenantId\b|where:\s*\{\s*orgId|set_config\(\s*['"]app\.|\borg_id\b/,
  E04: /\b(addBranch|provisionOrganization|createOrganization|branchId|organizationId)\b|\.lab\.(findMany|create|update)\b/,
  E05: /\bverticals?\.(port|core)\b|\/vertical\/v1\b|\bVerticalProduct\b|modules\.registry/,
  E08: /\buseTranslation\b|from ["']i18next["']|\bnameAr\b|\bname_ar\b|dir=["']rtl/,
  E09: /licen[cs]e(No|Number|_no|ValidUntil|_valid_until)\b|facilityVerification|verifyLicen[cs]e/,
  E11: /insert into patients\b|from patients\b|prisma\.(patient|customer)\./,
  E14: /verification-queue|verificationQueue|\bqueue_tickets?\b|checkInQueue/,
  E19: /\bconsent(Prompt|Grant|_grant|edScopes)\b|grantConsent|revokeConsent|prompt\.name\s*===\s*["']consent/,
  E20: /reference-sync|referenceSync|verifyReferenceFeedPage|\bloincCode\b|\bloinc_code\b/,
  E23: /\baddService\b|from services\b|prisma\.(service|catalog\w*)\./,
  E24: /\bprice_minor\b|\bpriceMinor\b|\bfeeMinor\b|\bpriceList\b|\bprice_list\b/,
  E44: /\bcanTransition\b|\bTRANSITIONS\b|\bsecondApprover\b|\bassertTransition\b/,
  E46: /\bevents\.emit\(|backchannel|\boutbox\b/,
  E48: /\bauditLog\b|\baudit_log\b|\bAuditService\b|\brecordAudit\b|await audit\(/,
  E50: /["'`]\/healthz?["'`]|\/health\/(live|ready)|readiness/,
};
/** Products whose vertical manifest is registered in the workspace KVF registry (platform/registry/manifests/<file>.ts, ADR-096): E05 adoption. */
export const WORKSPACE_MANIFESTS = { C: "clinic.ts", P: "pharmacy.ts", L: "lab.ts" };

/** Role signatures (R12, 4 Dec 2026): code that DOES what a shared engine does, whatever its function names are. A file matching `all` of a
 *  role's patterns, in product source that does not import the owning engine module, is a candidate local re-implementation. */
export const ROLE_SIGNATURES = {
  "csv-writer": { modules: ["csv-writer", "ledger-export"], all: [/\.replace\(\s*\/"\/g\s*,\s*['"`]""['"`]\s*\)|\.replaceAll\(\s*['"`]"['"`]\s*,\s*['"`]""['"`]\s*\)/, /\.join\(\s*['"`][,;\t]['"`]\s*\)/], why: "quotes CSV cells (doubled quotes) and joins them with a delimiter" },
  // writer intent: OOXML parts AND zip creation (zipSync, deflateRawSync, crc32), or a spreadsheet library's write call; a reader (unzip/inflate only) is not a writer
  "xlsx-writer": { modules: ["xlsx-writer"], all: [/\[Content_Types\]\.xml|xl\/worksheets\/sheet|from\s+["'](exceljs|xlsx|xlsx-populate|write-excel-file)["']/, /\bzipSync\(|deflateRawSync\(|\bcrc32\b|writeBuffer\(|XLSX\.write\(|writeFile\(/], why: "writes an .xlsx workbook (OOXML parts zipped here, or a spreadsheet library) instead of @kiorex/engines xlsxWriter" },
};
