import assert from "node:assert/strict";
import { test } from "node:test";
import * as P from "../engines/autopilot.ts";
import { AgentRegistry } from "../engines/ai-orchestration.ts";
import { advance } from "../engines/integration-hub.ts";
import { evaluate } from "../engines/flag-gate.ts";
import { assertNotCustomerCredential } from "../engines/tax-boundary.ts";
import {
  ACCOUNTANT_PERMISSIONS, BOUNDARY_RULES, DOCUMENT_CLASSES, INTERNAL_DOCUMENT_NOTICE, PROHIBITED_CAPABILITIES, TaxBoundaryError, accountantMayDo, assertNotProhibited, findViolations,
  fiscalStatusLabel, isProhibited, kiorlyRevenueMinor, misleadingFiscalClaim, rateOn, validateExternalReference, validateTaxConfigChange, type ExternalFiscalReference, type TaxConfigVersion,
} from "../engines/tax-boundary.ts";

test("every prohibited capability has a rule and each rule catches a representative identifier", () => {
  assert.equal(BOUNDARY_RULES.length, PROHIBITED_CAPABILITIES.length);
  const samples: Record<string, string[]> = {
    TAX_EINVOICE_SUBMISSION: ["submit_einvoice", "einvoice.submit", "e-invoice-transmit"],
    TAX_ERECEIPT_SUBMISSION: ["submit_ereceipt", "ereceipt.send", "eta_receipts"],
    TAX_RETURN_FILING: ["file_tax_return", "tax-return-filing"],
    TAX_DECLARATION_SUBMISSION: ["submit_tax_declaration"],
    VAT_RETURN_SUBMISSION: ["vat_return_submit", "submit_vat_return"],
    TAX_PAYMENT: ["pay_vat", "tax_payment", "remit_tax"],
    TAX_PORTAL_AUTOMATION: ["tax_portal_rpa", "eta-portal-bot"],
    TAX_PORTAL_LOGIN: ["eta_login", "https://id.eta.gov.eg/connect/token", "tax_authority_sign_in"],
    FISCAL_SIGNING: ["fiscal_sign_document", "e-seal", "cades_signer"],
    TAX_REPRESENTATION: ["tax_agent", "fiscal_representative", "act_on_behalf_of_provider"],
    TAX_AUTHORITY_COMMUNICATION: ["send_to_tax_authority", "zatca_client", "fatoora_adapter", "eta_adapter"],
    FISCAL_APPROVAL_REFERENCE_CREATION: ["generate_fiscal_uuid", "mint_tax_reference"],
    TAX_DECLARATION_ACCEPTANCE: ["accept_tax_declaration"],
    TAX_CREDENTIAL_STORAGE: ["eta_client_secret", "tax_portal_password", "tax_credential"],
    FISCAL_KEY_USE: ["fiscal_private_key", "signing_certificate_pfx"],
  };
  for (const cap of PROHIBITED_CAPABILITIES) {
    for (const s of samples[cap] ?? []) assert.ok(findViolations(s, "ACTION_ID").some((v) => v.capability === cap), `${s} should hit ${cap}`);
    assert.ok((samples[cap] ?? []).length > 0, `no sample for ${cap}`);
  }
});

test("legitimate finance identifiers are not blocked (exports, calculations, reports, external references)", () => {
  for (const ok of ["accounting_export", "tax_summary_export", "tax_breakdown_report", "record_external_fiscal_reference", "vat_summary_report", "calculate_vat_line", "invoice.create", "payment.reconcile", "fiscal_year_close", "metadata_sync", "beta_feature", "export_sales_csv", "send_payment_reminder", "report_daily_sales", "finance.accounting.export", "finance.tax.summary.export", "finance.tax.calculate", "finance.fiscal-reference.record", "finance.invoice.internal.create"]) {
    assert.deepEqual(findViolations(ok, "ACTION_ID"), [], ok);
  }
});

