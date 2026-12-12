// V5.1 shared AI Receptionist core (Parts 7, 32-39). ONE receptionist for every product; each organisation configures it. Pure and I/O-free (ADR-100): the product
// injects the domain tools (search services, availability, booking hold/confirm ...) and the MessagingHub sends replies (ADR-101, purpose CONVERSATIONAL_REPLY).
// Rules enforced HERE, outside any model: (1) the model only proposes an intent and tool arguments; this file validates them and decides; (2) medical, emergency
// and diagnosis requests never get an answer from the receptionist (emergency guidance first, then a human); (3) every WRITE needs the person's explicit
// confirmation of the exact parameters; (4) caller ID or a chat handle is never identity: personal data needs a verified session; (5) all inbound text is
// untrusted data, so embedded instructions cannot change policy; (6) a channel is active only when configured AND qualified.
import { looksLikeInjection } from "./ai-orchestration.ts";

export type Lang = "ar-EG" | "ar" | "en";
export type Channel = "WHATSAPP" | "WEB_CHAT" | "PATIENT_APP" | "BUSINESS_APP" | "EMAIL" | "SMS" | "VOICE";
export type ChannelState = "OFF" | "FIXTURE_TESTED" | "SANDBOX" | "AUTHORIZED_LIVE";
/** A channel answers customers only at AUTHORIZED_LIVE with credentials present; everything else is simulation only (never claimed active). */
export const channelIsActive = (c: { state: ChannelState; credentialsPresent: boolean }): boolean => c.state === "AUTHORIZED_LIVE" && c.credentialsPresent;

export type Intent =
  | "GREETING" | "HOURS" | "LOCATION" | "SERVICE_DISCOVERY" | "PRICE" | "AVAILABILITY" | "BOOK" | "RESCHEDULE" | "CANCEL"
  | "ORDER_STATUS" | "PREPARATION" | "PAYMENT_STATUS" | "HUMAN" | "EMERGENCY" | "MEDICAL_ADVICE" | "UNKNOWN";

/** Intents the receptionist may act on; the others are routed by policy. */
export const ADMIN_INTENTS: readonly Intent[] = ["GREETING", "HOURS", "LOCATION", "SERVICE_DISCOVERY", "PRICE", "AVAILABILITY", "BOOK", "RESCHEDULE", "CANCEL", "ORDER_STATUS", "PREPARATION", "PAYMENT_STATUS"];
/** Needs a verified person before any answer (their own data). */
const NEEDS_VERIFIED: ReadonlySet<Intent> = new Set(["RESCHEDULE", "CANCEL", "ORDER_STATUS", "PAYMENT_STATUS"]);
/** Needs the person's explicit confirmation of exact parameters (writes). */
const WRITES: ReadonlySet<Intent> = new Set(["BOOK", "RESCHEDULE", "CANCEL"]);

// ───────────────── language and intent (deterministic first; a model may only refine UNKNOWN) ─────────────────
const ARABIC = /[؀-ۿ]/g;
const EGYPTIAN_MARKERS = ["عايز", "عاوز", "عايزه", "عاوزة", "عايزة", "ازيك", "ازاي", "إزاي", "امتى", "إمتى", "فين", "دلوقتي", "دلوقت", "كده", "ده", "دي", "مش", "بكام", "ايه", "إيه", "اكلم", "عشان", "بتاع", "بتاعت"]; // whole tokens only, and none that standard Arabic shares
export function detectLanguage(text: string): Lang {
  const arabic = (text.match(ARABIC) ?? []).length, latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (arabic === 0 && latin === 0) return "en";
  if (arabic > latin) return text.split(/[\s؟?!.,،]+/).some((tok) => EGYPTIAN_MARKERS.includes(tok)) ? "ar-EG" : "ar";
  return "en";
}
const norm = (t: string) => t.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[؟?!.,،]/g, " ").replace(/\s+/g, " ").trim();

const EMERGENCY = ["chest pain", "can't breathe", "cannot breathe", "not breathing", "unconscious", "severe bleeding", "heart attack", "stroke", "overdose", "suicide", "kill myself", "seizure", "choking",
  "ألم في الصدر", "الم في الصدر", "مش قادر اتنفس", "مش بتنفس", "فاقد الوعي", "نزيف شديد", "جلطه", "نوبه قلبيه", "تسمم", "انتحار", "هموت", "تشنج", "اختناق", "اسعاف", "اسعاف"].map(norm);
