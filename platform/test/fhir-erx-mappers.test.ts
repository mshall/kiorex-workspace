// WP8 FH-01: mappers (FIXTURE_TESTED, synthetic data).
import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../engines/fhir-erx-mappers.ts";
import * as T from "../engines/fhir-erx-terminology.ts";
import * as X from "../engines/fhir-erx-extensions.ts";
import { FHIR_VERSION, SUPPORTED_RESOURCE_TYPES, RX_STATUSES, type RxV2 } from "../engines/fhir-erx-types.ts";
import { validateResource } from "../engines/fhir-erx-validate.ts";
import { RX, TABLES } from "./fhir-erx-fixtures.ts";

const okRes = <T>(r: { ok: true; resource: T } | { ok: false; issues: unknown[] }): T => { assert.equal(r.ok, true, JSON.stringify(r)); return (r as { resource: T }).resource; };
const clone = (): RxV2 => structuredClone(RX);

test("FHIR R4 4.0.1 is the single declared version", () => { assert.equal(FHIR_VERSION, "4.0.1"); assert.equal(SUPPORTED_RESOURCE_TYPES.length, 17); });
test("every mapped resource passes the structural validator", () => {
  const rx = RX; const o = { tables: TABLES };
  const rs = [okRes(M.toPatient(rx, o)), M.toPractitioner(rx, o), M.toPractitionerRole(rx, o), M.toOrganization(rx, o), ...M.toAllergies(rx, o), okRes(M.toMedication(rx, rx.lines[0]!, o)), okRes(M.toMedicationRequest(rx, rx.lines[0]!, "ISSUED", o)),
    M.toEncounter({ encounterId: "enc-1", patientId: "pat-100", practitionerId: "doc-7", organizationId: "fac-3", status: "finished", start: "2026-12-12T08:30:00Z" }),
    okRes(M.toMedicationDispense({ dispenseId: "d-1", rx, lineNo: 1, status: "completed", pharmacyId: "ph-1", pharmacistId: "phm-1", quantity: 21, whenHandedOver: "2026-12-12T11:00:00Z", substitution: { made: false } })),
    okRes(M.toMedicationStatement({ id: "ms-1", rx, lineNo: 1, status: "active", dateAsserted: "2026-12-12T11:00:00Z" })),
    okRes(M.toDetectedIssue({ id: "di-1", patientId: "pat-100", identifiedAt: "2026-12-12T08:50:00Z", implicatedRequestIds: ["rx-0001-l1"], result: "ALERT", severity: "HIGH", category: "allergy" })),
    okRes(M.toDocumentReference({ id: "doc-1", rx, documentSha256: "a".repeat(64), contentType: "application/pdf", createdAt: "2026-12-12T09:00:00Z", signed: true })),
    okRes(M.toProvenance({ id: "pv-1", targets: [{ reference: "MedicationRequest/rx-0001-l1" }], recorded: "2026-12-12T09:00:00Z", agents: [{ kind: "HUMAN", id: "doc-7", role: "author" }] })),
    okRes(M.toAuditEvent({ id: "au-1", code: "rx.issued", action: "C", recorded: "2026-12-12T09:00:00Z", outcome: "success", agents: [{ kind: "HUMAN", id: "doc-7", requestor: true }], sourceSite: "kiorly-clinic" })),
    okRes(M.toConsent({ id: "c-1", patientId: "pat-100", status: "active", dateTime: "2026-12-12T08:00:00Z", purpose: "dispensing", permit: true })),
    M.toTask({ id: "t-1", status: "requested", intent: "order", code: "fulfil", focus: { reference: "MedicationRequest/rx-0001-l1" }, authoredOn: "2026-12-12T09:00:00Z" }),
    M.toCommunication({ id: "cm-1", status: "completed", patientId: "pat-100", senderOrganizationId: "fac-3", recipientRef: { reference: "Patient/pat-100" }, text: "Your prescription is ready" })];
  assert.equal(new Set(rs.map((r) => r.resourceType)).size, 17, "all 17 resource types covered");
  for (const r of rs) { const v = validateResource(r); assert.deepEqual(v.errors, [], `${r.resourceType}`); }
});
test("deterministic: same input gives identical output", () => { assert.deepEqual(M.toMedicationRequest(RX, RX.lines[0]!, "ISSUED"), M.toMedicationRequest(structuredClone(RX), RX.lines[0]!, "ISSUED")); });
test("status mapping: only ISSUED and dispensing states are active; unknown never active; SIGNED not yet issued is draft", () => {
  const active = RX_STATUSES.filter((s) => M.medicationRequestStatus(s).status === "active");
  assert.deepEqual([...active], ["ISSUED", "DISPENSING_IN_PROGRESS", "PARTIALLY_DISPENSED"]);
  assert.equal(M.medicationRequestStatus("SIGNED").status, "draft");
  assert.equal(M.medicationRequestStatus("REVOKED").status, "cancelled");
  assert.equal(M.medicationRequestStatus("WHATEVER").status, "unknown");
  for (const s of RX_STATUSES) assert.ok(["draft", "active", "completed", "stopped", "cancelled"].includes(M.medicationRequestStatus(s).status), s);
});
test("MedicationRequest carries quantity, validity, refills, substitution (fail closed), PRN, max dose, country extension", () => {
  const r1 = okRes(M.toMedicationRequest(RX, RX.lines[0]!, "ISSUED")) as Record<string, any>;
  assert.equal(r1.dispenseRequest.quantity.value, 21); assert.equal(r1.dispenseRequest.quantity.code, "{capsule}"); assert.equal(r1.dispenseRequest.numberOfRepeatsAllowed, 0);
  assert.equal(r1.dispenseRequest.validityPeriod.end, RX.validUntil); assert.equal(r1.substitution.allowedBoolean, true);
  assert.equal(r1.dosageInstruction[0].doseAndRate[0].doseQuantity.code, "{capsule}");
});
test("doctor-approval-required and not-permitted substitution both export allowedBoolean false", () => {
  const r2 = okRes(M.toMedicationRequest(RX, RX.lines[1]!, "ISSUED")) as Record<string, any>;
  assert.equal(r2.substitution.allowedBoolean, false); assert.equal(r2.substitution.reason.text, "doctor approval required");
  assert.equal(r2.dosageInstruction[0].asNeededBoolean, true); assert.equal(r2.dosageInstruction[0].maxDosePerPeriod.numerator.value, 4); assert.equal(r2.dosageInstruction[0].maxDosePerPeriod.denominator.code, "h");
  assert.ok(X.readCountryExtension(r2)); assert.equal(X.readCountryExtension(r2)!.country, "EG"); assert.equal(X.readCountryExtension(r2)!.version, "1.0.0");
});
test("indication is withheld from the pharmacist unless disclosure allows; the prescriber sees it", () => {
  const ph1 = okRes(M.toMedicationRequest(RX, RX.lines[0]!, "ISSUED")) as Record<string, any>; assert.equal(ph1.reasonCode[0].text, "sinusitis");
  const ph2 = M.toMedicationRequest(RX, RX.lines[1]!, "ISSUED"); assert.equal((ph2 as any).resource.reasonCode, undefined); assert.ok((ph2 as any).warnings.some((w: any) => w.code === "INDICATION_WITHHELD"));
  assert.equal(((M.toMedicationRequest(RX, RX.lines[1]!, "ISSUED", { audience: "prescriber" }) as any).resource).reasonCode[0].text, "pain");
});
test("legal identifiers are withheld by default and need audience prescriber AND includeLegalIds", () => {
  assert.ok(!JSON.stringify(okRes(M.toPatient(RX))).includes("SYNTHETIC-000"));
  assert.ok(!JSON.stringify(okRes(M.toPatient(RX, { includeLegalIds: true }))).includes("SYNTHETIC-000"), "pharmacist audience never gets them");
  assert.ok(JSON.stringify(okRes(M.toPatient(RX, { includeLegalIds: true, audience: "prescriber" }))).includes("SYNTHETIC-000"));
});
test("controlled lines are refused (fail closed); unknown controlled class is refused", () => {
  const rx = clone(); rx.lines[0]!.controlledClass = "CONTROLLED"; const r = M.toMedicationRequest(rx, rx.lines[0]!, "ISSUED"); assert.equal(r.ok, false); assert.equal((r as any).issues[0].code, "CONTROLLED_NOT_PERMITTED");
  rx.lines[0]!.controlledClass = "WEIRD" as never; assert.equal((M.toMedicationRequest(rx, rx.lines[0]!, "ISSUED") as any).issues[0].code, "UNKNOWN_CONTROLLED_CLASS");
});
test("replacement: replacesRxId becomes priorPrescription by identifier", () => { const rx = clone(); rx.replacesRxId = "rx-0000"; const r = okRes(M.toMedicationRequest(rx, rx.lines[0]!, "ISSUED")) as any; assert.equal(r.priorPrescription.identifier.value, "rx-0000"); });
test("dispense: refuses unauthorised substitution and zero quantity, names the authorising prescription", () => {
  const base = { dispenseId: "d", rx: RX, status: "completed" as const, pharmacyId: "p", pharmacistId: "q", quantity: 5 };
  assert.equal((M.toMedicationDispense({ ...base, lineNo: 2, substitution: { made: true } }) as any).issues[0].code, "SUBSTITUTION_NOT_PERMITTED");
  assert.equal(M.toMedicationDispense({ ...base, lineNo: 1, quantity: 0 }).ok, false);
  assert.equal(M.toMedicationDispense({ ...base, lineNo: 9 }).ok, false);
  assert.equal((okRes(M.toMedicationDispense({ ...base, lineNo: 1, substitution: { made: true, reason: "generic" } })) as any).authorizingPrescription[0].reference, "MedicationRequest/rx-0001-l1");
});
test("DetectedIssue: UNKNOWN check is preliminary with no severity, never final/clear; override needs a reason", () => {
  const u = okRes(M.toDetectedIssue({ id: "u", patientId: "p", identifiedAt: "2026-12-12T08:00:00Z", implicatedRequestIds: [], result: "UNKNOWN", category: "interaction" })) as any;
  assert.equal(u.status, "preliminary"); assert.equal(u.severity, undefined); assert.match(u.code.text, /could not be completed/);
  assert.equal(M.toDetectedIssue({ id: "a", patientId: "p", identifiedAt: "2026-12-12T08:00:00Z", implicatedRequestIds: [], result: "ALERT", category: "x" }).ok, false);
  assert.equal(M.toDetectedIssue({ id: "a", patientId: "p", identifiedAt: "2026-12-12T08:00:00Z", implicatedRequestIds: [], result: "ALERT", severity: "HIGH", category: "x", override: { practitionerId: "d", at: "2026-12-12T08:00:00Z", reason: " " } }).ok, false);
  const o = okRes(M.toDetectedIssue({ id: "o", patientId: "p", identifiedAt: "2026-12-12T08:00:00Z", implicatedRequestIds: ["rx-0001-l1"], result: "ALERT", severity: "MODERATE", category: "interaction", override: { practitionerId: "doc-7", at: "2026-12-12T08:55:00Z", reason: "benefit outweighs risk", evidenceRef: "ovr-1" } })) as any;
  assert.equal(o.mitigation[0].author.reference, "Practitioner/doc-7");
});
test("DocumentReference keeps SHA-256 out of Attachment.hash (SHA-1 in R4); bad digest refused", () => {
  const d = okRes(M.toDocumentReference({ id: "d", rx: RX, documentSha256: "b".repeat(64), contentSha256: "c".repeat(64), contentType: "application/pdf", createdAt: "2026-12-12T09:00:00Z", signed: false })) as any;
  assert.equal(d.content[0].attachment.hash, undefined); assert.equal(d.identifier[0].value, "b".repeat(64)); assert.equal(d.docStatus, "preliminary");
  assert.equal(M.toDocumentReference({ id: "d", rx: RX, documentSha256: "xyz", contentType: "application/pdf", createdAt: "2026-12-12T09:00:00Z", signed: true }).ok, false);
});
test("Provenance: AI can only be enterer/informant; AI-drafted line needs a human author; AI as author/verifier/attester/performer refused", () => {
  for (const role of ["author", "verifier", "attester", "performer"] as const) assert.equal((M.toProvenance({ id: "p", targets: [{ reference: "MedicationRequest/x" }], recorded: "2026-12-12T09:00:00Z", agents: [{ kind: "AI", id: "m1", role }] }) as any).issues[0].code, "AI_ROLE_NOT_PERMITTED");
  const ai = { lineNo: 1, modelId: "assistant-x", modelVersion: "1", draftedAt: "2026-12-12T08:40:00Z" };
  assert.equal(M.provenanceForAiDraftedLine(RX, RX.lines[0]!, ai, { practitionerId: "", reviewedAt: "2026-12-12T08:50:00Z" }).ok, false);
  const p = okRes(M.provenanceForAiDraftedLine(RX, RX.lines[0]!, ai, { practitionerId: "doc-7", reviewedAt: "2026-12-12T08:50:00Z" })) as any;
  assert.equal(p.agent.length, 2); assert.equal(p.agent[0].type.coding[0].code, "enterer"); assert.equal(p.agent[1].type.coding[0].code, "author"); assert.equal(p.agent[1].who.reference, "Practitioner/doc-7");
});
test("AuditEvent and Consent reject incomplete input", () => {
  assert.equal(M.toAuditEvent({ id: "a", code: "x", action: "R", recorded: "2026-12-12T09:00:00Z", outcome: "success", agents: [], sourceSite: "s" }).ok, false);
  assert.equal(M.toConsent({ id: "c", patientId: "p", status: "active", dateTime: "2026-12-12T08:00:00Z", purpose: "x", permit: true, periodStart: "2026-12-12", periodEnd: "2026-12-01" }).ok, false);
});
test("ids are valid FHIR ids even for odd source ids", () => { assert.match(M.fid("a b/c:d"), /^[A-Za-z0-9\-.]{1,64}$/); assert.equal(M.fid("x".repeat(100)).length, 64); });

