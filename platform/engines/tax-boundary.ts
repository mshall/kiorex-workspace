// V5.1 Part 3: the provider tax responsibility boundary, as code. Pure, no I/O.
// Founder policy (ADR-011, restated in V5.1): every healthcare provider files and pays its own taxes. Kiorly records, calculates configured VAT lines,
// reports and exports, and lets an authorised person record a reference the provider obtained OUTSIDE Kiorly. Kiorly never submits, signs, files, pays,
// logs in to a tax portal, stores tax credentials or keys, or represents a provider to a tax authority. Nothing here can be switched on: there is no flag,
// role, tenant policy or custom workflow that lowers it. Every registry that accepts an action, tool, adapter, job, flag or host calls `assertNotProhibited`.

/** What the policy forbids, by name. Matching is on normalised identifiers (case, separators and common prefixes ignored). */
export const PROHIBITED_CAPABILITIES = [
  "TAX_EINVOICE_SUBMISSION", "TAX_ERECEIPT_SUBMISSION", "TAX_RETURN_FILING", "TAX_DECLARATION_SUBMISSION", "VAT_RETURN_SUBMISSION", "TAX_PAYMENT",
  "TAX_PORTAL_AUTOMATION", "TAX_PORTAL_LOGIN", "FISCAL_SIGNING", "TAX_REPRESENTATION", "TAX_AUTHORITY_COMMUNICATION", "FISCAL_APPROVAL_REFERENCE_CREATION",
  "TAX_DECLARATION_ACCEPTANCE", "TAX_CREDENTIAL_STORAGE", "FISCAL_KEY_USE",
] as const;
export type ProhibitedCapability = (typeof PROHIBITED_CAPABILITIES)[number];

export interface BoundaryRule { id: ProhibitedCapability; why: string; patterns: RegExp[] }