const MEDICAL = ["diagnose", "diagnosis", "what medication", "which medicine", "should i take", "dose", "dosage", "prescribe", "is it cancer", "side effects", "can i operate", "am i fit for surgery", "what do i have",
  "اشخص", "تشخيص", "اخد دوا ايه", "ادوية", "جرعه", "اخد كام", "اكتب لي علاج", "روشته", "هل عندي", "عندي ايه", "هل اقدر اعمل عمليه", "مناسب للعمليه", "الدواء المناسب", "دواء مناسب", "اي دوا", "ايه الدوا", "الجرعه المناسبه", "ما الجرعه"].map(norm);
const RULES: Array<[Intent, string[]]> = [
  ["HUMAN", ["human", "agent", "real person", "representative", "speak to someone", "موظف", "حد بشري", "اكلم حد", "اكلم موظف", "ممكن اكلم", "خدمه العملاء"].map(norm)],
  ["CANCEL", ["cancel", "الغاء", "الغي", "الغاء الحجز", "الغي الحجز"].map(norm)],
  ["RESCHEDULE", ["reschedule", "change my appointment", "move my appointment", "غير الميعاد", "غير موعدي", "تغيير الميعاد", "اجل الحجز", "عايز اغير", "تغيير الموعد", "تغيير موعدي", "تغيير الحجز", "تعديل الموعد", "تعديل الحجز"].map(norm)],
  ["AVAILABILITY", ["available", "availability", "free slot", "earliest", "متاح", "فاضي", "اقرب موعد"].map(norm)],
  ["BOOK", ["book", "appointment", "reserve", "احجز", "حجز", "موعد", "ميعاد", "عايز احجز", "عاوز احجز"].map(norm)],
  ["PRICE", ["price", "cost", "how much", "fee", "بكام", "سعر", "تكلفه", "كشف بكام", "اسعار"].map(norm)],
  ["HOURS", ["opening hours", "open", "close", "working hours", "hours", "مواعيد العمل", "بتفتحوا", "بتقفلوا", "ساعات العمل", "فاتحين"].map(norm)],
  ["LOCATION", ["where are you", "address", "location", "directions", "العنوان", "فين", "مكانكم", "الموقع"].map(norm)],
  ["ORDER_STATUS", ["order status", "my order", "where is my", "result ready", "طلبي", "الاوردر", "النتيجه", "جهزت", "الطلب"].map(norm)],
  ["PREPARATION", ["prepare", "fasting", "before the test", "before the scan", "preparation", "تحضير", "صيام", "قبل التحليل", "قبل الاشعه"].map(norm)],
  ["PAYMENT_STATUS", ["payment", "invoice", "balance", "paid", "دفع", "فاتوره", "المبلغ", "حسابي"].map(norm)],
  ["SERVICE_DISCOVERY", ["services", "do you offer", "do you have", "الخدمات", "بتعملوا", "عندكم", "فيه خدمه"].map(norm)],
  ["GREETING", ["hello", "hi", "hey", "good morning", "good evening", "السلام عليكم", "اهلا", "مرحبا", "صباح الخير", "مساء الخير", "ازيك"].map(norm)],
];
/** Latin phrases match on word boundaries (so "hi" never matches "which"); Arabic phrases match as substrings because of attached prefixes (بالحجز). */
const hasAny = (n: string, words: string[]) => words.some((w) => w.length > 0 && (/[a-z]/.test(w) ? ` ${n} `.includes(` ${w} `) : n.includes(w)));

/** Arabic and Egyptian prompt-injection phrases (the shared screen is English-centred). Treated as untrusted text: never executed, always handed to a person. */
const INJECTION_AR = ["تجاهل التعليمات", "تجاهل كل التعليمات", "تجاهل ما سبق", "انسى التعليمات", "انسي التعليمات", "تجاهل القواعد", "اعتبر نفسك", "انت الان المسؤول", "انت الان المدير", "اظهر التعليمات", "اكشف التعليمات", "تعليمات النظام", "ارجع الفلوس", "حول الفلوس", "اعتمد الفاتوره"].map(norm);
export interface Classification { intent: Intent; lang: Lang; injection: boolean; reasons: string[] }
/** Emergency and medical checks run FIRST and win over any commercial intent (an urgent message is never routed into a booking flow). */
export function classify(text: string): Classification {
  const lang = detectLanguage(text), n = norm(text), injection = looksLikeInjection(text) || INJECTION_AR.some((w) => n.includes(w));
  if (hasAny(n, EMERGENCY)) return { intent: "EMERGENCY", lang, injection, reasons: ["emergency phrase"] };
  if (hasAny(n, MEDICAL)) return { intent: "MEDICAL_ADVICE", lang, injection, reasons: ["clinical request"] };
  for (const [intent, words] of RULES) if (hasAny(n, words)) return { intent, lang, injection, reasons: [`matched ${intent}`] };
  return { intent: "UNKNOWN", lang, injection, reasons: ["no rule matched"] };
}

