// Insurance revenue-cycle helpers (E34 programme 2026-12-08): remittance matching,
// receivables ageing, RCM metrics, denial work-queue shapes. Pure integer minor-unit math.
// Does not post to Kiorly Pay or invent ledger entries — products map outputs to their ledgers.
import { createHash } from "node:crypto";
import type { InsuranceClaim } from "./insurance-core.ts";

export type AgeingBucket = "0_30" | "31_60" | "61_90" | "OVER_90";
export const AGEING_BUCKETS: readonly AgeingBucket[] = ["0_30", "31_60", "61_90", "OVER_90"];

export function ageingBucket(daysOutstanding: number): AgeingBucket {
  if (!Number.isFinite(daysOutstanding) || daysOutstanding < 0) throw new Error("INSURANCE_BAD_AGEING");
  if (daysOutstanding <= 30) return "0_30";
  if (daysOutstanding <= 60) return "31_60";
  if (daysOutstanding <= 90) return "61_90";
  return "OVER_90";
}

export type ReceivableKind = "SUBMITTED_EXPOSURE" | "ADJUDICATED";

export interface ReceivableRow {
  claimId: string;
  payerRef: string;
  administratorRef?: string;
  planRef?: string;
  branchRef?: string;
  providerRef?: string;
  currency: string;
  /** Amount still expected from the payer (minor units). */
  outstandingMinor: number;
  asOfDay: string; // YYYY-MM-DD
  openedOn: string; // YYYY-MM-DD
  /** Submitted/in-review exposure is not an adjudicated receivable. */
  kind?: ReceivableKind;
  /** Where openedOn came from (event provenance). */
  openedOnProvenance?: OpenedOnProvenance;
  disputedMinor?: number;
  deniedMinor?: number;
}

export interface AgeingReport {
  currency: string;
  asOfDay: string;
  buckets: Record<AgeingBucket, { count: number; amountMinor: number }>;
  byPayer: Record<string, { count: number; amountMinor: number }>;
  byKind: Record<ReceivableKind, { count: number; amountMinor: number }>;
  totalOutstandingMinor: number;
}

function dayDiff(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("INSURANCE_BAD_DATE");
  return Math.floor((b - a) / 86_400_000);
}

export function receivablesAgeing(rows: ReceivableRow[], currency: string, asOfDay: string): AgeingReport {
  const buckets = Object.fromEntries(AGEING_BUCKETS.map((k) => [k, { count: 0, amountMinor: 0 }])) as AgeingReport["buckets"];
  const byPayer: AgeingReport["byPayer"] = {};
  const byKind: AgeingReport["byKind"] = { SUBMITTED_EXPOSURE: { count: 0, amountMinor: 0 }, ADJUDICATED: { count: 0, amountMinor: 0 } };
  let total = 0;
  for (const r of rows) {
    if (r.currency !== currency || r.outstandingMinor <= 0) continue;
    if (!Number.isSafeInteger(r.outstandingMinor)) throw new Error("INSURANCE_BAD_AMOUNT");
    const days = dayDiff(r.openedOn, asOfDay);
    const b = ageingBucket(days);
    buckets[b].count++;
    buckets[b].amountMinor += r.outstandingMinor;
    const p = (byPayer[r.payerRef] ??= { count: 0, amountMinor: 0 });
    p.count++;
    p.amountMinor += r.outstandingMinor;
    const k = byKind[r.kind ?? "ADJUDICATED"];
    k.count++;
    k.amountMinor += r.outstandingMinor;
    total += r.outstandingMinor;
  }
  return { currency, asOfDay, buckets, byPayer, byKind, totalOutstandingMinor: total };
}

export type OpenedOnProvenance = "OPENED_EVENT" | "FIRST_SUBMITTED" | "ROOT_CLAIM";
export type OpenedOnReviewReason =
  | "NO_SUBMISSION_EVENT"
  | "UNPARSEABLE_DATE"
  | "OUT_OF_ORDER_HISTORY"
  | "OPENED_ON_CONFLICT"
  | "FUTURE_DATE"
  | "RESUBMISSION_CYCLE"
  | "ROOT_NOT_FOUND";
export type OpenedOnResolution =
  | { ok: true; openedOn: string; provenance: OpenedOnProvenance }
  | { ok: false; reason: OpenedOnReviewReason };