const AUTH = "(?:(?<![a-z])(?:eta|fta)(?![a-z])|zatca|fatoora|tax(?:ation)?[-_ ]?authority|revenue[-_ ]?authority|tax[-_ ]?portal|tax[-_ ]?office|fiscal[-_ ]?(?:portal|authority))";
export const BOUNDARY_RULES: readonly BoundaryRule[] = [
  { id: "TAX_EINVOICE_SUBMISSION", why: "Provider e-invoices are submitted by the provider outside Kiorly.", patterns: [/e[-_ ]?invoic\w*[-_. ]?(submi\w*|send|transmi\w*|push|post|issue[-_ ]?to[-_ ]?(?:eta|authority))/i, /(submi\w*|send|transmi\w*)[-_. ]?e[-_ ]?invoic/i, /einvoicing\.eta|invoicing\.eta\.gov|sdk\.(?:preprod\.)?invoicing/i] },
  { id: "TAX_ERECEIPT_SUBMISSION", why: "Provider e-receipts are submitted by the provider outside Kiorly.", patterns: [/e[-_ ]?receipt\w*[-_. ]?(submi\w*|send|transmi\w*|push|post)/i, /(submi\w*|send|transmi\w*)[-_. ]?e[-_ ]?receipt/i, /(?<![a-z])eta[-_ ]?receipts?(?![a-z])/i] },
  { id: "TAX_RETURN_FILING", why: "Provider tax returns are filed by the provider or its own accountant.", patterns: [/(?<![a-z])(tax|vat|fiscal)[-_. ]?(\w+[-_. ])?(submi\w*|file|filing|transmi\w*)(?![a-z])/i, /tax[-_ ]?return/i, /(file|filing)[-_. ]?(tax|vat)/i, /(tax|vat)[-_. ]?(file|filing)/i] },
  { id: "TAX_DECLARATION_SUBMISSION", why: "Tax declarations are the provider's own legal act.", patterns: [/tax[-_ ]?declaration/i, /declaration[-_. ]?(submi\w*|file)/i] },
  { id: "VAT_RETURN_SUBMISSION", why: "VAT returns are submitted by the provider.", patterns: [/vat[-_ ]?return/i, /vat[-_. ]?(submi\w*|filing)/i] },
  { id: "TAX_PAYMENT", why: "Kiorly never pays a provider's tax.", patterns: [/(?<![a-z])(tax|vat)[-_. ]?(\w+[-_. ])?pay(?![a-z])/i, /(pay|payment|remit|settle)[-_. ]?(of[-_ ]?)?(vat|tax|taxes)\b/i, /(vat|tax)[-_. ]?(payment|remittance)/i] },
  { id: "TAX_PORTAL_AUTOMATION", why: "No automation or RPA drives a government tax portal.", patterns: [new RegExp(`${AUTH}[-_. ]?(portal|rpa|robot|scrap|bot|automation)`, "i"), /(rpa|robot|scrap\w*|puppeteer|playwright)[-_. ]?.{0,20}(tax|fiscal|eta)[-_ ]?portal/i, /tax[-_ ]?portal/i] },
  { id: "TAX_PORTAL_LOGIN", why: "Kiorly never logs in to a tax portal as a provider.", patterns: [new RegExp(`${AUTH}[-_. ]?(login|sign[-_ ]?in|session|auth)`, "i"), /id\.eta\.gov|eta\.gov\.eg/i] },
  { id: "FISCAL_SIGNING", why: "Kiorly never signs fiscal documents (e-seal, CAdES, digital fiscal signature) for a provider.", patterns: [/(?<![a-z])(tax|fiscal)[-_. ]?(\w+[-_. ])?sign(?![a-z])/i, /fiscal[-_ ]?(sign|seal)/i, /e[-_ ]?seal/i, /cades/i, /sign[-_. ]?(fiscal|tax)[-_ ]?doc/i] },
  { id: "TAX_REPRESENTATION", why: "Kiorly is not a tax agent or fiscal representative.", patterns: [/tax[-_ ]?(agent|representative|representation|proxy)/i, /fiscal[-_ ]?representative/i, /on[-_ ]?behalf[-_ ]?of[-_ ]?(the[-_ ]?)?(provider|taxpayer)/i] },
  { id: "TAX_AUTHORITY_COMMUNICATION", why: "Kiorly does not communicate with a tax authority in a provider's name.", patterns: [new RegExp(`(send|submit|report|notify|transmit)[-_. ]?(to[-_ ]?)?${AUTH}`, "i"), new RegExp(`${AUTH}[-_. ]?(client|adapter|connector|gateway|api|sdk|webhook)`, "i"), new RegExp(`${AUTH}[-_. ]?(\\w+[-_. ])?(submi\\w*|send|report|transmi\\w*|file|filing|sign)`, "i"), /zatca|fatoora/i] },
  { id: "FISCAL_APPROVAL_REFERENCE_CREATION", why: "A fiscal approval reference exists only if the authority issued it; Kiorly cannot mint one.", patterns: [/(create|generate|mint|issue|fake|simulate)[-_. ]?(fiscal|tax|eta)[-_ ]?(uuid|reference|approval|acceptance|number|status)/i] },
  { id: "TAX_DECLARATION_ACCEPTANCE", why: "Accepting a legal tax declaration is the provider's own act.", patterns: [/(accept|approve|confirm)[-_. ]?(legal[-_ ]?)?tax[-_ ]?declaration/i] },
  { id: "TAX_CREDENTIAL_STORAGE", why: "Provider tax-portal credentials are never stored in Kiorly.", patterns: [new RegExp(`${AUTH}[-_. ]?(password|credential|secret|client[-_ ]?secret|api[-_ ]?key|token)`, "i"), /tax[-_ ]?(password|credential)/i] },
  { id: "FISCAL_KEY_USE", why: "A provider's fiscal-signing private key is never held or used by Kiorly.", patterns: [/fiscal[-_ ]?(private[-_ ]?key|certificate|cert|pfx|p12)/i, /(signing|e[-_ ]?seal)[-_ ]?(private[-_ ]?key|certificate|pfx|p12)/i] },
];

