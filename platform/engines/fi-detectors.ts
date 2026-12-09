// V4.2 Financial Intelligence: rule-based leakage detectors. Pure and deterministic. `facts` are what the records show; `possibleCauses` are hypotheses to check.
// Money impact is an exposure or an estimate, never a realised saving, and is null when it cannot be derived from supplied records. Nothing is executed.
import type { SourceRef } from "./fi-metrics.ts";

export type RuleId =
  | "UNBILLED_SERVICE" | "PRICE_MISMATCH" | "DISCOUNT_EXCESS" | "UNMATCHED_COLLECTION" | "REFUND_DUPLICATE" | "CLAIM_LATE"
  | "SUPPLIER_PRICE_RISE" | "INVENTORY_LOSS" | "SERVICE_UNPROFITABLE" | "RESOURCE_UNDERUSED";

export interface Impact { amountMinor: number; currency: string; kind: "MEASURED_EXPOSURE" | "ESTIMATED" }
export interface FindingText { facts: string[]; possibleCauses: string[]; recommendedActions: string[] }
export interface Finding {
  /** Arabic text of the same facts, causes and actions (the top-level fields are English). */
  ar: FindingText;
  ruleId: RuleId; ruleVersion: number; dedupeKey: string; category: "financial" | "operational" | "inventory"; severity: "P1" | "P2"; ownerRole: string;
  title: { en: string; ar: string }; facts: string[]; possibleCauses: string[]; recommendedActions: string[]; evidence: SourceRef[]; impact: Impact | null; branchRef?: string;
}

export interface DetectContext { orgRef: string; currency: string; asOf: string }
interface Row { ref: SourceRef; branchRef?: string }
export interface DetectorInput {
  performedServices?: Array<Row & { serviceCode: string; performedOn: string; invoiceRef?: string; expectedPriceMinor?: number | null; nonBillableReason?: string }>;
  billedLines?: Array<Row & { serviceCode: string; billedMinor: number; listPriceMinor: number | null; approvedOverride?: boolean }>;
  discounts?: Array<Row & { discountBps: number; limitBps: number; amountMinor: number; approved: boolean }>;
  payments?: Array<Row & { amountMinor: number; allocatedMinor: number; receivedOn: string }>;
  refunds?: Array<Row & { paymentId: string; amountMinor: number; paymentAmountMinor: number }>;
  claims?: Array<Row & { amountMinor: number; state: "DRAFT" | "SUBMITTED" | "PAID" | "REJECTED"; submitBy?: string; expectedPaymentBy?: string }>;
  supplierPrices?: Array<Row & { itemRef: string; priorUnitMinor: number; unitMinor: number; annualUnits?: number }>;
  inventoryAdjustments?: Array<Row & { itemRef: string; quantity: number; reason: string; unitCostMinor: number | null }>;
  serviceEconomics?: Array<Row & { serviceCode: string; priceMinor: number; directCostMinor: number | null; volume: number }>;
  resources?: Array<Row & { resourceRef: string; availableMinutes: number; usedMinutes: number }>;
}
export interface Thresholds { supplierRiseBps?: number; underusedBelowBps?: number }

export interface DetectResult {
  findings: Finding[];
  /** Records a rule could not judge, and why. */
  skipped: Array<{ ruleId: RuleId; ref: SourceRef; reason: string }>;
  /** Rules whose source the product did not supply: NOT "nothing found". */
  notChecked: RuleId[];
}

const SOURCE_OF: Record<RuleId, keyof DetectorInput> = {
  UNBILLED_SERVICE: "performedServices", PRICE_MISMATCH: "billedLines", DISCOUNT_EXCESS: "discounts", UNMATCHED_COLLECTION: "payments", REFUND_DUPLICATE: "refunds",
  CLAIM_LATE: "claims", SUPPLIER_PRICE_RISE: "supplierPrices", INVENTORY_LOSS: "inventoryAdjustments", SERVICE_UNPROFITABLE: "serviceEconomics", RESOURCE_UNDERUSED: "resources",
};

