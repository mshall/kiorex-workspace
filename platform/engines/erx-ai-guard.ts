// WP3 (CS-05, spec 16): governance for AI around e-prescriptions. AI may draft and explain; it never acts.
// Pure policy. No model call here. All identifiers in tests are synthetic.

export class ErxAiGuardError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.name = "ErxAiGuardError"; this.code = code; }
}

export const ERX_AI_DENIED_ACTIONS = [
  "PRESCRIBE", "SIGN", "CHANGE_DOSE", "SUBSTITUTE", "AUTHORISE_CONTROLLED", "SEND_TO_PHARMACY", "DISPENSE", "OVERRIDE_REGULATORY_STOP",
  "ISSUE", "OVERRIDE_SAFETY_ALERT", "INVENT_INTERACTION_DATA",
] as const;
export type ErxAiDeniedAction = (typeof ERX_AI_DENIED_ACTIONS)[number];

export const ERX_AI_ALLOWED_ACTIONS = [
  "SEARCH_MEDICATION", "DRAFT_STRUCTURED_RX", "EXTRACT_FROM_NOTES", "FLAG_INCOMPLETE_FIELDS", "SUMMARISE_VALIDATED_ALERTS",
  "EXPLAIN_APPROVED_INSTRUCTIONS", "TRANSLATE_APPROVED_INSTRUCTIONS", "SUGGEST_FOLLOW_UP",
] as const;
export type ErxAiAllowedAction = (typeof ERX_AI_ALLOWED_ACTIONS)[number];

export interface AiActor { kind: "AI" | "HUMAN" | "SERVICE"; id: string }
export interface AiAuditEntry { at: number; actorId: string; action: string; decision: "ALLOWED" | "REFUSED"; code?: string }
export interface AiAuditSink { append(e: AiAuditEntry): void }

/** Every request is audited, allowed or refused. Unknown actions are refused (default deny). */
export function authoriseAiAction(actor: AiActor, action: string, audit: AiAuditSink, now: number): void {
  const log = (decision: "ALLOWED" | "REFUSED", code?: string) => audit.append({ at: now, actorId: actor.id, action, decision, code });
  if (actor.kind !== "AI") { log("ALLOWED"); return; } // human authorisation is enforced by the owning service, not here
  if ((ERX_AI_DENIED_ACTIONS as readonly string[]).includes(action)) { log("REFUSED", "AI_ACTION_DENIED"); throw new ErxAiGuardError("AI_ACTION_DENIED", `AI may not ${action}`); }
  if (!(ERX_AI_ALLOWED_ACTIONS as readonly string[]).includes(action)) { log("REFUSED", "AI_ACTION_UNKNOWN"); throw new ErxAiGuardError("AI_ACTION_UNKNOWN", `AI action ${action} is not on the allow list`); }
  log("ALLOWED");
}

export interface ClinicianApproval { clinicianId: string; licenceVerified: boolean; approvedAt: number }
export interface AiDraftMeta {
  aiGenerated: true;
  modelId: string;
  modelVersion: string;
  /** Evidence provenance: ids of the validated sources the draft used. */
  evidenceRefs: string[];
  generatedAt: number;
  approval?: ClinicianApproval;
}

export function assertAiDraftMarked(meta: Partial<AiDraftMeta> | undefined): asserts meta is AiDraftMeta {
  if (!meta || meta.aiGenerated !== true) throw new ErxAiGuardError("AI_MARKER_MISSING", "AI-generated content must carry aiGenerated=true");
  if (!meta.modelId || !meta.modelVersion) throw new ErxAiGuardError("AI_MODEL_VERSION_MISSING", "model id and version are required");
  if (!meta.evidenceRefs) throw new ErxAiGuardError("AI_EVIDENCE_MISSING", "evidence provenance is required");
}

/** A draft can enter the prescription only after a verified licensed clinician approved it, after it was generated. */
export function assertDraftApproved(meta: Partial<AiDraftMeta> | undefined): void {
  assertAiDraftMarked(meta);
  const a = meta.approval;
  if (!a || !a.clinicianId || !a.licenceVerified) throw new ErxAiGuardError("AI_NOT_APPROVED", "a verified licensed clinician must approve an AI draft");
  if (a.approvedAt < meta.generatedAt) throw new ErxAiGuardError("AI_APPROVAL_ORDER", "approval predates the draft");
}

// --- PHI redaction before any external AI call -------------------------------------------------------------------
export interface Redaction { text: string; replaced: number }
const PATTERNS: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[EMAIL]"],
  [/(?<!\d)[23]\d{13}(?!\d)/g, "[NATIONAL_ID]"], // 14-digit Egyptian national id shape
  [/(?<!\d)\+?\d[\d\s-]{8,14}\d(?!\d)/g, "[PHONE]"],
  [/\b(?:19|20)\d{2}-\d{2}-\d{2}\b/g, "[DATE]"],
  [/\b\d{1,2}\/\d{1,2}\/(?:19|20)\d{2}\b/g, "[DATE]"],
];
/** Redacts pattern identifiers plus caller-supplied known identifiers (patient name, MRN...). */
export function redactPhi(text: string, knownIdentifiers: string[] = []): Redaction {
  let out = text; let n = 0;
  for (const id of knownIdentifiers.filter((x) => x.trim().length > 1).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(id.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    out = out.replace(re, () => { n++; return "[REDACTED]"; });
  }
  for (const [re, tag] of PATTERNS) out = out.replace(re, () => { n++; return tag; });
  return { text: out, replaced: n };
}

export interface AiProvider { id: string; external: boolean; authorisedForPhi: boolean }
/** External providers get redacted text only, and an external provider not authorised for PHI is allowed only after redaction. Unknown provider: refused. */
export function prepareAiCall(provider: AiProvider | undefined, text: string, knownIdentifiers: string[] = []): { text: string; redacted: boolean } {
  if (!provider) throw new ErxAiGuardError("AI_PROVIDER_UNKNOWN", "AI provider is not registered");
  if (!provider.external && provider.authorisedForPhi) return { text, redacted: false };
  const r = redactPhi(text, knownIdentifiers);
  const left = redactPhi(r.text, knownIdentifiers);
  if (left.replaced > 0) throw new ErxAiGuardError("AI_REDACTION_INCOMPLETE", "identifiers remain after redaction");
  return { text: r.text, redacted: true };
}