export type BoundaryChannel = "ACTION_ID" | "AGENT_TOOL" | "ADAPTER" | "SCHEDULED_JOB" | "FEATURE_FLAG" | "WORKFLOW_NODE" | "HTTP_HOST" | "INTEGRATION_CATEGORY" | "CREDENTIAL_KIND";
export interface BoundaryViolation { channel: BoundaryChannel; value: string; capability: ProhibitedCapability; why: string }

/** Identifiers that merely contain a prohibited word but are safe: exports and records for the provider's own accountant, and external references. */
const SAFE_EXACT = new Set(["tax_summary_export", "tax_breakdown_report", "accounting_export", "record_external_fiscal_reference", "accountant_review_pack", "vat_summary_report"]);
const SAFE_PREFIX = /^(export|report|record|summar\w+|preview|calculate|configure)[-_. ]/i;

export function findViolations(value: string, channel: BoundaryChannel): BoundaryViolation[] {
  const v = value.trim();
  if (!v) return [];
  const norm = v.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (SAFE_EXACT.has(norm)) return [];
  const out: BoundaryViolation[] = [];
  for (const r of BOUNDARY_RULES) {
    if (r.patterns.some((p) => p.test(v) || p.test(norm))) {
      // A "record/export/summary" verb may name a prohibited noun (record_vat_return_reference) only when it is a pure record or export, never a submission verb.
      if (SAFE_PREFIX.test(v) && !/(submi|send|transmi|file\b|filing|pay|login|sign|automat|rpa|post|push)/i.test(v)) continue;
      out.push({ channel, value, capability: r.id, why: r.why });
    }
  }
  return out;
}

export class TaxBoundaryError extends Error {
  readonly violations: BoundaryViolation[];
  constructor(violations: BoundaryViolation[]) {
    super(`PROHIBITED_BY_FOUNDER_POLICY: ${violations.map((x) => `${x.channel}:${x.value}→${x.capability}`).join("; ")}`);
    this.name = "TaxBoundaryError";
    this.violations = violations;
  }
}
/** Throws if the value names a prohibited capability. Call it from every registry; there is no override parameter by design. */
export function assertNotProhibited(channel: BoundaryChannel, ...values: Array<string | null | undefined>): void {
  const v = values.flatMap((x) => (x ? findViolations(x, channel) : []));
  if (v.length) throw new TaxBoundaryError(v);
}

/** Non-throwing form for scanners and UIs. */
export const isProhibited = (channel: BoundaryChannel, value: string): boolean => findViolations(value, channel).length > 0;

// ── Document classification (Part 10): an internal Kiorly document is never presented as a fiscal one. ──────────────────────────────────────────────────
export const DOCUMENT_CLASSES = [
  "INTERNAL_COMMERCIAL_INVOICE", "CUSTOMER_PAYMENT_RECEIPT", "TAX_CALCULATION_SUMMARY", "ACCOUNTING_EXPORT", "EXTERNAL_FISCAL_INVOICE", "EXTERNAL_FISCAL_RECEIPT", "PROVIDER_RECORDED_SUBMISSION_EVIDENCE",
] as const;
export type DocumentClass = (typeof DOCUMENT_CLASSES)[number];
export const INTERNAL_CLASSES: readonly DocumentClass[] = ["INTERNAL_COMMERCIAL_INVOICE", "CUSTOMER_PAYMENT_RECEIPT", "TAX_CALCULATION_SUMMARY", "ACCOUNTING_EXPORT"];

/** The only text a screen may print about an internal document's tax status. */
export const INTERNAL_DOCUMENT_NOTICE = {
  en: "Commercial document issued by the provider. It is not a government-registered tax document. The provider is responsible for its own tax filings.",
  ar: "مستند تجاري صادر من مقدم الخدمة، وليس مستندًا ضريبيًا مسجلًا لدى الجهة الحكومية. مقدم الخدمة مسؤول عن إقراراته الضريبية.",
} as const;

