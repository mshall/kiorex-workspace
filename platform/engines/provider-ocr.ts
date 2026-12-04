// E09 document intelligence port (ADR-109, OB-07, N-1): extract, classify and assess quality of an onboarding document, provider-agnostic, with confidence
// and provenance on every answer. It ADVISES only: nothing is ever verified from OCR or AI (a person verifies the task, see provider-onboarding-workflow).
// The fixture adapter never reads the document; it runs only when the caller sets an explicit FIXTURE mode and the environment is not production, and
// refuses otherwise. No vendor adapter exists until a vendor is contracted (OB-39). The file must have passed the malware scan and be in the object store
// (S26) before analysis: the input names its object key and SHA-256, never raw bytes from the partner.
import { createHash } from "node:crypto";
import { adapterMeta, type AdapterDef, type FamilyDef } from "./provider-family.ts";
import { ProviderCallError, type Idem, type ProviderPort } from "./provider-types.ts";

export type DocQuality = "OK" | "BLUR" | "GLARE" | "CROP" | "LOW_RESOLUTION" | "UNSUPPORTED";
export interface AnalyseInput extends Idem {
  objectKey: string; sha256: string; mimeType: string; byteLength: number;
  /** What the applicant said the document is (checked, never trusted). */ declaredKind: string;
  /** The malware scan verdict from the object-store upload policy; anything but CLEAN is refused. */ scanVerdict: "CLEAN" | "INFECTED" | "UNKNOWN" | "ERROR";
}
export interface ExtractedField { name: string; value: string; confidence: number }
export interface Provenance { source: "FIXTURE" | "VENDOR"; adapterId: string; model?: string; analysedAt: string; inputSha256: string; realProviderVerified: false }
export type Route = "MANUAL_REVIEW" | "ASK_PROVIDER_REPLACE" | "HUMAN_CONFIRM";
export interface DocumentAnalysis {
  classification: { kind: string; confidence: number; matchesDeclared: boolean };
  quality: { verdict: DocQuality; confidence: number };
  fields: ExtractedField[]; tamperIndicators: string[];
  /** Lowest confidence across classification, quality and fields. */ confidence: number;
  route: Route; reasons: string[]; provenance: Provenance;
  /** Always true: OCR or AI never verifies a mandatory credential. */ decisionRequired: true; verifiesNothing: true;
}
export interface DocumentIntelligencePort extends ProviderPort { analyse(i: AnalyseInput): Promise<Omit<DocumentAnalysis, "route" | "reasons" | "decisionRequired" | "verifiesNothing">> }

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "application/pdf", "image/heic"];
export const MAX_BYTES = 15_000_000;
/**
 * Routing policy (deterministic): low confidence (below the pack's threshold), tamper signs, a classification that does not match the declared kind, or
 * any unreadable quality goes to MANUAL_REVIEW or back to the provider; even a clean, confident result only lets a person CONFIRM, never verifies.
 */
export function routeAnalysis(a: Omit<DocumentAnalysis, "route" | "reasons" | "decisionRequired" | "verifiesNothing">, threshold = 0.85): DocumentAnalysis {
  const reasons: string[] = [];
  if (a.quality.verdict !== "OK") reasons.push(`QUALITY_${a.quality.verdict}`);
  if (a.confidence < threshold) reasons.push("LOW_CONFIDENCE");
  if (!a.classification.matchesDeclared) reasons.push("KIND_MISMATCH");
  if (a.tamperIndicators.length) reasons.push("TAMPER_INDICATORS");
  if (a.provenance.source === "FIXTURE") reasons.push("FIXTURE_SOURCE");
  const route: Route = a.quality.verdict !== "OK" ? "ASK_PROVIDER_REPLACE" : reasons.some((r) => r !== "FIXTURE_SOURCE") || a.provenance.source === "FIXTURE" ? "MANUAL_REVIEW" : "HUMAN_CONFIRM";
  return { ...a, route, reasons, decisionRequired: true, verifiesNothing: true };
}
export class DocumentRefused extends Error {
  readonly code: "NOT_SCANNED_CLEAN" | "UNSUPPORTED_TYPE" | "TOO_LARGE" | "FIXTURE_NOT_ALLOWED" | "BAD_HASH";
  constructor(code: DocumentRefused["code"], m: string) { super(m); this.name = "DocumentRefused"; this.code = code; }
}
/** Pre-checks every adapter runs: scanned clean, supported type and size, a real SHA-256. */
export function precheck(i: AnalyseInput): void {
  if (i.scanVerdict !== "CLEAN") throw new DocumentRefused("NOT_SCANNED_CLEAN", `malware scan ${i.scanVerdict}: the document is quarantined, not analysed`);
  if (!ACCEPTED_TYPES.includes(i.mimeType)) throw new DocumentRefused("UNSUPPORTED_TYPE", i.mimeType);
  if (!(i.byteLength > 0 && i.byteLength <= MAX_BYTES)) throw new DocumentRefused("TOO_LARGE", `${i.byteLength} bytes`);
  if (!/^[0-9a-f]{64}$/.test(i.sha256)) throw new DocumentRefused("BAD_HASH", "sha256 must be 64 hex characters");
}

