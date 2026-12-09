// S06 insurance core (grows E34 `claims.ts`, which stays as it was for its existing users): payer and plan registry, contracted price lists, eligibility,
// pre-authorisation, claim lifecycle, remittance and denial tracking. Shapes and states follow @kiorex/contracts 1.56.0 (types/insurance-eligibility,
// insurance-preauthorisation, insurance-claim; event InsuranceClaimStateChanged).
//
// Payer modes: MANUAL (staff record what the payer answered) and MOCK (a deterministic fixture payer). REAL is refused by this core: a real payer needs a
// provider-family adapter with sandbox evidence (`insurance` family, KX_WIRE_INSURANCE + PROVIDERS_INSURANCE_ENABLED). No national payer interface is invented here.
// Money is integer minor units of one currency per record. No tax-authority content (ADR-011).
import { assertIsoDate, compareDates } from "./day-math.ts";

export const INSURANCE_CONTRACTS_VERSION = "1.56.0";
export type InsuranceProduct = "DENTAL" | "RADIOLOGY" | "PHARMACY" | "NURSE" | "PHYSIO" | "CLINIC";
export type PayerMode = "MANUAL" | "MOCK" | "REAL";
export type EligibilityStatus = "ELIGIBLE" | "NOT_ELIGIBLE" | "PARTIAL" | "UNKNOWN" | "ERROR";
export type PreauthStatus = "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "APPROVED" | "PARTIALLY_APPROVED" | "REJECTED" | "EXPIRED" | "CANCELLED";
export type ClaimStatus = "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "APPROVED" | "PARTIALLY_APPROVED" | "REJECTED" | "PAID" | "CANCELLED";
export const ELIGIBILITY_STATUSES: readonly EligibilityStatus[] = ["ELIGIBLE", "NOT_ELIGIBLE", "PARTIAL", "UNKNOWN", "ERROR"];
export const PREAUTH_STATUSES: readonly PreauthStatus[] = ["DRAFT", "SUBMITTED", "IN_REVIEW", "APPROVED", "PARTIALLY_APPROVED", "REJECTED", "EXPIRED", "CANCELLED"];
export const CLAIM_STATUSES: readonly ClaimStatus[] = ["DRAFT", "SUBMITTED", "IN_REVIEW", "APPROVED", "PARTIALLY_APPROVED", "REJECTED", "PAID", "CANCELLED"];

export class InsuranceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "InsuranceError"; this.code = code; }
}
const fail = (code: string, message: string): never => { throw new InsuranceError(code, message); };
const minor = (n: unknown, what: string): number => { if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) fail("INSURANCE_BAD_AMOUNT", `${what} must be a non-negative integer of minor units`); return n as number; };
const CCY = /^[A-Z]{3}$/;

// ───────────────────────────── payer and plan registry, contracted prices ─────────────────────────────
export interface PayerRef { payerRef: string; mode: PayerMode; planRef?: string; memberRef?: string }
export interface Plan {
  planRef: string; name: string;
  /** Share the payer covers after the copay, in basis points (10000 = 100%). */
  coverageBps: number;
  copayMinor?: number;
  /** Remaining benefit is tracked by the product; the core caps the payer share at it. */
  annualLimitMinor?: number;
  /** Services that need an approved pre-authorisation before a claim may include them. */
  preauthRequired?: string[];
  excludedServices?: string[];
}
export interface Payer { orgRef: string; payerRef: string; name: string; mode: PayerMode; currency: string; plans: Plan[]; active: boolean }
export interface PriceEntry { serviceRef: string; priceMinor: number; validFrom: string; validTo?: string }
export interface PriceList { orgRef: string; payerRef: string; planRef?: string; currency: string; entries: PriceEntry[] }

/** Refuses REAL payers: no adapter with sandbox evidence exists. MANUAL and MOCK only (contracts 1.56.0 rule 2). */
export function assertPayerMode(mode: PayerMode): void {
  if (mode === "REAL") fail("INSURANCE_REAL_PAYER_REFUSED", "REAL payers need an insurance adapter with sandbox evidence; use MANUAL or MOCK");
  if (mode !== "MANUAL" && mode !== "MOCK") fail("INSURANCE_BAD_MODE", `unknown payer mode ${String(mode)}`);
}

