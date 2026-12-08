// Insurance revenue-cycle helpers (E34 programme 2026-12-08): remittance matching,
// receivables ageing, RCM metrics, denial work-queue shapes. Pure integer minor-unit math.
// Does not post to Kiorly Pay or invent ledger entries — products map outputs to their ledgers.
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
  disputedMinor?: number;
  deniedMinor?: number;
}

export interface AgeingReport {
  currency: string;
  asOfDay: string;
  buckets: Record<AgeingBucket, { count: number; amountMinor: number }>;
  byPayer: Record<string, { count: number; amountMinor: number }>;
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
    total += r.outstandingMinor;
  }
  return { currency, asOfDay, buckets, byPayer, totalOutstandingMinor: total };
}

/**
 * Original receivable open date: first SUBMITTED (or first APPROVED if never submitted in history).
 * Never use latest `updatedAt` — amendments must not reset ageing.
 */
export function claimReceivableOpenedOn(c: InsuranceClaim, openedOnFallback: string): string {
  const hist = Array.isArray(c.history) ? c.history : [];
  const submitted = hist.find((h) => h.status === "SUBMITTED");
  const approved = hist.find((h) => h.status === "APPROVED" || h.status === "PARTIALLY_APPROVED" || h.status === "IN_REVIEW");
  const draft = hist[0];
  const at = submitted?.at ?? approved?.at ?? draft?.at ?? c.updatedAt;
  const day = typeof at === "string" && at.length >= 10 ? at.slice(0, 10) : openedOnFallback;
  return day || openedOnFallback;
}

/** Build receivable rows from insurance-core claims (approved / in-flight). */
export function receivablesFromClaims(claims: InsuranceClaim[], asOfDay: string, openedOnFallback: string): ReceivableRow[] {
  const out: ReceivableRow[] = [];
  for (const c of claims) {
    let outstanding = 0;
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED") outstanding = (c.approvedMinor ?? 0) - (c.paidMinor ?? 0);
    else if (c.status === "SUBMITTED" || c.status === "IN_REVIEW") outstanding = c.totalMinor;
    if (outstanding <= 0) continue;
    out.push({
      claimId: c.claimId,
      payerRef: c.payer.payerRef,
      planRef: c.payer.planRef,
      currency: c.currency,
      outstandingMinor: outstanding,
      asOfDay,
      openedOn: claimReceivableOpenedOn(c, openedOnFallback),
      deniedMinor: c.status === "PARTIALLY_APPROVED" ? c.totalMinor - (c.approvedMinor ?? 0) : undefined,
    });
  }
  return out;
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

/** Product-owned durable remittance key store — never a caller-supplied ephemeral Set alone. */
export interface RemittanceIdempotencyStore {
  has(key: string): boolean | Promise<boolean>;
  mark(key: string, meta: { remittanceRef: string; externalClaimRef: string; amountMinor: number; at: string }): void | Promise<void>;
}

export function remittanceIdempotencyKey(row: RemittanceLine): string {
  return `${row.remittanceRef}\u0000${row.externalClaimRef}\u0000${row.amountMinor}\u0000${row.currency}`;
}

/**
 * Apply remittance matching against open receivables with durable idempotency.
 * MATCHED lines may settle; SUGGESTED/UNMATCHED never auto-settle; prior keys are DUPLICATE.
 */
export async function applyRemittanceBatch(input: {
  open: MatchableReceivable[];
  rows: RemittanceLine[];
  store: RemittanceIdempotencyStore;
  at: string;
}): Promise<{ matches: RemittanceMatch[]; newlyMatchedClaimIds: string[] }> {
  const fresh: RemittanceLine[] = [];
  const priorDupes: RemittanceMatch[] = [];
  for (const row of input.rows) {
    const key = remittanceIdempotencyKey(row);
    if (await input.store.has(key)) {
      priorDupes.push({
        remittanceRef: row.remittanceRef,
        externalClaimRef: row.externalClaimRef,
        amountMinor: row.amountMinor,
        claimId: null,
        status: "DUPLICATE",
        confidence: 100,
      });
      continue;
    }
    fresh.push(row);
  }
  const { matches } = matchRemittances(input.open, fresh);
  const newlyMatchedClaimIds: string[] = [];
  for (const m of matches) {
    const row = fresh.find(
      (r) =>
        r.remittanceRef === m.remittanceRef &&
        r.externalClaimRef === m.externalClaimRef &&
        r.amountMinor === m.amountMinor,
    );
    if (!row) continue;
    await input.store.mark(remittanceIdempotencyKey(row), {
      remittanceRef: row.remittanceRef,
      externalClaimRef: row.externalClaimRef,
      amountMinor: row.amountMinor,
      at: input.at,
    });
    if (m.status === "MATCHED" && m.claimId) newlyMatchedClaimIds.push(m.claimId);
  }
  return { matches: [...priorDupes, ...matches], newlyMatchedClaimIds };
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
