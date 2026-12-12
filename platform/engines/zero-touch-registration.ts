// V5.1 zero-touch patient registration and digital check-in (Parts 8, 40-43). Reuses the Universal Healthcare Identity Framework THROUGH A PORT: the product binds the
// kiorex-patient-identity package (candidate search, assurance, relationships); this file only decides what may happen automatically. Pure, I/O-free (ADR-100).
// Hard rules: never merge or bind on demographic similarity; an OTP proves control of a contact, not legal identity; a guardian needs current evidence; consent is
// asked, never assumed; a marketplace account is never required to receive care; every uncertain case goes to Identity Resolution, not a guess.
export type AssuranceLevel = "NONE" | "CONTACT_VERIFIED" | "DOCUMENT_VERIFIED" | "STRONG";
export type MatchBasis = "VERIFIED_NATIONAL_ID" | "VERIFIED_PASSPORT" | "HEALTH_ID_QR" | "KIORLY_PASSPORT" | "LOCAL_MRN" | "PHONE" | "DEMOGRAPHIC";
export interface Candidate { canonicalRef: string; basis: MatchBasis; assurance: AssuranceLevel; localRecordRef?: string; /** other canonical subjects sharing the contact, if any */ sharedContactCount?: number }
export interface Evidence { channel: "SELF" | "PASSPORT" | "QR" | "KIOSK" | "MOBILE" | "ASSISTED"; presentedBasis: MatchBasis[]; contactOtpVerified: boolean; guardian?: { ref: string; relationship: string; evidenceExpiresOn?: string; verified: boolean }; subjectIsMinorOrIncapable: boolean }
export interface Consent { treatment: boolean; dataSharing: boolean; messaging: boolean; revoked?: boolean }
export interface FieldSpec { name: string; requiredFor: "ALL" | "BOOKING" | "BILLING" | "CLINICAL_INTAKE" }
export interface KnownField { name: string; verifiedAt: string; sourceRef: string }

export type RegistrationRoute =
  | "BIND_EXISTING" | "CREATE_LOCAL_PROVISIONAL" | "ESCALATE_IDENTITY_RESOLUTION" | "COLLECT_MISSING" | "COLLECT_CONSENT" | "NEED_GUARDIAN_EVIDENCE" | "STAFF_ASSISTED";
export interface RegistrationPlan {
  route: RegistrationRoute; reasons: string[]; reuse: string[]; ask: string[]; bindTo?: string; mergesPerformed: 0; marketplaceAccountRequired: false; resolutionCase?: { kind: ExceptionKind; candidateRefs: string[] };
}
export type ExceptionKind = "CONFLICTING_IDENTIFIERS" | "SIMILAR_PROFILES" | "UNCERTAIN_IDENTITY" | "DUPLICATE_LOCAL_RECORDS" | "INVALID_GUARDIAN" | "EXPIRED_EVIDENCE" | "REVOKED_CONSENT" | "SHARED_FAMILY_PHONE" | "WRONG_PATIENT_SELECTED";

const STRONG_BASES: ReadonlySet<MatchBasis> = new Set(["VERIFIED_NATIONAL_ID", "VERIFIED_PASSPORT", "HEALTH_ID_QR", "KIORLY_PASSPORT"]);
const assuranceRank: Record<AssuranceLevel, number> = { NONE: 0, CONTACT_VERIFIED: 1, DOCUMENT_VERIFIED: 2, STRONG: 3 };