export class PayerRegistry {
  private payers = new Map<string, Payer>();
  private lists: PriceList[] = [];
  private key = (orgRef: string, payerRef: string) => `${orgRef}\u0000${payerRef}`;
  addPayer(p: Payer): Payer {
    assertPayerMode(p.mode);
    if (!CCY.test(p.currency)) fail("INSURANCE_BAD_CURRENCY", "currency must be ISO 4217");
    if (this.payers.has(this.key(p.orgRef, p.payerRef))) fail("INSURANCE_DUPLICATE_PAYER", `payer ${p.payerRef} already registered`);
    const seen = new Set<string>();
    for (const pl of p.plans) {
      if (seen.has(pl.planRef)) fail("INSURANCE_DUPLICATE_PLAN", `plan ${pl.planRef} repeated`); seen.add(pl.planRef);
      if (!Number.isInteger(pl.coverageBps) || pl.coverageBps < 0 || pl.coverageBps > 10_000) fail("INSURANCE_BAD_COVERAGE", "coverageBps must be 0..10000");
      if (pl.copayMinor !== undefined) minor(pl.copayMinor, "copayMinor");
      if (pl.annualLimitMinor !== undefined) minor(pl.annualLimitMinor, "annualLimitMinor");
    }
    const copy: Payer = { ...p, plans: p.plans.map((x) => ({ ...x })) };
    this.payers.set(this.key(p.orgRef, p.payerRef), copy); return copy;
  }
  /** Tenant-scoped: another organisation's payer is never returned. */
  payer(orgRef: string, payerRef: string): Payer | undefined { return this.payers.get(this.key(orgRef, payerRef)); }
  plan(orgRef: string, payerRef: string, planRef: string): Plan | undefined { return this.payer(orgRef, payerRef)?.plans.find((x) => x.planRef === planRef); }
  setPriceList(list: PriceList): void {
    const payer = this.payer(list.orgRef, list.payerRef) ?? fail("INSURANCE_UNKNOWN_PAYER", "register the payer first");
    if (list.currency !== payer.currency) fail("INSURANCE_CURRENCY_MISMATCH", `price list in ${list.currency}, payer in ${payer.currency}`);
    if (list.planRef && !payer.plans.some((x) => x.planRef === list.planRef)) fail("INSURANCE_UNKNOWN_PLAN", `plan ${list.planRef} not on payer`);
    const bySvc = new Map<string, PriceEntry[]>();
    for (const e of list.entries) {
      minor(e.priceMinor, "priceMinor"); assertIsoDate(e.validFrom, "validFrom"); if (e.validTo !== undefined) { assertIsoDate(e.validTo, "validTo"); if (compareDates(e.validTo, e.validFrom) < 0) fail("INSURANCE_BAD_RANGE", "validTo before validFrom"); }
      const arr = bySvc.get(e.serviceRef) ?? []; arr.push(e); bySvc.set(e.serviceRef, arr);
    }
    for (const [svc, arr] of bySvc) {
      const s = [...arr].sort((a, b) => compareDates(a.validFrom, b.validFrom));
      for (let i = 1; i < s.length; i++) { const prev = s[i - 1]!; if (prev.validTo === undefined || compareDates(prev.validTo, s[i]!.validFrom) >= 0) fail("INSURANCE_OVERLAPPING_PRICES", `${svc}: two prices valid on the same day`); }
    }
    this.lists = this.lists.filter((l) => !(l.orgRef === list.orgRef && l.payerRef === list.payerRef && (l.planRef ?? "") === (list.planRef ?? "")));
    this.lists.push({ ...list, entries: list.entries.map((e) => ({ ...e })) });
  }
  /** The contracted price on a date: a plan-specific list wins over the payer-wide list; null when the payer has no contracted price (never zero). */
  contractedPrice(q: { orgRef: string; payerRef: string; planRef?: string; serviceRef: string; on: string }): { priceMinor: number; currency: string; source: "PLAN" | "PAYER" } | null {
    assertIsoDate(q.on, "on");
    const find = (planRef: string | undefined) => {
      const l = this.lists.find((x) => x.orgRef === q.orgRef && x.payerRef === q.payerRef && (x.planRef ?? "") === (planRef ?? ""));
      const e = l?.entries.find((x) => x.serviceRef === q.serviceRef && compareDates(x.validFrom, q.on) <= 0 && (x.validTo === undefined || compareDates(q.on, x.validTo) <= 0));
      return l && e ? { priceMinor: e.priceMinor, currency: l.currency } : null;
    };
    if (q.planRef) { const p = find(q.planRef); if (p) return { ...p, source: "PLAN" }; }
    const w = find(undefined); return w ? { ...w, source: "PAYER" } : null;
  }
}