/**
 * Fixture adapter: deterministic on the object key's tags (#blur, #tamper, #mismatch, #lowconf), never reads the document, never invents names or numbers
 * (fields are labelled FIXTURE). Building it needs simulated mode outside production; `analyse` refuses again if the context says otherwise.
 */
const fixture: AdapterDef<DocumentIntelligencePort> = {
  meta: adapterMeta("document_intelligence", "fixture", "Deterministic document-intelligence fixture (does not read documents)", "fixture", "Tags in the object key: #blur -> BLUR, #tamper -> tamper indicator, #mismatch -> other kind, #lowconf -> confidence 0.5; otherwise the declared kind at 0.9. Fields are placeholders marked FIXTURE"),
  build: (c) => {
    if (c.mode !== "simulated" || c.environment === "prod") throw new DocumentRefused("FIXTURE_NOT_ALLOWED", `the document fixture runs only in simulated mode outside production (mode ${c.mode}, environment ${c.environment})`);
    return {
      async analyse(i) {
        precheck(i); const k = i.objectKey;
        const conf = /#lowconf/.test(k) ? 0.5 : /#tamper/.test(k) ? 0.6 : 0.9;
        const kind = /#mismatch/.test(k) ? "OTHER_DOCUMENT" : i.declaredKind;
        const verdict: DocQuality = /#blur/.test(k) ? "BLUR" : "OK";
        return {
          classification: { kind, confidence: conf, matchesDeclared: kind === i.declaredKind }, quality: { verdict, confidence: verdict === "OK" ? 0.95 : 0.3 },
          fields: [{ name: "document_number", value: "FIXTURE-NOT-READ", confidence: conf }], tamperIndicators: /#tamper/.test(k) ? ["FIXTURE_TAMPER_TAG"] : [],
          confidence: Math.min(conf, verdict === "OK" ? 0.95 : 0.3),
          provenance: { source: "FIXTURE", adapterId: "fixture", analysedAt: new Date(c.now()).toISOString(), inputSha256: i.sha256, realProviderVerified: false },
        };
      },
      health: async () => ({ ok: true }),
    };
  },
};
/** Document-intelligence family: fixture only (no vendor contracted, OB-39). Not in FAMILIES until channel-config has the channel. */
export const documentIntelligenceFamily: FamilyDef<DocumentIntelligencePort> = { family: "document_intelligence", channel: "document_intelligence", label: "Document intelligence (advice only)", fixture, vendors: {}, readOnly: ["analyse", "health"], probe: (p) => p.health() };

/** Analyse and route in one call: pre-checks, the port's answer, then the routing policy. */
export async function analyseDocument(port: DocumentIntelligencePort, i: AnalyseInput, threshold = 0.85): Promise<DocumentAnalysis> {
  precheck(i); const a = await port.analyse(i);
  if (a.provenance.inputSha256 !== i.sha256) throw new ProviderCallError("BAD_RESPONSE");
  return routeAnalysis(a, threshold);
}
export const sha256Hex = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
