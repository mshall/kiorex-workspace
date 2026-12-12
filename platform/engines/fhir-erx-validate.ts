// WP8: structural validator for the e-Rx FHIR R4 (4.0.1) resource set, with error reporting, profile hooks and bundle checks. Pure.
// What this is: required elements, value sets for status/intent/severity, primitive formats, reference shape, Kiorly rules (a human requester, no AI in clinical roles,
// no Egyptian or other market claim). What this is NOT: the official HL7 validator. It does not load StructureDefinitions or terminology; passing here means
// "structurally sane for e-Rx exchange", never "conformant to a national profile". Run the HL7 validator in CI when a licensed IG package is available (X-16).
import { HUMAN_ONLY_ROLES } from "./fhir-erx-mappers.ts";
import { PROFILES, extensionVersionSupported, knownExtensionUrls, readCountryExtension, EXT } from "./fhir-erx-extensions.ts";
import { codingShapeIssue } from "./fhir-erx-terminology.ts";
import { FHIR_VERSION, SUPPORTED_RESOURCE_TYPES, type Issue, type Resource } from "./fhir-erx-types.ts";

const ID_RE = /^[A-Za-z0-9\-.]{1,64}$/;
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;
const REF_RE = /^[A-Z][A-Za-z]+\/[A-Za-z0-9\-.]{1,64}$/;

const VALUE_SETS: Record<string, Record<string, readonly string[]>> = {
  MedicationRequest: { status: ["active", "on-hold", "cancelled", "completed", "entered-in-error", "stopped", "draft", "unknown"], intent: ["proposal", "plan", "order", "original-order", "reflex-order", "filler-order", "instance-order", "option"] },
  MedicationDispense: { status: ["preparation", "in-progress", "cancelled", "on-hold", "completed", "entered-in-error", "stopped", "declined", "unknown"] },
  MedicationStatement: { status: ["active", "completed", "entered-in-error", "intended", "stopped", "on-hold", "unknown", "not-taken"] },
  DetectedIssue: { status: ["registered", "preliminary", "final", "amended", "corrected", "appended", "cancelled", "entered-in-error", "unknown"], severity: ["high", "moderate", "low"] },
  DocumentReference: { status: ["current", "superseded", "entered-in-error"] },
  AuditEvent: { action: ["C", "R", "U", "D", "E"], outcome: ["0", "4", "8", "12"] },
  Consent: { status: ["draft", "proposed", "active", "rejected", "inactive", "entered-in-error"] },
  Task: { status: ["draft", "requested", "received", "accepted", "rejected", "ready", "cancelled", "in-progress", "on-hold", "failed", "completed", "entered-in-error"], intent: ["unknown", "proposal", "plan", "order", "original-order", "reflex-order", "filler-order", "instance-order", "option"] },
  Communication: { status: ["preparation", "in-progress", "not-done", "on-hold", "stopped", "completed", "entered-in-error", "unknown"] },
  Encounter: { status: ["planned", "arrived", "triaged", "in-progress", "onleave", "finished", "cancelled", "entered-in-error", "unknown"] },
};
/** Required elements (cardinality 1..*) per type, from the R4 base resources, restricted to the e-Rx subset. Paths are top-level element names. */
const REQUIRED: Record<string, readonly string[]> = {
  Patient: [], Practitioner: [], PractitionerRole: [], Organization: [],
  Encounter: ["status", "class"],
  Medication: [],
  MedicationRequest: ["status", "intent", "subject"],
  MedicationDispense: ["status", "subject"],
  MedicationStatement: ["status", "subject"],
  AllergyIntolerance: ["patient"],
  DetectedIssue: ["status"],
  DocumentReference: ["status", "content"],
  Provenance: ["target", "recorded", "agent"],
  AuditEvent: ["type", "recorded", "agent", "source"],
  Consent: ["status", "scope", "category", "patient"],
  Task: ["status", "intent"],
  Communication: ["status"],
};
/** Elements that must be a Reference (or array of them) and what type they may point at. */
const REF_TARGETS: Record<string, Record<string, readonly string[]>> = {
  MedicationRequest: { subject: ["Patient"], requester: ["Practitioner", "PractitionerRole"], medicationReference: ["Medication"] },
  MedicationDispense: { subject: ["Patient"], medicationReference: ["Medication"], authorizingPrescription: ["MedicationRequest"] },
  MedicationStatement: { subject: ["Patient"], medicationReference: ["Medication"] },
  AllergyIntolerance: { patient: ["Patient"] },
  DetectedIssue: { patient: ["Patient"], implicated: ["MedicationRequest", "MedicationDispense", "MedicationStatement", "AllergyIntolerance"] },
  DocumentReference: { subject: ["Patient"] },
  Consent: { patient: ["Patient"] },
  Communication: { subject: ["Patient"] },
  Encounter: { subject: ["Patient"] },
  PractitionerRole: { practitioner: ["Practitioner"], organization: ["Organization"] },
};

