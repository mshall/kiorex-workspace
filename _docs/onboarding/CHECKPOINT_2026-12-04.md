# Provider onboarding checkpoint — 4 Dec 2026 (late afternoon)

**Audience:** any AI agent continuing Kiorex/Kiorly work.  
**Canonical handoff:** `_docs/LLM_HANDOFF.md` §11–12.  
**Rule:** one E09 composition (`@kiorex/engines` `providerOnboarding`) — do **not** invent a second credentialing engine.

## Where we are (evidence labels)

| Area | Status |
|---|---|
| Engines **0.13.4** `provider-onboarding` | BUILT + FIXTURE_TESTED (10 unit tests in `platform/test/provider-onboarding.test.ts`) |
| ADR-109 + gap analysis / tracker / product map | BUILT (docs under `_docs/onboarding/`) |
| Platform partner ConnKind CLINIC…DENTAL | BUILT + FIXTURE_TESTED |
| Platform: policy advice, doc-intel, guided MessagingHub, Mode D, gov registry gate, rad simulated handshake | BUILT + FIXTURE_TESTED (partner-onboarding units 35; partner-intake int 9) |
| Ops UI: policy panel, doc-intel, licence-advice, Mode D panel, enrolment kinds | BUILT |
| Clinic ON-04 `providerPolicy` + `POST /onboarding/document-intelligence` | BUILT + FIXTURE_TESTED |
| Pharmacy / Lab / Radiology / Dental Connect `providerPolicy` (+ Pharmacy/Lab UI strip) | BUILT + FIXTURE_TESTED |
| Live EMS / EDA / MOH | BLOCKED — human gate (`KX_GOV_REGISTRY_LIVE` off; `governmentRegistryStatus` / licence-advice always need human `verify_licence`) |
| Provider Passport cross-org credential share | BLOCKED — `providerPassportShareEligibility` → `AWAITING_COUNSEL` |
| Live Radiology Passport client-credentials (G-XP-01) | UNVERIFIED — simulated path `KX_RADIOLOGY_HANDSHAKE=simulated` only |
| Joint Playwright Mode A/B/C full stack | UNVERIFIED |
| Live Meta WhatsApp template approval | UNVERIFIED (hub MOCK + internal template keys) |

## Engines 0.13.4 surface (pure, no I/O)

- `EGYPT_POLICY_PACK_V1`, `requirementsFor`, `assessRisk`, `activationGates`, `transition`, `straightThroughEligible`, `seedRequiredTasks`
- `analyseDocumentFixture` (always `decisionRequired: true`)
- `governmentRegistryStatus` / `defaultRegistriesForVertical`
- `enterpriseApplicationDraft` (Mode D, always FIXTURE)
- `documentNextActions`
- `providerPassportShareEligibility` (never `allowed: true`)

Vendored tarball: `kiorex-engines/kiorex-engines-0.13.4.tgz` → product `vendor/` pins.

## How to continue

1. Fetch all remotes; do not invent live gov APIs without founder `KX_GOV_REGISTRY_LIVE` + legal.
2. Platform work: branch `feat/onboarding-e2e-wire` (or main tip after merge) under `kiorex-platform`.
3. Clinic: `Work/kiorly-clinics-management` on `main` — push with `[skip ci]` unless founder asks to deploy.
4. After shipping: refresh this checkpoint + `LLM_HANDOFF.md` §2/7/11/12.

## Explicit non-goals this wave

- Second onboarding engine
- Production-approving credentials from fixtures
- Enabling Cairo / residency override without the data-residency gate
- Touching Dr Ahmed live PHI / wiping S3 uploads