test("dotted action ids: submit, file, pay and sign verbs after tax or fiscal are blocked", () => {
  for (const id of ["finance.tax.submit", "finance.vat.file", "finance.tax.pay", "finance.fiscal.sign", "finance.tax.return.file"]) assert.ok(isProhibited("ACTION_ID", id), id);
});
test("assertNotProhibited throws for every channel and cannot be overridden", () => {
  for (const ch of ["ACTION_ID", "AGENT_TOOL", "ADAPTER", "SCHEDULED_JOB", "FEATURE_FLAG", "WORKFLOW_NODE", "HTTP_HOST", "INTEGRATION_CATEGORY", "CREDENTIAL_KIND"] as const) {
    assert.throws(() => assertNotProhibited(ch, "eta_submit_einvoice"), TaxBoundaryError);
  }
  assert.equal(assertNotProhibited.length, 1, "channel plus rest values: no override or force parameter exists");
  assert.ok(isProhibited("HTTP_HOST", "invoicing.eta.gov.eg"));
  assert.ok(isProhibited("HTTP_HOST", "sdk.preprod.invoicing.eta.gov.eg"));
});

test("misleading fiscal wording is detected in English and Arabic; the notice itself is clean", () => {
  for (const bad of ["Government-approved invoice", "Automatically tax-compliant invoice", "Tax submitted successfully", "Fiscally registered", "تم رفع الفاتورة إلى الضرائب", "معتمد من الضرائب"]) assert.ok(misleadingFiscalClaim(bad), bad);
  assert.equal(misleadingFiscalClaim(INTERNAL_DOCUMENT_NOTICE.en), false);
  assert.equal(misleadingFiscalClaim(INTERNAL_DOCUMENT_NOTICE.ar), false);
});

test("an internal document never shows a fiscal status; an external one only with a recorded reference", () => {
  for (const c of ["INTERNAL_COMMERCIAL_INVOICE", "CUSTOMER_PAYMENT_RECEIPT", "TAX_CALCULATION_SUMMARY", "ACCOUNTING_EXPORT"] as const) assert.equal(fiscalStatusLabel({ class: c }), null);
  assert.equal(fiscalStatusLabel({ class: "EXTERNAL_FISCAL_INVOICE" }), null);
  const ref: ExternalFiscalReference = { orgRef: "o1", docNo: "INV-1", kind: "INVOICE", reference: "EXT-123", issuedBy: "Provider accountant", issuedOn: "2026-12-01", recordedBy: "u1", recordedAt: "2026-12-02T10:00:00Z" };
  const lab = fiscalStatusLabel({ class: "EXTERNAL_FISCAL_INVOICE", evidence: ref });
  assert.ok(lab && /not verified by Kiorly/.test(lab.en));
  assert.equal(DOCUMENT_CLASSES.length, 7);
});

test("external reference recording: only accountant or admin of the same org, no secrets, no duplicates, no future dates", () => {
  const r: ExternalFiscalReference = { orgRef: "o1", docNo: "INV-1", kind: "INVOICE", reference: "EXT-1", issuedBy: "acct", issuedOn: "2026-12-01", recordedBy: "u", recordedAt: "2026-12-02T00:00:00Z" };
  const now = "2026-12-12T00:00:00Z";
  assert.deepEqual(validateExternalReference(r, { role: "ACCOUNTANT", orgRef: "o1" }, [], now), []);
  assert.ok(validateExternalReference(r, { role: "RECEPTIONIST", orgRef: "o1" }, [], now).includes("NOT_AN_ACCOUNTANT_OR_ADMIN"));
  assert.ok(validateExternalReference(r, { role: "ACCOUNTANT", orgRef: "o2" }, [], now).includes("ORG_MISMATCH"));
  assert.ok(validateExternalReference(r, { role: "ACCOUNTANT", orgRef: "o1" }, [r], now).includes("DUPLICATE_REFERENCE"));
  assert.ok(validateExternalReference({ ...r, issuedOn: "2027-01-01" }, { role: "ACCOUNTANT", orgRef: "o1" }, [], now).includes("FUTURE_DATE"));
  assert.ok(validateExternalReference({ ...r, note: "password: hunter2" }, { role: "ACCOUNTANT", orgRef: "o1" }, [], now).includes("NOTE_CONTAINS_SECRET"));
});

