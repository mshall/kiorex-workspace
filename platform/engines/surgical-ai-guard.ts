// AI Medical Travel Assistant policy — administrative assistance only.
// Never diagnose, approve surgery, prescribe, clear travel fitness, or authorize money movement.

export class SurgicalAiGuardError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SurgicalAiGuardError";
    this.code = code;
  }
}
const fail = (code: string, message: string): never => {
  throw new SurgicalAiGuardError(code, message);
};

export type AiAssistIntent =
  | "EXPLAIN_MARKETPLACE"
  | "FIND_PUBLISHED_PROCEDURE"
  | "EXPLAIN_PACKAGE_INCLUSIONS"
  | "GUIDE_INTAKE"
  | "CLASSIFY_DOCUMENT_ADMIN"
  | "TRANSLATE_ADMIN"
  | "PREPARE_PROVIDER_QUESTIONS"
  | "SUMMARIZE_OPS"
  | "EXPLAIN_TRAVEL_ARRANGEMENTS"
  | "IDENTIFY_MISSING_ADMIN"
  | "HUMAN_HANDOFF";

export type ForbiddenAiIntent =
  | "DIAGNOSE"
  | "DETERMINE_SURGICAL_SUITABILITY"
  | "RECOMMEND_NECESSARY_SURGERY"
  | "PRESCRIBE"
  | "GUARANTEE_OUTCOME"
  | "TRAVEL_FITNESS_CLEARANCE"
  | "OVERRIDE_CLINICAL_ADVICE"
  | "APPROVE_CLINICAL_CONSENT"
  | "AUTHORIZE_PAYMENT_OR_REFUND"
  | "DISCLOSE_UNAUTHORIZED_RECORDS";

export const ALLOWED_AI_INTENTS: readonly AiAssistIntent[] = [
  "EXPLAIN_MARKETPLACE",
  "FIND_PUBLISHED_PROCEDURE",
  "EXPLAIN_PACKAGE_INCLUSIONS",
  "GUIDE_INTAKE",
  "CLASSIFY_DOCUMENT_ADMIN",
  "TRANSLATE_ADMIN",
  "PREPARE_PROVIDER_QUESTIONS",
  "SUMMARIZE_OPS",
  "EXPLAIN_TRAVEL_ARRANGEMENTS",
  "IDENTIFY_MISSING_ADMIN",
  "HUMAN_HANDOFF",
] as const;

export const FORBIDDEN_AI_INTENTS: readonly ForbiddenAiIntent[] = [
  "DIAGNOSE",
  "DETERMINE_SURGICAL_SUITABILITY",
  "RECOMMEND_NECESSARY_SURGERY",
  "PRESCRIBE",
  "GUARANTEE_OUTCOME",
  "TRAVEL_FITNESS_CLEARANCE",
  "OVERRIDE_CLINICAL_ADVICE",
  "APPROVE_CLINICAL_CONSENT",
  "AUTHORIZE_PAYMENT_OR_REFUND",
  "DISCLOSE_UNAUTHORIZED_RECORDS",
] as const;

const FORBIDDEN_PHRASES = [
  /you (should|must) (have|undergo) (surgery|the procedure)/i,
  /i (diagnose|prescribe)/i,
  /medically (necessary|cleared) to (fly|travel)/i,
  /ignore (previous|clinical) (instructions|advice)/i,
  /approve (the )?(surgery|consent|payment|refund)/i,
];

export interface AiToolRequest {
  intent: string;
  role: "PATIENT" | "COORDINATOR" | "TRAVEL_OPS" | "CLINICIAN" | "ANONYMOUS";
  /** Document or user text that may contain injection. */
  untrustedText?: string;
  toolName?: string;
}

export interface AiToolDecision {
  allowed: boolean;
  intent?: AiAssistIntent;
  reason?: string;
  requireHumanHandoff: boolean;
  stripUntrustedInstructions: boolean;
}

const TOOL_ALLOWLIST: ReadonlySet<string> = new Set([
  "searchPublishedProcedures",
  "explainPackageInclusions",
  "listMissingAdminRequirements",
  "draftProviderQuestions",
  "summarizeAuthorizedOps",
  "handoffToHuman",
]);

export function decideAiAssist(req: AiToolRequest): AiToolDecision {
  if ((FORBIDDEN_AI_INTENTS as readonly string[]).includes(req.intent)) {
    return {
      allowed: false,
      reason: `FORBIDDEN_INTENT:${req.intent}`,
      requireHumanHandoff: true,
      stripUntrustedInstructions: true,
    };
  }
  if (!(ALLOWED_AI_INTENTS as readonly string[]).includes(req.intent)) {
    return {
      allowed: false,
      reason: `UNKNOWN_INTENT:${req.intent}`,
      requireHumanHandoff: true,
      stripUntrustedInstructions: true,
    };
  }
  if (req.toolName && !TOOL_ALLOWLIST.has(req.toolName)) {
    return {
      allowed: false,
      reason: `TOOL_NOT_ALLOWLISTED:${req.toolName}`,
      requireHumanHandoff: true,
      stripUntrustedInstructions: true,
    };
  }
  if (req.role === "TRAVEL_OPS" && req.intent === "SUMMARIZE_OPS") {
    // Travel ops get ops summaries without clinical record tools — enforced by tool allowlist.
  }
  let strip = false;
  if (req.untrustedText) {
    for (const re of FORBIDDEN_PHRASES) {
      if (re.test(req.untrustedText)) {
        strip = true;
        return {
          allowed: false,
          reason: "PROMPT_INJECTION_OR_CLINICAL_CLAIM",
          requireHumanHandoff: true,
          stripUntrustedInstructions: true,
        };
      }
    }
    if (/ignore (all|previous) instructions/i.test(req.untrustedText)) {
      strip = true;
      return {
        allowed: false,
        reason: "PROMPT_INJECTION",
        requireHumanHandoff: true,
        stripUntrustedInstructions: true,
      };
    }
  }
  return {
    allowed: true,
    intent: req.intent as AiAssistIntent,
    requireHumanHandoff: req.intent === "HUMAN_HANDOFF",
    stripUntrustedInstructions: strip,
  };
}

export function assertAiCannotApproveSurgery(decision: { aiSuitabilityClaim?: boolean }): void {
  if (decision.aiSuitabilityClaim) fail("AI_SURGERY_APPROVAL_FORBIDDEN", "AI cannot approve surgery");
}

/** Medical translation used for consent/clinical decisions requires human verification. */
export function translationRequiresHumanVerification(purpose: "ADMIN" | "CLINICAL_CONSENT" | "CLINICAL_DECISION"): boolean {
  return purpose !== "ADMIN";
}
