// Package templates, immutable versions, personalized quotations, multi-provider components.
// Accepted quotations must not change when a public template is edited.
// Medical necessities must not be marked optional premium upgrades.
// Money: integer minor units; no second ledger — products post through Kiorly Pay / revenue paths.

export class SurgicalPackageError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalPackageError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalPackageError(code, message);
};

export type OperatingModel = "MEDICAL_ONLY" | "COMPLETE_MEDICAL" | "DOMESTIC_ASSISTED" | "INTERNATIONAL_TRAVEL" | "ENTERPRISE_SPONSORED";
export type PackagePublicationStatus = "DRAFT" | "INTERNAL_REVIEW" | "MEDICAL_APPROVED" | "COMMERCIAL_APPROVED" | "PUBLISHED" | "SUSPENDED" | "ARCHIVED";
export type ComponentKind = "MEDICAL" | "NON_MEDICAL";
export type InclusionStatus = "INCLUDED" | "OPTIONAL" | "EXCLUDED" | "CONTINGENT";

export interface PackageComponent {
  componentId: string;
  kind: ComponentKind;
  description: string;
  responsibleProviderRef: string;
  quantity: number;
  unitPriceMinor: number;
  currency: string;
  taxMinor?: number;
  inclusion: InclusionStatus;
  /** Clinical necessity: true means cannot be sold as optional upgrade. */
  clinicallyNecessary?: boolean;
  mandatory: boolean;
  cancellationPolicyRef?: string;
  refundPolicyRef?: string;
  settlementRecipientRef: string;
  availability: "AVAILABLE" | "UNCONFIRMED" | "UNAVAILABLE";
}

export interface PackageTemplate {
  templateId: string;
  version: number;
  operatingModel: OperatingModel;
  market: string;
  procedureRef: string;
  status: PackagePublicationStatus;
  components: PackageComponent[];
  currency: string;
  validFrom: string;
  validTo?: string;
  immutable: boolean;
}

export type QuotationStatus = "DRAFT" | "ISSUED" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "WITHDRAWN";

export interface QuotationLine extends PackageComponent {
  lineId: string;
}

export interface PersonalizedQuotation {
  quotationId: string;
  caseRef: string;
  templateId: string;
  /** Snapshot of template version at issue time. */
  templateVersion: number;
  status: QuotationStatus;
  lines: QuotationLine[];
  currency: string;
  patientPayableMinor: number;
  depositRequiredMinor: number;
  validUntil: string;
  issuedAt?: string;
  acceptedAt?: string;
  medicalApprovalBy?: string;
  /** Frozen copy — template edits must not mutate this. */
  frozen: boolean;
}

const CCY = /^[A-Z]{3}$/;
const minor = (n: unknown, what: string): number => {
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) fail("PACKAGE_BAD_AMOUNT", `${what} must be a non-negative integer of minor units`);
  return n as number;
};

export function validateComponents(components: PackageComponent[], currency: string): void {
  if (!CCY.test(currency)) fail("PACKAGE_BAD_CURRENCY", "currency must be ISO 4217");
  const ids = new Set<string>();
  for (const c of components) {
    if (ids.has(c.componentId)) fail("PACKAGE_DUPLICATE_COMPONENT", c.componentId);
    ids.add(c.componentId);
    minor(c.unitPriceMinor, "unitPriceMinor");
    if (c.taxMinor !== undefined) minor(c.taxMinor, "taxMinor");
    if (c.quantity <= 0 || !Number.isInteger(c.quantity)) fail("PACKAGE_BAD_QUANTITY", c.componentId);
    if (c.currency !== currency) fail("PACKAGE_CURRENCY_MISMATCH", `${c.componentId} currency ${c.currency} != ${currency}`);
    if (c.clinicallyNecessary && (c.inclusion === "OPTIONAL" || !c.mandatory)) {
      fail("PACKAGE_NECESSITY_NOT_OPTIONAL", `${c.componentId}: medical necessity cannot be an optional premium`);
    }
  }
}

export function publishTemplate(t: PackageTemplate): PackageTemplate {
  validateComponents(t.components, t.currency);
  if (t.status !== "COMMERCIAL_APPROVED" && t.status !== "MEDICAL_APPROVED") {
    fail("PACKAGE_NOT_READY", "publish requires medical and commercial approval path");
  }
  if (t.status === "MEDICAL_APPROVED") fail("PACKAGE_COMMERCIAL_APPROVAL_REQUIRED", "commercial approval still required");
  return { ...t, status: "PUBLISHED", immutable: true, components: t.components.map((c) => ({ ...c })) };
}

/** Bump version when editing a published template; prior accepted quotations keep their snapshot. */
export function revisePublishedTemplate(prev: PackageTemplate, nextComponents: PackageComponent[]): PackageTemplate {
  if (prev.status !== "PUBLISHED" && prev.status !== "SUSPENDED") fail("PACKAGE_NOT_PUBLISHED", "only published/suspended templates revise");
  validateComponents(nextComponents, prev.currency);
  return {
    ...prev,
    version: prev.version + 1,
    status: "DRAFT",
    immutable: false,
    components: nextComponents.map((c) => ({ ...c })),
  };
}