type Spec = Pick<Finding, "category" | "severity" | "ownerRole" | "title" | "possibleCauses" | "recommendedActions"> & { arCauses: string[]; arActions: string[] };
const s = (category: Finding["category"], severity: Finding["severity"], ownerRole: string, en: string, ar: string, possibleCauses: string[], recommendedActions: string[], arCauses: string[], arActions: string[]): Spec => ({ category, severity, ownerRole, title: { en, ar }, possibleCauses, recommendedActions, arCauses, arActions });
export const RULES: Readonly<Record<RuleId, Spec>> = {
  UNBILLED_SERVICE: s("financial", "P1", "billing", "Service performed but not billed", "خدمة نُفذت ولم تُحصَّل", ["Billing step missed", "Service is covered by a package that is not linked"], ["Review the visit and raise the invoice, or record why it is non-billable"], ["لم تُنفذ خطوة الفوترة", "الخدمة ضمن باقة غير مرتبطة بالزيارة"], ["راجع الزيارة وأصدر الفاتورة، أو سجّل سبب عدم الفوترة"]),
  PRICE_MISMATCH: s("financial", "P2", "billing", "Billed price differs from the price list", "سعر الفاتورة يختلف عن قائمة الأسعار", ["Outdated price at point of sale", "Unrecorded manual override"], ["Check the price list version and correct or approve the override"], ["سعر قديم عند نقطة البيع", "تعديل يدوي غير مسجل"], ["راجع إصدار قائمة الأسعار ثم صحّح السعر أو اعتمد التعديل"]),
  DISCOUNT_EXCESS: s("financial", "P1", "manager", "Discount above limit without approval", "خصم يتجاوز الحد دون موافقة", ["Limit not enforced on this path", "Approval given outside the system"], ["Review with the user who applied it and record an approval or reverse it"], ["الحد غير مطبق في هذا المسار", "موافقة تمت خارج النظام"], ["راجع مع من طبّق الخصم وسجّل موافقة أو ألغِ الخصم"]),
  UNMATCHED_COLLECTION: s("financial", "P2", "finance", "Collection not matched to an invoice", "تحصيل غير مرتبط بفاتورة", ["Advance payment", "Wrong or missing reference"], ["Allocate the payment to its invoice or refund it"], ["دفعة مقدمة", "مرجع خاطئ أو ناقص"], ["اربط الدفعة بفاتورتها أو أعدها"]),
  REFUND_DUPLICATE: s("financial", "P1", "finance", "Refunds repeated or above the payment", "استرداد مكرر أو يتجاوز المدفوع", ["Retried refund recorded twice", "Two operators handled the same request"], ["Verify with the payment provider before any recovery"], ["محاولة استرداد مكررة سُجلت مرتين", "موظفان عالجا الطلب نفسه"], ["تحقق مع مزود الدفع قبل أي استرجاع"]),
  CLAIM_LATE: s("financial", "P1", "claims", "Insurance claim past its deadline", "مطالبة تأمين تجاوزت موعدها", ["Missing document or code", "Payer delay"], ["Submit or follow up with the payer"], ["مستند أو كود ناقص", "تأخر من جهة التأمين"], ["قدّم المطالبة أو تابعها مع جهة التأمين"]),
  SUPPLIER_PRICE_RISE: s("financial", "P2", "procurement", "Supplier unit price rose", "ارتفاع سعر المورد", ["Supplier price change", "Different pack size"], ["Compare quotes and confirm the unit of measure"], ["تغيير سعر المورد", "اختلاف حجم العبوة"], ["قارن عروض الأسعار وتأكد من وحدة القياس"]),
  INVENTORY_LOSS: s("inventory", "P2", "inventory", "Stock written off or lost", "فقد أو إعدام مخزون", ["Over-purchasing", "Handling or counting error"], ["Review the adjustment, reorder level and first-expiry-first-out"], ["شراء زائد عن الحاجة", "خطأ في التداول أو الجرد"], ["راجع التسوية وحد إعادة الطلب وصرف الأقرب انتهاءً أولاً"]),
  SERVICE_UNPROFITABLE: s("financial", "P2", "manager", "Service priced below its direct cost", "خدمة سعرها أقل من تكلفتها المباشرة", ["Cost increased without a price review", "Wrong cost record"], ["Check the cost record, then review price or inputs"], ["ارتفاع التكلفة دون مراجعة السعر", "سجل تكلفة خاطئ"], ["تحقق من سجل التكلفة ثم راجع السعر أو المدخلات"]),
  RESOURCE_UNDERUSED: s("operational", "P2", "manager", "Resource used well below capacity", "مورد مستغل بأقل من طاقته", ["Low demand at those hours", "Scheduling gaps"], ["Review the schedule and hours; test a what-if scenario first"], ["طلب منخفض في هذه الساعات", "فجوات في الجدولة"], ["راجع الجدول وساعات العمل واختبر سيناريو ماذا لو أولاً"]),
};

