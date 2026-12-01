// E43 Knowledge and RAG: access-controlled retrieval. Every chunk carries tenant and audience; a query only ever sees chunks the caller may read.
// Lexical (term-frequency x inverse-document-frequency) ranking so the contract is testable without a model; an embedding ranker plugs in behind `Ranker`.
export interface Chunk { id: string; tenantId: string; sourceId: string; audience: string[]; text: string; classification: "PUBLIC" | "INTERNAL" | "CLINICAL" }
export interface Caller { tenantId: string; roles: string[]; canReadClinical: boolean }
export interface Hit { chunk: Chunk; score: number; citation: string }
const tok = (s: string): string[] => s.toLowerCase().normalize("NFKD").split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1);
export interface Ranker { rank(query: string[], docs: Chunk[]): Array<{ chunk: Chunk; score: number }> }
export const lexicalRanker: Ranker = {
  rank(q, docs) {
    const df = new Map<string, number>(); const toks = docs.map((d) => tok(d.text));
    toks.forEach((t) => new Set(t).forEach((w) => df.set(w, (df.get(w) ?? 0) + 1)));
    return docs.map((chunk, i) => { let s = 0; for (const w of q) { const tf = toks[i].filter((x) => x === w).length; if (tf) s += tf * Math.log(1 + docs.length / (df.get(w) ?? 1)); } return { chunk, score: s }; });
  },
};
export const mayRead = (c: Caller, k: Chunk): boolean =>
  k.tenantId === c.tenantId && (k.audience.includes("*") || k.audience.some((a) => c.roles.includes(a))) && (k.classification !== "CLINICAL" || c.canReadClinical);
export class KnowledgeIndex {
  private chunks: Chunk[] = [];
  add(c: Chunk): void { this.chunks = this.chunks.filter((x) => x.id !== c.id); this.chunks.push(c); }
  removeSource(sourceId: string): number { const n = this.chunks.length; this.chunks = this.chunks.filter((x) => x.sourceId !== sourceId); return n - this.chunks.length; }
  /** Filter by access BEFORE ranking, so a forbidden chunk can neither appear nor influence scores. */
  search(caller: Caller, query: string, limit = 5, ranker: Ranker = lexicalRanker): Hit[] {
    const visible = this.chunks.filter((k) => mayRead(caller, k));
    return ranker.rank(tok(query), visible).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((r) => ({ ...r, citation: `${r.chunk.sourceId}#${r.chunk.id}` }));
  }
}
