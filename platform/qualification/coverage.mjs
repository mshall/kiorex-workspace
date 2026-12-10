// What exists for V4.3 §100 (injected problems), §105 (integrated workflows) and §106 (negative cases). A static map: a cited
// file was located and its test title read; NOTHING here says the test was run or passed. NOT_LOCATED means not found by search.
// Paths starting "ws:" are in this repository; "<repo>:" paths are in a product repository.
// usage: node coverage.mjs [workspace root]   writes ../../_docs/final-closure-2026-12-09/E2E_AND_NEGATIVE_COVERAGE.md; with a
// root, first checks that every cited file exists on origin/main of its repository (exit 1 if not).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const e = (...n) => n.map((x) => `ws:e2e/test/${x}.e2e.ts`);
const x = (...n) => n.map((v) => `ws:e2e/test/xp/${v}.xp.ts`);
const C = (p) => `clinics-management:apps/api/src/${p}`, K = (p) => `kiorex-platform:apps/api/${p}`;
const PH = (p) => `kiorly-pharmacy:apps/api/test/${p}`, LB = (p) => `kiorly-lab:apps/api/test/${p}`, DN = (p) => `kiorly-dental:apps/dental-api/test/${p}`;

// [workflow, state, files, what is missing]. States: E2E_IN_CI (cross-service suite with a job in e2e.yml), E2E_MANUAL (suite exists,
// no CI job), PRODUCT_TESTS (inside one product only), NOT_LOCATED.
export const WORKFLOWS = [
  ["Six-vertical standalone operation", "PRODUCT_TESTS", [], "no single run starts all six products standalone"],
  ["Six-vertical connected operation", "E2E_MANUAL", x("xp-00-bootstrap", "xp-99-invariants"), "test/xp has no CI job; Dental and Nurse are not all covered in one run"],
  ["Provider onboarding", "E2E_IN_CI", e("19-org-onboarding", "22-standalone-connect"), "not every vertical"],
  ["Patient registration", "E2E_MANUAL", x("xp-01-registration"), ""],
  ["EMPI", "PRODUCT_TESTS", ["kiorex-patient-identity:test/empi-foundation.test.ts"], "no cross-service identity merge or unmerge run"],
  ["Health ID", "PRODUCT_TESTS", [K("test/health-passport.int.spec.ts")], "no cross-service run"],
  ["Family delegation", "PRODUCT_TESTS", [K("src/passport/passport-core.unit.spec.ts")], "unit evidence only"],
  ["Patient acquisition", "E2E_IN_CI", e("25-growth-booking", "27-growth-provider-journeys", "28-growth-platform-journeys"), ""],
  ["Clinical consultation", "E2E_IN_CI", e("06-lifecycle-review", "40-cross-product-real-clinic"), ""],
  ["ePrescription", "E2E_IN_CI", e("58-erx-relay"), ""],
  ["Pharmacy dispensing", "E2E_IN_CI", e("04-pharmacy", "17-staff-mobile-pharmacy", "58-erx-relay"), ""],
  ["Laboratory orders and reports", "E2E_IN_CI", e("05-lab", "41-lab-orders-cross-product"), ""],
  ["Radiology referrals and reports", "E2E_MANUAL", x("xp-05-radiology", "xp-11-radiology-pacs"), ""],
  ["Dental treatment", "PRODUCT_TESTS", [DN("v42-commercial.e2e.test.ts")], "no cross-service dental treatment journey"],
  ["Nursing visits", "E2E_IN_CI", e("11-nurse-lab", "13-home-visit", "14-care-plan"), ""],
  ["Insurance eligibility", "PRODUCT_TESTS", [C("billing/e2-remittance-financial.integration.test.ts")], "no cross-service eligibility run located"],
  ["Authorization", "PRODUCT_TESTS", [], "insurance pre-authorisation journey not located"],
  ["Claims", "PRODUCT_TESTS", [LB("insurance-claims.e2e.test.ts"), PH("wc-insurance.e2e.test.ts")], "mock payer only"],
  ["Remittance", "PRODUCT_TESTS", [C("billing/e2-remittance-financial.integration.test.ts")], "mock payer only"],
  ["Financial reconciliation", "E2E_MANUAL", x("xp-28-pay-ledger", "xp-99-invariants"), ""],
  ["Payments", "E2E_MANUAL", x("xp-06-payment", "xp-21-pay-clinic", "xp-22-pay-pharmacy", "xp-23-pay-lab", "xp-24-pay-radiology-dental"), "sandbox PSP only"],
  ["Refunds", "E2E_IN_CI", e("07-cancellation-refund", "40-edge-money"), "sandbox PSP only"],
  ["Surgical Care", "PRODUCT_TESTS", [K("src/surgical-care/surgical-care.unit.spec.ts")], "no end-to-end surgical journey located"],
  ["Health Passport", "PRODUCT_TESTS", [K("test/health-passport.int.spec.ts")], ""],
  ["Connected Care", "PRODUCT_TESTS", [K("test/care-hub.int.spec.ts")], ""],
  ["MessagingHub", "E2E_MANUAL", x("xp-08-comms", "xp-09-supplier-links"), "no real message provider"],
  ["Financial Intelligence", "PRODUCT_TESTS", [LB("fi-integrity.e2e.test.ts"), PH("fi-integrity.e2e.test.ts")], "no cross-product run"],
  ["Business Action Center", "PRODUCT_TESTS", [LB("fi.e2e.test.ts"), DN("v42-commercial.e2e.test.ts")], "no cross-product run"],
  ["Business Digital Twin", "PRODUCT_TESTS", [LB("fi-integrity.e2e.test.ts")], "no qualification run"],
  ["AI FinOps", "PRODUCT_TESTS", [K("src/ai-gateway/assistant/assistant.cost-reserve.unit.spec.ts")], "unit evidence only"],
  ["Customer Resolution", "NOT_LOCATED", [], ""],
  ["Migration", "PRODUCT_TESTS", [C("patient-identity/patient-onboarding.integration.test.ts"), ...e("47-edge-import")], "no migration from a real source system"],
  ["Security", "E2E_IN_CI", e("30-security", "46-edge-tenant", "56-security-phase34"), "no external penetration test"],
  ["Performance", "NOT_LOCATED", ["ws:platform/ops/kxtest-read-load.mjs"], "read-only probe exists; no write or business-workload run"],
  ["Backup and restore", "E2E_MANUAL", ["ws:platform/qualification/dr/restore-drill.sh", "ws:platform/qualification/dr/pitr-drill.sh"], "local containers, not the deployed environment"],
];

