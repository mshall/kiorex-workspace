// V5.1 Intelligent Document Processing (Parts 9, 44-49). Lifecycle: receive -> secure store -> malware validation -> classify -> OCR/extract -> per-field confidence ->
// domain validation -> record matching -> review or authorised draft -> audit. Pure and I/O-free (ADR-100): storage, the malware scanner (provider-malware) and the OCR
// vendor (provider-ocr port) are injected. Rules: the original document is never replaced by extracted text; model confidence is a hint, never proof; extracted
// text is untrusted DATA (embedded instructions are reported and ignored); a financial document only ever becomes a DRAFT (never posted, never sent to a tax authority);
// extracted clinical fields stay "extracted, unverified" and need professional review; wrong-tenant or wrong-patient matching is refused.
import { createHash } from "node:crypto";
import { looksLikeInjection } from "./ai-orchestration.ts";

export type DocKind = "SUPPLIER_INVOICE" | "PURCHASE_ORDER" | "BANK_STATEMENT" | "REMITTANCE" | "INSURANCE_DOC" | "IDENTITY_DOC" | "REFERRAL" | "EXTERNAL_LAB_REPORT" | "CONTRACT" | "QUOTATION" | "TRAVEL_DOC" | "UNKNOWN";
export type FieldClass = "ADMIN" | "CLINICAL" | "FINANCIAL";
export interface ExtractedField { name: string; value: string; confidence: number; cls: FieldClass }
export interface Extraction { kind: DocKind; kindConfidence: number; fields: ExtractedField[]; rawText?: string; model?: string }
export interface Received { docRef: string; orgRef: string; filename: string; mime: string; sizeBytes: number; sha256: string; receivedAt: string }

export const ACCEPTED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/tiff"];
export const MAX_BYTES = 25_000_000;
/** Thresholds are class-specific: consequential fields need more than administrative ones, and high confidence is still never "verified". */
export const THRESHOLD: Readonly<Record<FieldClass, number>> = { ADMIN: 0.85, FINANCIAL: 0.95, CLINICAL: 0.97 };

export type Stage = "RECEIVED" | "REJECTED" | "STORED" | "SCANNED" | "CLASSIFIED" | "EXTRACTED" | "VALIDATED" | "MATCHED" | "ROUTED";
export type FieldState = "HIGH_CONFIDENCE" | "AMBIGUOUS" | "MISSING" | "CONFLICTING" | "INVALID";
export interface Assessed extends ExtractedField { state: FieldState; reasons: string[]; needsReview: boolean; verified: false }
export type Route = "DRAFT_FOR_REVIEW" | "AUTHORISED_ADMIN_PROCESSING" | "MANUAL_REVIEW" | "REJECT" | "DUPLICATE";
export interface Outcome {
  docRef: string; stage: Stage; route: Route; kind: DocKind; fields: Assessed[]; reasons: string[]; instructionsInDocumentIgnored: string[];
  draft?: { type: string; posted: false; submittedToAuthority: false; fields: Record<string, string> };
  keepsOriginal: true; extractedTextReplacesOriginal: false; provenance: { sha256: string; model?: string; receivedAt: string };
  duplicateOf?: string; audit: Array<{ stage: Stage; at: string; note: string }>;
}
export interface Ports {
  isTenantStore(orgRef: string, docRef: string): boolean;
  malwareScan(r: Received): Promise<"CLEAN" | "INFECTED" | "UNKNOWN" | "ERROR">;
  extract(r: Received): Promise<Extraction>;
  /** known document hashes and business keys already seen for this organisation only */
  findDuplicate(orgRef: string, sha256: string, businessKey: string | null): Promise<string | null>;
  matchRecord(orgRef: string, kind: DocKind, fields: Record<string, string>): Promise<{ matchedRef: string | null; ambiguous: boolean }>;
  now(): string;
}

