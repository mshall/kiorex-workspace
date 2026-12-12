import test from "node:test";
import assert from "node:assert/strict";
import { checkIn, planRegistration, type Appointment, type Candidate, type Evidence } from "../engines/zero-touch-registration.ts";

const ev = (o: Partial<Evidence> = {}): Evidence => ({ channel: "SELF", presentedBasis: [], contactOtpVerified: true, subjectIsMinorOrIncapable: false, ...o });
const consent = { treatment: true, dataSharing: true, messaging: true };
const required = [{ name: "fullName", requiredFor: "ALL" as const }, { name: "dob", requiredFor: "ALL" as const }, { name: "phone", requiredFor: "ALL" as const }, { name: "allergies", requiredFor: "CLINICAL_INTAKE" as const }];
const known = [{ name: "fullName", verifiedAt: "2026-01-01", sourceRef: "id" }, { name: "dob", verifiedAt: "2026-01-01", sourceRef: "id" }, { name: "phone", verifiedAt: "2026-01-01", sourceRef: "otp" }];
const strong = (ref: string): Candidate => ({ canonicalRef: ref, basis: "HEALTH_ID_QR", assurance: "STRONG" });
const base = { today: "2026-12-12", evidence: ev(), candidates: [] as Candidate[], consent, required, known, provided: [] as string[], context: ["BOOKING" as const] };

test("returning patient with a strong identifier: bound, verified data reused, nothing re-asked, no merge, no marketplace account needed", () => {
  const p = planRegistration({ ...base, candidates: [strong("c1")] });
  assert.equal(p.route, "BIND_EXISTING"); assert.equal(p.bindTo, "c1"); assert.deepEqual(p.reuse, ["fullName", "dob", "phone"]); assert.deepEqual(p.ask, []);
  assert.equal(p.mergesPerformed, 0); assert.equal(p.marketplaceAccountRequired, false);
});
test("clinical intake asks only for what is still unknown", () => {
  const p = planRegistration({ ...base, candidates: [strong("c1")], context: ["CLINICAL_INTAKE"] });
  assert.equal(p.route, "COLLECT_MISSING"); assert.deepEqual(p.ask, ["allergies"]); assert.equal(p.bindTo, "c1");
});
test("scenario 35: demographic or phone similarity never binds or merges: it goes to Identity Resolution", () => {
  const demo: Candidate = { canonicalRef: "c9", basis: "DEMOGRAPHIC", assurance: "NONE" };
  const p = planRegistration({ ...base, candidates: [demo] }); assert.equal(p.route, "ESCALATE_IDENTITY_RESOLUTION"); assert.equal(p.resolutionCase?.kind, "UNCERTAIN_IDENTITY");
  const two = planRegistration({ ...base, candidates: [demo, { ...demo, canonicalRef: "c10" }] }); assert.equal(two.resolutionCase?.kind, "SIMILAR_PROFILES");
  assert.equal(two.mergesPerformed, 0);
});
test("conflicting strong identifiers, shared family phone, duplicate local records and revoked consent are all escalated", () => {
  assert.equal(planRegistration({ ...base, candidates: [strong("c1"), { ...strong("c2"), basis: "VERIFIED_NATIONAL_ID" }] }).resolutionCase?.kind, "CONFLICTING_IDENTIFIERS");
  assert.equal(planRegistration({ ...base, candidates: [{ canonicalRef: "c1", basis: "PHONE", assurance: "CONTACT_VERIFIED", sharedContactCount: 3 }] }).resolutionCase?.kind, "SHARED_FAMILY_PHONE");
  assert.equal(planRegistration({ ...base, candidates: [strong("c1")], localDuplicates: ["l1", "l2"] }).resolutionCase?.kind, "DUPLICATE_LOCAL_RECORDS");
  assert.equal(planRegistration({ ...base, candidates: [strong("c1")], consent: { ...consent, revoked: true } }).resolutionCase?.kind, "REVOKED_CONSENT");
});
test("an OTP alone creates only a provisional LOCAL record; a staffed channel routes to the desk", () => {
  const p = planRegistration({ ...base, provided: ["fullName", "dob", "phone"] });
  assert.equal(p.route, "CREATE_LOCAL_PROVISIONAL"); assert.match(p.reasons.join(" "), /not identity/);
  assert.equal(planRegistration({ ...base, evidence: ev({ channel: "KIOSK" }), provided: ["fullName", "dob", "phone"] }).route, "STAFF_ASSISTED");
});
test("guardian evidence: required for a minor, must be verified, must not be expired", () => {
  assert.equal(planRegistration({ ...base, evidence: ev({ subjectIsMinorOrIncapable: true }) }).route, "NEED_GUARDIAN_EVIDENCE");
  assert.equal(planRegistration({ ...base, evidence: ev({ subjectIsMinorOrIncapable: true, guardian: { ref: "g", relationship: "parent", verified: false } }) }).route, "NEED_GUARDIAN_EVIDENCE");
  assert.equal(planRegistration({ ...base, evidence: ev({ subjectIsMinorOrIncapable: true, guardian: { ref: "g", relationship: "parent", verified: true, evidenceExpiresOn: "2026-01-01" } }) }).resolutionCase?.kind, "EXPIRED_EVIDENCE");
  assert.notEqual(planRegistration({ ...base, candidates: [strong("c1")], evidence: ev({ subjectIsMinorOrIncapable: true, guardian: { ref: "g", relationship: "parent", verified: true, evidenceExpiresOn: "2027-01-01" } }) }).route, "NEED_GUARDIAN_EVIDENCE");
});
test("consent: treatment consent is always asked; reusing data from another context needs data-sharing consent", () => {
  assert.equal(planRegistration({ ...base, candidates: [strong("c1")], consent: { ...consent, treatment: false } }).route, "COLLECT_CONSENT");
  const p = planRegistration({ ...base, candidates: [strong("c1")], consent: { ...consent, dataSharing: false } });
  assert.equal(p.route, "COLLECT_CONSENT"); assert.deepEqual(p.reuse, []);
});

