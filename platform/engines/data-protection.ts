// S19 data-protection operations: retention schedules per market and record type, legal hold, and data-subject requests (access, portability, correction,
// erasure) with deadlines and an audit trail. Egypt's personal-data law first; the periods and deadlines come from the market pack, never from this code:
// a record type with no counsel-approved period is RETAINED (never deleted) until counsel sets one (Dental action 2). Retention enforcement has no flag
// (compliance); the request workflow sits behind `<vertical>.data_requests`.
import { createHash } from "node:crypto";
import { addDays, addMonths, assertIsoDate, compareDates, dateOf } from "./day-math.ts";

export interface RetentionRule { market: string; recordType: string; months: number | null; from: "CREATED" | "LAST_ACTIVITY" | "CLOSED"; basis: string; approvedBy?: string }
export interface RecordMeta { recordId: string; orgRef: string; market: string; recordType: string; subjectRef: string; createdOn: string; lastActivityOn?: string; closedOn?: string }
export interface LegalHold { holdId: string; orgRef: string; subjectRef?: string; recordType?: string; reason: string; placedBy: string; placedAt: string; releasedAt?: string }
export type RetentionDecision = { action: "RETAIN"; reason: "NO_APPROVED_PERIOD" | "PERIOD_RUNNING" | "LEGAL_HOLD" | "NO_ANCHOR"; until?: string; holdId?: string } | { action: "DISPOSE"; eligibleSince: string };

const holdApplies = (h: LegalHold, r: RecordMeta) => h.orgRef === r.orgRef && !h.releasedAt && (!h.subjectRef || h.subjectRef === r.subjectRef) && (!h.recordType || h.recordType === r.recordType);
/** Decide one record on a date. Legal hold always wins; no approved rule means retain; otherwise dispose once the period from its anchor has run. */
export function retentionDecision(r: RecordMeta, rules: RetentionRule[], holds: LegalHold[], on: string): RetentionDecision {
  assertIsoDate(on, "on");
  const hold = holds.find((h) => holdApplies(h, r)); if (hold) return { action: "RETAIN", reason: "LEGAL_HOLD", holdId: hold.holdId };
  const rule = rules.find((x) => x.market === r.market && x.recordType === r.recordType);
  if (!rule || rule.months === null || !rule.approvedBy) return { action: "RETAIN", reason: "NO_APPROVED_PERIOD" };
  const anchor = rule.from === "CREATED" ? r.createdOn : rule.from === "CLOSED" ? r.closedOn : (r.lastActivityOn ?? r.createdOn);
  if (!anchor) return { action: "RETAIN", reason: "NO_ANCHOR" };
  const until = addMonths(anchor, rule.months);
  return compareDates(on, until) > 0 ? { action: "DISPOSE", eligibleSince: addDays(until, 1) } : { action: "RETAIN", reason: "PERIOD_RUNNING", until };
}
/** The disposal batch for a run: records eligible for disposal and a summary of what is retained and why. Disposal itself is the product's job (soft delete, then purge). */
export function disposalRun(records: RecordMeta[], rules: RetentionRule[], holds: LegalHold[], orgRef: string, on: string): { dispose: string[]; retained: Record<string, number> } {
  const dispose: string[] = []; const retained: Record<string, number> = {};
  for (const r of records) { if (r.orgRef !== orgRef) continue; const d = retentionDecision(r, rules, holds, on); if (d.action === "DISPOSE") dispose.push(r.recordId); else retained[d.reason] = (retained[d.reason] ?? 0) + 1; }
  return { dispose, retained };
}

