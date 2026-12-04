// E09 sanctions screening port (ADR-109, OB-08). MOCK only: no screening vendor is contracted. A fixture "clear" is never a real clearance: its result
// says screened: "FIXTURE", which the risk engine treats as not screened (manual review), so mock screening can never help a real provider through.
import { createHash } from "node:crypto";
import { adapterMeta, type AdapterDef, type FamilyDef } from "./provider-family.ts";
import type { Idem, ProviderPort } from "./provider-types.ts";

export interface ScreeningInput extends Idem { subjectType: "PERSON" | "ORGANISATION"; nameBlindIndex: string; country: string }
export interface ScreeningResult { screened: "FIXTURE" | "VENDOR"; outcome: "NO_MATCH" | "POTENTIAL_MATCH" | "MATCH"; listsChecked: string[]; reference: string; realProviderVerified: false }
export interface SanctionsPort extends ProviderPort { screen(i: ScreeningInput): Promise<ScreeningResult> }

const fixture: AdapterDef<SanctionsPort> = {
  meta: adapterMeta("sanctions", "fixture", "Deterministic sanctions fixture", "fixture", "nameBlindIndex starting 'ff' = MATCH, 'fe' = POTENTIAL_MATCH, otherwise NO_MATCH; always screened FIXTURE (never a real clearance)"),
  build: () => ({
    async screen(i) {
      const outcome = i.nameBlindIndex.startsWith("ff") ? "MATCH" : i.nameBlindIndex.startsWith("fe") ? "POTENTIAL_MATCH" : "NO_MATCH";
      return { screened: "FIXTURE", outcome, listsChecked: ["FIXTURE_LIST"], reference: `fx_scr_${createHash("sha256").update(i.idempotencyKey).digest("hex").slice(0, 10)}`, realProviderVerified: false };
    },
    health: async () => ({ ok: true }),
  }),
};
export const sanctionsFamily: FamilyDef<SanctionsPort> = { family: "sanctions", channel: "sanctions", label: "Sanctions screening (mock only)", fixture, vendors: {}, readOnly: ["screen", "health"], probe: (p) => p.health() };