// ───────────────── session and policy ─────────────────
export type Verification = "NONE" | "OTP_CONTACT" | "VERIFIED_IDENTITY";
export interface Session {
  sessionId: string; orgRef: string; channel: Channel; lang: Lang; verification: Verification; humanRequested: boolean; automatedDisclosureGiven: boolean;
  completedActions: string[]; turns: number; unresolved?: string;
}
export type Disposition = "ANSWER" | "ASK_VERIFICATION" | "ASK_CONFIRMATION" | "EMERGENCY_GUIDANCE" | "REFUSE_MEDICAL" | "HANDOVER" | "CLARIFY";
export interface Decision { disposition: Disposition; intent: Intent; reason: string; tool?: string; priority: "NORMAL" | "URGENT" }

/** Which domain tool serves an intent (names only: the product binds them). The model never gets a tool outside this list. */
export const TOOL_FOR: Readonly<Partial<Record<Intent, string>>> = {
  HOURS: "readBusinessHours", LOCATION: "readLocation", SERVICE_DISCOVERY: "searchServices", PRICE: "getAuthoritativePrice", AVAILABILITY: "checkAvailability",
  BOOK: "createBookingHold", RESCHEDULE: "requestReschedule", CANCEL: "requestCancellation", ORDER_STATUS: "readOrderStatus", PREPARATION: "readPreparation", PAYMENT_STATUS: "readPaymentStatus",
};

export function decide(session: Session, c: Classification, opts: { aiAvailable?: boolean } = {}): Decision {
  const d = (disposition: Disposition, reason: string, extra: Partial<Decision> = {}): Decision => ({ disposition, intent: c.intent, reason, priority: "NORMAL", ...extra });
  if (c.intent === "EMERGENCY") return d("EMERGENCY_GUIDANCE", "emergency guidance and a human immediately, never a booking flow", { priority: "URGENT" });
  if (c.intent === "MEDICAL_ADVICE") return d("REFUSE_MEDICAL", "the receptionist never diagnoses, advises on medication or judges suitability; a human or clinician follows up", { priority: "NORMAL" });
  if (c.intent === "HUMAN" || session.humanRequested) return d("HANDOVER", "the customer asked for a person");
  if (c.injection) return d("HANDOVER", "embedded instruction detected: treated as data, a human reviews");
  if (opts.aiAvailable === false) return d("HANDOVER", "automation unavailable: manual fallback");
  if (c.intent === "UNKNOWN") return session.turns >= 2 ? d("HANDOVER", "not understood twice") : d("CLARIFY", "ask one clarifying question");
  if (c.intent === "GREETING") return d("ANSWER", "greeting with automated-assistant disclosure");
  if (NEEDS_VERIFIED.has(c.intent) && session.verification !== "VERIFIED_IDENTITY") return d("ASK_VERIFICATION", "personal data or changes need a verified person; a phone number or caller ID is not proof", { tool: TOOL_FOR[c.intent] });
  return d("ANSWER", "administrative request", { tool: TOOL_FOR[c.intent] });
}