// ───────────────────────────── patient share ─────────────────────────────
export interface ShareInput { amountMinor: number; coverageBps: number; copayMinor?: number; remainingLimitMinor?: number; excluded?: boolean }
export interface Share { payerMinor: number; patientMinor: number; limitedBy?: "EXCLUDED" | "ANNUAL_LIMIT" }
/** Patient pays the copay (at most the amount) plus the uncovered part of the rest; the payer share is rounded DOWN, so the parts always sum exactly to the amount. */
export function splitShare(i: ShareInput): Share {
  const amount = minor(i.amountMinor, "amountMinor");
  if (!Number.isInteger(i.coverageBps) || i.coverageBps < 0 || i.coverageBps > 10_000) fail("INSURANCE_BAD_COVERAGE", "coverageBps must be 0..10000");
  if (i.excluded) return { payerMinor: 0, patientMinor: amount, limitedBy: "EXCLUDED" };
  const copay = Math.min(minor(i.copayMinor ?? 0, "copayMinor"), amount);
  let payer = Number((BigInt(amount - copay) * BigInt(i.coverageBps)) / 10_000n);
  let limitedBy: Share["limitedBy"];
  if (i.remainingLimitMinor !== undefined && payer > minor(i.remainingLimitMinor, "remainingLimitMinor")) { payer = i.remainingLimitMinor; limitedBy = "ANNUAL_LIMIT"; }
  return { payerMinor: payer, patientMinor: amount - payer, ...(limitedBy ? { limitedBy } : {}) };
}

// ───────────────────────────── eligibility ─────────────────────────────
export interface EligibilityRecord {
  checkId: string; product: InsuranceProduct; orgRef: string; patientRef: string; payer: PayerRef; serviceRefs?: string[];
  status: EligibilityStatus; coveragePercent?: number; copayMinor?: number; currency?: string; validUntil?: string; checkedAt: string;
}
/** MOCK payer answer, deterministic on the member number: ending 0 = NOT_ELIGIBLE, 9 = UNKNOWN, 5 = PARTIAL (50%), otherwise ELIGIBLE at the plan's coverage. */
export function mockEligibility(memberRef: string, plan?: Plan): Pick<EligibilityRecord, "status" | "coveragePercent" | "copayMinor"> {
  const last = memberRef.slice(-1);
  if (last === "0") return { status: "NOT_ELIGIBLE" };
  if (last === "9") return { status: "UNKNOWN" };
  if (last === "5") return { status: "PARTIAL", coveragePercent: 50, ...(plan?.copayMinor !== undefined ? { copayMinor: plan.copayMinor } : {}) };
  return { status: "ELIGIBLE", coveragePercent: plan ? plan.coverageBps / 100 : 100, ...(plan?.copayMinor !== undefined ? { copayMinor: plan.copayMinor } : {}) };
}
/** Builds the eligibility record. MANUAL needs the answer the payer gave staff; MOCK computes it. A check never claims ELIGIBLE without an answer. */
export function recordEligibility(i: Omit<EligibilityRecord, "status" | "coveragePercent" | "copayMinor"> & { manual?: Pick<EligibilityRecord, "status" | "coveragePercent" | "copayMinor">; plan?: Plan }): EligibilityRecord {
  assertPayerMode(i.payer.mode);
  const { manual, plan, ...base } = i;
  let ans: Pick<EligibilityRecord, "status" | "coveragePercent" | "copayMinor">;
  if (i.payer.mode === "MOCK") ans = mockEligibility(i.payer.memberRef ?? "", plan);
  else {
    if (!manual) fail("INSURANCE_MANUAL_ANSWER_REQUIRED", "MANUAL payer: record the payer's answer");
    ans = manual!;
    if (!ELIGIBILITY_STATUSES.includes(ans.status)) fail("INSURANCE_BAD_STATUS", `eligibility status ${String(ans.status)}`);
  }
  if (ans.coveragePercent !== undefined && (ans.coveragePercent < 0 || ans.coveragePercent > 100)) fail("INSURANCE_BAD_COVERAGE", "coveragePercent 0..100");
  if (ans.copayMinor !== undefined) minor(ans.copayMinor, "copayMinor");
  if (i.validUntil !== undefined) assertIsoDate(i.validUntil, "validUntil");
  return { ...base, ...ans };
}
/** An eligibility answer is usable for a service date only when ELIGIBLE or PARTIAL and not past `validUntil`. */
export const eligibilityUsable = (e: EligibilityRecord, on: string): boolean => (e.status === "ELIGIBLE" || e.status === "PARTIAL") && (e.validUntil === undefined || compareDates(on, e.validUntil) <= 0);