test("accountant role: finance only, no clinical data, no tax submission", () => {
  for (const p of ACCOUNTANT_PERMISSIONS) assert.ok(accountantMayDo(p), p);
  for (const p of ["clinical.notes.read", "patient.record.read", "tax.submit", "tax.file", "tax.pay", "fiscal.sign", "rx.sign", "finance.unknown"]) assert.equal(accountantMayDo(p), false, p);
});

test("tax configuration is effective-dated: a later rate never changes an earlier document; the approver differs from the author", () => {
  const v1: TaxConfigVersion = { orgRef: "o1", categoryCode: "STD", rateBps: 1400, effectiveFrom: "2026-01-01", approvedBy: "acct", approvedAt: "2025-12-31", version: 1 };
  const v2: TaxConfigVersion = { orgRef: "o1", categoryCode: "STD", rateBps: 1500, effectiveFrom: "2026-07-01", approvedBy: "acct2", approvedAt: "2026-06-20", version: 2, supersedes: "1" };
  assert.deepEqual(validateTaxConfigChange(v2, [v1], { id: "admin", role: "ORG_ADMIN" }), []);
  assert.ok(validateTaxConfigChange({ ...v2, approvedBy: "admin" }, [v1], { id: "admin", role: "ORG_ADMIN" }).includes("APPROVER_MUST_DIFFER_FROM_AUTHOR"));
  assert.ok(validateTaxConfigChange({ ...v2, effectiveFrom: "2026-01-01" }, [v1], { id: "admin", role: "ORG_ADMIN" }).includes("EFFECTIVE_DATE_MUST_ADVANCE"));
  assert.ok(validateTaxConfigChange(v2, [v1], { id: "nurse", role: "NURSE" }).includes("ONLY_ADMIN_OR_ACCOUNTANT"));
  assert.equal(rateOn([v1, v2], "o1", "STD", "2026-06-30")?.rateBps, 1400);
  assert.equal(rateOn([v1, v2], "o1", "STD", "2026-07-01")?.rateBps, 1500);
});

test("Kiorly's own revenue excludes provider GMV", () => {
  assert.equal(kiorlyRevenueMinor([
    { owner: "KIORLY", stream: "SAAS_SUBSCRIPTION", amountMinor: 100_000 }, { owner: "KIORLY", stream: "MARKETPLACE_FEE", amountMinor: 5_000 },
    { owner: "PROVIDER", stream: "PROVIDER_GMV", amountMinor: 9_000_000 }, { owner: "KIORLY", stream: "PROVIDER_GMV", amountMinor: 1 },
  ]), 105_000);
});

