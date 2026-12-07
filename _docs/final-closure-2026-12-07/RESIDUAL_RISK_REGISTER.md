# Residual risk register (seed)

| ID | Severity | Product | Finding | Evidence | Status | Release implication |
|----|----------|---------|---------|----------|--------|---------------------|
| FC-SEC-01 | P0 | Kiorex | Redeem-preview trusted client auth/consent | Confirmed on `d6947d16`; fixed on `feat/final-closure-w1-acq-security` | REMEDIATED_LOCAL | Keep flag OFF until merged + reviewed |
| FC-SEC-02 | P0 | Kiorex | Activation HMAC fell back to `FIELD_ENCRYPTION_KEY` | `patient-acquisition.service.ts` pre-fix | REMEDIATED_LOCAL | Prod requires dedicated secret ≥32 |
| FC-SEC-03 | P1 | Kiorex | No ActivationRedemption ledger / CAS on redeem | Code search — no model | OPEN | Blocks full C01 concurrency claims |
| FC-SEC-04 | P0 | Clinic | Invite state transitions lacked CAS; audit swallow | `acquisition-invite.service` update without `updateMany`+state predicate; `.catch(()=>undefined)` on audit | REMEDIATED_LOCAL | Transactional CAS + durable audit; flag still OFF |
| FC-INT-01 | P1 | Multi | Other-vertical acquisition adapters missing | Handoff + Clinic-only service | OPEN | Clinic-only pilot for acquisition |
| FC-CI-01 | P1 | Platform | Required `api` CI job hangs | PR #10 blocked | OPEN | Blocks merges to main |
| FC-EXT-01 | P0-ext | Pay | Gate D / PSP sandboxes | Payments docs | EXTERNAL_BLOCKED | No live Pay |
| FC-EXT-02 | P0-ext | Comms | Meta WhatsApp / templates | Risk mitigation docs | EXTERNAL_BLOCKED | Fixture messaging only |
| FC-EXT-03 | P0-ext | Legal | Data residency / PDPC | DATA_RESIDENCY_DECISION | EXTERNAL_BLOCKED | Egypt prod PHI gate |
