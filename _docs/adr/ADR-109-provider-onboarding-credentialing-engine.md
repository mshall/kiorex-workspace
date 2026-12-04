# ADR-109: Shared Provider Onboarding & Credentialing Engine (E09 composition)

**Status: Accepted (engineering, 4 Dec 2026).** Founder standing order: zero-touch onboarding programme. Builds on ADR-040 (partner onboarding), ADR-023/024/025 (flags and safety), ADR-074/096 (three layers), ADR-101 (comms hub).

## Context

The platform already implements E09 as a split stack: Clinic clinician verification and tenant checklists, Kiorex partner-onboarding with two-person go-live, ops import/lead queues, per-vertical setup checklists, Passport org memberships, and shared `provider-kyc` / `credential-expiry` engines. A greenfield “second onboarding product” would violate shared-first rules and duplicate maker-checker.

## Decision

1. **One logical engine, many adapters.** Add a pure shared module `platform/engines/provider-onboarding.ts` (policy packs, application state, risk tiers, activation gates, document-intelligence fixture). Products keep their persistence and UI; they call the pure rules.
2. **Never auto-approve mandatory credentials.** KYC/OCR/AI always return recommendations with `decisionRequired: true`. Fixture/simulated verification never opens `ACTIVATED` or regulated gates.
3. **Extend ADR-040 kinds** with `RADIOLOGY` and `DENTAL` on the same step model and `PartnerConnection.kind` string (no new table).
4. **Egypt first via versioned policy pack** `EGYPT_POLICY_PACK_V1`; other countries add packs without changing the state machine.
5. **Independent activation gates:** software subscription, marketplace, payment acceptance, payout, regulated clinical — each may open only when its prerequisites hold.
6. **Phase 1+** (WhatsApp, AI consultant, Provider Passport, enterprise bulk APIs) stay planned behind flags / counsel; they must reuse MessagingHub, Passport and this engine.

## Consequences

- Engines consumers must bump `@kiorex/engines` when adopting the module.
- Ops enrolment UI should list the new kinds (follow-up).
- Real EMS/EDA/MOH integrations remain founder/vendor BLOCKED; fixtures stay for tests only.