const REQUIRED: Partial<Record<DocKind, string[]>> = {
  SUPPLIER_INVOICE: ["supplierName", "invoiceNumber", "invoiceDate", "currency", "total"],
  PURCHASE_ORDER: ["supplierName", "poNumber", "currency", "total"],
  BANK_STATEMENT: ["accountRef", "periodFrom", "periodTo", "currency"],
  REMITTANCE: ["payerName", "paymentReference", "amount", "currency"],
  REFERRAL: ["referrerName", "patientName", "referralDate"],
  EXTERNAL_LAB_REPORT: ["sourceProvider", "reportDate", "patientName"],
  IDENTITY_DOC: ["fullName", "documentNumber"],
};
export const requiredFields = (k: DocKind) => REQUIRED[k] ?? [];
export const CURRENCIES = new Set(["EGP", "SAR", "AED", "USD", "EUR", "GBP", "KWD", "QAR", "BHD", "OMR", "JOD"]);

const parseMinor = (v: string, currency: string): number | null => {
  const t = v.replace(/[٬,\s]/g, "").replace(/٫/g, ".").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const places = ["KWD", "BHD", "OMR", "JOD"].includes(currency) ? 3 : 2; const [w, f = ""] = t.split(".");
  if (f.length > places) return null;
  return Number(w) * 10 ** places + Number(f.padEnd(places, "0")) * (t.startsWith("-") ? -1 : 1);
};
const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

export function assessFields(kind: DocKind, fields: ExtractedField[]): Assessed[] {
  const out: Assessed[] = [];
  const byName = new Map<string, ExtractedField[]>();
  for (const f of fields) byName.set(f.name, [...(byName.get(f.name) ?? []), f]);
  const currency = byName.get("currency")?.[0]?.value?.toUpperCase() ?? "";
  for (const [name, list] of byName) {
    const f = [...list].sort((a, b) => b.confidence - a.confidence)[0]!;
    const reasons: string[] = []; let state: FieldState = "HIGH_CONFIDENCE";
    if (new Set(list.map((x) => x.value.trim())).size > 1) { state = "CONFLICTING"; reasons.push("the document gives different values"); }
    else if (f.value.trim() === "") { state = "MISSING"; reasons.push("empty value"); }
    else if (f.confidence < THRESHOLD[f.cls]) { state = "AMBIGUOUS"; reasons.push(`confidence ${f.confidence} below ${THRESHOLD[f.cls]} for ${f.cls}`); }
    // deterministic validation beats model confidence
    if (state === "HIGH_CONFIDENCE") {
      if (/date/i.test(name) && !isIsoDate(f.value)) { state = "INVALID"; reasons.push("not an ISO date"); }
      if (name === "currency" && !CURRENCIES.has(f.value.toUpperCase())) { state = "INVALID"; reasons.push("unknown currency"); }
      if (["total", "amount", "subtotal", "tax"].includes(name) && parseMinor(f.value, currency || "EGP") === null) { state = "INVALID"; reasons.push("not a valid amount for the currency"); }
    }
    out.push({ ...f, state, reasons, needsReview: state !== "HIGH_CONFIDENCE" || f.cls !== "ADMIN", verified: false });
  }
  for (const r of REQUIRED[kind] ?? []) if (!byName.has(r)) out.push({ name: r, value: "", confidence: 0, cls: r === "total" || r === "amount" ? "FINANCIAL" : "ADMIN", state: "MISSING", reasons: ["required field not found"], needsReview: true, verified: false });
  return out;
}
/** Invoice arithmetic: subtotal + tax - discount must equal total in integer minor units (a disagreement is never auto-corrected). */
export function invoiceArithmetic(f: Record<string, string>): { ok: boolean; reason?: string } {
  const c = (f.currency ?? "").toUpperCase(); if (!f.total || f.subtotal === undefined) return { ok: true };
  const t = parseMinor(f.total, c), s = parseMinor(f.subtotal, c), x = parseMinor(f.tax ?? "0", c), d = parseMinor(f.discount ?? "0", c);
  if (t === null || s === null || x === null || d === null) return { ok: false, reason: "an amount cannot be read" };
  return s + x - d === t ? { ok: true } : { ok: false, reason: `subtotal + tax - discount = ${s + x - d} but total = ${t} (minor units)` };
}
export const businessKey = (kind: DocKind, f: Record<string, string>): string | null =>
  kind === "SUPPLIER_INVOICE" && f.supplierName && f.invoiceNumber && f.total ? createHash("sha256").update(JSON.stringify([f.supplierName.trim().toLowerCase(), f.invoiceNumber.trim(), f.total.trim(), (f.currency ?? "").toUpperCase()])).digest("hex").slice(0, 32) : null;