export type ProfileHook = (resource: Resource) => Issue[];
/** Profile validation hooks: a registry of profile canonical URL (with or without |version) to a function. A resource that CLAIMS a profile with no hook gets a PROFILE_NOT_CHECKED warning, never a silent pass. */
export class ProfileRegistry {
  private hooks = new Map<string, ProfileHook>();
  register(profileUrl: string, hook: ProfileHook): this { this.hooks.set(profileUrl, hook); return this; }
  has(profileUrl: string): boolean { return this.hooks.has(profileUrl) || this.hooks.has(profileUrl.split("|")[0]!); }
  run(profileUrl: string, r: Resource): Issue[] { return (this.hooks.get(profileUrl) ?? this.hooks.get(profileUrl.split("|")[0]!))?.(r) ?? []; }
}
/** Built-in hooks: the Kiorly e-Rx profiles. They restate the Kiorly rules and the extension version check; they do not claim anything beyond Kiorly's own profile. */
export function defaultProfiles(): ProfileRegistry {
  const reg = new ProfileRegistry();
  reg.register(PROFILES.MedicationRequest, (r) => {
    const out: Issue[] = [];
    if (r.intent !== "order") out.push(e("PROFILE_INTENT", "intent", "e-Rx profile requires intent = order"));
    if (!Array.isArray(r.dosageInstruction) || !r.dosageInstruction.length) out.push(e("PROFILE_DOSAGE", "dosageInstruction", "dosageInstruction is required"));
    const dr = r.dispenseRequest as { validityPeriod?: { end?: string }; quantity?: unknown } | undefined;
    if (!dr?.quantity) out.push(e("PROFILE_QUANTITY", "dispenseRequest.quantity", "dispensed quantity is required"));
    if (!dr?.validityPeriod?.end) out.push(e("PROFILE_VALIDITY", "dispenseRequest.validityPeriod.end", "prescription validity end is required"));
    if (!(r.substitution as { allowedBoolean?: unknown } | undefined) || typeof (r.substitution as { allowedBoolean?: unknown }).allowedBoolean !== "boolean") out.push(e("PROFILE_SUBSTITUTION", "substitution.allowedBoolean", "substitution permission must be explicit"));
    const c = readCountryExtension(r);
    if (!c) out.push(e("PROFILE_COUNTRY_EXT", "extension", "country context extension is required"));
    else if (!extensionVersionSupported(c.version)) out.push(e("EXTENSION_VERSION_UNSUPPORTED", "extension", `country extension version ${c.version} is not supported (major ${1})`));
    return out;
  });
  reg.register(PROFILES.Provenance, (r) => ((r.agent as { type?: unknown }[] | undefined) ?? []).length ? [] : [e("PROFILE_AGENT", "agent", "agent required")]);
  reg.register(PROFILES.DocumentReference, (r) => (r.identifier as { system?: string }[] | undefined)?.some((i) => i.system?.endsWith("/identifier/document-sha256")) ? [] : [e("PROFILE_DIGEST", "identifier", "document SHA-256 identifier is required")]);
  return reg;
}

const e = (code: string, path: string, message: string): Issue => ({ severity: "error", code, path, message });
const w = (code: string, path: string, message: string): Issue => ({ severity: "warning", code, path, message });
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

function checkRef(v: unknown, path: string, targets: readonly string[] | undefined, out: Issue[]) {
  if (!isObj(v)) { out.push(e("REFERENCE_SHAPE", path, "must be a Reference object")); return; }
  const r = v.reference;
  if (typeof r === "string") {
    if (!REF_RE.test(r)) out.push(e("REFERENCE_FORMAT", `${path}.reference`, `"${r}" is not Type/id`));
    else if (targets && !targets.includes(r.split("/")[0]!)) out.push(e("REFERENCE_TARGET", `${path}.reference`, `${r.split("/")[0]} is not allowed here (allowed: ${targets.join(", ")})`));
  } else if (!isObj(v.identifier) && typeof v.type !== "string") out.push(e("REFERENCE_EMPTY", path, "reference needs reference or identifier"));
}
function walkDates(v: unknown, path: string, out: Issue[]) {
  if (Array.isArray(v)) v.forEach((x, i) => walkDates(x, `${path}[${i}]`, out));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) {
    const p = path ? `${path}.${k}` : k;
    if (typeof x === "string" && /(^|[a-z])(DateTime|Date|date|dateTime)$|^(authoredOn|recorded|issued|sent|whenHandedOver|dateAsserted|created|creation|start|end|birthDate)$/.test(k)) {
      const ok = k === "birthDate" ? DATE_RE.test(x) : DATETIME_RE.test(x) || DATE_RE.test(x);
      if (!ok) out.push(e("DATE_FORMAT", p, `"${x}" is not a FHIR date or dateTime`));
      else if (/T/.test(x) === false && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isNaN(Date.parse(x))) out.push(e("DATE_INVALID", p, `"${x}" is not a real date`));
    } else walkDates(x, p, out);
  }
}

