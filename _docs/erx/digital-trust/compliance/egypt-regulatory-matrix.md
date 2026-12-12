# Egypt regulatory requirements matrix (spec section 27)

Machine-readable matrix: [`egypt-regulatory-matrix.json`](egypt-regulatory-matrix.json). Check: `node check-matrix.ts` (also run by `platform/test/country-policy-matrix.test.ts`).

**Status: every row is UNVERIFIED.** No official source was read to build it. The law and authority names come from the programme specification only. Nothing here is legal advice, an opinion or a regulatory approval, and an engineering control is not regulatory approval. A digitally signed prescription is not assumed to be accepted for dispensing in Egypt (EG-REG-015).

Each row carries: id, jurisdiction, official source (null until counsel supplies it), publication and effective dates, applicability, technical control, operational control, owner (NEEDS_COUNSEL), evidence list, review status, legal validation status, regulatory approval status and the production-activation dependency. The checker refuses any row that moves past UNVERIFIED/PENDING/NOT_OBTAINED without an official source, a publication date and at least one evidence item, and refuses approval without legal validation.

Row kinds: `confirmed_legal_requirement`, `pending_legal_interpretation` (all rows today), `engineering_assumption`, `external_approval`.

Policy fixtures (`platform/engines/country-policy-fixtures.ts`) mirror this: every value UNVERIFIED, restrictive defaults, and `decidePolicy` refuses production use without recorded legal validation.