// ───────────────────────────── shared item shape and lifecycles ─────────────────────────────
export interface InsuranceItem { serviceRef: string; codeSystem?: string; code?: string; quantity: number; amountMinor: number; approvedMinor?: number }
export interface HistoryEntry { status: string; at: string; byRef?: string }
const checkItems = (items: InsuranceItem[], max: number) => {
  if (!Array.isArray(items) || items.length < 1 || items.length > max) fail("INSURANCE_BAD_ITEMS", `1..${max} items`);
  for (const it of items) { if (!Number.isInteger(it.quantity) || it.quantity < 1) fail("INSURANCE_BAD_ITEMS", "quantity must be a positive integer"); minor(it.amountMinor, "amountMinor"); if (it.approvedMinor !== undefined) minor(it.approvedMinor, "approvedMinor"); }
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

const PREAUTH_NEXT: Record<PreauthStatus, PreauthStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"], SUBMITTED: ["IN_REVIEW", "APPROVED", "PARTIALLY_APPROVED", "REJECTED", "CANCELLED"], IN_REVIEW: ["APPROVED", "PARTIALLY_APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["EXPIRED", "CANCELLED"], PARTIALLY_APPROVED: ["EXPIRED", "CANCELLED"], REJECTED: [], EXPIRED: [], CANCELLED: [],
};
const CLAIM_NEXT: Record<ClaimStatus, ClaimStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"], SUBMITTED: ["IN_REVIEW", "APPROVED", "PARTIALLY_APPROVED", "REJECTED", "CANCELLED"], IN_REVIEW: ["APPROVED", "PARTIALLY_APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["PAID"], PARTIALLY_APPROVED: ["PAID"], REJECTED: [], PAID: [], CANCELLED: [],
};
export const canMovePreauth = (from: PreauthStatus, to: PreauthStatus) => PREAUTH_NEXT[from].includes(to);
export const canMoveClaim = (from: ClaimStatus, to: ClaimStatus) => CLAIM_NEXT[from].includes(to);