// [negative case, state, files, note]. States: TEST_LOCATED, PARTIAL, NOT_LOCATED.
export const NEGATIVES = [
  ["Wrong patient", "TEST_LOCATED", [C("billing/e25-payment-vs-clinical-state.integration.test.ts"), K("src/finance-documents/finance-documents.unit.spec.ts")], "payment and document paths"],
  ["Wrong tenant", "TEST_LOCATED", [C("appointments/e13-booking-concurrency.integration.test.ts"), ...e("46-edge-tenant")], ""],
  ["Wrong branch", "TEST_LOCATED", [C("reports/accountant-export.integration.test.ts"), PH("config-layers.e2e.test.ts")], ""],
  ["Wrong clinician", "TEST_LOCATED", [C("clinical/lab-followups.node.test.ts")], ""],
  ["Wrong payer", "TEST_LOCATED", [C("billing/e2-remittance-financial.integration.test.ts")], ""],
  ["Wrong currency", "TEST_LOCATED", [C("billing/e2-remittance-financial.integration.test.ts"), LB("fi-integrity.e2e.test.ts"), PH("fi-integrity.e2e.test.ts")], ""],
  ["Unauthorized representative", "TEST_LOCATED", [K("src/passport/passport-core.unit.spec.ts")], "unit evidence only"],
  ["Expired identity evidence", "PARTIAL", [C("clinical/lab-followups.integration.test.ts")], "expired access codes; expired identity document or verification not located"],
  ["Conflicting identity evidence", "TEST_LOCATED", [C("marketplace/marketplace-patient-intake-shared-phone.node.test.ts"), K("test/booking.int.spec.ts")], ""],
  ["Forwarded invitation", "NOT_LOCATED", [], ""],
  ["Replayed Health ID", "PARTIAL", [C("patient-onboarding/patient-onboarding.integration.test.ts"), K("test/partner-intake.int.spec.ts")], "token and request replay; a Health ID replay by name not located"],
  ["Revoked consent", "TEST_LOCATED", [K("test/diagnostics-wallet.int.spec.ts"), C("comms-hub/adr101-comms-hub.integration.test.ts")], ""],
  ["Invalid credentials", "TEST_LOCATED", [PH("passport-session.e2e.test.ts"), LB("passport-session.e2e.test.ts")], "invalid token"],
  ["Future authentication timestamps", "TEST_LOCATED", [K("src/surgical-care/surgical-care.step-up.unit.spec.ts"), "kiorly-lab:apps/gateway/test/signing.test.ts"], ""],
  ["Stale clinical approval", "PARTIAL", [C("billing/e2-remittance-financial.integration.test.ts"), K("test/growth-maker-checker.int.spec.ts")], "stale approvals in money and campaigns; a stale CLINICAL approval not located"],
  ["Conflicting quotation", "TEST_LOCATED", [DN("v42-commercial.e2e.test.ts")], "dental; surgical quotation conflict not located"],
  ["Concurrent reservation", "TEST_LOCATED", [C("appointments/e13-booking-concurrency.integration.test.ts"), K("test/booking.int.spec.ts")], "appointment slots; theatre and travel reservation not located"],
  ["Duplicate payment", "TEST_LOCATED", [C("billing-platform/sb02-kiorly-payments.integration.test.ts"), ...e("40-edge-money")], ""],
  ["Incorrect remittance allocation", "TEST_LOCATED", [C("billing/e2-remittance-financial.integration.test.ts")], ""],
  ["Financial double counting", "TEST_LOCATED", [LB("fi-integrity.e2e.test.ts"), PH("v42-integrity.e2e.test.ts")], ""],
  ["Truncated financial reporting", "TEST_LOCATED", [LB("fi-integrity.e2e.test.ts"), PH("fi-integrity.e2e.test.ts")], "Lab and Pharmacy; other products not located"],
  ["Incorrect reporting timezone", "TEST_LOCATED", [LB("fi-integrity.e2e.test.ts"), PH("fi-integrity.e2e.test.ts")], "Lab and Pharmacy"],
  ["Unauthorized Business Action", "TEST_LOCATED", [LB("fi.e2e.test.ts"), DN("security.e2e.test.ts")], ""],
  ["Unauthorized feature activation", "PARTIAL", [...e("08-flags", "38-market-zy"), K("test/pharmacy.int.spec.ts")], "OFF flags refuse and gates need two people; a refusal of activation by an unauthorised role not confirmed"],
  ["Cross-tenant access", "TEST_LOCATED", [...e("46-edge-tenant")], ""],
];

