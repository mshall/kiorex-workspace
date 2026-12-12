// Section 04 deployment modes and the investor demo: isolated, resettable, persistently labelled, with no external delivery, production write, real review or financial movement.
// Pure. A product asks `guardEffect(mode, effect)` before every side effect; an unknown or missing mode is treated as the most restrictive (nothing leaves, nothing is written).
export type DeploymentMode = "INTERNAL_TEST" | "INVESTOR_DEMO" | "PUBLIC_PRELAUNCH" | "LIVE";
export type SideEffect = "EXTERNAL_DELIVERY" | "PRODUCTION_WRITE" | "REVIEW_PUBLISH" | "FINANCIAL_MOVEMENT" | "SEARCH_INDEXING";
interface ModePolicy { label: boolean; externalDelivery: boolean; productionWrites: boolean; realReviews: boolean; financialMovement: boolean; indexable: boolean; syntheticOnly: boolean }
export const MODE_POLICY: Record<DeploymentMode, ModePolicy> = {
  INTERNAL_TEST: { label: true, externalDelivery: false, productionWrites: false, realReviews: false, financialMovement: false, indexable: false, syntheticOnly: true },
  INVESTOR_DEMO: { label: true, externalDelivery: false, productionWrites: false, realReviews: false, financialMovement: false, indexable: false, syntheticOnly: true },
  // Prelaunch: consented notification sign-up is a production write of the sign-up only; no fake supply, no money.
  PUBLIC_PRELAUNCH: { label: false, externalDelivery: true, productionWrites: true, realReviews: false, financialMovement: false, indexable: true, syntheticOnly: false },
  LIVE: { label: false, externalDelivery: true, productionWrites: true, realReviews: true, financialMovement: true, indexable: true, syntheticOnly: false },
};
const DENY_ALL: ModePolicy = { label: true, externalDelivery: false, productionWrites: false, realReviews: false, financialMovement: false, indexable: false, syntheticOnly: true };
export const parseMode = (v: string | undefined): DeploymentMode | null => { const s = (v ?? "").trim().toUpperCase().replace(/[- ]/g, "_"); return s in MODE_POLICY ? (s as DeploymentMode) : null; };
export const modePolicy = (mode: string | undefined): ModePolicy => { const m = parseMode(mode); return m ? MODE_POLICY[m] : DENY_ALL; };

const KEY: Record<SideEffect, keyof ModePolicy> = { EXTERNAL_DELIVERY: "externalDelivery", PRODUCTION_WRITE: "productionWrites", REVIEW_PUBLISH: "realReviews", FINANCIAL_MOVEMENT: "financialMovement", SEARCH_INDEXING: "indexable" };
export function guardEffect(mode: string | undefined, effect: SideEffect): { allowed: boolean; reason: string; /** When refused, the product records the attempt in the demo capture instead of acting. */ capture: boolean } {
  const m = parseMode(mode); const allowed = modePolicy(mode)[KEY[effect]];
  if (allowed) return { allowed: true, reason: `${m} permits ${effect}`, capture: false };
  return { allowed: false, reason: m ? `${m} does not permit ${effect}` : "unknown mode: refused (fail closed)", capture: effect === "EXTERNAL_DELIVERY" };
}
/** The persistent label. Shown on every screen of a demo or test deployment; null only where the mode does not require one. Never dismissible. */
export function modeLabel(mode: string | undefined, lang: "ar" | "en"): { text: string; dismissible: false } | null {
  const m = parseMode(mode); if (m && !MODE_POLICY[m].label) return null;
  const t = m === "INVESTOR_DEMO" ? { ar: "نسخة تجريبية ببيانات وهمية. لا رسائل ولا مدفوعات ولا تقييمات حقيقية.", en: "Demo with synthetic data. No real messages, payments or reviews." }
    : { ar: "بيئة اختبار. لا تستخدم بيانات حقيقية.", en: "Test environment. Do not use real data." };
  return { text: t[lang], dismissible: false };
}

export interface DemoRecord { id: string; synthetic: true; [k: string]: unknown }
export interface Captured { at: number; channel: string; to: string; body: string; delivered: false }
/** Isolated, resettable fixtures. Tenant ids must start with "demo-"; writes touch only the in-memory copy; "sends" are captured, never delivered. */
export class DemoWorkspace {
  readonly tenantId: string;
  private readonly seed: string;
  private state: Record<string, DemoRecord[]>;
  private outbox: Captured[] = [];
  private _resets = 0;
  constructor(tenantId: string, fixtures: Record<string, DemoRecord[]>, mode: string | undefined = "INVESTOR_DEMO") {
    if (!tenantId.startsWith("demo-")) throw new Error("a demo tenant id must start with demo-");
    if (parseMode(mode) !== "INVESTOR_DEMO") throw new Error("a demo workspace runs only in INVESTOR_DEMO mode");
    for (const [coll, rows] of Object.entries(fixtures)) for (const r of rows) if (r.synthetic !== true) throw new Error(`record ${coll}/${r.id} is not marked synthetic`);
    this.tenantId = tenantId; this.seed = JSON.stringify(fixtures); this.state = JSON.parse(this.seed);
  }
  get resets(): number { return this._resets; }
  list(coll: string): readonly DemoRecord[] { return this.state[coll] ?? []; }
  upsert(tenantId: string, coll: string, rec: DemoRecord): void {
    if (tenantId !== this.tenantId) throw new Error("wrong tenant for this demo workspace");
    if (rec.synthetic !== true) throw new Error("only synthetic records can be written in the demo");
    const rows = (this.state[coll] ??= []); const i = rows.findIndex((r) => r.id === rec.id); if (i >= 0) rows[i] = rec; else rows.push(rec);
  }
  /** A message the product would have sent. Captured so the audience can see it; nothing is delivered. */
  send(channel: string, to: string, body: string, at: number): Captured { const c: Captured = { at, channel, to, body, delivered: false }; this.outbox.push(c); return c; }
  captured(): readonly Captured[] { return this.outbox; }
  /** Back to the fixtures exactly, and the captured messages cleared. */
  reset(): void { this.state = JSON.parse(this.seed); this.outbox = []; this._resets++; }
}