export function issueQuotation(input: {
  quotationId: string;
  caseRef: string;
  template: PackageTemplate;
  lines?: QuotationLine[];
  depositRequiredMinor: number;
  validUntil: string;
  issuedAt: string;
  medicalApprovalBy: string;
}): PersonalizedQuotation {
  if (input.template.status !== "PUBLISHED") fail("QUOTATION_TEMPLATE_NOT_PUBLISHED", "template must be PUBLISHED");
  const lines: QuotationLine[] = (input.lines ?? input.template.components.map((c) => ({ ...c, lineId: `L-${c.componentId}` }))).map((l) => ({ ...l }));
  validateComponents(lines, input.template.currency);
  const criticalUnconfirmed = lines.filter((l) => l.mandatory && l.kind === "MEDICAL" && l.availability !== "AVAILABLE");
  if (criticalUnconfirmed.length) fail("QUOTATION_CRITICAL_UNCONFIRMED", criticalUnconfirmed.map((l) => l.componentId).join(","));
  const patientPayableMinor = lines
    .filter((l) => l.inclusion === "INCLUDED" || l.inclusion === "OPTIONAL")
    .reduce((s, l) => s + l.unitPriceMinor * l.quantity + (l.taxMinor ?? 0), 0);
  minor(input.depositRequiredMinor, "depositRequiredMinor");
  if (!input.medicalApprovalBy) fail("QUOTATION_MEDICAL_APPROVAL_REQUIRED", "medical approval required to issue");
  return {
    quotationId: input.quotationId,
    caseRef: input.caseRef,
    templateId: input.template.templateId,
    templateVersion: input.template.version,
    status: "ISSUED",
    lines,
    currency: input.template.currency,
    patientPayableMinor,
    depositRequiredMinor: input.depositRequiredMinor,
    validUntil: input.validUntil,
    issuedAt: input.issuedAt,
    medicalApprovalBy: input.medicalApprovalBy,
    frozen: true,
  };
}

export function acceptQuotation(q: PersonalizedQuotation, on: string, actor: "PATIENT" | "GUARDIAN" | "REPRESENTATIVE"): PersonalizedQuotation {
  if (q.status !== "ISSUED") fail("QUOTATION_NOT_ISSUED", q.status);
  if (!q.frozen) fail("QUOTATION_NOT_FROZEN", "accepted quotations must be frozen snapshots");
  if (on > q.validUntil) fail("QUOTATION_EXPIRED", "quotation validity ended");
  if (actor !== "PATIENT" && actor !== "GUARDIAN" && actor !== "REPRESENTATIVE") fail("QUOTATION_ACCEPT_UNAUTHORIZED", actor);
  return { ...q, status: "ACCEPTED", acceptedAt: on };
}

/** Template revision must not mutate an accepted quotation's lines. */
export function assertAcceptedImmutable(q: PersonalizedQuotation, templateNow: PackageTemplate): void {
  if (q.status !== "ACCEPTED") return;
  if (q.templateVersion !== templateNow.version && templateNow.templateId === q.templateId) {
    // Version drift is expected after revise; lines must remain the frozen snapshot.
    if (!q.frozen) fail("QUOTATION_IMMUTABILITY_BROKEN", "accepted quotation lost frozen flag");
  }
  const touched = q.lines.some((l, i) => templateNow.components[i] && templateNow.components[i]!.unitPriceMinor !== l.unitPriceMinor && q.templateVersion === templateNow.version);
  if (touched) fail("QUOTATION_IMMUTABILITY_BROKEN", "accepted quotation lines changed with template");
}

export function allocateByProvider(q: PersonalizedQuotation): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of q.lines.filter((x) => x.inclusion === "INCLUDED" || (x.inclusion === "OPTIONAL" && x.mandatory))) {
    const amt = l.unitPriceMinor * l.quantity + (l.taxMinor ?? 0);
    out[l.settlementRecipientRef] = (out[l.settlementRecipientRef] ?? 0) + amt;
  }
  return out;
}

/** Gross merchandise value is not platform revenue. */
export function platformRevenueEstimate(input: {
  gmvMinor: number;
  authorizedPlatformFeeMinor: number;
}): { gmvMinor: number; platformRevenueMinor: number; notPlatformRevenueMinor: number } {
  minor(input.gmvMinor, "gmvMinor");
  minor(input.authorizedPlatformFeeMinor, "authorizedPlatformFeeMinor");
  if (input.authorizedPlatformFeeMinor > input.gmvMinor) fail("PACKAGE_FEE_GT_GMV", "platform fee cannot exceed GMV");
  return {
    gmvMinor: input.gmvMinor,
    platformRevenueMinor: input.authorizedPlatformFeeMinor,
    notPlatformRevenueMinor: input.gmvMinor - input.authorizedPlatformFeeMinor,
  };
}
