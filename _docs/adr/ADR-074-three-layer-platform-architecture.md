# ADR-074: Three-layer platform architecture (domain engines, KVF, shared engines)

Status: Proposed (30 Nov 2026), from the founder's standardization brief. Builds on ADR-070 to ADR-073.

**Decision.** The permanent logical model: Layer 1 Vertical Domain Engines (Clinics, Pharmacy, Laboratory, Radiology; each owns its entities, invariants, workflows, events and authorization); Layer 2 KVF (contracts, packages, SDK, registry and configuration, no runtime hop and no business logic); Layer 3 Shared Platform Engines (one authoritative implementation per capability, see the ownership matrix). Dependency direction: channels to domain APIs; domain engines to shared engines through versioned ports; shared engines and KVF never import a vertical. Layers are logical: Phase 0 keeps one deployable per product (modular monolith) plus the existing Kiorex platform; no new service is created for a layer.

**Enforced today** by `kiorly-radiology/test/architecture.test.ts` (7 fitness functions, mutation-checked: KVF imports nothing but itself and node builtins; verticals import only themselves and KVF; no I/O, DB, web-framework or cloud SDK imports in pure packages; no import cycles; every vertical has a manifest and runs the conformance suite; no tax-authority code and no clinical-AI enabling; event contracts carry no PHI fields). Scope today: the two new packages only. Extending the same rules to Clinic, Lab, Pharmacy and Kiorex is backlog A-P0-3 and touches live products, so it needs FD-R09.

**Service extraction criteria** (extract a module into its own deployable only when at least one is evidenced by measurement): independent scaling need (imaging ingest, AI inference, payments), security isolation requirement, availability or failure isolation need, specialised workload or runtime, separate team ownership, independent release cadence. Candidates today: imaging data plane (Orthanc service) and AI inference; nothing else.

**Alternatives rejected.** A central runtime framework service (bottleneck, violates brief 5.6); renaming existing engines to match terminology (no value, regression risk); microservice per shared engine (cost, team size).
