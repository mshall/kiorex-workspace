// V5.1 Parts 88-89: claim scrubbing and denial classification. Builds on `checkClaim` (eligibility, pre-authorisation, exclusions, contracted prices) and adds the
// remaining pre-submission checks: identity, payer and policy fields, codes present, required documents, duplicate risk and currency. It never adds, changes or
// guesses a diagnosis or treatment code to make a claim pass, never edits a signed clinical document, and never submits: it returns findings for a person.
// Insurance submission to a payer is a separate, contract-gated capability and is not a tax filing (Part 86).
import { checkClaim, type ClaimCheck, type InsuranceClaim, type PayerRegistry, type Preauthorisation, type EligibilityRecord } from "./insurance-core.ts";
import type { DenialCategory } from "./insurance-rcm.ts";

export type ScrubKind = ClaimCheck["problems"][number]["kind"] | "PATIENT_IDENTITY_UNVERIFIED" | "PAYER_OR_POLICY_MISSING" | "CODE_MISSING" | "REQUIRED_DOCUMENT_MISSING" | "DUPLICATE_CLAIM_RISK" | "CURRENCY_MISMATCH" | "TOTAL_MISMATCH";
export interface ScrubFinding { kind: ScrubKind; serviceRef?: string; detail: string; blocking: boolean; /** What a person can do. The scrubber never does it. */ suggestion: string }
export interface ScrubContext {
  registry: PayerRegistry; serviceDate: string; preauth?: Preauthorisation; eligibility?: EligibilityRecord; identityVerified: boolean;
  /** Document types the plan requires per service, and the types attached to this claim. */
  requiredDocs?: Record<string, string[]>; attachedDocs?: string[]; payerCurrency: string; recentClaims?: InsuranceClaim[];
}
export interface ScrubResult { ok: boolean; findings: ScrubFinding[]; blockingCount: number; /** Always true: this function proposes, it never submits or edits. */ readOnly: true }

export function scrubClaim(c: InsuranceClaim, ctx: ScrubContext): ScrubResult {
  const f: ScrubFinding[] = [];
  const base = checkClaim(c, { registry: ctx.registry, serviceDate: ctx.serviceDate, preauth: ctx.preauth, eligibility: ctx.eligibility });
  for (const p of base.problems) f.push({ kind: p.kind, serviceRef: p.serviceRef, detail: p.detail, blocking: true, suggestion: p.kind === "PREAUTH_MISSING" ? "request pre-authorisation before submitting" : p.kind === "ELIGIBILITY_NOT_USABLE" ? "re-verify coverage with the payer or patient" : p.kind === "ABOVE_CONTRACTED_PRICE" ? "correct the price to the contract or record a patient-share difference" : "review with the payer contract" });
  if (!ctx.identityVerified) f.push({ kind: "PATIENT_IDENTITY_UNVERIFIED", detail: "patient identity is not verified for this claim", blocking: true, suggestion: "resolve identity in the identity queue; do not match by name" });
  if (!c.payer.payerRef || !c.payer.memberRef || !c.payer.planRef) f.push({ kind: "PAYER_OR_POLICY_MISSING", detail: "payer, plan and member reference are all required", blocking: true, suggestion: "capture the missing coverage fields" });
  for (const it of c.items) {
    if (!it.code || !it.codeSystem) f.push({ kind: "CODE_MISSING", serviceRef: it.serviceRef, detail: "no clinical or service code recorded", blocking: true, suggestion: "the treating professional or coder supplies the code; the scrubber never invents one" });
    for (const d of ctx.requiredDocs?.[it.serviceRef] ?? []) if (!(ctx.attachedDocs ?? []).includes(d)) f.push({ kind: "REQUIRED_DOCUMENT_MISSING", serviceRef: it.serviceRef, detail: `missing document: ${d}`, blocking: true, suggestion: `attach ${d}` });
  }
  if (c.currency !== ctx.payerCurrency) f.push({ kind: "CURRENCY_MISMATCH", detail: `claim ${c.currency} vs payer ${ctx.payerCurrency}`, blocking: true, suggestion: "do not convert silently; follow the payer contract currency" });
  const sum = c.items.reduce((s, i) => s + i.amountMinor, 0);
  if (sum !== c.totalMinor) f.push({ kind: "TOTAL_MISMATCH", detail: `items ${sum} vs total ${c.totalMinor}`, blocking: true, suggestion: "recompute the total from the items" });
  const dup = (ctx.recentClaims ?? []).find((o) => o.claimId !== c.claimId && o.patientRef === c.patientRef && o.payer.payerRef === c.payer.payerRef && o.status !== "CANCELLED" && o.status !== "REJECTED" && o.items.some((x) => c.items.some((y) => y.serviceRef === x.serviceRef && y.amountMinor === x.amountMinor)));
  if (dup) f.push({ kind: "DUPLICATE_CLAIM_RISK", detail: `same patient, payer and service as ${dup.claimId}`, blocking: false, suggestion: "confirm this is not a duplicate before submitting" });
  const blockingCount = f.filter((x) => x.blocking).length;
  return { ok: blockingCount === 0, findings: f, blockingCount, readOnly: true };
}

