// WP8 FH-01: structural validator, profile hooks, bundle contract tests on fixture bundles (FIXTURE_TESTED, synthetic data).
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../engines/fhir-erx-mappers.ts";
import { buildErxBundle } from "../engines/fhir-erx-bundle.ts";
import { ProfileRegistry, defaultProfiles, validateBundle, validateResource } from "../engines/fhir-erx-validate.ts";
import { PROFILES } from "../engines/fhir-erx-extensions.ts";
import { RX, TABLES } from "./fhir-erx-fixtures.ts";

const codes = (r: { errors: { code: string }[] }) => r.errors.map((e) => e.code);
const mr = () => structuredClone((M.toMedicationRequest(RX, RX.lines[0]!, "ISSUED") as any).resource) as Record<string, any>;
const good = () => {
  const r = buildErxBundle({
    rx: RX, status: "ISSUED", aiDrafts: [{ draft: { lineNo: 1, modelId: "assistant-x", draftedAt: "2026-12-12T08:40:00Z" }, reviewedBy: "doc-7", reviewedAt: "2026-12-12T08:55:00Z" }],
    safety: [{ id: "di-1", patientId: "pat-100", identifiedAt: "2026-12-12T08:50:00Z", implicatedRequestIds: ["rx-0001-l1"], result: "ALERT", severity: "HIGH", category: "allergy", override: { practitionerId: "doc-7", at: "2026-12-12T08:52:00Z", reason: "tolerated before" } }],
    document: { id: "doc-1", documentSha256: "d".repeat(64), contentType: "application/pdf", createdAt: "2026-12-12T09:00:00Z", signed: true },
    dispenses: [{ dispenseId: "disp-1", lineNo: 1, status: "completed", pharmacyId: "ph-1", pharmacistId: "phm-1", quantity: 21, whenHandedOver: "2026-12-12T11:00:00Z" }],
  }, { tables: TABLES });
  assert.equal(r.ok, true, JSON.stringify((r as any).issues)); return (r as any).bundle as Record<string, any>;
};