// ───────────────────────────── pre-authorisation ─────────────────────────────
export interface Preauthorisation {
  preauthId: string; product: InsuranceProduct; orgRef: string; patientRef: string; payer: PayerRef; items: InsuranceItem[]; currency: string;
  status: PreauthStatus; payerReference?: string; sessionsApproved?: number; validUntil?: string; updatedAt: string; history: HistoryEntry[];
}
export function newPreauth(p: Omit<Preauthorisation, "status" | "history">): Preauthorisation {
  assertPayerMode(p.payer.mode); checkItems(p.items, 100); if (!CCY.test(p.currency)) fail("INSURANCE_BAD_CURRENCY", "currency must be ISO 4217");
  return { ...p, items: p.items.map((x) => ({ ...x })), status: "DRAFT", history: [{ status: "DRAFT", at: p.updatedAt }] };
}
export function movePreauth(p: Preauthorisation, to: PreauthStatus, at: string, patch: { byRef?: string; payerReference?: string; approvedMinor?: number[]; sessionsApproved?: number; validUntil?: string } = {}): Preauthorisation {
  if (!canMovePreauth(p.status, to)) fail("INSURANCE_ILLEGAL_TRANSITION", `illegal pre-authorisation transition ${p.status} -> ${to}`);
  const items = p.items.map((it, n) => (patch.approvedMinor && patch.approvedMinor[n] !== undefined ? { ...it, approvedMinor: Math.min(minor(patch.approvedMinor[n], "approvedMinor"), it.amountMinor) } : { ...it }));
  if ((to === "APPROVED" || to === "PARTIALLY_APPROVED") && !patch.payerReference && !p.payerReference && p.payer.mode === "MANUAL") fail("INSURANCE_PAYER_REFERENCE_REQUIRED", "record the payer's approval reference");
  if (patch.validUntil !== undefined) assertIsoDate(patch.validUntil, "validUntil");
  return { ...p, items, status: to, updatedAt: at, history: [...p.history, { status: to, at, ...(patch.byRef ? { byRef: patch.byRef } : {}) }],
    ...(patch.payerReference ? { payerReference: patch.payerReference } : {}), ...(patch.sessionsApproved !== undefined ? { sessionsApproved: patch.sessionsApproved } : {}), ...(patch.validUntil ? { validUntil: patch.validUntil } : {}) };
}
/** Whether an approved pre-authorisation covers a service on a date (and, for session-based care, one more session). */
export function preauthCovers(p: Preauthorisation, serviceRef: string, on: string, sessionsUsed = 0): { covered: boolean; reason: string } {
  if (p.status !== "APPROVED" && p.status !== "PARTIALLY_APPROVED") return { covered: false, reason: `pre-authorisation is ${p.status}` };
  if (p.validUntil && compareDates(on, p.validUntil) > 0) return { covered: false, reason: "pre-authorisation expired" };
  const it = p.items.find((x) => x.serviceRef === serviceRef);
  if (!it) return { covered: false, reason: "service not on the pre-authorisation" };
  if (p.status === "PARTIALLY_APPROVED" && !it.approvedMinor) return { covered: false, reason: "service not approved" };
  if (p.sessionsApproved !== undefined && sessionsUsed >= p.sessionsApproved) return { covered: false, reason: "approved sessions used up" };
  return { covered: true, reason: "covered" };
}

// ───────────────────────────── claims ─────────────────────────────
export interface InsuranceClaim {
  claimId: string; product: InsuranceProduct; orgRef: string; patientRef: string; payer: PayerRef; preauthId?: string; invoiceRef?: string;
  items: InsuranceItem[]; currency: string; totalMinor: number; approvedMinor?: number; paidMinor?: number; status: ClaimStatus; rejectionCode?: string;
  history: HistoryEntry[]; updatedAt: string;
  /** Set on a corrected claim that replaces a rejected one (the original stays REJECTED, never rewritten). */
  resubmissionOf?: string; remittanceRef?: string;
  /** Every remittance counted on this claim, one per reference (paidMinor is their sum). */
  remittances?: Array<{ ref: string; paidMinor: number }>;
  /** Immutable instant the receivable was opened (first DRAFT→SUBMITTED). Set once by ClaimBook.submit; never rewritten by edits, resubmission, notes or payment. */
  receivableOpenedOn?: string;
}
export interface ClaimCheck { ok: boolean; problems: Array<{ kind: "PREAUTH_MISSING" | "SERVICE_EXCLUDED" | "ABOVE_CONTRACTED_PRICE" | "NO_CONTRACTED_PRICE" | "ELIGIBILITY_NOT_USABLE"; serviceRef?: string; detail: string }> }
/** Pre-submission check (advisory; the product decides whether to block): pre-authorisation, exclusions, contracted prices, eligibility. */
export function checkClaim(c: InsuranceClaim, ctx: { registry: PayerRegistry; serviceDate: string; preauth?: Preauthorisation; eligibility?: EligibilityRecord }): ClaimCheck {
  const problems: ClaimCheck["problems"] = [];
  const plan = c.payer.planRef ? ctx.registry.plan(c.orgRef, c.payer.payerRef, c.payer.planRef) : undefined;
  if (ctx.eligibility && !eligibilityUsable(ctx.eligibility, ctx.serviceDate)) problems.push({ kind: "ELIGIBILITY_NOT_USABLE", detail: `eligibility ${ctx.eligibility.status}` });
  for (const it of c.items) {
    if (plan?.excludedServices?.includes(it.serviceRef)) problems.push({ kind: "SERVICE_EXCLUDED", serviceRef: it.serviceRef, detail: "excluded by the plan" });
    if (plan?.preauthRequired?.includes(it.serviceRef) && !(ctx.preauth && preauthCovers(ctx.preauth, it.serviceRef, ctx.serviceDate).covered)) problems.push({ kind: "PREAUTH_MISSING", serviceRef: it.serviceRef, detail: "needs an approved pre-authorisation" });
    const price = ctx.registry.contractedPrice({ orgRef: c.orgRef, payerRef: c.payer.payerRef, planRef: c.payer.planRef, serviceRef: it.serviceRef, on: ctx.serviceDate });
    if (!price) problems.push({ kind: "NO_CONTRACTED_PRICE", serviceRef: it.serviceRef, detail: "no contracted price on the service date" });
    else if (it.amountMinor > price.priceMinor * it.quantity) problems.push({ kind: "ABOVE_CONTRACTED_PRICE", serviceRef: it.serviceRef, detail: `${it.amountMinor} > ${price.priceMinor} x ${it.quantity}` });
  }
  return { ok: problems.length === 0, problems };
}