// ---- terminology ----
test("terminology: no licensed content shipped; shape checks only; licensed systems flagged; no market coverage claim", () => {
  assert.equal(T.codingShapeIssue({ system: T.CODE_SYSTEMS.ATC, code: "J01CA04" }), null); assert.ok(T.codingShapeIssue({ system: T.CODE_SYSTEMS.ATC, code: "bad code" }));
  assert.equal(T.codingShapeIssue({ system: T.CODE_SYSTEMS.ICD10, code: "J01.9" }), null); assert.ok(T.codingShapeIssue({ system: T.CODE_SYSTEMS.ICD10, code: "U99999" }));
  assert.equal(T.codingShapeIssue({ system: T.CODE_SYSTEMS.SNOMED, code: "1234567" }), null); assert.ok(T.codingShapeIssue({ system: T.CODE_SYSTEMS.SNOMED, code: "12" }));
  assert.deepEqual(T.licensedSystems().sort(), [T.CODE_SYSTEMS.ATC, T.CODE_SYSTEMS.ICD10, T.CODE_SYSTEMS.ICD11, T.CODE_SYSTEMS.SNOMED].sort());
  assert.equal(T.EMPTY_TABLES.drugProduct, undefined);
  assert.equal(T.codedShare([{ externalCodings: 0 }, { externalCodings: 2 }]).marketCoverageClaimed, false);
});
test("terminology tables: only shape-valid rows are emitted, bad rows reported; no table means local code only with a warning", () => {
  const m = M.toMedication(RX, RX.lines[0]!, { tables: TABLES }) as any; const codes = m.resource.code.coding.map((c: any) => c.code);
  assert.deepEqual(codes, ["drug-amox-500", "J01CA04", "1234567"]); assert.ok(m.warnings.some((w: any) => w.code === "TERMINOLOGY_ROW_DROPPED"));
  const n = M.toMedication(RX, RX.lines[0]!) as any; assert.ok(n.warnings.some((w: any) => w.code === "NO_EXTERNAL_CODING"));
});
test("UCUM mapping and quantity parsing", () => {
  assert.equal(T.ucumFor("MG"), "mg"); assert.equal(T.ucumFor("mcg"), "ug"); assert.equal(T.ucumFor("mL"), "mL"); assert.equal(T.ucumFor("tablets"), "{tablet}"); assert.equal(T.ucumFor("furlong"), undefined);
  assert.deepEqual(T.parseQuantity("2.5 ml"), { value: 2.5, unit: "ml", system: T.CODE_SYSTEMS.UCUM, code: "mL" }); assert.equal(T.parseQuantity("one tablet"), undefined);
  assert.equal(T.quantityOf(3, "furlong").code, undefined);
});
// ---- extensions and identifiers ----
test("extensions: versioned profiles, major version gate, identifier mapping", () => {
  assert.ok(X.PROFILES.MedicationRequest.endsWith("|1.0.0")); assert.ok(X.extensionVersionSupported("1.4.2")); assert.ok(!X.extensionVersionSupported("2.0.0")); assert.ok(!X.extensionVersionSupported("1"));
  assert.equal(X.mapIdentifier({ type: "Syndicate No.", value: "9" }).system, "https://kiorly.com/fhir/identifier/syndicate-no");
  assert.equal(X.mapIdentifier({ type: "licence", value: "9" }, { licence: "urn:example:licence" }).system, "urn:example:licence");
  const r = M.toPractitioner(RX, { identifierSystems: { syndicate: "urn:example:syndicate" } }) as any; assert.equal(r.identifier[1].system, "urn:example:syndicate");
});
test("no new file names the retired brand", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["types", "terminology", "extensions", "mappers", "validate", "bundle"]) assert.ok(!/kiorex/i.test(readFileSync(new URL(`../engines/fhir-erx-${f}.ts`, import.meta.url), "utf8")), f);
});
