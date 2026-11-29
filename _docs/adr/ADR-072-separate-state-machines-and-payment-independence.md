# ADR-072: Separate state machines; payment never gates clinical state

Status: Proposed (30 Nov 2026).

**Decision.** Referral, booking, examination, report version and payment are five independent machines (`machines.ts`) over one generic engine with idempotency keys, optimistic versions, terminal states and an append-only history. Cross-machine rules are explicit pure guards (`canStartExamination`, `canReleaseReport`). Payment state is accepted by the start guard only to prove it is ignored. Release can wait for payment only when an organisation policy says so (default off) and never for a critical finding. Reports: a signed version is immutable; amendment and addendum create new versions; signing requires a verified, unexpired human radiologist; AI or system signers are refused; AI-assisted text needs explicit human review. Software never clears clinical screening: rules need a clinical-review id to be active, output is always `autoCleared: false`, and a human clinician records the decision.

**Consequences.** Same separation Lab proved for payment versus performed tests (L-P0-6). Persistence must back it with row versions and a unique key per transition.