/** Claims of one organisation set, idempotent on (orgRef, idempotencyKey): a retried create returns the same claim. */
export class ClaimBook {
  private byKey = new Map<string, string>();
  private claims = new Map<string, InsuranceClaim>();
  create(c: Omit<InsuranceClaim, "status" | "history" | "totalMinor" | "approvedMinor" | "paidMinor"> & { idempotencyKey: string }): InsuranceClaim {
    const k = `${c.orgRef}\u0000${c.idempotencyKey}`; const prev = this.byKey.get(k); if (prev) return this.claims.get(prev)!;
    assertPayerMode(c.payer.mode); checkItems(c.items, 200); if (!CCY.test(c.currency)) fail("INSURANCE_BAD_CURRENCY", "currency must be ISO 4217");
    if (this.claims.has(c.claimId)) fail("INSURANCE_DUPLICATE_CLAIM", `claim ${c.claimId} exists`);
    const { idempotencyKey: _k, ...rest } = c;
    const claim: InsuranceClaim = { ...rest, items: c.items.map((x) => ({ ...x })), totalMinor: sum(c.items.map((x) => x.amountMinor)), status: "DRAFT", history: [{ status: "DRAFT", at: c.updatedAt }] };
    this.claims.set(claim.claimId, claim); this.byKey.set(k, claim.claimId); return claim;
  }
  get(orgRef: string, claimId: string): InsuranceClaim | undefined { const c = this.claims.get(claimId); return c && c.orgRef === orgRef ? c : undefined; }
  list(orgRef: string): InsuranceClaim[] { return [...this.claims.values()].filter((c) => c.orgRef === orgRef); }
  private put(c: InsuranceClaim): InsuranceClaim { this.claims.set(c.claimId, c); return c; }
  private move(c: InsuranceClaim, to: ClaimStatus, at: string, byRef?: string, patch: Partial<InsuranceClaim> = {}): InsuranceClaim {
    if (!canMoveClaim(c.status, to)) fail("INSURANCE_ILLEGAL_TRANSITION", `illegal claim transition ${c.status} -> ${to}`);
    return this.put({ ...c, ...patch, status: to, updatedAt: at, history: [...c.history, { status: to, at, ...(byRef ? { byRef } : {}) }] });
  }
  private must(orgRef: string, claimId: string) { return this.get(orgRef, claimId) ?? fail("INSURANCE_UNKNOWN_CLAIM", `claim ${claimId}`); }
  /** A second submit of a submitted claim is a no-op (never sent twice). */
  submit(orgRef: string, claimId: string, at: string, byRef?: string): InsuranceClaim { const c = this.must(orgRef, claimId); return c.status === "DRAFT" ? this.move(c, "SUBMITTED", at, byRef, { receivableOpenedOn: c.receivableOpenedOn ?? at }) : c; }
  inReview(orgRef: string, claimId: string, at: string): InsuranceClaim { return this.move(this.must(orgRef, claimId), "IN_REVIEW", at); }
  cancel(orgRef: string, claimId: string, at: string, byRef: string): InsuranceClaim { return this.move(this.must(orgRef, claimId), "CANCELLED", at, byRef); }
  /** The payer's decision per item (approved amount, capped at the claimed amount). All approved = APPROVED, some = PARTIALLY_APPROVED, none = REJECTED (needs a rejection code). */
  adjudicate(orgRef: string, claimId: string, d: { approvedMinor: number[]; rejectionCode?: string; at: string; byRef?: string }): InsuranceClaim {
    const c = this.must(orgRef, claimId);
    if (d.approvedMinor.length !== c.items.length) fail("INSURANCE_BAD_ITEMS", "one approved amount per item");
    const items = c.items.map((it, n) => ({ ...it, approvedMinor: Math.min(minor(d.approvedMinor[n], "approvedMinor"), it.amountMinor) }));
    const approved = sum(items.map((x) => x.approvedMinor));
    const to: ClaimStatus = approved === 0 ? "REJECTED" : approved === c.totalMinor ? "APPROVED" : "PARTIALLY_APPROVED";
    if (to === "REJECTED" && !d.rejectionCode) fail("INSURANCE_REJECTION_CODE_REQUIRED", "a rejected claim records the payer's reason code");
    return this.move(c, to, d.at, d.byRef, { items, approvedMinor: approved, ...(d.rejectionCode ? { rejectionCode: d.rejectionCode } : {}) });
  }
  /** Remittance: the amount the payer actually paid. Paying more than approved is refused; less is kept as a short payment for denial tracking. */
  /**
   * One remittance advice for one claim. Advances accumulate; the claim is PAID only when the whole approved amount has
   * arrived, otherwise it stays (PARTIALLY_)APPROVED with paidMinor so far. A reference counts once.
   */
  remit(orgRef: string, claimId: string, r: { paidMinor: number; remittanceRef: string; at: string; byRef?: string }): InsuranceClaim {
    const c = this.must(orgRef, claimId);
    const ref = r.remittanceRef.trim();
    if (!ref) fail("INSURANCE_BAD_REMITTANCE", "a remittance reference is required");
    const amount = minor(r.paidMinor, "paidMinor");
    if (amount <= 0) fail("INSURANCE_BAD_REMITTANCE", "paidMinor must be positive");
    const seen = c.remittances ?? (c.remittanceRef && c.paidMinor !== undefined ? [{ ref: c.remittanceRef, paidMinor: c.paidMinor }] : []);
    const prior = seen.find((x) => x.ref === ref);
    if (prior) {
      if (prior.paidMinor !== amount) fail("INSURANCE_REMITTANCE_CONFLICT", `reference ${ref} already recorded with another amount`);
      return c;
    }
    if (!canMoveClaim(c.status, "PAID")) fail("INSURANCE_ILLEGAL_TRANSITION", `illegal claim transition ${c.status} -> PAID`);
    const total = (c.paidMinor ?? 0) + amount;
    if (total > (c.approvedMinor ?? 0)) fail("INSURANCE_OVERPAYMENT", `paid ${total} > approved ${c.approvedMinor ?? 0}`);
    const patch = { paidMinor: total, remittanceRef: ref, remittances: [...seen, { ref, paidMinor: amount }] };
    if (total === c.approvedMinor) return this.move(c, "PAID", r.at, r.byRef, patch);
    return this.put({ ...c, ...patch, updatedAt: r.at, history: [...c.history, { status: "PART_PAID", at: r.at, ...(r.byRef ? { byRef: r.byRef } : {}) }] });
  }
  /** A corrected claim for a rejected one: new id, link to the original, which stays REJECTED. */
  resubmit(orgRef: string, claimId: string, fresh: { claimId: string; idempotencyKey: string; items: InsuranceItem[]; updatedAt: string }): InsuranceClaim {
    const c = this.must(orgRef, claimId); if (c.status !== "REJECTED") fail("INSURANCE_NOT_REJECTED", "only a rejected claim can be resubmitted");
    return this.create({ claimId: fresh.claimId, idempotencyKey: fresh.idempotencyKey, product: c.product, orgRef: c.orgRef, patientRef: c.patientRef, payer: c.payer, currency: c.currency, items: fresh.items, updatedAt: fresh.updatedAt, resubmissionOf: c.claimId, ...(c.preauthId ? { preauthId: c.preauthId } : {}), ...(c.invoiceRef ? { invoiceRef: c.invoiceRef } : {}) });
  }
}

