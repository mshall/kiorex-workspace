# Provider Onboarding, Credentialing & Activation — gap analysis (4 Dec 2026)

Evidence labels only. Discovery against workspace tips and code paths; vendor registries remain BLOCKED. **Do not build a second E09.** Extend the existing composition.

## Verdict

E09 **Provider Onboarding** already exists as a multi-product stack (Clinic clinician verification + activation checklist + signup; Kiorex partner-onboarding with two-person go-live; ops import/lead queues; Pharmacy/Lab/Dental/Radiology setup checklists; Passport org memberships; shared `provider-kyc` and `credential-expiry` engines). Maturity: **BUILT · FIXTURE_TESTED · DEPLOYED (code) · ops activation UNVERIFIED · EMS/EDA/MOH vendor BLOCKED**. Zero-touch is limited by design: KYC ports always set `decisionRequired: true`; human licence/document steps and maker-checker stay.

## Capability matrix

| Capability | Existing implementation | Maturity | Gaps | Required action | Dependencies | Priority |
|---|---|---|---|---|---|---|
| Shared orchestration | Split: `partner-onboarding/steps.ts`, Clinic ON-04 checklist, per-vertical setup | Partially implemented | No single application state machine; Radiology/Dental not in `ConnKind` | Add pure `provider-onboarding` engine + extend partner kinds | None | P0 |
| Canonical provider identity | Passport orgs/memberships; Clinic org; PartnerConnection; Provider projection | Partially implemented | No shared ProviderApplication / Passport credential profile across verticals | Contracts types + passport claims later; reuse Passport | Passport | P0/P1 |
| Org / facility / branch | Clinic multi-clinic; Pharmacy branches; Radiology branches; Dental chairs | Partially implemented | No unified facility licence model | Policy pack + vertical templates; map to product models | Products | P0 |
| Dynamic forms / questionnaires | Clinic signup ON-01; partner intake; growth market wizard | Partially implemented | Not policy-pack driven across verticals | Egypt policy pack drives required fields | contracts flags | P0 |
| Document intelligence | Clinic/patient OCR paths; malware port; upload stacks | Partially implemented / not integrated for provider docs | No shared document-classify + extract port for provider packs | `document-intelligence` fixture port (recommendations only) | malware scanner | P0 |
| KYC / KYB | `platform/engines/provider-kyc.ts` (Onfido + licence_registry stubs) | FIXTURE_TESTED; vendor BLOCKED | No production registry | Keep decisionRequired; wire ops review | Founder vendor | P0 (mock) / BLOCKED (real) |
| Professional credentialing | Clinic `clinician-verification`; `credential-expiry`; contracts `types/credential.schema.json` (1.56+) | FIXTURE_TESTED | Not adopted in every vertical; local contracts checkout may lag tip | Adopt engine; renewals via expiryAlerts | Products | P0 |
| Risk / fraud | Partner AUTO duplicate check; import duplicate detection | Partially implemented | No shared risk tier engine for applications | Deterministic `provider-onboarding` risk rules | None | P0 |
| Manual exception ops | Ops PartnerOnboarding, Onboarding import, verification-updates | BUILT | Not exception-queue unified for all verticals | Extend queues; do not fork | Ops console | P1 |
| Tenant provisioning | Clinic signup provision; Dental admin provision; Passport memberships | Partially implemented | No versioned shared provisioning template runner | Pure template + product adapters | Products | P0 |
| Contracts / Pay | Kiorly Pay; esign port; growth config maker-checker | Partially implemented | Provider SaaS subscription gate not unified with marketplace go-live | Activation gates as independent booleans | Pay | P1 |
| Marketplace activation | LISTING_STATUS_CHANGED; kiorex-connect wizards; partner go-live | BUILT | RADIOLOGY/DENTAL kinds missing from partner steps | Extend ConnKind + KIND_FLAGS | Flags | P0 |
| Staff invites | Clinic invitations; Passport invitations; SCIM (dev) | FIXTURE_TESTED | Credential gate before clinical rights uneven | Reuse credential-expiry rights | None | P1 |
| WhatsApp onboarding | MessagingHub; patient WhatsApp flags | Implemented but not for providers | No provider WhatsApp journey | Phase 1 via hub only | ADR-101 | P1 |
| AI consultant / training | Growth AI recommendations (launch-locked) | PLANNED / locked | No provider implementation consultant | Phase 1; clinical AI stays OFF | Counsel | P2 |
| Provider Passport | Passport identity only | Missing as credential profile | Reusable verified credentials across orgs | Phase 2 on Passport + consent | Counsel | P2 |
| Continuous credentialing | `credential-expiry` + Clinic re-verify | Partially implemented | Not product-wide jobs | Adopt alerts flags per vertical | Products | P1 |
| Enterprise bulk | onboarding-import; partner leads | Partially implemented | No hundreds-of-branches API | Phase 2 | Ops | P2 |
| Country policy packs | Market packs; growth MarketOnboardingPlan | Partially implemented | No EG provider-onboarding policy pack object | Ship EG pack in engines | None | P0 |
| External integrations | MOCK by default (FD-04) | FIXTURE_TESTED | Real EMS/EDA/MOH/Commercial Registry UNVERIFIED | Adapters only; never fake production approve | Founder | BLOCKED |

## Must reuse (do not duplicate)

1. `partner-onboarding` + `PartnerConnection` (ADR-040)
2. Clinic `clinician-verification` + ON-01/04/05/06
3. `provider-kyc` (`decisionRequired: true` forever for auto-approve)
4. `credential-expiry` + contracts credential schema
5. Events `ProviderVerificationUpdateRequested` / `Decided`, listing events
6. Passport org memberships / `kx_orgs`
7. Ops partner + import UIs
8. MessagingHub only (ADR-101)
9. Kiorly Pay for money (no second payment engine)
10. Flag control plane + launch gates (ADR-023/024); safety never a flag (ADR-025)

## Phase 0 delivery slice (this session)

1. Gap analysis + tracker (this folder).
2. Shared pure engine `@kiorex/engines` `provider-onboarding`: application states, Egypt policy pack, risk tiers, activation gates, document-intelligence fixture port (recommendations only).
3. Extend partner `ConnKind` with `RADIOLOGY` | `DENTAL` + flag matrix.
4. Unit tests in `platform/test`.
5. Engines bump + pack; handoff update. Product UI/WhatsApp/AI consultant deferred to Phase 1 with flags OFF.

## External blockers

- EMS / EDA / MOH / Commercial Registry / Tax Authority API access (no fabricated integrations).
- Real Onfido (or successor) credentials and DPA.
- Counsel for Provider Passport cross-org reuse and growth AI.
- Founder: vendor selection, production flag enablement, live Clinic deploy.