const MISLEADING = [
  /government[-\s]?approved/i, /tax[-\s]?(authority[-\s]?)?(approved|validated|accepted|registered)/i, /automatically\s+tax[-\s]?compliant/i, /tax\s+submitted\s+successfully/i,
  /fiscal(ly)?\s+(valid|registered|approved|accepted)/i, /submitted\s+to\s+(the\s+)?(tax|eta|zatca|fta)/i, /e-?invoice\s+(accepted|valid|approved)/i, /(الجهة|مصلحة|هيئة)\s*الضريب\w*\s*(اعتمد|قبل|وافق)/, /معتمد\s*(من)?\s*(الضرائب|الحكومة)/, /تم\s*(رفع|إرسال)\s*(الفاتورة|الإيصال)\s*(إلى|ل)\s*(الضرائب|الهيئة)/,
];
/** True when copy claims government acceptance, validation or fiscal registration. Use it in UI copy lint, marketing lint and document templates. */
export const misleadingFiscalClaim = (text: string): boolean => MISLEADING.some((r) => r.test(text));

/**
 * Whether a document may display a fiscal status. Only a document of an EXTERNAL class, backed by evidence a person recorded, may show one; an internal
 * invoice number or identifier is never evidence. Returns the label to show, or null when no fiscal status may be shown.
 */
export function fiscalStatusLabel(doc: { class: DocumentClass; evidence?: ExternalFiscalReference | null }): { en: string; ar: string } | null {
  if (!(doc.class === "EXTERNAL_FISCAL_INVOICE" || doc.class === "EXTERNAL_FISCAL_RECEIPT" || doc.class === "PROVIDER_RECORDED_SUBMISSION_EVIDENCE")) return null;
  if (!doc.evidence || !doc.evidence.recordedBy.trim() || !doc.evidence.reference.trim()) return null;
  return { en: `Reference recorded by the provider (${doc.evidence.reference}); not verified by Kiorly`, ar: `مرجع سجّله مقدم الخدمة (${doc.evidence.reference})؛ لم تتحقق منه كيورلي` };
}

// ── External fiscal reference (Part 9 steps 7-8): a provider-recorded reference and optional uploaded evidence. Recording is a note, never a submission. ──
export interface ExternalFiscalReference {
  orgRef: string; docNo: string; kind: "INVOICE" | "RECEIPT" | "RETURN" | "PAYMENT" | "OTHER"; reference: string; issuedBy: string; issuedOn: string;
  recordedBy: string; recordedAt: string; evidenceFileRef?: string; note?: string;
}
export type ReferenceProblem = "NOT_AN_ACCOUNTANT_OR_ADMIN" | "ORG_MISMATCH" | "REFERENCE_REQUIRED" | "ISSUER_REQUIRED" | "DATE_INVALID" | "FUTURE_DATE" | "DUPLICATE_REFERENCE" | "NOTE_CONTAINS_SECRET";
/** Roles that may record an external reference. The accountant role has no other tax capability. */
export const REFERENCE_RECORDERS = new Set(["ORG_ADMIN", "ACCOUNTANT", "FINANCE_MANAGER"]);
const SECRETISH = /(password|passwd|secret|private[-_ ]?key|client[-_ ]?secret|bearer\s+[a-z0-9._-]{12,}|-----BEGIN)/i;
export function validateExternalReference(r: ExternalFiscalReference, actor: { role: string; orgRef: string }, existing: readonly ExternalFiscalReference[], nowIso: string): ReferenceProblem[] {
  const p: ReferenceProblem[] = [];
  if (!REFERENCE_RECORDERS.has(actor.role)) p.push("NOT_AN_ACCOUNTANT_OR_ADMIN");
  if (actor.orgRef !== r.orgRef) p.push("ORG_MISMATCH");
  if (!r.reference.trim()) p.push("REFERENCE_REQUIRED");
  if (!r.issuedBy.trim()) p.push("ISSUER_REQUIRED");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.issuedOn) || Number.isNaN(Date.parse(r.issuedOn))) p.push("DATE_INVALID");
  else if (r.issuedOn > nowIso.slice(0, 10)) p.push("FUTURE_DATE");
  if (existing.some((e) => e.orgRef === r.orgRef && e.kind === r.kind && e.reference === r.reference)) p.push("DUPLICATE_REFERENCE");
  if (r.note && SECRETISH.test(r.note)) p.push("NOTE_CONTAINS_SECRET");
  return p;
}