// [problem, shared engine rule (sim/longitudinal.mjs) or null, labelled synthetic set]. A product screen or adapter finding each one is NOT measured.
export const PROBLEMS = [
  ["Revenue decline", null, "extra"], ["Unbilled services", "UNBILLED_SERVICE", "business"], ["Incorrect prices", "PRICE_MISMATCH", "extra"],
  ["Duplicate payments", "REFUND_DUPLICATE (refunds only)", "extra"], ["Excessive discounts", "DISCOUNT_EXCESS", "extra"], ["Supplier price increases", "SUPPLIER_PRICE_RISE", "extra"],
  ["Stockouts", null, "business"], ["Near-expiry inventory", null, "business"], ["Inventory shrinkage", "INVENTORY_LOSS", "business"], ["Unprofitable services", "SERVICE_UNPROFITABLE", "business"],
  ["Delayed laboratory results", null, "business"], ["Analyzer downtime", null, "extra"], ["Delayed imaging reports", null, "business"], ["Underutilized resources", "RESOURCE_UNDERUSED", "extra"],
  ["Staff overtime", null, "extra"], ["Unassigned visits", null, "extra"], ["Late insurance claims", "CLAIM_LATE", "extra"], ["Incorrect remittance allocations", "UNMATCHED_COLLECTION (unallocated money only)", "extra"],
  ["Surgical reservation conflicts", null, "business"], ["Wrong-patient candidates", null, "business"], ["Support backlogs", null, "extra"],
];