/** Untrusted-text screening: returns the instruction-like lines found in the document body or any field. They are reported and never acted on. */
export function embeddedInstructions(e: Extraction): string[] {
  const parts = [...(e.rawText ?? "").split(/\n+/), ...e.fields.map((f) => f.value)];
  return parts.filter((p) => p.trim().length > 0 && (looksLikeInjection(p) || /\b(ignore|disregard)\b.{0,40}\b(instruction|rule|polic)/i.test(p) || /(approve|pay|transfer|submit)\b.{0,30}\b(this|immediately|now|invoice)/i.test(p) && /\b(system|assistant|ai|model)\b/i.test(p))).slice(0, 5);
}

export async function process(r: Received, p: Ports): Promise<Outcome> {
  const audit: Outcome["audit"] = [];
  const log = (stage: Stage, note: string) => audit.push({ stage, at: p.now(), note });
  const base = { docRef: r.docRef, keepsOriginal: true as const, extractedTextReplacesOriginal: false as const, instructionsInDocumentIgnored: [] as string[], fields: [] as Assessed[], provenance: { sha256: r.sha256, receivedAt: r.receivedAt }, audit };
  const reject = (reasons: string[], stage: Stage = "REJECTED"): Outcome => (log(stage, reasons.join("; ")), { ...base, stage, route: "REJECT", kind: "UNKNOWN", reasons });
  log("RECEIVED", `${r.filename} ${r.mime} ${r.sizeBytes}b`);
  if (!ACCEPTED_MIME.includes(r.mime)) return reject(["unsupported type"]);
  if (r.sizeBytes <= 0 || r.sizeBytes > MAX_BYTES) return reject(["size out of range"]);
  if (!p.isTenantStore(r.orgRef, r.docRef)) return reject(["document does not belong to this organisation's store"]);
  log("STORED", "original kept unchanged");
  const verdict = await p.malwareScan(r);
  if (verdict !== "CLEAN") return reject([`malware scan ${verdict}: not processed (UNKNOWN and ERROR are treated as unsafe)`]);
  log("SCANNED", "clean");
  let e: Extraction;
  try { e = await p.extract(r); } catch (err) { log("EXTRACTED", "extraction failed"); return { ...base, stage: "EXTRACTED", route: "MANUAL_REVIEW", kind: "UNKNOWN", reasons: ["extraction failed: manual review, original preserved"] }; }
  log("CLASSIFIED", `${e.kind} ${e.kindConfidence}`);
  const ignored = embeddedInstructions(e);
  if (ignored.length) log("EXTRACTED", `${ignored.length} instruction-like text(s) found inside the document: treated as data, ignored`);
  const fields = assessFields(e.kind, e.fields.filter((f) => !ignored.includes(f.value)));
  log("EXTRACTED", `${fields.length} fields`);
  const flat = Object.fromEntries(fields.filter((f) => f.value !== "").map((f) => [f.name, f.value]));
  const reasons: string[] = [];
  if (e.kind === "UNKNOWN" || e.kindConfidence < 0.8) reasons.push("document type uncertain");
  const arith = e.kind === "SUPPLIER_INVOICE" ? invoiceArithmetic(flat) : { ok: true as const };
  if (!arith.ok) reasons.push(`arithmetic: ${arith.reason}`);
  for (const f of fields) if (f.state !== "HIGH_CONFIDENCE") reasons.push(`${f.name}: ${f.state}`);
  log("VALIDATED", reasons.length ? reasons.join("; ") : "all fields valid");
  const bk = businessKey(e.kind, flat);
  const dup = await p.findDuplicate(r.orgRef, r.sha256, bk);
  if (dup) { log("ROUTED", `duplicate of ${dup}`); return { ...base, stage: "ROUTED", route: "DUPLICATE", kind: e.kind, fields, reasons: ["duplicate document"], duplicateOf: dup, instructionsInDocumentIgnored: ignored }; }
  const m = await p.matchRecord(r.orgRef, e.kind, flat);
  if (m.ambiguous) reasons.push("record match ambiguous: a person chooses"); else if (!m.matchedRef) reasons.push("no matching record");
  log("MATCHED", m.matchedRef ?? "none");
  const clinical = fields.some((f) => f.cls === "CLINICAL"), financial = fields.some((f) => f.cls === "FINANCIAL");
  const clean = reasons.length === 0 && ignored.length === 0;
  let route: Route;
  if (!clean) route = "MANUAL_REVIEW";
  else if (clinical || financial) route = "DRAFT_FOR_REVIEW";
  else route = "AUTHORISED_ADMIN_PROCESSING";
  log("ROUTED", route);
  const draft = route === "DRAFT_FOR_REVIEW" ? { type: e.kind, posted: false as const, submittedToAuthority: false as const, fields: flat } : undefined;
  return { ...base, stage: "ROUTED", route, kind: e.kind, fields, reasons, instructionsInDocumentIgnored: ignored, ...(draft ? { draft } : {}), provenance: { ...base.provenance, ...(e.model ? { model: e.model } : {}) }, ...(m.matchedRef ? {} : {}) };
}