// ── Accountant role (Part 12): what it may and may not do. ──────────────────────────────────────────────────────────────────────────────────────────────
export const ACCOUNTANT_PERMISSIONS = [
  "finance.records.read", "finance.exceptions.read", "finance.statements.prepare", "finance.export.create", "finance.tax_calc.read", "finance.external_reference.record", "finance.evidence.upload", "finance.close.prepare",
] as const;
export const ACCOUNTANT_DENIED_PREFIXES = ["clinical.", "patient.", "rx.", "lab.result.", "radiology.report.", "tax.submit", "tax.file", "tax.pay", "fiscal."] as const;
export function accountantMayDo(permission: string): boolean {
  if (ACCOUNTANT_DENIED_PREFIXES.some((p) => permission.startsWith(p))) return false;
  return (ACCOUNTANT_PERMISSIONS as readonly string[]).includes(permission);
}

// ── Tax configuration governance (Part 13): effective-dated, approved, never silently altering finalised transactions. ─────────────────────────────────
export interface TaxConfigVersion { orgRef: string; categoryCode: string; rateBps: number; effectiveFrom: string; approvedBy: string; approvedAt: string; supersedes?: string; version: number }
export function validateTaxConfigChange(next: TaxConfigVersion, history: readonly TaxConfigVersion[], actor: { id: string; role: string }): string[] {
  const p: string[] = [];
  if (!["ORG_ADMIN", "ACCOUNTANT", "FINANCE_MANAGER"].includes(actor.role)) p.push("ONLY_ADMIN_OR_ACCOUNTANT");
  if (!Number.isInteger(next.rateBps) || next.rateBps < 0 || next.rateBps > 10_000) p.push("RATE_RANGE");
  if (!next.approvedBy || next.approvedBy === actor.id) p.push("APPROVER_MUST_DIFFER_FROM_AUTHOR");
  const mine = history.filter((h) => h.orgRef === next.orgRef && h.categoryCode === next.categoryCode);
  const latest = mine.reduce<TaxConfigVersion | undefined>((a, b) => (!a || b.version > a.version ? b : a), undefined);
  if (latest && next.version !== latest.version + 1) p.push("VERSION_MUST_INCREMENT");
  if (latest && next.effectiveFrom <= latest.effectiveFrom) p.push("EFFECTIVE_DATE_MUST_ADVANCE");
  return p;
}
/** The rate that applied on a document's date, from the versions in force then. A later rate change never touches an earlier document. */
export function rateOn(history: readonly TaxConfigVersion[], orgRef: string, categoryCode: string, docDate: string): TaxConfigVersion | undefined {
  return history.filter((h) => h.orgRef === orgRef && h.categoryCode === categoryCode && h.effectiveFrom <= docDate).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
}

// ── Kiorly's own corporate context (Part 15): never mixed with provider money. ───────────────────────────────────────────────────────────────────────
export const KIORLY_REVENUE_STREAMS = ["SAAS_SUBSCRIPTION", "MARKETPLACE_FEE", "TRANSACTION_FEE", "AI_USAGE", "AUTOMATION_SUBSCRIPTION", "INTEGRATION_CHARGE", "OTHER_APPROVED"] as const;
export type KiorlyRevenueStream = (typeof KIORLY_REVENUE_STREAMS)[number];
export type MoneyOwner = "KIORLY" | "PROVIDER";
/** GMV (money that belongs to a provider) is never Kiorly revenue; only the approved fee is. */
export function kiorlyRevenueMinor(lines: ReadonlyArray<{ owner: MoneyOwner; stream: KiorlyRevenueStream | "PROVIDER_GMV"; amountMinor: number }>): number {
  let t = 0;
  for (const l of lines) { if (l.owner === "KIORLY" && l.stream !== "PROVIDER_GMV") t += l.amountMinor; }
  return t;
}
export function assertNotCustomerCredential(kind: string): void { assertNotProhibited("CREDENTIAL_KIND", kind); }