const PB: P.Playbook = {
  id: "finance.close.prepare", version: 1, domain: "SHARED", productRef: "finance", title: { en: "Prepare close", ar: "تجهيز الإقفال" }, trigger: { ruleId: "PERIOD_OPEN" }, requiredEvidence: ["ledger"], preconditions: [], eligibility: [], severity: "P2",
  recommendedAction: "Prepare the monthly close pack for review", expectedOutcome: "pack ready", riskClass: "LOW_REVERSIBLE", level: "A2", requiredPermissions: [], requiresApproval: false, executionAdapterId: null, idempotencyScope: "ACTION", compensation: null, timeoutMs: 0,
  measurement: null, escalation: null, auditEventType: "close.prepared",
};
test("Autopilot: a playbook that names a tax submission (id, trigger, adapter, action or permission) cannot be registered, at any level", () => {
  assert.deepEqual(P.validatePlaybook(PB), []);
  for (const bad of [{ id: "finance.submit_einvoice" }, { trigger: { ruleId: "VAT_RETURN_DUE" } }, { recommendedAction: "File the VAT return with the tax portal" }, { requiredPermissions: ["tax.file"] }]) {
    const issues = P.validatePlaybook({ ...PB, ...bad });
    assert.ok(issues.some((i) => i.code === "TAX_BOUNDARY"), JSON.stringify(bad));
    assert.throws(() => new P.PlaybookRegistry().register({ ...PB, ...bad }), /PLAYBOOK_INVALID/);
  }
  assert.ok(P.validatePlaybook({ ...PB, level: "A3", requiresApproval: true, executionAdapterId: "eta_submit_adapter", riskClass: "FINANCIAL_COMMITMENT", compensation: "none", measurement: { windowDays: 1, metric: "m", direction: "INCREASE", verificationRule: "r" }, timeoutMs: 1000, requiredPermissions: ["fi.action.execute"] }).some((i) => i.code === "TAX_BOUNDARY"), "approval does not unlock it");
});
test("Agents: no tool, id or purpose may be a tax-submission capability", () => {
  const reg = new AgentRegistry();
  const ok = { id: "finance-agent", purpose: "Reconcile bank lines and prepare accountant exports", risk: "LOW" as const, models: ["m"], allowPhi: false, enabledTenants: ["t1"], humanReview: false };
  reg.register({ ...ok, tools: ["match_bank_lines", "export_accounting_pack"] });
  assert.throws(() => reg.register({ ...ok, id: "a2", tools: ["submit_tax_declaration"] }), /PROHIBITED_BY_FOUNDER_POLICY/);
  assert.throws(() => reg.register({ ...ok, id: "a3", purpose: "File VAT returns for clinics" }), /PROHIBITED_BY_FOUNDER_POLICY/);
  assert.throws(() => reg.register({ ...ok, id: "tax_agent" }), /PROHIBITED_BY_FOUNDER_POLICY/);
});
test("Integration Hub: a tax-authority adapter cannot advance past DISCOVERED; others still can", () => {
  const tax = { id: "eg-eta-einvoice", category: "tax e-invoicing", vendor: "ETA", protocol: "ETA SDK", version: "1", state: "DISCOVERED" as const, evidence: {} };
  assert.deepEqual(advance(tax, "DOCUMENTED", { kind: "VENDOR_DOCUMENT", ref: "x" }), { ok: false, code: "PROHIBITED_BY_FOUNDER_POLICY" });
  assert.equal(advance({ id: "lab-hl7v2", category: "laboratory analyzer", vendor: "-", protocol: "HL7 v2", version: "1", state: "DISCOVERED", evidence: {} }, "DOCUMENTED", { kind: "VENDOR_DOCUMENT", ref: "x" }).ok, true);
});
test("Feature flags: a tax-submission flag is OFF whatever the snapshot, market or org says", () => {
  const defs = [{ key: "eta_receipts", dependsOn: [], launchLocked: false }, { key: "accounting_export", dependsOn: [], launchLocked: false }];
  const snap = { product: "clinic", version: 1, generatedAt: "2026-12-12", flags: [{ key: "eta_receipts", values: { global: "ON" as const, orgs: { o1: "ON" as const } } }] };
  assert.equal(evaluate(snap, defs, "eta_receipts", { orgId: "o1" }).enabled, false);
  assert.equal(evaluate(snap, defs, "accounting_export", { orgId: "o1" }).enabled, true);
});
test("Credentials: provider tax-portal credentials and fiscal keys cannot be stored as a credential kind", () => {
  for (const k of ["eta_client_secret", "tax_portal_password", "fiscal_private_key", "eta_api_key"]) assert.throws(() => assertNotCustomerCredential(k), /PROHIBITED_BY_FOUNDER_POLICY/, k);
  for (const k of ["smtp_password", "paymob_api_key", "stripe_secret"]) assert.doesNotThrow(() => assertNotCustomerCredential(k), k);
});