export function planRegistration(i: { today: string; evidence: Evidence; candidates: Candidate[]; consent: Consent; required: FieldSpec[]; known: KnownField[]; provided: string[]; localDuplicates?: string[]; context: FieldSpec["requiredFor"][] }): RegistrationPlan {
  const base = { reasons: [] as string[], reuse: [] as string[], ask: [] as string[], mergesPerformed: 0 as const, marketplaceAccountRequired: false as const };
  const escalate = (kind: ExceptionKind, reason: string, refs: string[]): RegistrationPlan => ({ ...base, route: "ESCALATE_IDENTITY_RESOLUTION", reasons: [reason], resolutionCase: { kind, candidateRefs: refs } });
  const { evidence, candidates, consent } = i;

  if (consent.revoked) return escalate("REVOKED_CONSENT", "consent was revoked: nothing is created or shared until a person reviews", candidates.map((c) => c.canonicalRef));
  if ((i.localDuplicates?.length ?? 0) > 1) return escalate("DUPLICATE_LOCAL_RECORDS", "more than one local record for the same person: a person decides, no automatic merge", i.localDuplicates!);
  if (evidence.subjectIsMinorOrIncapable) {
    if (!evidence.guardian || !evidence.guardian.verified) return { ...base, route: "NEED_GUARDIAN_EVIDENCE", reasons: ["a guardian relationship must be evidenced for a minor or a person without capacity"], ask: ["guardianEvidence"] };
    if (evidence.guardian.evidenceExpiresOn && evidence.guardian.evidenceExpiresOn < i.today) return escalate("EXPIRED_EVIDENCE", "guardian evidence has expired", [evidence.guardian.ref]);
  }
  const strong = candidates.filter((c) => STRONG_BASES.has(c.basis) && assuranceRank[c.assurance] >= assuranceRank.DOCUMENT_VERIFIED);
  const distinct = new Set(strong.map((c) => c.canonicalRef));
  if (distinct.size > 1) return escalate("CONFLICTING_IDENTIFIERS", "strong identifiers point to different people", [...distinct]);
  if (distinct.size === 0 && candidates.length > 0) {
    const onlyWeak = candidates.every((c) => c.basis === "DEMOGRAPHIC" || c.basis === "PHONE");
    if (candidates.some((c) => (c.sharedContactCount ?? 0) > 1)) return escalate("SHARED_FAMILY_PHONE", "the phone number is shared by several people: select the person with staff", candidates.map((c) => c.canonicalRef));
    if (onlyWeak) return escalate(candidates.length > 1 ? "SIMILAR_PROFILES" : "UNCERTAIN_IDENTITY", "only a demographic or phone similarity: never bound or merged automatically", candidates.map((c) => c.canonicalRef));
  }
  // Which fields are still needed: reuse verified information, ask only for the rest.
  const need = i.required.filter((f) => f.requiredFor === "ALL" || i.context.includes(f.requiredFor));
  const provided = new Set(i.provided), reuse: string[] = [], ask: string[] = [];
  for (const f of need) {
    if (provided.has(f.name)) continue;
    const k = i.known.find((x) => x.name === f.name);
    (k && distinct.size === 1 ? reuse : ask).push(f.name);
  }
  if (!consent.treatment || !consent.dataSharing && distinct.size === 1 && reuse.length > 0) {
    // reusing data from another context needs data-sharing consent; treatment consent is always needed
    if (!consent.treatment) return { ...base, route: "COLLECT_CONSENT", reasons: ["treatment consent not yet given"], reuse: [], ask: ["consent.treatment"] };
    return { ...base, route: "COLLECT_CONSENT", reasons: ["reusing verified data from another context needs data-sharing consent"], reuse: [], ask: [...ask, "consent.dataSharing"] };
  }
  if (ask.length) return { ...base, route: "COLLECT_MISSING", reasons: ["fields still missing"], reuse, ask, ...(distinct.size === 1 ? { bindTo: [...distinct][0] } : {}) };
  if (distinct.size === 1) return { ...base, route: "BIND_EXISTING", reasons: ["a single strong identifier matched; verified data reused"], reuse, ask: [], bindTo: [...distinct][0] };
  // Nothing strong: a contact OTP alone creates only a provisional LOCAL record (never a canonical identity), so care is not blocked.
  const route: RegistrationRoute = evidence.channel === "ASSISTED" || evidence.channel === "KIOSK" ? "STAFF_ASSISTED" : "CREATE_LOCAL_PROVISIONAL";
  return { ...base, route, reasons: [evidence.contactOtpVerified ? "contact verified by OTP: proves control of the contact, not identity" : "no verification yet", "provisional local record; identity resolution may link it later"], reuse, ask: [] };
}

// ───────────────── digital check-in ─────────────────
export interface Appointment { appointmentRef: string; patientRef: string; orgRef: string; branchRef: string; startsAt: string; state: "BOOKED" | "CHECKED_IN" | "CANCELLED" | "COMPLETED" | "NO_SHOW"; queue?: string }
export type CheckInResult =
  | { ok: true; appointmentRef: string; arrivedAt: string; queue: string; intakeRequired: string[]; idempotent: boolean }
  | { ok: false; code: "NO_APPOINTMENT" | "WRONG_PATIENT" | "WRONG_BRANCH" | "TOO_EARLY" | "CANCELLED" | "AMBIGUOUS" | "ALREADY_COMPLETED"; staffAssist: true; detail: string };
/** The check-in token resolves to an appointment; the caller's verified patient must own it. Ambiguity and mismatches go to a staffed desk (never guess). */
export function checkIn(i: { presentedPatientRef: string; candidates: Appointment[]; orgRef: string; branchRef: string; nowIso: string; earlyMinutes?: number; intakeFieldsMissing: string[]; queueFor: (a: Appointment) => string }): CheckInResult {
  const fail = (code: Extract<CheckInResult, { ok: false }>["code"], detail: string): CheckInResult => ({ ok: false, code, staffAssist: true, detail });
  const mine = i.candidates.filter((a) => a.orgRef === i.orgRef);
  if (mine.length === 0) return fail("NO_APPOINTMENT", "no appointment found");
  const owned = mine.filter((a) => a.patientRef === i.presentedPatientRef);
  if (owned.length === 0) return fail("WRONG_PATIENT", "the appointment belongs to a different patient");
  const open = owned.filter((a) => a.state === "BOOKED" || a.state === "CHECKED_IN");
  if (open.length === 0) return fail(owned.some((a) => a.state === "COMPLETED") ? "ALREADY_COMPLETED" : "CANCELLED", "no open appointment");
  const today = open.filter((a) => a.startsAt.slice(0, 10) === i.nowIso.slice(0, 10));
  if (today.length > 1) return fail("AMBIGUOUS", "several appointments today: staff selects");
  const a = (today[0] ?? open[0])!;
  if (a.branchRef !== i.branchRef) return fail("WRONG_BRANCH", "appointment is at another branch");
  const early = (i.earlyMinutes ?? 60) * 60_000;
  if (Date.parse(a.startsAt) - Date.parse(i.nowIso) > early) return fail("TOO_EARLY", "too early to check in");
  if (a.state === "CHECKED_IN") return { ok: true, appointmentRef: a.appointmentRef, arrivedAt: i.nowIso, queue: a.queue ?? i.queueFor(a), intakeRequired: i.intakeFieldsMissing, idempotent: true };
  return { ok: true, appointmentRef: a.appointmentRef, arrivedAt: i.nowIso, queue: i.queueFor(a), intakeRequired: i.intakeFieldsMissing, idempotent: false };
}
