// S22 speech dictation provider family (port + fixture only). Flags `<vertical>.dictation` are launch-locked OFF (contracts 1.56.0): a speech provider and the
// clinical-use decision are pending. A transcript is a DRAFT the clinician edits and accepts; nothing is inserted into a record automatically, and the
// engine never interprets, codes or summarises clinical content (no clinical AI). Audio is referenced by an object-store key; it is never put in events.
import { createHash } from "node:crypto";
import { adapterMeta, type AdapterDef, type FamilyDef } from "./provider-family.ts";
import { ProviderCallError, type Idem, type ProviderPort } from "./provider-types.ts";

export type SpeechLanguage = "ar-EG" | "ar-SA" | "en-GB" | "en-US";
export const SPEECH_LANGUAGES: readonly SpeechLanguage[] = ["ar-EG", "ar-SA", "en-GB", "en-US"];
export interface TranscribeInput extends Idem { audioRef: string; sha256: string; durationSeconds: number; language: SpeechLanguage; mimeType: "audio/webm" | "audio/ogg" | "audio/wav" | "audio/mp4" }
export interface Transcript { text: string; language: SpeechLanguage; confidenceBps?: number; segments?: Array<{ startMs: number; endMs: number; text: string }> }
export interface SpeechPort extends ProviderPort { transcribe(i: TranscribeInput): Promise<Transcript> }
export const MAX_DICTATION_SECONDS = 600;

/** Input check every adapter runs first: language, duration cap (10 minutes per clip), a real SHA-256. */
export function checkInput(i: TranscribeInput): void {
  if (!SPEECH_LANGUAGES.includes(i.language)) throw new ProviderCallError("INVALID_REQUEST");
  if (!Number.isFinite(i.durationSeconds) || i.durationSeconds <= 0 || i.durationSeconds > MAX_DICTATION_SECONDS) throw new ProviderCallError("INVALID_REQUEST");
  if (!/^[0-9a-f]{64}$/.test(i.sha256)) throw new ProviderCallError("INVALID_REQUEST");
}

export type DraftState = "DRAFT" | "ACCEPTED" | "DISCARDED";
export interface DictationDraft { draftId: string; orgRef: string; authorRef: string; targetRef: string; transcript: Transcript; state: DraftState; acceptedText?: string; acceptedAt?: string }
/** The clinician accepts (optionally edited) text; only the author may accept, and empty text is refused. Acceptance is the only way text reaches a record. */
export function acceptDraft(d: DictationDraft, by: string, text: string, at: string): DictationDraft {
  if (d.state !== "DRAFT") throw new Error(`draft is ${d.state}`); if (by !== d.authorRef) throw new Error("only the author accepts a dictation");
  if (!text.trim()) throw new Error("accepted text is empty"); return { ...d, state: "ACCEPTED", acceptedText: text, acceptedAt: at };
}

const fixture: AdapterDef<SpeechPort> = {
  meta: adapterMeta("speech", "fixture", "Deterministic dictation fixture", "fixture", "Returns a fixed placeholder sentence per language with the audio hash prefix; no audio is processed"),
  build: () => ({
    async transcribe(i) {
      checkInput(i); const tag = createHash("sha256").update(i.sha256).digest("hex").slice(0, 6);
      const text = i.language.startsWith("ar") ? `نص تجريبي للإملاء (${tag})` : `Fixture dictation text (${tag})`;
      return { text, language: i.language, confidenceBps: 10_000, segments: [{ startMs: 0, endMs: Math.round(i.durationSeconds * 1000), text }] };
    },
    health: async () => ({ ok: true }),
  }),
};
/** Speech family. No vendor adapter until a provider is chosen; not in FAMILIES until channel-config has a `speech` channel. */
export const speechFamily: FamilyDef<SpeechPort> = { family: "speech", channel: "speech", label: "Speech dictation (draft text only)", fixture, vendors: {}, readOnly: ["health"], probe: (p) => p.health() };
