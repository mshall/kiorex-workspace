# Other Insurance Partners Onboarding Pack

Applies to: MedRight, MedSure, Medmark, Smart Medical Services, CarePlus, EgyMed, EgyCare, AMIS, AXA, MetLife, and similar.

## Questionnaires (founder/commercial to issue — not sent by engineering)

1. Technical: protocols, auth, sandbox, idempotency, webhooks, coding systems, rate limits
2. Commercial: contract, fees, exclusivity, data ownership, exit
3. Security: encryption, residency, DPA, audit, penetration evidence
4. Capability checklist: copy `INSURANCE_CAPABILITIES`
5. UAT + certification + production approval checklists

## Engineering template

- Registry row (`DISCOVERY`)
- AdapterDescriptor with EXTERNALLY_BLOCKED/PARTNER_DOCUMENTATION_REQUIRED
- No fake HTTP client that looks production-ready
- Manual + file-based fallbacks remain available

## Founder actions

Recorded in `INSURANCE_FOUNDER_ACTIONS_REQUIRED.md` — outreach not claimed.