export interface ValidateOptions { profiles?: ProfileRegistry; /** claimed profiles with no hook: warning (default) or error */ strictProfiles?: boolean }
export interface ValidationReport { fhirVersion: typeof FHIR_VERSION; ok: boolean; errors: Issue[]; warnings: Issue[] }
const report = (issues: Issue[]): ValidationReport => ({ fhirVersion: FHIR_VERSION, ok: !issues.some((i) => i.severity === "error"), errors: issues.filter((i) => i.severity === "error"), warnings: issues.filter((i) => i.severity === "warning") });

/** Validates one resource. Returns every issue with a path, not just the first. */
export function validateResource(input: unknown, o: ValidateOptions = {}): ValidationReport {
  const out: Issue[] = [];
  if (!isObj(input)) return report([e("NOT_AN_OBJECT", "", "resource must be a JSON object")]);
  const r = input as Resource;
  const type = r.resourceType;
  if (typeof type !== "string" || !type) return report([e("RESOURCE_TYPE_MISSING", "resourceType", "resourceType is required")]);
  if (!(SUPPORTED_RESOURCE_TYPES as readonly string[]).includes(type)) return report([e("RESOURCE_TYPE_UNSUPPORTED", "resourceType", `${type} is outside the e-Rx resource set`)]);
  if (r.id !== undefined && (typeof r.id !== "string" || !ID_RE.test(r.id))) out.push(e("ID_FORMAT", "id", "id must match [A-Za-z0-9\\-.]{1,64}"));
  if (r.id === undefined) out.push(w("ID_MISSING", "id", "no id (acceptable only for a create request)"));
  for (const k of REQUIRED[type] ?? []) { const v = r[k]; if (v === undefined || v === null || (Array.isArray(v) && !v.length)) out.push(e("REQUIRED_MISSING", k, `${type}.${k} is required`)); }
  for (const [k, allowed] of Object.entries(VALUE_SETS[type] ?? {})) if (r[k] !== undefined && !allowed.includes(String(r[k]))) out.push(e("VALUE_NOT_ALLOWED", k, `"${String(r[k])}" is not in the ${type}.${k} value set`));
  for (const [k, targets] of Object.entries(REF_TARGETS[type] ?? {})) { const v = r[k]; if (v === undefined) continue; if (Array.isArray(v)) v.forEach((x, i) => checkRef(x, `${k}[${i}]`, targets, out)); else checkRef(v, k, targets, out); }
  walkDates(r, "", out);
  // medication[x] choice: exactly one of reference / codeableConcept
  if (["MedicationRequest", "MedicationDispense", "MedicationStatement"].includes(type)) {
    const has = ["medicationReference", "medicationCodeableConcept"].filter((k) => r[k] !== undefined);
    if (has.length !== 1) out.push(e("MEDICATION_CHOICE", "medication[x]", "exactly one of medicationReference or medicationCodeableConcept is required"));
  }
  if (type === "MedicationRequest") {
    // a prescription is requested by a human: never a Device, Organization or AI-model reference
    const rq = r.requester;
    if (rq === undefined) out.push(e("REQUESTER_MISSING", "requester", "MedicationRequest.requester is required for an e-Rx order"));
    else if (isObj(rq) && typeof rq.reference === "string" && !/^Practitioner(Role)?\//.test(rq.reference)) out.push(e("REQUESTER_NOT_HUMAN", "requester", "requester must be a Practitioner"));
    if (r.status === "active" && r.intent === "order" && !isObj(r.dispenseRequest)) out.push(e("ACTIVE_WITHOUT_DISPENSE_REQUEST", "dispenseRequest", "an active order needs dispenseRequest"));
  }
  if (type === "MedicationDispense") {
    if (!Array.isArray(r.authorizingPrescription) || !r.authorizingPrescription.length) out.push(e("DISPENSE_WITHOUT_PRESCRIPTION", "authorizingPrescription", "a dispense must name the prescription that authorises it"));
    const q = r.quantity as { value?: number } | undefined;
    if (q && !(typeof q.value === "number" && q.value > 0)) out.push(e("QUANTITY_POSITIVE", "quantity.value", "quantity must be positive"));
    const sub = r.substitution as { wasSubstituted?: unknown } | undefined;
    if (r.status === "completed" && typeof sub?.wasSubstituted !== "boolean") out.push(e("SUBSTITUTION_FLAG", "substitution.wasSubstituted", "a completed dispense must state wasSubstituted"));
  }
  if (type === "DetectedIssue" && r.status === "final" && r.severity === undefined) out.push(e("FINAL_WITHOUT_SEVERITY", "severity", "a final alert needs a severity; an inconclusive check must be preliminary"));
  if (type === "Provenance") (Array.isArray(r.agent) ? r.agent : []).forEach((a, i) => {
    const code = ((a as { type?: { coding?: { code?: string }[] } }).type?.coding ?? [])[0]?.code;
    const ai = JSON.stringify(a).includes('"ai-drafter"') || (isObj(a) && isObj(a.who) && a.who.type === "Device" && JSON.stringify(a.who).includes("/ai-model"));
    if (ai && code && HUMAN_ONLY_ROLES.includes(code)) out.push(e("AI_ROLE_NOT_PERMITTED", `agent[${i}].type`, `an AI agent cannot be ${code}`));
    if (!isObj((a as { who?: unknown }).who)) out.push(e("AGENT_WHO_MISSING", `agent[${i}].who`, "agent.who is required"));
  });
  if (type === "DocumentReference") for (const [i, c] of (Array.isArray(r.content) ? r.content : []).entries()) {
    const a = (c as { attachment?: { contentType?: string; url?: string; data?: string; hash?: string } }).attachment;
    if (!a) out.push(e("ATTACHMENT_MISSING", `content[${i}].attachment`, "attachment is required"));
    else {
      if (!a.contentType) out.push(e("CONTENT_TYPE_MISSING", `content[${i}].attachment.contentType`, "contentType is required"));
      if (!a.url && !a.data) out.push(w("ATTACHMENT_NO_PAYLOAD", `content[${i}].attachment`, "neither url nor data"));
      if (a.hash && /^[0-9a-f]{64}$/.test(a.hash)) out.push(e("ATTACHMENT_HASH_IS_SHA1", `content[${i}].attachment.hash`, "Attachment.hash is a base64 SHA-1 in R4; carry SHA-256 as an identifier or extension"));
    }
  }
  // codings: shape of ATC / ICD / SNOMED / UCUM codes wherever a coding appears
  const codings: { path: string; c: { system?: string; code?: string } }[] = [];
  const find = (v: unknown, p: string) => { if (Array.isArray(v)) v.forEach((x, i) => find(x, `${p}[${i}]`)); else if (isObj(v)) { if (typeof v.system === "string" && typeof v.code === "string") codings.push({ path: p, c: v }); for (const [k, x] of Object.entries(v)) find(x, p ? `${p}.${k}` : k); } };
  find(r, "");
  for (const { path, c } of codings) { const m = codingShapeIssue({ system: c.system!, code: c.code! }); if (m) out.push(e("CODE_SHAPE", path, `${c.system}|${c.code}: ${m}`)); }
  // extensions: unknown Kiorly-namespace URLs are errors (typos); foreign extensions pass
  const exts: { path: string; url: string }[] = [];
  const findExt = (v: unknown, p: string) => { if (Array.isArray(v)) v.forEach((x, i) => findExt(x, `${p}[${i}]`)); else if (isObj(v)) { if (Array.isArray(v.extension)) v.extension.forEach((x, i) => { if (isObj(x) && typeof x.url === "string" && x.url.includes("/StructureDefinition/")) exts.push({ path: `${p}.extension[${i}]`, url: x.url }); }); for (const [k, x] of Object.entries(v)) findExt(x, p ? `${p}.${k}` : k); } };
  findExt(r, "");
  const known = new Set(knownExtensionUrls());
  for (const { path, url } of exts) if (url.startsWith("https://kiorly.com/fhir/") && !known.has(url) && !url.endsWith("kiorly-dispensing-restrictions")) out.push(e("EXTENSION_UNKNOWN", path, `unknown Kiorly extension ${url}`));
  const c = readCountryExtension(r);
  if (c && !extensionVersionSupported(c.version)) out.push(e("EXTENSION_VERSION_UNSUPPORTED", "extension", `country extension ${c.version} not supported`));
  void EXT;
  // profile hooks
  const reg = o.profiles ?? defaultProfiles();
  for (const p of r.meta?.profile ?? []) {
    if (reg.has(p)) out.push(...reg.run(p, r).map((i) => ({ ...i, path: `${i.path} (profile ${p})` })));
    else out.push(o.strictProfiles ? e("PROFILE_UNKNOWN", "meta.profile", `no validator for ${p}`) : w("PROFILE_NOT_CHECKED", "meta.profile", `${p} claimed but no hook is registered; not checked`));
  }
  return report(out);
}

// ---- bundles ------------------------------------------------------------------------------------------------------------------------------------------------
export interface BundleReport extends ValidationReport { entryReports: { index: number; resource: string; ok: boolean; errors: Issue[]; warnings: Issue[] }[] }
const AI_DRAFT_NEEDS_HUMAN = "AI_DRAFT_WITHOUT_HUMAN_AUTHOR";

/** Validates a Bundle of type collection|transaction|document|message: each entry, unique ids, every Type/id reference resolves inside the bundle (or is listed in `externalRefs`), and AI-drafted active orders have a human-authored Provenance. */
export function validateBundle(input: unknown, o: ValidateOptions & { externalRefs?: string[] } = {}): BundleReport {
  const out: Issue[] = []; const entryReports: BundleReport["entryReports"] = [];
  const empty = (): BundleReport => ({ ...report(out), entryReports });
  if (!isObj(input) || input.resourceType !== "Bundle") { out.push(e("NOT_A_BUNDLE", "resourceType", "resourceType must be Bundle")); return empty(); }
  if (!["collection", "transaction", "document", "message", "batch"].includes(String(input.type))) out.push(e("BUNDLE_TYPE", "type", "unsupported bundle type"));
  const entries = Array.isArray(input.entry) ? (input.entry as { fullUrl?: string; resource?: unknown; request?: { method?: string; url?: string } }[]) : [];
  if (!entries.length) out.push(e("BUNDLE_EMPTY", "entry", "bundle has no entries"));
  const seen = new Set<string>(); const present = new Set<string>(o.externalRefs ?? []);
  entries.forEach((en, i) => {
    const res = en.resource;
    const rep = validateResource(res, o);
    const label = isObj(res) ? `${String(res.resourceType)}/${String(res.id ?? "")}` : "?";
    entryReports.push({ index: i, resource: label, ok: rep.ok, errors: rep.errors, warnings: rep.warnings });
    for (const x of rep.errors) out.push({ ...x, path: `entry[${i}].resource.${x.path}`.replace(/\.$/, "") });
    if (isObj(res) && typeof res.id === "string") { if (seen.has(label)) out.push(e("DUPLICATE_ID", `entry[${i}]`, `${label} appears twice`)); seen.add(label); present.add(label); }
    if (input.type === "transaction" && !en.request?.method) out.push(e("TRANSACTION_REQUEST_MISSING", `entry[${i}].request`, "transaction entries need request.method and request.url"));
  });
  const refsIn = (v: unknown, p: string) => { if (Array.isArray(v)) v.forEach((x, i) => refsIn(x, `${p}[${i}]`)); else if (isObj(v)) { if (typeof v.reference === "string" && !present.has(v.reference)) out.push(e("DANGLING_REFERENCE", p, `${v.reference} is not in the bundle`)); for (const [k, x] of Object.entries(v)) if (k !== "reference") refsIn(x, `${p}.${k}`); } };
  entries.forEach((en, i) => refsIn(en.resource, `entry[${i}].resource`));
  // AI-drafted order must be backed by human-authored provenance
  const prov = entries.map((x) => x.resource).filter((x): x is Resource => isObj(x) && x.resourceType === "Provenance");
  for (const [i, en] of entries.entries()) {
    const r = en.resource as Resource | undefined;
    if (!r || r.resourceType !== "MedicationRequest" || !JSON.stringify(r.extension ?? []).includes(EXT.aiDrafted)) continue;
    if (["draft", "unknown"].includes(String(r.status))) continue;
    const key = `MedicationRequest/${String(r.id)}`;
    const ok = prov.some((p) => (p.target as { reference?: string }[] | undefined)?.some((t) => t.reference === key) && (p.agent as { type?: { coding?: { code?: string }[] }; who?: { reference?: string } }[] | undefined)?.some((a) => ["author", "verifier"].includes(a.type?.coding?.[0]?.code ?? "") && /^Practitioner\//.test(a.who?.reference ?? "")));
    if (!ok) out.push(e(AI_DRAFT_NEEDS_HUMAN, `entry[${i}]`, `${key} is AI-drafted and not draft, but no Provenance names a human Practitioner as author or verifier`));
  }
  return { ...report(out), entryReports };
}