/** MOCK payer decision for a submitted claim, deterministic: member ending 0 rejects (code MOCK-NE), total over 10 000 000 minor approves half of each item, else approves in full. */
export function mockAdjudication(c: InsuranceClaim): { approvedMinor: number[]; rejectionCode?: string } {
  if ((c.payer.memberRef ?? "").endsWith("0")) return { approvedMinor: c.items.map(() => 0), rejectionCode: "MOCK-NE" };
  if (c.totalMinor > 10_000_000) return { approvedMinor: c.items.map((x) => Math.floor(x.amountMinor / 2)) };
  return { approvedMinor: c.items.map((x) => x.amountMinor) };
}

export interface DenialSummary { currency: string; rejected: { count: number; amountMinor: number; byCode: Record<string, { count: number; amountMinor: number }> }; partial: { count: number; deniedMinor: number }; shortPaid: { count: number; shortMinor: number }; outstandingMinor: number }
/** Denial and remittance tracking over one currency: rejected claims by reason code, partial denials, short payments, and what is still owed by payers. */
export function denialSummary(claims: InsuranceClaim[], currency: string): DenialSummary {
  const s: DenialSummary = { currency, rejected: { count: 0, amountMinor: 0, byCode: {} }, partial: { count: 0, deniedMinor: 0 }, shortPaid: { count: 0, shortMinor: 0 }, outstandingMinor: 0 };
  const replaced = new Set(claims.map((c) => c.resubmissionOf).filter(Boolean) as string[]);
  for (const c of claims) {
    if (c.currency !== currency) continue;
    if (c.status === "REJECTED" && !replaced.has(c.claimId)) { const k = c.rejectionCode ?? "UNSPECIFIED"; s.rejected.count++; s.rejected.amountMinor += c.totalMinor; const b = (s.rejected.byCode[k] ??= { count: 0, amountMinor: 0 }); b.count++; b.amountMinor += c.totalMinor; }
    if (c.approvedMinor !== undefined && c.approvedMinor > 0 && c.approvedMinor < c.totalMinor) { s.partial.count++; s.partial.deniedMinor += c.totalMinor - c.approvedMinor; }
    if (c.paidMinor !== undefined && c.paidMinor < (c.approvedMinor ?? 0)) { s.shortPaid.count++; s.shortPaid.shortMinor += (c.approvedMinor ?? 0) - (c.paidMinor ?? 0); }
    if (c.status === "APPROVED" || c.status === "PARTIALLY_APPROVED") s.outstandingMinor += (c.approvedMinor ?? 0) - (c.paidMinor ?? 0);
    if (c.status === "SUBMITTED" || c.status === "IN_REVIEW") s.outstandingMinor += c.totalMinor;
  }
  return s;
}