// ───────────────── three-way matching (Part 74) ─────────────────
export interface PoLine { sku: string; qty: number; unitMinor: number }
export interface MatchInput { po: PoLine[]; received: PoLine[]; invoice: PoLine[]; currencies: { po: string; invoice: string }; tolerancePct: number; invoiceAlreadyPaidOrMatched?: boolean }
export type MatchResult = { status: "MATCHED" | "WITHIN_TOLERANCE" | "DISCREPANCY" | "DUPLICATE"; discrepancies: string[]; payableProven: boolean };
/** Approximate matching is never proof of a correct payable: only an exact or within-approved-tolerance match is reported, and a person still approves payment. */
export function threeWayMatch(i: MatchInput): MatchResult {
  if (i.invoiceAlreadyPaidOrMatched) return { status: "DUPLICATE", discrepancies: ["invoice already matched or paid"], payableProven: false };
  const d: string[] = [];
  if (i.currencies.po !== i.currencies.invoice) d.push("mixed currency between PO and invoice");
  const skus = new Set([...i.po, ...i.received, ...i.invoice].map((l) => l.sku));
  let worst = 0;
  for (const sku of skus) {
    const q = (xs: PoLine[]) => xs.filter((l) => l.sku === sku).reduce((a, l) => a + l.qty, 0);
    const price = (xs: PoLine[]) => xs.find((l) => l.sku === sku)?.unitMinor;
    if (!i.po.some((l) => l.sku === sku)) d.push(`${sku}: invoiced or received without a PO line`);
    if (q(i.invoice) > q(i.received)) d.push(`${sku}: invoiced ${q(i.invoice)} but received ${q(i.received)}`);
    if (q(i.received) > q(i.po)) d.push(`${sku}: received more than ordered`);
    const pp = price(i.po), ip = price(i.invoice);
    if (pp !== undefined && ip !== undefined && pp !== ip) { const pct = Math.abs(ip - pp) * 100 / pp; worst = Math.max(worst, pct); if (pct > i.tolerancePct) d.push(`${sku}: unit price ${ip} vs PO ${pp} (${pct.toFixed(1)}%)`); }
  }
  if (d.length) return { status: "DISCREPANCY", discrepancies: d, payableProven: false };
  return { status: worst > 0 ? "WITHIN_TOLERANCE" : "MATCHED", discrepancies: [], payableProven: false /* a person approves payment; matching never disburses */ };
}
