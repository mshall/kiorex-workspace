// WP8: assembles the e-Rx FHIR bundle from rx.v2 (+ optional events) and validates it before it is handed out. Pure. Fail closed: any mapper error aborts the bundle.
import {
  fid, provenanceForAiDraftedLine, toAllergies, toDetectedIssue, toDocumentReference, toMedication, toMedicationDispense, toMedicationRequest, toOrganization, toPatient, toPractitioner, toPractitionerRole,
  type AiDraft, type DetectedIssueInput, type DispenseInput, type DocumentInput, type MapOptions,
} from "./fhir-erx-mappers.ts";
import { validateBundle, type BundleReport, type ValidateOptions } from "./fhir-erx-validate.ts";
import { FHIR_BASE, type Issue, type Resource, type RxStatus, type RxV2 } from "./fhir-erx-types.ts";

export interface BundleInput {
  rx: RxV2; status: RxStatus | string;
  aiDrafts?: { draft: AiDraft; reviewedBy: string; reviewedAt: string }[];
  safety?: DetectedIssueInput[];
  document?: Omit<DocumentInput, "rx">;
  dispenses?: Omit<DispenseInput, "rx">[];
}
export type BundleResult = { ok: true; bundle: Resource; report: BundleReport; warnings: Issue[] } | { ok: false; issues: Issue[] };

/** Builds a `collection` bundle. `type` can be "transaction" for POST to a FHIR server; ids are deterministic, so the entries use PUT and are idempotent. */
export function buildErxBundle(i: BundleInput, o: MapOptions & ValidateOptions & { externalRefs?: string[]; type?: "collection" | "transaction" } = {}): BundleResult {
  const issues: Issue[] = []; const warnings: Issue[] = []; const res: Resource[] = [];
  const take = <T extends { ok: boolean }>(r: T): r is T & { ok: true } => { if (!r.ok) issues.push(...(r as unknown as { issues: Issue[] }).issues); else warnings.push(...((r as unknown as { warnings?: Issue[] }).warnings ?? [])); return r.ok; };
  const pat = toPatient(i.rx, o); if (take(pat)) res.push((pat as { resource: Resource }).resource);
  res.push(toPractitioner(i.rx, o), toPractitionerRole(i.rx, o), toOrganization(i.rx, o), ...toAllergies(i.rx, o));
  for (const l of i.rx.lines) {
    const ai = i.aiDrafts?.find((a) => a.draft.lineNo === l.lineNo);
    const m = toMedication(i.rx, l, o); if (take(m)) res.push((m as { resource: Resource }).resource);
    const q = toMedicationRequest(i.rx, l, i.status, o, ai?.draft); if (take(q)) res.push((q as { resource: Resource }).resource);
    if (ai) { const p = provenanceForAiDraftedLine(i.rx, l, ai.draft, { practitionerId: ai.reviewedBy, reviewedAt: ai.reviewedAt }, o); if (take(p)) res.push((p as { resource: Resource }).resource); }
  }
  for (const s of i.safety ?? []) { const r = toDetectedIssue(s, o); if (take(r)) res.push((r as { resource: Resource }).resource); }
  if (i.document) { const r = toDocumentReference({ ...i.document, rx: i.rx }, o); if (take(r)) res.push((r as { resource: Resource }).resource); }
  for (const d of i.dispenses ?? []) { const r = toMedicationDispense({ ...d, rx: i.rx }, o); if (take(r)) res.push((r as { resource: Resource }).resource); }
  if (issues.length) return { ok: false, issues };
  const type = o.type ?? "collection";
  const bundle: Resource = {
    resourceType: "Bundle", id: `erx-${i.rx.rxId}`.replace(/[^A-Za-z0-9\-.]/g, "-").slice(0, 64), type, timestamp: i.rx.issuedAt,
    identifier: { system: `${FHIR_BASE}/identifier/rx-bundle`, value: `${i.rx.rxId}/v${i.rx.version}` },
    entry: res.map((r) => ({ fullUrl: `${FHIR_BASE}/${r.resourceType}/${r.id}`, resource: r, ...(type === "transaction" ? { request: { method: "PUT", url: `${r.resourceType}/${r.id}` } } : {}) })),
  };
  // the dispensing pharmacy and pharmacist live in the pharmacy's own system; their references are allowed to point outside this bundle
  const externalRefs = (i.dispenses ?? []).flatMap((d) => [`Practitioner/${fid(d.pharmacistId)}`, `Organization/${fid(d.pharmacyId)}`]);
  const report = validateBundle(bundle, { ...o, externalRefs: [...(o.externalRefs ?? []), ...externalRefs] });
  if (!report.ok) return { ok: false, issues: report.errors };
  return { ok: true, bundle, report, warnings };
}
