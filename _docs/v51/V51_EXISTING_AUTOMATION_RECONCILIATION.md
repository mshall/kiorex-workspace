# V5.1 existing automation reconciliation (runtime scope), 12 Dec 2026

Inspected at workspace `main` 10ad33b. Rule applied: reuse, extend, never duplicate.

| Capability | Existing owner | V5.1 action |
|---|---|---|
| Action item state machine (detect to verify, maker-checker) | `fi-action-center.ts` | REUSED unchanged; exceptions link by `actionRef` |
| Playbooks, A0-A4, adapters, kill switches, outcome measurement | `autopilot.ts`, `autopilot-adapters.ts` (V5.0, PRs 50/62) | REUSED; A5 and R-tiers layered on top without changing identifiers; `withTimeout` exported and shared |
| Playbook registry (66 planned) | `_docs/v5/DOMAIN_ACTION_PLAYBOOK_REGISTRY.json` | REUSED as the source of the domain action registry (0 handlers) |
| Idempotency store, circuit breaker | `provider-idempotency.ts`, `provider-breaker.ts` | REUSED |
| Agent model gate (approved models, PHI, injection patterns) | `ai-orchestration.ts` | REUSED inside `digital-workforce.ts` |
| Feature flags with safety-control rule | `flag-gate.ts` | REUSED conceptually; workflow `flagOn` hook left to product wiring |
| Policy decision (RBAC/ABAC) | `policy.ts` | NOT duplicated; runtime asks an injected `authorize` |
| Provider tax submission code | none found in `platform/engines` (V5.0 `EGYPT_TAX_INTEGRATION_STATUS.md` records status); product-level scan belongs to the tax-boundary session | prohibition added here as shared code |
| Durable workflow runtime | MISSING (Autopilot executes one adapter per item; `provider-onboarding-workflow.ts` is product specific) | BUILT `workflow-runtime.ts` |
| Business-timezone scheduling | MISSING | BUILT `automation-schedule.ts` |
| Cost reservation for automation | `engines` has AI eval only | BUILT `automation-finops.ts` |
| Exception taxonomy and routing | MISSING | BUILT `exception-center.ts` |
| Process mining | MISSING | BUILT `process-mining.ts` |
| Self-healing plans and verification | circuit breaker and retry exist; no recovery policy | BUILT `self-healing.ts` |
| Studio, template lifecycle, centres | MISSING | engine BUILT `automation-studio.ts`; UI MISSING |