/** Maps a payer denial reason to a work category. Unknown text is OTHER and goes to a person; the mapping never decides the clinical merit of a denial. */
const DENIAL_RULES: Array<[DenialCategory, RegExp]> = [
  ["MISSING_DOCUMENTS", /missing (document|attachment|report)|incomplete (file|documentation)|مستند|ناقص/i],
  ["INVALID_MEMBERSHIP", /(member|policy|card).{0,20}(invalid|expired|not (found|active))|eligib|عضوية|وثيقة/i],
  ["MISSING_AUTHORIZATION", /(pre-?auth|authori[sz]ation).{0,20}(missing|required|not obtained)|موافقة مسبقة/i],
  ["CODING_ISSUE", /(icd|cpt|code|coding).{0,20}(invalid|mismatch|wrong|not covered)|كود/i],
  ["CONTRACT_PRICE_DIFFERENCE", /(price|tariff|rate|fee).{0,20}(exceed|differ|mismatch|above)|تعريفة|سعر/i],
  ["DUPLICATE_CLAIM", /duplicate|already (paid|submitted)|مكرر/i],
  ["FILING_DEADLINE", /(late|deadline|timely|expired).{0,20}(filing|submission)|تأخر/i],
  ["CLINICAL_REVIEW_REQUIRED", /medical(ly)? necess|clinical review|not medically|ضرورة طبية/i],
  ["SETTLEMENT_DISCREPANCY", /(settle|remit|payment).{0,20}(discrepan|short|mismatch)/i],
];
export interface DenialTriage { category: DenialCategory; suggestions: string[]; requiresClinician: boolean; mayAlterClinicalDocument: false }
export function classifyDenial(reason: string): DenialTriage {
  const hit = DENIAL_RULES.find(([, r]) => r.test(reason));
  const category: DenialCategory = hit ? hit[0] : "OTHER";
  const s: Record<DenialCategory, string[]> = {
    MISSING_DOCUMENTS: ["identify and attach the missing document, then resubmit as a corrected claim"], INVALID_MEMBERSHIP: ["re-verify membership; if invalid, move the balance to the patient with their knowledge"],
    MISSING_AUTHORIZATION: ["request retrospective authorisation if the payer allows it"], CODING_ISSUE: ["ask the treating professional or coder to review the code; do not change it automatically"],
    CONTRACT_PRICE_DIFFERENCE: ["check the contracted price list version for the service date"], DUPLICATE_CLAIM: ["compare with the earlier claim; withdraw this one if it is a true duplicate"],
    FILING_DEADLINE: ["record the deadline breach for management; appeal only with the payer's reason"], CLINICAL_REVIEW_REQUIRED: ["route to the clinician for a medical-necessity response"],
    SETTLEMENT_DISCREPANCY: ["reconcile against the remittance; raise with the payer"], OTHER: ["a person reads the denial and chooses the next step"],
  };
  return { category, suggestions: s[category], requiresClinician: category === "CLINICAL_REVIEW_REQUIRED" || category === "CODING_ISSUE", mayAlterClinicalDocument: false };
}