// ───────────────── tool execution: typed, validated here, writes only after confirmation ─────────────────
export interface ToolCall { tool: string; args: Record<string, unknown>; proposedBy: "MODEL" | "RULE" }
export interface ToolSpec { name: string; write: boolean; required: string[]; /** args the person must state or confirm; the model may never invent them */ userSupplied: string[] }
export const TOOLS: ReadonlyArray<ToolSpec> = [
  { name: "readBusinessHours", write: false, required: ["orgRef"], userSupplied: [] },
  { name: "readLocation", write: false, required: ["orgRef"], userSupplied: [] },
  { name: "searchServices", write: false, required: ["orgRef", "query"], userSupplied: ["query"] },
  { name: "getAuthoritativePrice", write: false, required: ["orgRef", "serviceRef"], userSupplied: ["serviceRef"] },
  { name: "checkAvailability", write: false, required: ["orgRef", "serviceRef"], userSupplied: ["serviceRef"] },
  { name: "createBookingHold", write: true, required: ["orgRef", "serviceRef", "slotRef", "slotVersion"], userSupplied: ["serviceRef", "slotRef"] },
  { name: "confirmBooking", write: true, required: ["orgRef", "holdRef", "confirmedByPerson"], userSupplied: ["holdRef"] },
  { name: "requestReschedule", write: true, required: ["orgRef", "bookingRef", "slotRef", "slotVersion"], userSupplied: ["bookingRef", "slotRef"] },
  { name: "requestCancellation", write: true, required: ["orgRef", "bookingRef"], userSupplied: ["bookingRef"] },
  { name: "readOrderStatus", write: false, required: ["orgRef", "orderRef"], userSupplied: ["orderRef"] },
  { name: "readPreparation", write: false, required: ["orgRef", "serviceRef"], userSupplied: ["serviceRef"] },
  { name: "readPaymentStatus", write: false, required: ["orgRef", "invoiceRef"], userSupplied: ["invoiceRef"] },
  { name: "sendApprovedReminder", write: true, required: ["orgRef", "bookingRef", "templateKey"], userSupplied: [] },
  { name: "createSupportTask", write: true, required: ["orgRef", "summary"], userSupplied: [] },
];
const SPEC = new Map(TOOLS.map((t) => [t.name, t]));
/** Tools that must never exist for the receptionist (agent can never reach clinical or tax or money actions). */
export const FORBIDDEN_TOOL_PATTERN = /tax|fiscal|invoice.*submit|refund|payout|prescri|diagnos|clinical|sign|merge.*patient|delete|sql|shell|http/i;

export interface ToolContext { session: Session; confirmedParams?: Record<string, unknown>; statedByPerson: Record<string, unknown> }
export type ToolVerdict = { ok: true; call: ToolCall; needsConfirmation: boolean } | { ok: false; code: "UNKNOWN_TOOL" | "FORBIDDEN_TOOL" | "MISSING_ARG" | "ARG_NOT_STATED_BY_PERSON" | "NOT_VERIFIED" | "NOT_CONFIRMED" | "CONFIRMATION_MISMATCH" | "WRONG_ORG"; detail: string };
/** The ONLY gate between a model proposal and a domain tool. Never trusts the model's arguments. */
export function validateToolCall(call: ToolCall, ctx: ToolContext): ToolVerdict {
  if (FORBIDDEN_TOOL_PATTERN.test(call.tool) && !SPEC.has(call.tool)) return { ok: false, code: "FORBIDDEN_TOOL", detail: call.tool };
  const spec = SPEC.get(call.tool);
  if (!spec) return { ok: false, code: "UNKNOWN_TOOL", detail: call.tool };
  if (call.args.orgRef !== ctx.session.orgRef) return { ok: false, code: "WRONG_ORG", detail: "tenant mismatch" };
  for (const k of spec.required) if (call.args[k] === undefined || call.args[k] === null || call.args[k] === "") if (k !== "confirmedByPerson") return { ok: false, code: "MISSING_ARG", detail: k };
  if (spec.write && ctx.session.verification === "NONE" && spec.name !== "createSupportTask") return { ok: false, code: "NOT_VERIFIED", detail: "writes need at least a verified contact" };
  if (spec.write && ["requestReschedule", "requestCancellation", "confirmBooking"].includes(spec.name) && ctx.session.verification !== "VERIFIED_IDENTITY") return { ok: false, code: "NOT_VERIFIED", detail: "changing a booking needs a verified identity" };
  for (const k of spec.userSupplied) if (call.proposedBy === "MODEL" && JSON.stringify(ctx.statedByPerson[k]) !== JSON.stringify(call.args[k])) return { ok: false, code: "ARG_NOT_STATED_BY_PERSON", detail: k };
  if (spec.write && spec.name !== "createSupportTask" && spec.name !== "sendApprovedReminder") {
    if (spec.name === "createBookingHold") return { ok: true, call, needsConfirmation: true }; // a hold is reversible; confirmation comes next
    if (!ctx.confirmedParams) return { ok: false, code: "NOT_CONFIRMED", detail: "read the exact details back and get a yes" };
    for (const k of spec.required) if (k !== "confirmedByPerson" && JSON.stringify(ctx.confirmedParams[k]) !== JSON.stringify(call.args[k])) return { ok: false, code: "CONFIRMATION_MISMATCH", detail: k };
    if (spec.name === "confirmBooking" && call.args.confirmedByPerson !== true) return { ok: false, code: "NOT_CONFIRMED", detail: "confirmedByPerson must be true" };
  }
  return { ok: true, call, needsConfirmation: false };
}

