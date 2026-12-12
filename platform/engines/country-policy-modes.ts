// WP7 / MODE-01 (spec 29, 50) and FLAG-01 (spec 43): operating modes A-E with independent gates, gate checker, scoped flags in five categories, kill switches.
export type Gate = "A" | "B" | "C" | "D" | "E" | "F";
export type ModeId = "A" | "B" | "C" | "D" | "E";
export const GATE_NAMES: Record<Gate, string> = { A: "Engineering", B: "Security and privacy", C: "Clinical", D: "Regulatory", E: "External integration", F: "Operational" };
/** Spec 29 + 04_RELEASE_GATES: gates each mode needs. Mode C also needs E when signed prescriptions are in play. */
export const MODE_GATES: Record<ModeId, readonly Gate[]> = { A: ["A", "B", "C", "D"], B: ["A", "B", "C", "D", "E"], C: ["A", "B", "C", "D", "F"], D: ["A", "B", "C", "D", "F"], E: ["A", "B", "D", "E", "F"] };
export const MODE_NAMES: Record<ModeId, string> = { A: "Internal clinical prescription management", B: "Certified digital signing", C: "Closed-network digital dispensing", D: "Marketplace medication fulfilment", E: "National prescription interoperability" };
export interface GateEvidence { closed: boolean; /** Evidence reference (record id or document path). A closed gate without one is treated as open. */ evidenceRef?: string }
export type GateState = Partial<Record<Gate, GateEvidence>>;
export interface ModeCheckInput { mode: ModeId; gates: GateState; /** Mode C only: signed prescriptions are in the closed network. */ signedPrescriptions?: boolean; /** Mode E only: official national gateway agreement flag (X-10 closed with evidence). */ nationalGatewayAgreement?: boolean; modeDEnableRequestedBySigning?: boolean }
export interface ModeCheck { allowed: boolean; missing: Gate[]; reasons: string[] }
const gateClosed = (g?: GateEvidence) => !!g && g.closed && !!g.evidenceRef?.trim();
export function checkModeEnablement(i: ModeCheckInput): ModeCheck {
  const need = new Set<Gate>(MODE_GATES[i.mode]); if (i.mode === "C" && i.signedPrescriptions) need.add("E");
  const missing = [...need].filter((g) => !gateClosed(i.gates[g])).sort();
  const reasons = missing.map((g) => `Gate ${g} (${GATE_NAMES[g]}) not closed with evidence`);
  if (i.mode === "E" && !i.nationalGatewayAgreement) reasons.push("mode E needs the national gateway agreement flag");
  if (i.mode === "D" && i.modeDEnableRequestedBySigning) reasons.push("a signed prescription never activates marketplace fulfilment (mode D has its own gates)");
  return { allowed: reasons.length === 0, missing, reasons };
}
/** Each mode is enabled separately; enabling one never enables another. Default: all OFF. */
export type ModeState = Record<ModeId, boolean>;
export const modesOff = (): ModeState => ({ A: false, B: false, C: false, D: false, E: false });
export function enableMode(state: ModeState, input: ModeCheckInput): { ok: boolean; state: ModeState; check: ModeCheck } {
  const check = checkModeEnablement(input); return check.allowed ? { ok: true, state: { ...state, [input.mode]: true }, check } : { ok: false, state, check };
}

// ---- FLAG-01 ----------------------------------------------------------------------------------------------------------------------------------------
export type ConfigCategory = "technical" | "commercial" | "regulatory" | "clinical" | "security";
export const CATEGORY_EDIT_PERMISSION: Record<ConfigCategory, string> = { technical: "config.technical.edit", commercial: "config.commercial.edit", regulatory: "policy.regulatory.edit", clinical: "config.clinical.edit", security: "config.security.edit" };
export interface FlagScope { country?: string; region?: string; vertical?: string; facility?: string; tenant?: string; provider?: string; medicationCategory?: string; userRole?: string; pilotGroup?: string; environment?: string }
export interface ScopedFlagRule { key: string; category: ConfigCategory; scope: FlagScope; value: "ON" | "OFF" }
/** The erx.* flags of this programme. All default OFF; a mode flag is `erx.mode_<x>.enabled`. */
export const ERX_FLAG_KEYS = ["erx.mode_a.enabled", "erx.mode_b.enabled", "erx.mode_c.enabled", "erx.mode_d.enabled", "erx.mode_e.enabled", "erx.kill_switch.signing", "erx.kill_switch.dispensing"] as const;
export type ScopeContext = FlagScope;
/** A flag is ON only when an ON rule matches every scope it names and no matching rule is OFF (OFF wins). Missing flag or missing context => OFF. Kill-switch keys are the exception: see killSwitchState. */
export function evaluateScopedFlag(rules: readonly ScopedFlagRule[], key: string, ctx: ScopeContext): boolean {
  const hit = rules.filter((r) => r.key === key && (Object.entries(r.scope) as [keyof FlagScope, string][]).every(([k, v]) => ctx[k] !== undefined && String(ctx[k]).toLowerCase() === v.toLowerCase()));
  return hit.some((r) => r.value === "ON") && !hit.some((r) => r.value === "OFF");
}
export function canEditCategory(permissions: readonly string[], category: ConfigCategory): boolean { return permissions.includes(CATEGORY_EDIT_PERMISSION[category]); }
/** Kill switches: engaged when any matching ON rule exists. They block NEW signing / dispensing only; decidePolicy "read" is never blocked and no record is touched. */
export function killSwitchState(rules: readonly ScopedFlagRule[], ctx: ScopeContext): { signing: boolean; dispensing: boolean } {
  const on = (key: string) => rules.some((r) => r.key === key && r.value === "ON" && (Object.entries(r.scope) as [keyof FlagScope, string][]).every(([k, v]) => ctx[k] === undefined || String(ctx[k]).toLowerCase() === v.toLowerCase()));
  return { signing: on("erx.kill_switch.signing"), dispensing: on("erx.kill_switch.dispensing") };
}