const appt = (o: Partial<Appointment> = {}): Appointment => ({ appointmentRef: "a1", patientRef: "p1", orgRef: "o1", branchRef: "b1", startsAt: "2026-12-12T10:00:00Z", state: "BOOKED", ...o });
const ci = (candidates: Appointment[], o: Record<string, unknown> = {}) => checkIn({ presentedPatientRef: "p1", candidates, orgRef: "o1", branchRef: "b1", nowIso: "2026-12-12T09:30:00Z", intakeFieldsMissing: ["allergies"], queueFor: () => "q-general", ...o });
test("scenario 52 (check-in): right appointment checks in, is idempotent, and reports the intake still needed", () => {
  const r = ci([appt()]); assert.ok(r.ok && r.queue === "q-general" && !r.idempotent && r.intakeRequired[0] === "allergies");
  const again = ci([appt({ state: "CHECKED_IN", queue: "q-general" })]); assert.ok(again.ok && again.idempotent);
});
test("check-in never picks the wrong patient, branch, day or appointment: it sends the person to a staffed desk", () => {
  const code = (r: ReturnType<typeof ci>) => (r.ok ? "OK" : r.code);
  assert.equal(code(ci([appt({ patientRef: "p2" })])), "WRONG_PATIENT");
  assert.equal(code(ci([])), "NO_APPOINTMENT");
  assert.equal(code(ci([appt({ branchRef: "b2" })])), "WRONG_BRANCH");
  assert.equal(code(ci([appt({ state: "CANCELLED" })])), "CANCELLED");
  assert.equal(code(ci([appt({ state: "COMPLETED" })])), "ALREADY_COMPLETED");
  assert.equal(code(ci([appt(), appt({ appointmentRef: "a2", startsAt: "2026-12-12T15:00:00Z" })])), "AMBIGUOUS");
  assert.equal(code(ci([appt({ startsAt: "2026-12-12T14:00:00Z" })])), "TOO_EARLY");
  assert.equal(code(ci([appt({ orgRef: "o2" })])), "NO_APPOINTMENT");
  const r = ci([appt({ patientRef: "p2" })]); assert.ok(!r.ok && r.staffAssist === true);
});
