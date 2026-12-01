// E20 Clinical Terminology: code systems with a licence flag, concept lookup, cross-system mapping with confidence, and a gate that refuses unlicensed systems.
export interface CodeSystem { id: string; name: string; version: string; licence: "OPEN" | "LICENSED" | "RESTRICTED"; licenceHeldBy?: string }
export interface Concept { system: string; code: string; display: Record<string, string>; active: boolean }
export interface Mapping { from: { system: string; code: string }; to: { system: string; code: string }; relation: "EQUIVALENT" | "BROADER" | "NARROWER"; confidence: number; reviewedBy?: string }
export class Terminology {
  private systems = new Map<string, CodeSystem>(); private concepts: Concept[] = []; private maps: Mapping[] = [];
  addSystem(s: CodeSystem): void { if (s.licence !== "OPEN" && !s.licenceHeldBy) throw new Error(`${s.id} is ${s.licence}: record who holds the licence first`); this.systems.set(s.id, s); }
  addConcept(c: Concept): void { if (!this.systems.has(c.system)) throw new Error("unknown code system"); this.concepts.push(c); }
  addMapping(m: Mapping): void { if (m.confidence < 0 || m.confidence > 1) throw new Error("confidence out of range"); this.maps.push(m); }
  lookup(system: string, code: string): Concept | undefined { return this.concepts.find((c) => c.system === system && c.code === code && c.active); }
  search(system: string, text: string, lang = "en"): Concept[] { const q = text.toLowerCase(); return this.concepts.filter((c) => c.system === system && c.active && (c.display[lang] ?? "").toLowerCase().includes(q)); }
  /** Only reviewed mappings with confidence >= minConfidence are returned; an unreviewed mapping is a suggestion, never a fact. */
  translate(system: string, code: string, target: string, minConfidence = 0.8): Mapping[] {
    return this.maps.filter((m) => m.from.system === system && m.from.code === code && m.to.system === target && !!m.reviewedBy && m.confidence >= minConfidence);
  }
  usable(systemId: string, tenantHasLicence: boolean): boolean { const s = this.systems.get(systemId); return !!s && (s.licence === "OPEN" || tenantHasLicence); }
}