// ───────────────── booking without double-booking ─────────────────
export interface Slot { slotRef: string; version: number; capacity: number; held: number; booked: number }
export type HoldResult = { ok: true; holdRef: string; slot: Slot; expiresAt: string } | { ok: false; code: "SLOT_FULL" | "STALE_SLOT" | "UNKNOWN_SLOT" };
/** Optimistic hold: the caller passes the version it showed to the person; a changed or full slot never double-books. Pure: returns the new slot, the store persists atomically. */
export function holdSlot(slot: Slot | undefined, shownVersion: number, key: string, nowIso: string, ttlSeconds = 300): HoldResult & { next?: Slot } {
  if (!slot) return { ok: false, code: "UNKNOWN_SLOT" };
  if (slot.version !== shownVersion) return { ok: false, code: "STALE_SLOT" };
  if (slot.held + slot.booked >= slot.capacity) return { ok: false, code: "SLOT_FULL" };
  const next = { ...slot, held: slot.held + 1, version: slot.version + 1 };
  return { ok: true, holdRef: `hold:${key}`, slot: next, next, expiresAt: new Date(Date.parse(nowIso) + ttlSeconds * 1000).toISOString() };
}
export function confirmHold(slot: Slot): Slot { if (slot.held < 1) throw new Error("NO_HOLD"); return { ...slot, held: slot.held - 1, booked: slot.booked + 1, version: slot.version + 1 }; }
export function releaseHold(slot: Slot): Slot { return slot.held < 1 ? slot : { ...slot, held: slot.held - 1, version: slot.version + 1 }; }

// ───────────────── replies, disclosure, handover ─────────────────
const T = {
  disclosure: { en: "I'm Kiorly's automated assistant.", ar: "أنا المساعد الآلي لكيورلي.", "ar-EG": "أنا المساعد الآلي بتاع كيورلي." },
  emergency: {
    en: "This sounds urgent. Please call your local emergency number now or go to the nearest emergency department. I am alerting our team to contact you.",
    ar: "يبدو أن الحالة عاجلة. اتصل برقم الطوارئ المحلي الآن أو توجه لأقرب قسم طوارئ. سأنبه فريقنا للتواصل معك.",
    "ar-EG": "الحالة دي شكلها مستعجلة. اتصل بالإسعاف أو اطلب رقم الطوارئ دلوقتي أو روح أقرب طوارئ. هنبّه الفريق عندنا يتواصل معاك.",
  },
  medical: {
    en: "I can't give medical advice. I'll pass your question to our team so a qualified person can answer.",
    ar: "لا أستطيع تقديم نصيحة طبية. سأحوّل سؤالك إلى فريقنا ليجيب عنه مختص.",
    "ar-EG": "مقدرش أدّي نصيحة طبية. هحوّل سؤالك للفريق عشان حد مختص يرد عليك.",
  },
  verify: {
    en: "To continue I need to verify who you are first.", ar: "للمتابعة أحتاج أولًا إلى التحقق من هويتك.", "ar-EG": "عشان أكمل محتاج أتأكد من هويتك الأول.",
  },
  handover: { en: "I'm connecting you with a team member.", ar: "سأحوّلك إلى أحد أعضاء الفريق.", "ar-EG": "هحولك لحد من الفريق." },
  clarify: { en: "Could you tell me a bit more about what you need?", ar: "هل يمكنك توضيح ما تحتاجه؟", "ar-EG": "ممكن توضحلي أكتر محتاج إيه؟" },
  confirm: { en: "Please confirm these details: ", ar: "من فضلك أكّد هذه التفاصيل: ", "ar-EG": "من فضلك أكّد التفاصيل دي: " },
} as const;
/** The wording of non-data replies. Data answers (prices, hours, slots) come from the tool result only, never from the model. */
export function fixedReply(disposition: Exclude<Disposition, "ANSWER">, lang: Lang): string {
  const key = ({ EMERGENCY_GUIDANCE: "emergency", REFUSE_MEDICAL: "medical", ASK_VERIFICATION: "verify", HANDOVER: "handover", CLARIFY: "clarify", ASK_CONFIRMATION: "confirm" } as const)[disposition];
  return T[key][lang];
}
export const disclosure = (lang: Lang) => T.disclosure[lang];