// ───────────────────────────── data-subject requests ─────────────────────────────
export type DsrKind = "ACCESS" | "PORTABILITY" | "CORRECTION" | "ERASURE" | "OBJECTION";
export type DsrState = "RECEIVED" | "IDENTITY_VERIFIED" | "IN_PROGRESS" | "FULFILLED" | "PARTIALLY_FULFILLED" | "REFUSED" | "WITHDRAWN";
export interface DsrPolicy { market: string; responseDays: number; extensionDays: number }
export interface DataRequest {
  requestId: string; orgRef: string; subjectRef: string; kind: DsrKind; state: DsrState; receivedAt: string; dueOn: string; extended: boolean;
  identityMethod?: string; outcome?: { fulfilled: string[]; withheld: Array<{ recordType: string; reason: string }> }; history: Array<{ state: DsrState; at: string; byRef: string; note?: string }>;
}
const NEXT: Record<DsrState, DsrState[]> = {
  RECEIVED: ["IDENTITY_VERIFIED", "REFUSED", "WITHDRAWN"], IDENTITY_VERIFIED: ["IN_PROGRESS", "REFUSED", "WITHDRAWN"], IN_PROGRESS: ["FULFILLED", "PARTIALLY_FULFILLED", "REFUSED", "WITHDRAWN"],
  FULFILLED: [], PARTIALLY_FULFILLED: [], REFUSED: [], WITHDRAWN: [],
};
export function receiveRequest(r: { requestId: string; orgRef: string; subjectRef: string; kind: DsrKind; receivedAt: string; byRef: string }, p: DsrPolicy): DataRequest {
  if (!Number.isInteger(p.responseDays) || p.responseDays <= 0) throw new Error("the market pack must set a response period");
  return { ...r, state: "RECEIVED", dueOn: addDays(dateOf(r.receivedAt), p.responseDays), extended: false, history: [{ state: "RECEIVED", at: r.receivedAt, byRef: r.byRef }] };
}
/** Moves a request. Nothing is released before identity is verified; a refusal or partial outcome must give reasons per withheld record type. */
export function moveRequest(d: DataRequest, to: DsrState, at: string, byRef: string, x: { identityMethod?: string; note?: string; outcome?: DataRequest["outcome"] } = {}): DataRequest {
  if (!NEXT[d.state].includes(to)) throw new Error(`illegal request transition ${d.state} -> ${to}`);
  if (to === "IDENTITY_VERIFIED" && !x.identityMethod) throw new Error("record how identity was verified");
  if (to === "REFUSED" && !x.note?.trim()) throw new Error("a refusal needs a reason");
  if (to === "PARTIALLY_FULFILLED" && !x.outcome?.withheld.length) throw new Error("a partial outcome lists what was withheld and why");
  if (to === "PARTIALLY_FULFILLED" && x.outcome!.withheld.some((w) => !w.reason.trim())) throw new Error("each withheld record type needs a reason");
  return { ...d, state: to, ...(x.identityMethod ? { identityMethod: x.identityMethod } : {}), ...(x.outcome ? { outcome: x.outcome } : {}), history: [...d.history, { state: to, at, byRef, ...(x.note ? { note: x.note } : {}) }] };
}
/** One extension per request, by the market's extension period, with a reason. */
export function extend(d: DataRequest, p: DsrPolicy, at: string, byRef: string, reason: string): DataRequest {
  if (d.extended) throw new Error("already extended"); if (!reason.trim()) throw new Error("an extension needs a reason"); if (p.extensionDays <= 0) throw new Error("the market allows no extension");
  return { ...d, extended: true, dueOn: addDays(d.dueOn, p.extensionDays), history: [...d.history, { state: d.state, at, byRef, note: `extended: ${reason}` }] };
}
export const isOverdue = (d: DataRequest, on: string) => !["FULFILLED", "PARTIALLY_FULFILLED", "REFUSED", "WITHDRAWN"].includes(d.state) && compareDates(on, d.dueOn) > 0;

/** For an erasure request: which records can be erased now and which must be kept (legal hold or a retention period still running), with the reason. */
export function erasurePlan(records: RecordMeta[], rules: RetentionRule[], holds: LegalHold[], d: DataRequest, on: string): { erase: string[]; keep: Array<{ recordId: string; recordType: string; reason: string }> } {
  if (d.kind !== "ERASURE") throw new Error("not an erasure request");
  const erase: string[] = []; const keep: Array<{ recordId: string; recordType: string; reason: string }> = [];
  for (const r of records) {
    if (r.orgRef !== d.orgRef || r.subjectRef !== d.subjectRef) continue;
    const dec = retentionDecision(r, rules, holds, on);
    if (dec.action === "RETAIN" && (dec.reason === "LEGAL_HOLD" || dec.reason === "PERIOD_RUNNING" || dec.reason === "NO_APPROVED_PERIOD")) keep.push({ recordId: r.recordId, recordType: r.recordType, reason: dec.reason === "LEGAL_HOLD" ? "legal hold" : dec.reason === "PERIOD_RUNNING" ? `retention obligation until ${dec.until}` : "retention period not yet set by counsel" });
    else erase.push(r.recordId);
  }
  return { erase, keep };
}

export interface ExportPart { recordType: string; recordId: string; mimeType: string; bytes: Buffer }
/** Manifest for an access or portability export: every part with its SHA-256 and the manifest's own hash, so the copy given to the patient can be verified. */
export function exportManifest(d: DataRequest, parts: ExportPart[], generatedAt: string): { requestId: string; subjectRef: string; generatedAt: string; parts: Array<{ recordType: string; recordId: string; mimeType: string; sizeBytes: number; sha256: string }>; manifestSha256: string } {
  if (d.kind !== "ACCESS" && d.kind !== "PORTABILITY") throw new Error("exports are for access or portability requests");
  if (d.state !== "IN_PROGRESS") throw new Error("verify identity and start the request before exporting");
  const list = parts.map((p) => ({ recordType: p.recordType, recordId: p.recordId, mimeType: p.mimeType, sizeBytes: p.bytes.length, sha256: createHash("sha256").update(p.bytes).digest("hex") })).sort((a, b) => (a.recordType + a.recordId < b.recordType + b.recordId ? -1 : 1));
  const body = { requestId: d.requestId, subjectRef: d.subjectRef, generatedAt, parts: list };
  return { ...body, manifestSha256: createHash("sha256").update(JSON.stringify(body)).digest("hex") };
}