/** Business day (YYYY-MM-DD) of an ISO instant under a fixed UTC offset; null when unparsable. */
export function businessDayOf(at: unknown, tzOffsetMinutes = 0): string | null {
  if (typeof at !== "string") return null;
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return null;
  return new Date(t + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

/**
 * Resolve the immutable opened-on day. Sources, in order: the `receivableOpenedOn` event; the first SUBMITTED history entry;
 * for a resubmission the root claim's own resolution. There is NO fallback to updatedAt or to "today": anything ambiguous
 * (no submission event, unparsable or out-of-order or future dates, a conflict between event and history, a missing or cyclic root)
 * is reported for human review instead of being guessed.
 */
export function resolveReceivableOpenedOn(
  c: InsuranceClaim,
  opts: { byId?: ReadonlyMap<string, InsuranceClaim>; asOfDay?: string; tzOffsetMinutes?: number; _seen?: Set<string> } = {},
): OpenedOnResolution {
  const tz = opts.tzOffsetMinutes ?? 0;
  const seen = opts._seen ?? new Set<string>();
  if (seen.has(c.claimId)) return { ok: false, reason: "RESUBMISSION_CYCLE" };
  seen.add(c.claimId);
  if (c.resubmissionOf) {
    const root = opts.byId?.get(c.resubmissionOf);
    if (!root) return { ok: false, reason: "ROOT_NOT_FOUND" };
    const r = resolveReceivableOpenedOn(root, { ...opts, _seen: seen });
    return r.ok ? { ok: true, openedOn: r.openedOn, provenance: "ROOT_CLAIM" } : r;
  }
  const hist = Array.isArray(c.history) ? c.history : [];
  let prev = -Infinity;
  for (const h of hist) {
    const t = Date.parse(h?.at as string);
    if (!Number.isFinite(t)) return { ok: false, reason: "UNPARSEABLE_DATE" };
    if (t < prev) return { ok: false, reason: "OUT_OF_ORDER_HISTORY" };
    prev = t;
  }
  const submitted = hist.find((h) => h.status === "SUBMITTED");
  let day: string | null = null;
  let provenance: OpenedOnProvenance = "FIRST_SUBMITTED";
  if (c.receivableOpenedOn !== undefined) {
    day = businessDayOf(c.receivableOpenedOn, tz);
    if (!day) return { ok: false, reason: "UNPARSEABLE_DATE" };
    if (submitted && businessDayOf(submitted.at, tz) !== day) return { ok: false, reason: "OPENED_ON_CONFLICT" };
    provenance = "OPENED_EVENT";
  } else {
    if (!submitted) return { ok: false, reason: "NO_SUBMISSION_EVENT" };
    day = businessDayOf(submitted.at, tz);
    if (!day) return { ok: false, reason: "UNPARSEABLE_DATE" };
  }
  if (opts.asOfDay && day > opts.asOfDay) return { ok: false, reason: "FUTURE_DATE" };
  return { ok: true, openedOn: day, provenance };
}

/** Throws INSURANCE_OPENED_ON_AMBIGUOUS instead of guessing. The second argument is ignored (kept for source compatibility). */
export function claimReceivableOpenedOn(c: InsuranceClaim, _deprecatedFallback?: string, opts: { byId?: ReadonlyMap<string, InsuranceClaim>; tzOffsetMinutes?: number } = {}): string {
  const r = resolveReceivableOpenedOn(c, opts);
  if (!r.ok) throw new Error(`INSURANCE_OPENED_ON_AMBIGUOUS:${r.reason}`);
  return r.openedOn;
}

export interface ReceivableReviewItem {
  claimId: string;
  reason: OpenedOnReviewReason;
  outstandingMinor: number;
  currency: string;
  payerRef: string;
}

/** Build receivable rows; claims whose opened-on cannot be established authoritatively are returned in `needsReview`. */
export function buildReceivables(
  claims: InsuranceClaim[],
  asOfDay: string,
  opts: { tzOffsetMinutes?: number } = {},
): { rows: ReceivableRow[]; needsReview: ReceivableReviewItem[] } {
  const byId = new Map(claims.map((c) => [c.claimId, c] as const));
  const rows: ReceivableRow[] = [];
  const needsReview: ReceivableReviewItem[] = [];
  for (const c of claims) {
    let outstanding = 0;
    let kind: ReceivableKind = "ADJUDICATED";
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED") outstanding = (c.approvedMinor ?? 0) - (c.paidMinor ?? 0);
    else if (c.status === "SUBMITTED" || c.status === "IN_REVIEW") { outstanding = c.totalMinor; kind = "SUBMITTED_EXPOSURE"; }
    if (outstanding <= 0) continue;
    const r = resolveReceivableOpenedOn(c, { byId, asOfDay, ...(opts.tzOffsetMinutes !== undefined ? { tzOffsetMinutes: opts.tzOffsetMinutes } : {}) });
    if (!r.ok) {
      needsReview.push({ claimId: c.claimId, reason: r.reason, outstandingMinor: outstanding, currency: c.currency, payerRef: c.payer.payerRef });
      continue;
    }
    rows.push({
      claimId: c.claimId,
      payerRef: c.payer.payerRef,
      planRef: c.payer.planRef,
      currency: c.currency,
      outstandingMinor: outstanding,
      asOfDay,
      openedOn: r.openedOn,
      openedOnProvenance: r.provenance,
      kind,
      deniedMinor: c.status === "PARTIALLY_APPROVED" ? c.totalMinor - (c.approvedMinor ?? 0) : undefined,
    });
  }
  return { rows, needsReview };
}

/** Back-compatible wrapper: ambiguous claims are excluded (use buildReceivables to see them). The third argument is ignored. */
export function receivablesFromClaims(claims: InsuranceClaim[], asOfDay: string, _deprecatedFallback?: string): ReceivableRow[] {
  return buildReceivables(claims, asOfDay).rows;
}

/** Ageing for one currency plus the explicit review list — ambiguous claims are never silently aged or dropped. */
export function receivablesAgeingReport(claims: InsuranceClaim[], currency: string, asOfDay: string, opts: { tzOffsetMinutes?: number } = {}): { report: AgeingReport; needsReview: ReceivableReviewItem[] } {
  const { rows, needsReview } = buildReceivables(claims, asOfDay, opts);
  return { report: receivablesAgeing(rows, currency, asOfDay), needsReview: needsReview.filter((n) => n.currency === currency) };
}

export type RemittanceMatchStatus = "MATCHED" | "SUGGESTED" | "UNMATCHED" | "DUPLICATE";

export interface RemittanceLine {
  remittanceRef: string;
  externalClaimRef: string;
  amountMinor: number;
  currency: string;
}

export interface MatchableReceivable {
  claimId: string;
  externalClaimRef: string;
  expectedMinor: number;
  currency: string;
}

export interface RemittanceMatch {
  remittanceRef: string;
  externalClaimRef: string;
  amountMinor: number;
  claimId: string | null;
  status: RemittanceMatchStatus;
  confidence: number; // 0..100
}

/**
 * Idempotent remittance matching: exact external ref + amount = MATCHED;
 * amount-only hits are SUGGESTED only (never auto-settled);
 * repeats of the same remittance key = DUPLICATE after first.
 * Unmatched amounts are never discarded.
 */
export function matchRemittances(open: MatchableReceivable[], rows: RemittanceLine[]): { matches: RemittanceMatch[]; matchedRatio: number } {
  const usedClaims = new Set<string>();
  const seenRemit = new Set<string>();
  const byRef = new Map<string, MatchableReceivable[]>();
  for (const o of open) {
    const k = o.externalClaimRef.trim().toUpperCase();
    const list = byRef.get(k) ?? [];
    list.push(o);
    byRef.set(k, list);
  }
  const matches: RemittanceMatch[] = [];
  for (const row of rows) {
    if (!Number.isSafeInteger(row.amountMinor) || row.amountMinor < 0) throw new Error("INSURANCE_BAD_AMOUNT");
    const remitKey = `${row.remittanceRef}\u0000${row.externalClaimRef}\u0000${row.amountMinor}`;
    if (seenRemit.has(remitKey)) {
      matches.push({ remittanceRef: row.remittanceRef, externalClaimRef: row.externalClaimRef, amountMinor: row.amountMinor, claimId: null, status: "DUPLICATE", confidence: 100 });
      continue;
    }
    seenRemit.add(remitKey);
    const ref = row.externalClaimRef.trim().toUpperCase();
    const candidates = (byRef.get(ref) ?? []).filter((c) => !usedClaims.has(c.claimId) && c.currency === row.currency);
    let hit: MatchableReceivable | undefined;
    let confidence = 0;
    let status: RemittanceMatchStatus = "UNMATCHED";
    if (candidates.length === 1 && candidates[0]!.expectedMinor === row.amountMinor) {
      hit = candidates[0]; confidence = 100; status = "MATCHED";
    } else if (candidates.length === 1) {
      hit = candidates[0]; confidence = 70; status = "SUGGESTED";
    } else if (candidates.length > 1) {
      hit = candidates.find((c) => c.expectedMinor === row.amountMinor);
      if (hit) { confidence = 95; status = "MATCHED"; }
    }
    if (!hit) {
      const amountHits = open.filter((c) => !usedClaims.has(c.claimId) && c.currency === row.currency && c.expectedMinor === row.amountMinor);
      if (amountHits.length === 1) { hit = amountHits[0]; confidence = 60; status = "SUGGESTED"; }
    }
    if (hit) usedClaims.add(hit.claimId);
    matches.push({
      remittanceRef: row.remittanceRef,
      externalClaimRef: row.externalClaimRef,
      amountMinor: row.amountMinor,
      claimId: hit?.claimId ?? null,
      status: hit ? status : "UNMATCHED",
      confidence: hit ? confidence : 0,
    });
  }
  const matched = matches.filter((m) => m.status === "MATCHED").length;
  return { matches, matchedRatio: rows.length === 0 ? 1 : matched / rows.length };
}

// ─────────── E2: durable, atomic remittance processing ───────────
// Protocol (no has-then-mark): every line is first INSERTed under a unique stable source key
// (tenant|payer|remittance|line|currency — amount is NOT part of the identity). The store's insertIfAbsent is the
// atomic arbiter (a DB unique constraint in products). A replay with a different canonical payload hash is a CONFLICT,
// quarantined for review, never a second payment. Settlement is performed by the product through an idempotent
// `settle` callback keyed on sourceKey (ideally inside the same DB transaction as the claim + ledger write, or via
// outbox/inbox); the receipt becomes APPLIED only after settle succeeds, so a crash leaves MATCHED and a retry resumes.
export type RemittanceReceiptState =
  | "RECEIVED" | "SUGGESTED" | "MATCHED" | "SETTLING" | "NEEDS_REVIEW" | "APPLIED" | "REJECTED" | "REVERSED";
/** Per-call outcome; DUPLICATE is an outcome of a replay, never a stored state. */
export type RemittanceOutcomeState = RemittanceReceiptState | "DUPLICATE";

export interface RemittanceSource { tenantRef: string; payerRef: string; remittanceRef: string; lineRef: string; currency: string }
export interface RemittanceReceiptLine extends RemittanceSource { externalClaimRef: string; amountMinor: number }

export interface RemittanceReceipt {
  sourceKey: string;
  payloadHash: string;
  line: RemittanceReceiptLine;
  state: RemittanceReceiptState;
  claimId?: string;
  reason?: string;
  version: number;
  receivedAt: string;
  updatedAt: string;
}

export interface RemittanceReceiptStore {
  /** Atomic insert-if-absent on sourceKey (unique constraint). Returns the stored row either way. */
  insertIfAbsent(r: RemittanceReceipt): Promise<{ inserted: boolean; receipt: RemittanceReceipt }>;
  /** Compare-and-set: moves the row only if its current state is in `from`. false → another worker moved it. */
  transition(sourceKey: string, from: RemittanceReceiptState[], to: RemittanceReceiptState, patch: { claimId?: string; reason?: string; at: string; expectVersion?: number }): Promise<boolean>;
  /** Record a conflicting replay (same identity, different payload) for review; must not change the original row. */
  recordConflict(sourceKey: string, conflictingPayloadHash: string, at: string): Promise<void>;
  get(sourceKey: string): Promise<RemittanceReceipt | undefined> | RemittanceReceipt | undefined;
}

export type SettleRemittance = (x: { sourceKey: string; claimId: string; line: RemittanceReceiptLine; payloadHash: string }) => Promise<void>;

const CCY_RE = /^[A-Z]{3}$/;
const enc = (parts: string[]): string => parts.map((p) => `${p.length}:${p}`).join("|");

/** Length-prefixed canonical identity — delimiter-injection safe; excludes the amount. */
export function remittanceSourceKey(s: RemittanceSource): string {
  return enc([s.tenantRef, s.payerRef, s.remittanceRef, s.lineRef, s.currency]);
}

/** Versioned canonical payload hash (v1: sha256 over identity + externalClaimRef(normalised) + amount). */
export function remittancePayloadHash(l: RemittanceReceiptLine): string {
  const canon = enc([remittanceSourceKey(l), l.externalClaimRef.trim().toUpperCase(), String(l.amountMinor)]);
  return `v1:${createHash("sha256").update(canon).digest("hex")}`;
}

export function validateRemittanceLine(l: RemittanceReceiptLine): string | null {
  for (const k of ["tenantRef", "payerRef", "remittanceRef", "lineRef", "externalClaimRef"] as const) {
    if (typeof l[k] !== "string" || !l[k].trim()) return `BAD_${k.toUpperCase()}`;
  }
  if (!CCY_RE.test(l.currency)) return "BAD_CURRENCY";
  if (!Number.isSafeInteger(l.amountMinor) || l.amountMinor < 0) return "BAD_AMOUNT";
  return null;
}

export interface RemittanceLineResult {
  sourceKey: string;
  state: RemittanceOutcomeState;
  claimId?: string;
  reason?: string;
  confidence?: number;
  /** true when a retry can complete the work (settle failed after MATCHED). */
  retriable?: boolean;
}

/** Pure classification of one validated line against open receivables (exact ref+currency+amount → MATCHED; everything else reviewable). Never amount-only MATCHED. */
export function classifyRemittanceLine(open: MatchableReceivable[], used: Set<string>, l: RemittanceReceiptLine): { state: "MATCHED" | "SUGGESTED" | "NEEDS_REVIEW"; claimId?: string; reason: string; confidence: number } {
  const ref = l.externalClaimRef.trim().toUpperCase();
  const free = open.filter((o) => o.currency === l.currency && !used.has(o.claimId));
  const byRef = free.filter((o) => o.externalClaimRef.trim().toUpperCase() === ref);
  const exact = byRef.filter((o) => o.expectedMinor === l.amountMinor);
  if (exact.length === 1) return { state: "MATCHED", claimId: exact[0]!.claimId, reason: "EXACT_REF_AMOUNT", confidence: 100 };
  if (byRef.length > 1) return { state: "NEEDS_REVIEW", reason: "AMBIGUOUS_CANDIDATES", confidence: 0 };
  if (byRef.length === 1) return { state: "SUGGESTED", claimId: byRef[0]!.claimId, reason: l.amountMinor < byRef[0]!.expectedMinor ? "SHORT_PAYMENT" : "OVER_PAYMENT", confidence: 70 };
  const amountHits = free.filter((o) => o.expectedMinor === l.amountMinor);
  if (amountHits.length === 1) return { state: "SUGGESTED", claimId: amountHits[0]!.claimId, reason: "AMOUNT_ONLY", confidence: 40 };
  return { state: "NEEDS_REVIEW", reason: "UNMATCHED", confidence: 0 };
}

/** Lease length for a SETTLING row left behind by a hard crash (ms). */
export const REMITTANCE_SETTLE_LEASE_MS = 5 * 60_000;

function leaseExpired(r: RemittanceReceipt, at: string): boolean {
  const a = Date.parse(at), b = Date.parse(r.updatedAt);
  return Number.isFinite(a) && Number.isFinite(b) && a - b >= REMITTANCE_SETTLE_LEASE_MS;
}

async function settleAndApply(store: RemittanceReceiptStore, settle: SettleRemittance, r: RemittanceReceipt, claimId: string, at: string): Promise<RemittanceLineResult> {
  // Lease: only one worker may run settle for a MATCHED receipt at a time.
  const leased = await store.transition(r.sourceKey, ["MATCHED"], "SETTLING", { claimId, at });
  if (!leased) return { sourceKey: r.sourceKey, state: "DUPLICATE", claimId };
  try {
    await settle({ sourceKey: r.sourceKey, claimId, line: r.line, payloadHash: r.payloadHash });
  } catch (e) {
    await store.transition(r.sourceKey, ["SETTLING"], "MATCHED", { claimId, reason: "SETTLE_FAILED", at });
    return { sourceKey: r.sourceKey, state: "MATCHED", claimId, reason: `SETTLE_FAILED:${(e as Error).message}`, retriable: true };
  }
  const ok = await store.transition(r.sourceKey, ["SETTLING"], "APPLIED", { claimId, at });
  return ok ? { sourceKey: r.sourceKey, state: "APPLIED", claimId } : { sourceKey: r.sourceKey, state: "DUPLICATE", claimId };
}

/**
 * Process remittance lines. Idempotent and safe under concurrent workers and crashes:
 * - exact external ref + currency + exact amount against a unique open receivable → MATCHED, then settle → APPLIED;
 * - amount-only, short/over payment → SUGGESTED; ambiguous or unknown → NEEDS_REVIEW (both stay reviewable, never consumed);
 * - replay with the same payload → DUPLICATE (or resumes a MATCHED row left by a crash); different payload → quarantined.
 */
export async function processRemittanceLines(input: { open: MatchableReceivable[]; lines: RemittanceReceiptLine[]; store: RemittanceReceiptStore; settle: SettleRemittance; at: string }): Promise<RemittanceLineResult[]> {
  const used = new Set<string>();
  const out: RemittanceLineResult[] = [];
  for (const l of input.lines) {
    const bad = validateRemittanceLine(l);
    if (bad) { out.push({ sourceKey: "", state: "REJECTED", reason: bad }); continue; }
    const sourceKey = remittanceSourceKey(l);
    const payloadHash = remittancePayloadHash(l);
    const fresh: RemittanceReceipt = { sourceKey, payloadHash, line: { ...l }, state: "RECEIVED", version: 1, receivedAt: input.at, updatedAt: input.at };
    const { inserted, receipt } = await input.store.insertIfAbsent(fresh);
    if (!inserted) {
      if (receipt.payloadHash !== payloadHash) {
        await input.store.recordConflict(sourceKey, payloadHash, input.at);
        out.push({ sourceKey, state: "NEEDS_REVIEW", reason: "PAYLOAD_CONFLICT" });
        continue;
      }
      if (receipt.state === "SETTLING" && receipt.claimId && leaseExpired(receipt, input.at)) {
        // hard crash during settle: take over the stale lease (version-checked so only one worker wins), settle is idempotent
        const took = await input.store.transition(sourceKey, ["SETTLING"], "MATCHED", { claimId: receipt.claimId, reason: "LEASE_TAKEOVER", at: input.at, expectVersion: receipt.version });
        if (!took) { out.push({ sourceKey, state: "DUPLICATE", claimId: receipt.claimId }); continue; }
        used.add(receipt.claimId);
        out.push(await settleAndApply(input.store, input.settle, { ...receipt, state: "MATCHED" }, receipt.claimId, input.at));
        continue;
      }
      if (receipt.state === "MATCHED" && receipt.claimId) {
        // crash recovery: settle is idempotent on sourceKey
        used.add(receipt.claimId);
        out.push(await settleAndApply(input.store, input.settle, receipt, receipt.claimId, input.at));
        continue;
      }
      out.push({ sourceKey, state: "DUPLICATE", ...(receipt.claimId ? { claimId: receipt.claimId } : {}) });
      continue;
    }
    const c = classifyRemittanceLine(input.open, used, l);
    if (c.state === "MATCHED") {
      used.add(c.claimId!);
      const moved = await input.store.transition(sourceKey, ["RECEIVED"], "MATCHED", { claimId: c.claimId!, reason: c.reason, at: input.at });
      if (!moved) { out.push({ sourceKey, state: "DUPLICATE" }); continue; }
      out.push({ ...(await settleAndApply(input.store, input.settle, { ...fresh, state: "MATCHED", claimId: c.claimId! }, c.claimId!, input.at)), confidence: 100 });
      continue;
    }
    await input.store.transition(sourceKey, ["RECEIVED"], c.state, { ...(c.claimId ? { claimId: c.claimId } : {}), reason: c.reason, at: input.at });
    out.push({ sourceKey, state: c.state, ...(c.claimId ? { claimId: c.claimId } : {}), reason: c.reason, confidence: c.confidence });
  }
  return out;
}

/** Maker-checker resolution of a SUGGESTED / NEEDS_REVIEW receipt. Settles exactly once; a second call is DUPLICATE. */
export async function resolveRemittanceReview(input: { store: RemittanceReceiptStore; sourceKey: string; claimId: string; makerRef: string; checkerRef: string; settle: SettleRemittance; at: string }): Promise<RemittanceLineResult> {
  if (!input.makerRef?.trim() || !input.checkerRef?.trim() || input.makerRef === input.checkerRef) throw new Error("INSURANCE_MAKER_CHECKER_REQUIRED");
  const r = await input.store.get(input.sourceKey);
  if (!r) throw new Error("INSURANCE_RECEIPT_NOT_FOUND");
  if (r.state === "APPLIED" || r.state === "REVERSED") return { sourceKey: r.sourceKey, state: "DUPLICATE", ...(r.claimId ? { claimId: r.claimId } : {}) };
  if (r.state !== "SUGGESTED" && r.state !== "NEEDS_REVIEW") {
    if (r.state === "MATCHED" && r.claimId === input.claimId) return settleAndApply(input.store, input.settle, r, input.claimId, input.at);
    throw new Error(`INSURANCE_RECEIPT_NOT_REVIEWABLE:${r.state}`);
  }
  const moved = await input.store.transition(r.sourceKey, ["SUGGESTED", "NEEDS_REVIEW"], "MATCHED", { claimId: input.claimId, reason: `REVIEWED:${input.makerRef}:${input.checkerRef}`, at: input.at });
  if (!moved) return { sourceKey: r.sourceKey, state: "DUPLICATE" };
  return settleAndApply(input.store, input.settle, { ...r, state: "MATCHED", claimId: input.claimId }, input.claimId, input.at);
}

/** Reference in-memory store with the same atomic contract as the DB unique constraint — for fixtures and tests only. */
export class InMemoryRemittanceReceiptStore implements RemittanceReceiptStore {
  private rows = new Map<string, RemittanceReceipt>();
  readonly conflicts: Array<{ sourceKey: string; conflictingPayloadHash: string; at: string }> = [];
  private readonly opts: { yieldEveryOp?: boolean };
  constructor(opts: { yieldEveryOp?: boolean } = {}) { this.opts = opts; }
  get size(): number { return this.rows.size; }
  private async tick(): Promise<void> { if (this.opts.yieldEveryOp) await new Promise((r) => setImmediate(r)); }
  async insertIfAbsent(r: RemittanceReceipt) {
    await this.tick();
    const prev = this.rows.get(r.sourceKey);
    if (prev) return { inserted: false, receipt: { ...prev } };
    this.rows.set(r.sourceKey, { ...r });
    return { inserted: true, receipt: { ...r } };
  }
  async transition(sourceKey: string, from: RemittanceReceiptState[], to: RemittanceReceiptState, patch: { claimId?: string; reason?: string; at: string; expectVersion?: number }) {
    await this.tick();
    const r = this.rows.get(sourceKey);
    if (!r || !from.includes(r.state)) return false;
    if (patch.expectVersion !== undefined && r.version !== patch.expectVersion) return false;
    this.rows.set(sourceKey, { ...r, state: to, ...(patch.claimId ? { claimId: patch.claimId } : {}), ...(patch.reason ? { reason: patch.reason } : {}), version: r.version + 1, updatedAt: patch.at });
    return true;
  }
  async recordConflict(sourceKey: string, conflictingPayloadHash: string, at: string) { await this.tick(); this.conflicts.push({ sourceKey, conflictingPayloadHash, at }); }
  get(sourceKey: string): RemittanceReceipt | undefined { const r = this.rows.get(sourceKey); return r ? { ...r } : undefined; }
}

export type DenialCategory =
  | "MISSING_DOCUMENTS"
  | "INVALID_MEMBERSHIP"
  | "MISSING_AUTHORIZATION"
  | "CODING_ISSUE"
  | "CONTRACT_PRICE_DIFFERENCE"
  | "DUPLICATE_CLAIM"
  | "FILING_DEADLINE"
  | "CLINICAL_REVIEW_REQUIRED"
  | "SETTLEMENT_DISCREPANCY"
  | "OTHER";

export type DenialFollowUp = "OPEN" | "IN_PROGRESS" | "APPEALED" | "WRITTEN_OFF" | "CLOSED" | "RESUBMITTED";

export interface DenialWorkItem {
  denialId: string;
  claimId: string;
  claimLineId?: string;
  category: DenialCategory;
  payerDenialCode?: string;
  deniedMinor: number;
  currency: string;
  status: DenialFollowUp;
  assigneeRef?: string;
  dueOn?: string;
  note?: string;
  openedOn: string;
}

export function denialAgeing(items: DenialWorkItem[], asOfDay: string): Record<AgeingBucket, { count: number; amountMinor: number }> {
  const buckets = Object.fromEntries(AGEING_BUCKETS.map((k) => [k, { count: 0, amountMinor: 0 }])) as Record<AgeingBucket, { count: number; amountMinor: number }>;
  for (const i of items) {
    if (i.status === "CLOSED" || i.status === "WRITTEN_OFF" || i.status === "RESUBMITTED") continue;
    const b = ageingBucket(dayDiff(i.openedOn, asOfDay));
    buckets[b].count++;
    buckets[b].amountMinor += i.deniedMinor;
  }
  return buckets;
}

/** Write-off requires explicit maker-checker style approval token from the product — engine only validates shape. */
export function assertWriteOffAllowed(item: DenialWorkItem, approval: { approverRef: string; reason: string }): DenialWorkItem {
  if (!approval.approverRef || !approval.reason.trim()) throw new Error("INSURANCE_WRITEOFF_APPROVAL_REQUIRED");
  if (item.status === "WRITTEN_OFF" || item.status === "CLOSED") throw new Error("INSURANCE_WRITEOFF_ALREADY_CLOSED");
  return { ...item, status: "WRITTEN_OFF", note: [item.note, `write-off:${approval.approverRef}:${approval.reason}`].filter(Boolean).join(" | ") };
}

export interface RcmMetricsInput {
  claims: InsuranceClaim[];
  currency: string;
}

export interface RcmMetrics {
  currency: string;
  submittedCount: number;
  claimedMinor: number;
  adjudicatedCount: number;
  approvedMinor: number;
  deniedMinor: number;
  settledMinor: number;
  outstandingReceivableMinor: number;
  firstPassAcceptanceBps: number | null; // null when no adjudicated claims
  denialRateBps: number | null;
  cleanClaimRateBps: number | null;
  definitions: Record<string, string>;
}

/**
 * Precise RCM definitions (estimates are never mixed in):
 * - claimedMinor: sum of totalMinor for SUBMITTED+ later (excluding DRAFT/CANCELLED)
 * - approvedMinor: sum of approvedMinor on APPROVED/PARTIALLY_APPROVED/PAID
 * - deniedMinor: full rejects + (total-approved) on partials
 * - firstPassAcceptance: adjudicated claims with no resubmissionOf link that are APPROVED or PAID / all first adjudications
 */
export function computeRcmMetrics(i: RcmMetricsInput): RcmMetrics {
  const defs = {
    claimedMinor: "Sum of claim totalMinor for statuses SUBMITTED, IN_REVIEW, APPROVED, PARTIALLY_APPROVED, REJECTED, PAID",
    approvedMinor: "Sum of approvedMinor for APPROVED, PARTIALLY_APPROVED, PAID",
    deniedMinor: "REJECTED totalMinor (not replaced by resubmission) + (totalMinor-approvedMinor) on partials",
    outstandingReceivableMinor: "approved unpaid + in-flight submitted/in-review totals",
    firstPassAcceptanceBps: "Share of first-pass adjudications that are APPROVED or PAID (basis points)",
    denialRateBps: "Share of first-pass adjudications that are REJECTED (basis points)",
    cleanClaimRateBps: "Alias of firstPassAcceptanceBps in this release",
  };
  let submittedCount = 0, claimedMinor = 0, adjudicatedCount = 0, approvedMinor = 0, deniedMinor = 0, settledMinor = 0, outstanding = 0;
  let firstPassOk = 0, firstPassDenom = 0, firstPassDenied = 0;
  const replaced = new Set(i.claims.map((c) => c.resubmissionOf).filter(Boolean) as string[]);
  for (const c of i.claims) {
    if (c.currency !== i.currency) continue;
    if (c.status === "DRAFT" || c.status === "CANCELLED") continue;
    submittedCount++;
    claimedMinor += c.totalMinor;
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED" || c.status === "REJECTED" || c.status === "PAID") {
      adjudicatedCount++;
      if (!c.resubmissionOf) {
        firstPassDenom++;
        if (c.status === "APPROVED" || c.status === "PAID") firstPassOk++;
        if (c.status === "REJECTED") firstPassDenied++;
      }
    }
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED" || c.status === "PAID") approvedMinor += c.approvedMinor ?? 0;
    if (c.status === "REJECTED" && !replaced.has(c.claimId)) deniedMinor += c.totalMinor;
    if (c.status === "PARTIALLY_APPROVED" || (c.status === "PAID" && (c.approvedMinor ?? 0) < c.totalMinor)) {
      deniedMinor += c.totalMinor - (c.approvedMinor ?? 0);
    }
    if (c.status === "PAID") settledMinor += c.paidMinor ?? 0;
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED") outstanding += (c.approvedMinor ?? 0) - (c.paidMinor ?? 0);
    if (c.status === "SUBMITTED" || c.status === "IN_REVIEW") outstanding += c.totalMinor;
  }
  const bps = (n: number, d: number) => (d === 0 ? null : Math.floor((n * 10_000) / d));
  const first = bps(firstPassOk, firstPassDenom);
  return {
    currency: i.currency,
    submittedCount,
    claimedMinor,
    adjudicatedCount,
    approvedMinor,
    deniedMinor,
    settledMinor,
    outstandingReceivableMinor: outstanding,
    firstPassAcceptanceBps: first,
    denialRateBps: bps(firstPassDenied, firstPassDenom),
    cleanClaimRateBps: first,
    definitions: defs,
  };
}

/** Split-billing trace object for linking invoice ↔ claim ↔ payment ↔ receivable (ids only). */
export interface FundingSplit {
  grossMinor: number;
  contractedMinor: number;
  contractualAdjustmentMinor: number;
  patientLiabilityMinor: number;
  insuranceLiabilityMinor: number;
  approvedMinor?: number;
  uncoveredMinor: number;
  collectedPatientMinor: number;
  insuranceReceivableMinor: number;
  settledMinor: number;
  currency: string;
}

export function buildFundingSplit(i: {
  grossMinor: number;
  contractedMinor: number;
  patientLiabilityMinor: number;
  insuranceLiabilityMinor: number;
  approvedMinor?: number;
  collectedPatientMinor: number;
  settledMinor: number;
  currency: string;
}): FundingSplit {
  for (const [k, v] of Object.entries(i)) {
    if (k === "currency") continue;
    if (v !== undefined && (!Number.isSafeInteger(v) || (v as number) < 0)) throw new Error(`INSURANCE_BAD_AMOUNT:${k}`);
  }
  if (i.patientLiabilityMinor + i.insuranceLiabilityMinor !== i.contractedMinor) throw new Error("INSURANCE_SPLIT_INVARIANT");
  const approved = i.approvedMinor;
  const uncovered = i.grossMinor - i.contractedMinor;
  const receivable = (approved ?? i.insuranceLiabilityMinor) - i.settledMinor;
  return {
    grossMinor: i.grossMinor,
    contractedMinor: i.contractedMinor,
    contractualAdjustmentMinor: i.grossMinor - i.contractedMinor,
    patientLiabilityMinor: i.patientLiabilityMinor,
    insuranceLiabilityMinor: i.insuranceLiabilityMinor,
    approvedMinor: approved,
    uncoveredMinor: uncovered,
    collectedPatientMinor: i.collectedPatientMinor,
    insuranceReceivableMinor: Math.max(0, receivable),
    settledMinor: i.settledMinor,
    currency: i.currency,
  };
}