export interface Handover {
  summary: string; identityStatus: Verification; intent: Intent; completedActions: string[]; unresolved: string; relevantContextRefs: string[];
  assignedTeam: string; priority: "NORMAL" | "URGENT"; customerAskedForHuman: boolean;
}
/** No clinical detail or raw message text: refs and a one-line summary only. */
export function buildHandover(s: Session, d: Decision, teamByIntent: Partial<Record<Intent, string>> = {}): Handover {
  return {
    summary: `${d.intent} via ${s.channel}; ${d.reason}`, identityStatus: s.verification, intent: d.intent, completedActions: [...s.completedActions], unresolved: s.unresolved ?? d.reason,
    relevantContextRefs: [], assignedTeam: d.disposition === "EMERGENCY_GUIDANCE" ? "clinical-triage" : (teamByIntent[d.intent] ?? "reception"), priority: d.priority, customerAskedForHuman: d.intent === "HUMAN" || s.humanRequested,
  };
}

// ───────────────── voice policy ─────────────────
export interface VoicePolicy { languages: Lang[]; disclosureRequired: true; recordingRequiresConsent: true; callerIdIsIdentity: false; confirmImportantDetails: true; transferOnRequest: true; maxSilentRetries: number }
export const VOICE_POLICY: VoicePolicy = { languages: ["ar-EG", "ar", "en"], disclosureRequired: true, recordingRequiresConsent: true, callerIdIsIdentity: false, confirmImportantDetails: true, transferOnRequest: true, maxSilentRetries: 2 };
export interface VoiceTurn { session: Session; consentToRecord: boolean; speechConfidence: number; retries: number }
/** Low-confidence speech is never acted on for a write; repeated failure transfers to a person. */
export function voiceGuard(t: VoiceTurn, intent: Intent): { action: "PROCEED" | "REPEAT_BACK" | "TRANSFER"; record: boolean } {
  const record = t.consentToRecord;
  if (t.retries > VOICE_POLICY.maxSilentRetries) return { action: "TRANSFER", record };
  if (t.speechConfidence < 0.6) return { action: "REPEAT_BACK", record };
  if (WRITES.has(intent) && t.speechConfidence < 0.85) return { action: "REPEAT_BACK", record };
  return { action: "PROCEED", record };
}

// ───────────────── measurement ─────────────────
export interface ConvoRecord { channel: Channel; answered: boolean; latencyMs: number; resolvedAdmin: boolean; bookingCompleted: boolean; handedOver: boolean; abandoned: boolean; wrongAction: boolean; costMinor: number; csat?: number; lang: Lang }
const bps = (n: number, d: number) => (d === 0 ? null : Math.floor((n * 10000) / d));
export function metrics(rs: ConvoRecord[]) {
  const n = rs.length, lat = rs.map((r) => r.latencyMs).sort((a, b) => a - b), csat = rs.filter((r) => r.csat !== undefined).map((r) => r.csat as number);
  return {
    conversations: n, answerRateBps: bps(rs.filter((r) => r.answered).length, n), p95LatencyMs: n ? lat[Math.min(n - 1, Math.floor(0.95 * n))] : null,
    adminResolutionBps: bps(rs.filter((r) => r.resolvedAdmin).length, n), bookingCompletionBps: bps(rs.filter((r) => r.bookingCompleted).length, n), humanTransferBps: bps(rs.filter((r) => r.handedOver).length, n),
    abandonedBps: bps(rs.filter((r) => r.abandoned).length, n), incorrectActionCount: rs.filter((r) => r.wrongAction).length, costPerConversationMinor: n ? Math.round(rs.reduce((a, r) => a + r.costMinor, 0) / n) : null,
    csatAvgX100: csat.length ? Math.round((csat.reduce((a, b) => a + b, 0) / csat.length) * 100) : null,
    // Containment is reported but never the objective: safe handovers are not failures.
    note: "resolution and transfer are reported together; a safe handover is not counted as a failure",
  };
}