/** InsuranceClaimStateChanged `data` (contracts 1.56.0). Ids, states and amounts only: the member number, names and services never leave the product. */
export function claimStateChangedData(stage: "PREAUTHORISATION" | "CLAIM", r: InsuranceClaim | Preauthorisation): Record<string, unknown> {
  const isClaim = "claimId" in r;
  const amount = isClaim ? (r as InsuranceClaim).totalMinor : sum(r.items.map((x) => x.amountMinor));
  const approved = isClaim ? (r as InsuranceClaim).approvedMinor : r.items.some((x) => x.approvedMinor !== undefined) ? sum(r.items.map((x) => x.approvedMinor ?? 0)) : undefined;
  if (stage === "PREAUTHORISATION" && (r.status === "EXPIRED")) fail("INSURANCE_NOT_IN_EVENT", "EXPIRED is not a status of InsuranceClaimStateChanged");
  return { claimId: isClaim ? (r as InsuranceClaim).claimId : (r as Preauthorisation).preauthId, product: r.product, orgRef: r.orgRef, payerRef: r.payer.payerRef, payerMode: r.payer.mode, stage, status: r.status, amountMinor: amount, ...(approved !== undefined ? { approvedMinor: approved } : {}), currency: r.currency, patientRef: r.patientRef, changedAt: r.updatedAt };
}