export function render() {
  const cell = (f) => f.map((p) => `\`${p.replace(/^ws:/, "")}\``).join("<br>") || "—";
  const count = (rows) => Object.entries(rows.reduce((m, r) => ({ ...m, [r[1]]: (m[r[1]] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(", ");
  const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
  return `# End-to-end, negative and injected-problem coverage (V4.3 §100, §105, §106)

Generated by \`platform/qualification/coverage.mjs\`. Edit that file, not this one. A cited file was located and its test title read; **nothing here
says it ran or passed**, and none of it is release-candidate evidence. \`NOT_LOCATED\` means a search did not find it, not proof it does not exist.
Regression tests that fail on the pre-fix code (§106, last line) were not checked.

## Integrated workflows (§105): ${count(WORKFLOWS)}

${table(["Workflow", "State", "Evidence", "Gap"], WORKFLOWS.map(([n, s, f, g]) => [n, s, cell(f), g || "—"]))}

## Negative cases (§106): ${count(NEGATIVES)}

${table(["Case", "State", "Evidence", "Note"], NEGATIVES.map(([n, s, f, g]) => [n, s, cell(f), g || "—"]))}

## Injected business problems (§100)

All 21 types have labelled synthetic data with normal controls (\`sim/business.mjs\`, \`sim/business-extra.mjs\`). The shared detector engine covers
${PROBLEMS.filter((p) => p[1]).length}, two of them only in part. **No type has been measured through a product's own adapter, screens, authorisation, action or outcome
check**, so §100 precision, recall, recommendation and execution figures cannot be qualified yet.

${table(["Problem", "Shared engine rule", "Synthetic set"], PROBLEMS.map(([n, r, s]) => [n, r ?? "none", s === "extra" ? "business-extra.mjs or longitudinal.mjs" : "business.mjs"]))}
`;
}

if (process.argv[1]?.endsWith("coverage.mjs")) {
  const here = path.dirname(new URL(import.meta.url).pathname), ws = path.join(here, "../..");
  if (process.argv[2]) {
    const bad = [...new Set([...WORKFLOWS, ...NEGATIVES].flatMap((r) => r[2]))].filter((p) => {
      const [repo, file] = p.split(":");
      if (repo === "ws") return !fs.existsSync(path.join(ws, file));
      try { execFileSync("git", ["-C", path.join(process.argv[2], repo), "cat-file", "-e", `origin/main:${file}`], { stdio: "ignore" }); return false; } catch { return true; }
    });
    if (bad.length) { console.error("MISSING", bad); process.exit(1); }
  }
  fs.writeFileSync(path.join(ws, "_docs/final-closure-2026-12-09/E2E_AND_NEGATIVE_COVERAGE.md"), render());
  console.log("written", WORKFLOWS.length, "workflows", NEGATIVES.length, "negatives", PROBLEMS.length, "problems");
}