test("good fixture bundle: valid, deterministic, ids unique, references resolve", () => {
  const b = good(); const ext = { externalRefs: ["Practitioner/phm-1", "Organization/ph-1"] }; const rep = validateBundle(b, ext); assert.deepEqual(rep.errors, []); assert.equal(rep.fhirVersion, "4.0.1"); assert.deepEqual(b, good()); assert.ok(codes(validateBundle(b)).includes("DANGLING_REFERENCE"), "without the allow-list the pharmacy refs dangle");
  assert.ok(b.entry.length >= 10); assert.equal(b.entry.every((e: any) => e.fullUrl.endsWith(`${e.resource.resourceType}/${e.resource.id}`)), true);
});
test("transaction bundle uses idempotent PUT per entry", () => {
  const r = buildErxBundle({ rx: RX, status: "ISSUED" }, { type: "transaction" }) as any; assert.equal(r.ok, true);
  assert.ok(r.bundle.entry.every((e: any) => e.request.method === "PUT" && e.request.url === `${e.resource.resourceType}/${e.resource.id}`));
});
test("builder aborts on any mapper error (controlled line) and reports it", () => {
  const rx = structuredClone(RX); rx.lines[1]!.controlledClass = "CONTROLLED"; const r = buildErxBundle({ rx, status: "ISSUED" }) as any; assert.equal(r.ok, false); assert.equal(r.issues[0].code, "CONTROLLED_NOT_PERMITTED");
});
test("invalid bundles list every problem with a path", () => {
  const b = good(); const req = b.entry.find((e: any) => e.resource.resourceType === "MedicationRequest" && e.resource.id === "rx-0001-l1").resource;
  delete req.status; req.intent = "banana"; req.subject = { reference: "Practitioner/doc-7" }; delete req.requester; req.authoredOn = "12/12/2026";
  const rep = validateBundle(b); const c = codes(rep);
  for (const k of ["REQUIRED_MISSING", "VALUE_NOT_ALLOWED", "REFERENCE_TARGET", "REQUESTER_MISSING", "DATE_FORMAT"]) assert.ok(c.includes(k), k);
  assert.ok(rep.errors.every((e) => e.path.startsWith("entry[") && e.message.length > 0)); assert.equal(rep.ok, false);
  assert.ok(rep.entryReports.some((r) => !r.ok) && rep.entryReports.filter((r) => r.ok).length > 5);
});
test("bundle: duplicate id, dangling reference, empty, wrong type, not a bundle, transaction without request", () => {
  const b = good(); b.entry.push(structuredClone(b.entry[0])); assert.ok(codes(validateBundle(b)).includes("DUPLICATE_ID"));
  const d = good(); d.entry = d.entry.filter((e: any) => e.resource.resourceType !== "Medication"); assert.ok(codes(validateBundle(d)).includes("DANGLING_REFERENCE"));
  assert.ok(codes(validateBundle({ resourceType: "Bundle", type: "collection", entry: [] })).includes("BUNDLE_EMPTY"));
  assert.ok(codes(validateBundle({ resourceType: "Bundle", type: "nope", entry: [] })).includes("BUNDLE_TYPE"));
  assert.ok(codes(validateBundle({ resourceType: "Patient" })).includes("NOT_A_BUNDLE")); assert.ok(codes(validateBundle(null)).includes("NOT_A_BUNDLE"));
  const t = good(); t.type = "transaction"; assert.ok(codes(validateBundle(t)).includes("TRANSACTION_REQUEST_MISSING"));
  assert.deepEqual(validateBundle(d, { externalRefs: ["Medication/rx-0001-l1-med", "Medication/rx-0001-l2-med", "Practitioner/phm-1", "Organization/ph-1"] }).errors.filter((e) => e.code === "DANGLING_REFERENCE"), [], "externalRefs allow-list");
});
test("AI-drafted active order without human author provenance is rejected", () => {
  const b = good(); b.entry = b.entry.filter((e: any) => e.resource.resourceType !== "Provenance"); assert.ok(codes(validateBundle(b)).includes("AI_DRAFT_WITHOUT_HUMAN_AUTHOR"));
  const c = good(); const p = c.entry.find((e: any) => e.resource.resourceType === "Provenance").resource; p.agent = [p.agent[0]]; assert.ok(codes(validateBundle(c)).includes("AI_DRAFT_WITHOUT_HUMAN_AUTHOR"));
  const d = good(); const p2 = d.entry.find((e: any) => e.resource.resourceType === "Provenance").resource; p2.agent[0].type.coding[0].code = "author"; assert.ok(codes(validateBundle(d)).includes("AI_ROLE_NOT_PERMITTED"));
});
test("requester must be a human practitioner; active order needs dispenseRequest; dispense must name its prescription", () => {
  const r = mr(); r.requester = { reference: "Organization/fac-3" }; assert.ok(codes(validateResource(r)).includes("REQUESTER_NOT_HUMAN"));
  const q = mr(); delete q.dispenseRequest; assert.ok(codes(validateResource(q)).includes("ACTIVE_WITHOUT_DISPENSE_REQUEST"));
  const d = (M.toMedicationDispense({ dispenseId: "d", rx: RX, lineNo: 1, status: "completed", pharmacyId: "p", pharmacistId: "q", quantity: 1 }) as any).resource; delete d.authorizingPrescription; delete d.substitution;
  const c = codes(validateResource(d)); assert.ok(c.includes("DISPENSE_WITHOUT_PRESCRIPTION") && c.includes("SUBSTITUTION_FLAG"));
});
test("DetectedIssue final needs severity; Attachment.hash with SHA-256 hex is flagged", () => {
  assert.ok(codes(validateResource({ resourceType: "DetectedIssue", id: "x", status: "final" })).includes("FINAL_WITHOUT_SEVERITY"));
  const doc = (M.toDocumentReference({ id: "d", rx: RX, documentSha256: "e".repeat(64), contentType: "application/pdf", createdAt: "2026-12-12T09:00:00Z", signed: true }) as any).resource; doc.content[0].attachment.hash = "e".repeat(64);
  assert.ok(codes(validateResource(doc)).includes("ATTACHMENT_HASH_IS_SHA1"));
});
test("primitive checks: id format, date format, unsupported type, non-object, missing type, bad code shape", () => {
  assert.ok(codes(validateResource({ resourceType: "Patient", id: "has space" })).includes("ID_FORMAT"));
  assert.ok(codes(validateResource({ resourceType: "Patient", id: "p", birthDate: "1990-13-45x" })).includes("DATE_FORMAT"));
  assert.ok(codes(validateResource({ resourceType: "Observation", id: "o" })).includes("RESOURCE_TYPE_UNSUPPORTED"));
  assert.ok(codes(validateResource("x")).includes("NOT_AN_OBJECT")); assert.ok(codes(validateResource({})).includes("RESOURCE_TYPE_MISSING"));
  const m = (M.toMedication(RX, RX.lines[0]!) as any).resource; m.code.coding.push({ system: "http://www.whocc.no/atc", code: "not atc" }); assert.ok(codes(validateResource(m)).includes("CODE_SHAPE"));
  assert.ok(validateResource({ resourceType: "Patient" }).warnings.some((w) => w.code === "ID_MISSING"));
});
test("extensions: unknown Kiorly extension URL and unsupported country extension version are errors", () => {
  const r = mr(); r.extension.push({ url: "https://kiorly.com/fhir/StructureDefinition/kiorly-typo", valueBoolean: true }); assert.ok(codes(validateResource(r)).includes("EXTENSION_UNKNOWN"));
  const v = mr(); v.extension[0].extension[0].valueString = "2.0.0"; const c = codes(validateResource(v)); assert.ok(c.includes("EXTENSION_VERSION_UNSUPPORTED"));
  const n = mr(); n.extension = []; assert.ok(codes(validateResource(n)).includes("PROFILE_COUNTRY_EXT"));
  const f = mr(); f.extension.push({ url: "http://example.org/StructureDefinition/foreign", valueString: "ok" }); assert.deepEqual(validateResource(f).errors, []);
});
test("profile hooks: custom hook runs, unknown claimed profile warns (or errors when strict), never silent", () => {
  const reg = defaultProfiles().register("urn:example:profile", (r) => (r.id === "bad" ? [{ severity: "error" as const, code: "HOOK", path: "id", message: "hook says no" }] : []));
  assert.ok(codes(validateResource({ resourceType: "Patient", id: "bad", meta: { profile: ["urn:example:profile|2"] } }, { profiles: reg })).includes("HOOK"));
  assert.deepEqual(validateResource({ resourceType: "Patient", id: "good", meta: { profile: ["urn:example:profile"] } }, { profiles: reg }).errors, []);
  const unk = { resourceType: "Patient", id: "p", meta: { profile: ["urn:other:p"] } };
  assert.ok(validateResource(unk).warnings.some((w) => w.code === "PROFILE_NOT_CHECKED")); assert.ok(codes(validateResource(unk, { strictProfiles: true })).includes("PROFILE_UNKNOWN"));
  assert.ok(new ProfileRegistry().register(PROFILES.Provenance, () => []).has(PROFILES.Provenance));
  const noDose = mr(); delete noDose.dosageInstruction; assert.ok(codes(validateResource(noDose)).includes("PROFILE_DOSAGE"));
});
test("meta.profile can be switched off by the mapper options", () => { assert.equal(((M.toMedicationRequest(RX, RX.lines[0]!, "ISSUED", { profiles: false }) as any).resource).meta, undefined); });
test("no fixture bundle leaks withheld data to the pharmacist audience (string search)", () => {
  const s = JSON.stringify(good()); for (const secret of ["SYNTHETIC-000", "pain"]) assert.ok(!s.includes(secret) || secret === "pain" && !s.includes('"text":"pain"'), secret);
  assert.ok(!s.includes("SYNTHETIC-000"));
});