const int = (n: number, label: string) => { if (!Number.isSafeInteger(n)) throw new Error(`${label} must be an integer`); return n; };

export function runDetectors(ctx: DetectContext, input: DetectorInput, thresholds: Thresholds = {}): DetectResult {
  const findings: Finding[] = []; const skipped: DetectResult["skipped"] = [];
  const money = (amountMinor: number, kind: Impact["kind"]): Impact => ({ amountMinor: int(amountMinor, "amount"), currency: ctx.currency, kind });
  const add = (ruleId: RuleId, evidence: SourceRef[], facts: string[], arFacts: string[], impact: Impact | null, branchRef?: string, discriminator = "") => {
    const dedupeKey = JSON.stringify([ruleId, branchRef ?? "", discriminator || evidence.map((e) => `${e.sourceType}:${e.sourceId}`).sort()]);
    const { arCauses, arActions, ...rule } = RULES[ruleId];
    findings.push({ ruleId, ruleVersion: 1, dedupeKey, ...rule, facts, ar: { facts: arFacts, possibleCauses: arCauses, recommendedActions: arActions }, evidence, impact, ...(branchRef !== undefined ? { branchRef } : {}) });
  };
  const skip = (ruleId: RuleId, ref: SourceRef, reason: string) => skipped.push({ ruleId, ref, reason });
  const id = (r: Row) => `${r.ref.sourceType} ${r.ref.sourceId}`;

  for (const r of input.performedServices ?? []) {
    if (r.invoiceRef || r.nonBillableReason || r.performedOn > ctx.asOf) continue;
    add("UNBILLED_SERVICE", [r.ref], [`${r.serviceCode} (${id(r)}) performed ${r.performedOn} has no invoice`], [`الخدمة ${r.serviceCode} (${id(r)}) نُفذت يوم ${r.performedOn} ولا توجد لها فاتورة`], r.expectedPriceMinor == null ? null : money(r.expectedPriceMinor, "ESTIMATED"), r.branchRef);
  }
  for (const r of input.billedLines ?? []) {
    if (r.listPriceMinor == null) { skip("PRICE_MISMATCH", r.ref, "no list price"); continue; }
    if (r.billedMinor === r.listPriceMinor || r.approvedOverride) continue;
    add("PRICE_MISMATCH", [r.ref], [`${r.serviceCode} (${id(r)}) billed ${r.billedMinor}, list ${r.listPriceMinor} (minor units)`], [`${r.serviceCode} (${id(r)}): سعر الفاتورة ${r.billedMinor} وسعر القائمة ${r.listPriceMinor} (بالوحدة الصغرى)`], r.billedMinor < r.listPriceMinor ? money(r.listPriceMinor - r.billedMinor, "MEASURED_EXPOSURE") : null, r.branchRef);
  }
  for (const r of input.discounts ?? []) {
    if (r.approved || r.discountBps <= r.limitBps) continue;
    add("DISCOUNT_EXCESS", [r.ref], [`${id(r)} discounted ${r.discountBps / 100}% against a limit of ${r.limitBps / 100}%`], [`خصم ${r.discountBps / 100}% على ${id(r)} بينما الحد ${r.limitBps / 100}%`], money(r.amountMinor, "MEASURED_EXPOSURE"), r.branchRef);
  }
  for (const r of input.payments ?? []) {
    const open = int(r.amountMinor, "payment") - int(r.allocatedMinor, "allocated");
    if (open <= 0) continue;
    add("UNMATCHED_COLLECTION", [r.ref], [`${id(r)} received ${r.receivedOn} has ${open} (minor units) not allocated`], [`الدفعة ${id(r)} المستلمة يوم ${r.receivedOn} بها ${open} (بالوحدة الصغرى) غير موزعة`], money(open, "MEASURED_EXPOSURE"), r.branchRef);
  }
  const byPayment = new Map<string, NonNullable<DetectorInput["refunds"]>>();
  for (const r of input.refunds ?? []) byPayment.set(r.paymentId, [...(byPayment.get(r.paymentId) ?? []), r]);
  for (const [paymentId, rs] of byPayment) {
    const sum = rs.reduce((a, r) => a + int(r.amountMinor, "refund"), 0);
    const over = Math.max(0, sum - rs[0].paymentAmountMinor);
    const repeated = new Set(rs.map((r) => r.amountMinor)).size < rs.length;
    if (!over && !repeated) continue;
    add("REFUND_DUPLICATE", rs.map((r) => r.ref), [`Payment ${paymentId}: ${rs.length} refunds totalling ${sum} against ${rs[0].paymentAmountMinor} paid (minor units)`], [`الدفعة ${paymentId}: ${rs.length} عمليات استرداد بإجمالي ${sum} مقابل ${rs[0].paymentAmountMinor} مدفوعة (بالوحدة الصغرى)`], over ? money(over, "MEASURED_EXPOSURE") : null, rs[0].branchRef, paymentId);
  }
  for (const r of input.claims ?? []) {
    const due = r.state === "DRAFT" ? r.submitBy : r.state === "SUBMITTED" ? r.expectedPaymentBy : undefined;
    if (r.state === "PAID" || r.state === "REJECTED") continue;
    if (!due) { skip("CLAIM_LATE", r.ref, "no deadline recorded"); continue; }
    if (due >= ctx.asOf) continue;
    add("CLAIM_LATE", [r.ref], [`${id(r)} is ${r.state}; ${r.state === "DRAFT" ? "submission" : "payment"} was due ${due}`], [`المطالبة ${id(r)} ${r.state === "DRAFT" ? "لم تُقدَّم وكان موعد تقديمها" : "لم تُسدَّد وكان موعد سدادها"} ${due}`], money(r.amountMinor, "MEASURED_EXPOSURE"), r.branchRef);
  }
  for (const r of input.supplierPrices ?? []) {
    if (r.priorUnitMinor <= 0) { skip("SUPPLIER_PRICE_RISE", r.ref, "no prior price"); continue; }
    const riseBps = Math.round(((r.unitMinor - r.priorUnitMinor) * 10_000) / r.priorUnitMinor);
    if (riseBps < (thresholds.supplierRiseBps ?? 1000)) continue;
    add("SUPPLIER_PRICE_RISE", [r.ref], [`Item ${r.itemRef}: unit price ${r.priorUnitMinor} to ${r.unitMinor} (+${riseBps / 100}%)`], [`الصنف ${r.itemRef}: سعر الوحدة من ${r.priorUnitMinor} إلى ${r.unitMinor} (+${riseBps / 100}%)`], r.annualUnits ? money((r.unitMinor - r.priorUnitMinor) * r.annualUnits, "ESTIMATED") : null, r.branchRef);
  }
  for (const r of input.inventoryAdjustments ?? []) {
    if (r.quantity >= 0 || !["EXPIRED", "DAMAGED", "SHRINK", "COUNT_LOSS"].includes(r.reason)) continue;
    add("INVENTORY_LOSS", [r.ref], [`Item ${r.itemRef}: ${-r.quantity} units removed (${r.reason})`], [`الصنف ${r.itemRef}: خرجت ${-r.quantity} وحدة (${r.reason})`], r.unitCostMinor == null ? null : money(-r.quantity * r.unitCostMinor, "MEASURED_EXPOSURE"), r.branchRef);
  }
  for (const r of input.serviceEconomics ?? []) {
    if (r.directCostMinor == null) { skip("SERVICE_UNPROFITABLE", r.ref, "direct cost not recorded"); continue; }
    if (r.priceMinor >= r.directCostMinor) continue;
    add("SERVICE_UNPROFITABLE", [r.ref], [`${r.serviceCode}: price ${r.priceMinor}, direct cost ${r.directCostMinor}, ${r.volume} performed (minor units)`], [`${r.serviceCode}: السعر ${r.priceMinor} والتكلفة المباشرة ${r.directCostMinor}، وعدد مرات التنفيذ ${r.volume} (بالوحدة الصغرى)`], money((r.directCostMinor - r.priceMinor) * r.volume, "ESTIMATED"), r.branchRef);
  }
  for (const r of input.resources ?? []) {
    if (r.availableMinutes <= 0) { skip("RESOURCE_UNDERUSED", r.ref, "no available time recorded"); continue; }
    const usedBps = Math.round((r.usedMinutes * 10_000) / r.availableMinutes);
    if (usedBps >= (thresholds.underusedBelowBps ?? 4000)) continue;
    add("RESOURCE_UNDERUSED", [r.ref], [`${r.resourceRef}: used ${r.usedMinutes} of ${r.availableMinutes} available minutes (${usedBps / 100}%)`], [`${r.resourceRef}: استُخدم ${r.usedMinutes} من ${r.availableMinutes} دقيقة متاحة (${usedBps / 100}%)`], null, r.branchRef);
  }
  return { findings, skipped, notChecked: (Object.keys(SOURCE_OF) as RuleId[]).filter((k) => input[SOURCE_OF[k]] === undefined) };
}
