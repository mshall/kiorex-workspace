# Provider onboarding: independent verification of the Cursor mandate (4 Dec 2026)

**Scope.** The founder's 44-section mandate, "Healthcare Provider Onboarding, Credentialing & Activation Engine", which went to a Cursor agent. The question: what is really done, what is left, and what is wrong.

**Method.**
- I read the origin tips through `git archive` and private worktrees. No shared checkout was edited.
- Tests ran on private databases only. No deploy, no flag change, no live data touched.
- I trusted no claim in a document until I found the code for it.
- The backlog is in `COMPLETION_BACKLOG_2026-12-04.json` (with a generated `.md` table).

**Tips verified:**

| Repo | Tip |
|---|---|
| kiorex-workspace | `4b44d64` |
| kiorex-platform | `070e0a56` |
| clinics-management | `main 9b6dcab4`, `kiorex 33a852ca`; onboarding, clinician-verification and marketplace trees identical on both |
| kiorly-pharmacy | `b59c49f` |
| kiorly-lab | `d8eb6bf` |
| kiorly-radiology | `24f3e45` |
| kiorly-dental | `2991544` |
| kiorex-account | `25a6909` |
| kiorex-contracts | `91f4a27` |

**Evidence labels:**
- BUILT: the code exists at the tip.
- FIXTURE_TESTED: tests pass against fixtures.
- LOCAL_TESTED: tests pass on a private database.
- UNVERIFIED: not shown either way.

## 1. Executive summary

**What Cursor delivered:**
- A pure, advisory engine, `platform/engines/provider-onboarding.ts`: 475 lines, 10 unit tests, all passing.
- Its outputs: an Egypt policy pack, deterministic risk tiers, five activation gates, a status table, a document-intelligence fixture, a government-registry human gate, and a Provider Passport stub that always answers "counsel".
- RADIOLOGY and DENTAL added to the existing ADR-040 partner kinds.
- A `providerPolicy` advice overlay in the platform intake and ops, Clinic ON-04, and the Pharmacy, Lab, Radiology and Dental Connect.
- New Mode B Connect APIs for Radiology and Dental.
- Fixture document-intelligence routes in the platform and the Clinic.
- MOCK-hub WhatsApp and e-mail onboarding guides.
- Mode D enterprise *advice*.
- Five onboarding documents and ADR-109.

**What the documents imply but the code does not show:**
- **There is no onboarding workflow.** No product persists a provider application.
  - Nothing calls the engine's `transition()` or `straightThroughEligible()`; a grep over all six product repos finds no caller.
  - The only durable state machine is still the pre-existing ADR-040 `PartnerConnection`.
  - So "durable workflow state machine" (section 14) is a table in memory.
- **Document intelligence is a filename pattern match.** `analyseDocumentFixture` never reads the document.
  - For any file it answers `ACCEPT`, confidence 0.93, with the fabricated fields `FIXTURE NAME` / `EG-12345`.
  - This runs ungated in every environment, in both the platform and the Clinic.
- **"Mode D enterprise" is advice only.** It merges document lists. There are no parent or child applications and no provisioning.
- **"Guided WhatsApp" sends to any partner-supplied number.** It records no opt-in, has no flag, and uses unapproved template keys. The hub is MOCK today.
- **The activation gates are display-only.** `goLive()` never consults them.
- **Most of the real onboarding spine predates Cursor.** It was built before 4 Dec:
  - ADR-040 HMAC intake, enrolment codes and two-person approval;
  - Clinic ON-03, PA-03 and PRVER clinician verification, the ON-04 checklist, ON-05 imports, ON-06 staff invitations and ON-08 sample data;
  - the platform org onboarding import (SQL/file);
  - the kiorly-site join and leads flow;
  - `credentialExpiry` (S12), with registers in Radiology, Pharmacy and Dental;
  - the `provider-kyc`, `provider-esign`, `provider-nid` and `provider-malware` ports;
  - Passport orgs, workspaces and MFA policy;
  - the commerce-kernel.

  Cursor's work is a thin overlay on that spine. The decision to extend it rather than build a second engine was correct.

**Coverage of the 44 sections:** 0 fully implemented, 19 partial, 10 implemented but needing enhancement, 5 implemented but not integrated, 8 missing, 2 blocked by an external dependency.

At sub-capability level:
- 5 items are fully implemented, all pre-Cursor except the two new partner kinds and the registry gate.
- 1 item is redundant: six copies of the same advice adapter.

**Defects.**
- The independent verification found 4 earlier today. 3 are fixed at the tips and re-checked here. The fourth (platform CI) is still red.
- This pass found 9 more: 5 MEDIUM and 4 LOW. None is exploitable for an approval today, because every approval is still human and two-person. But three of them make ops see advice that is fabricated or forgeable.

**Rule contradictions.** I found 6. The most urgent is Clinic rule 16: Cursor changed an existing Clinic feature (the ON-04 checklist) with no flag. It is not deployed yet (`caed2b6e` carries `[skip ci]`), but it will reach Dr Ahmed's live pilot on the next Clinic deploy unless it is flagged OFF first (OB-22).

**Tests run for this report (all on origin tips):**

| Suite | Result |
|---|---|
| Engines `provider-onboarding.test.ts` | 10/10 pass |
| kiorex-platform unit (`partner-onboarding`, `leads`, `onboarding-import`, `partner-leads`), private worktree with `npm ci` | 17 suites, 101/101 pass |
| kiorex-platform integration (`partner-intake`, `wire-kyc-licence`, `onboarding-import`, `lead-onboarding`, `openapi-contract`), private run database from `global-setup` | 7 suites, 37/37 pass |
| Clinic node tests (onboarding, imports, clinician-verification, kiorex-connect) | 65/65 pass |
| Pharmacy marketplace node tests | 12/12 pass |
| Lab connect and policy node tests | 8/8 pass |
| Radiology `kiorex-connect.logic` | 4/4 pass |
| Dental `kiorex-connect.logic` | 4/4 pass |

Engine probe script (scratch, not committed):
- Empty tasks with PRODUCTION mode: all five activation gates open.
- A REJECTED application: all five gates open.
- `EXPIRED → AWAITING_SUBMISSION`: refused.

Not re-run here:
- Dental `kiorex-connect.e2e`. The D-0 fix is `99d2bae`; kx-test runs `b213556` with smoke 19/19 (deploy log `4b44d64`).
- Full platform CI. The 5 latest `main` runs failed, including the tip.

## 2. Capability maturity matrix (44 sections)

Classes:
- **F**: fully implemented.
- **P**: partially implemented.
- **E**: implemented but requiring enhancement.
- **NI**: implemented but not integrated.
- **M**: missing.
- **R**: redundant.
- **B**: blocked by an external dependency.

| # | Section | Before Cursor (pre-4 Dec) | Now | Class | Evidence | Main gaps (backlog) |
|---|---|---|---|---|---|---|
| 1 | Mission | E09 split across products | ADR-109 "one logical engine, many adapters" | E | `_docs/adr/ADR-109…md` (22 lines) | ADR has no persistence or sequence design (OB-09) |
| 2 | Discovery | n/a | 31-line gap analysis, 34-line product map | E | `_docs/onboarding/PROVIDER_ONBOARDING_GAP_ANALYSIS_2026-12-04.md` | Misses pre-existing assets and claims more than the code shows (this report) |
| 3 | All six verticals | ADR-040 kinds CLINIC, NURSE, PHARMACY, LAB | + RADIOLOGY, DENTAL kinds; pack lists 7 verticals | P | platform `steps.ts:5`, `a2b155bc`; intake int test RADIOLOGY/DENTAL passes | PHYSIO never mapped (Clinic maps only CLINIC/NURSE); Lab has no credential register (OB-23, OB-27) |
| 4 | Operating modes A/B/C/D | A: Clinic ON-04 + CR-01; B/C: ADR-040 | Modes in engine; D is advice only (`enterprisePolicyAdvice`) | P | `provider-policy-advice.ts`; platform `onboarding-e2e-smoke.unit.spec.ts` | No persisted Mode D application or provisioning (OB-21) |
| 5 | Target architecture | ADR-040, ADR-074/096 | ADR-109 | E | ADR-109 | No component model for storage, events or APIs (OB-04, OB-05, OB-09) |
| 6 | Canonical domain model | PartnerConnection; Clinic org/clinician; S12 credential schema in contracts | TS types in the engine only | P | `provider-onboarding.ts` types; no schema in kiorex-contracts | Contracts for application, entity, facility and practitioner; six copies of the adapter (OB-04, OB-06) |
| 7 | Self-service UX (AR/EN) | kiorly-site join form → leads; Clinic ON-04 checklist; product Connect wizards | Policy strips (Clinic, Pharmacy, Lab), ops panels | P | Clinic `onboarding-checklist.tsx:278`; ops `PartnerOnboardingDetailPage.tsx` | No applicant portal with upload, status or change loop; no Rad/Dental Connect UI (OB-14, OB-29, OB-30) |
| 8 | Document intelligence / OCR | `provider-malware` port, object store (S26) | Label-pattern fixture; platform + Clinic routes | P | `analyseDocumentFixture`; platform `document-intelligence.ts`; Clinic `onboarding.controller.ts:68` | No OCR port; ungated; fabricated ACCEPT; not malware-scanned (OB-07; vendor in OB-39) |
| 9 | KYC, KYB, credentialing | `provider-kyc` KycPort + LicencePort (fixture); Clinic ON-03/PA-03/PRVER; platform human `verify_licence`; licence-advice behind `KX_WIRE_KYC_LICENCE` (`3efe0381`) | Requirements lists per vertical | P | `platform/engines/provider-kyc.ts`; `wire-kyc-licence.int` passes (403 when OFF) | KYC never called in onboarding; no KYB or beneficial owner (OB-10) |
| 10 | Egypt regulators, no portal bypass | Licence port fixture | `governmentRegistryStatus` human gate; `KX_GOV_REGISTRY_LIVE` | B | `government-registry-gate.ts`, unit tests pass | Real APIs blocked; registry mapping content questionable (OB-03, OB-38) |
| 11 | Country policy packs | Market config (ADR-060) | `EGYPT_POLICY_PACK_V1` as a code constant | E | `provider-onboarding.ts:97` | Not data, not versioned in contracts; adapters ignore the market (OB-02, OB-03) |
| 12 | Provider-agnostic integrations | Provider families: kyc, esign, nid, malware, object-store, messaging | Unchanged | NI | `platform/engines/provider-*.ts` | Onboarding calls none of them (OB-07, OB-10, OB-16) |
| 13 | Risk and fraud | Growth fraud engine (promotions); patient-identity duplicates (E10) | `assessRisk` on signals passed in | P | probe: no producers; D-3 fixed in `provider-policy-trust.unit.spec.ts` | No producers of duplicate, name-match or sanctions signals (OB-08) |
| 14 | Durable workflow state machine | ADR-040 PartnerConnection status (durable) | Pure `transition()` table | NI | no caller of `transition`/`straightThroughEligible` in any repo | Persistence, timers, SLA; EXPIRED dead-end; vacuous gates (OB-01, OB-09) |
| 15 | Tenant provisioning | Clinic `onboarding-progress.provision.ts`, Lab `seed/onboard-org.ts`, Dental `onboarding.ts`, Rad `setup.ts`, Passport orgs | Unchanged | NI | files at tips | Not driven by an approved application (OB-21) |
| 16 | Vertical templates | Pharmacy/Lab `setup-plan.ts`, Clinic `onboarding-plan.ts`, ON-08 sample data | Unchanged | NI | `setup-plan.node.test.ts` pass (Pharmacy suite) | Not chosen by policy pack or org type (OB-21) |
| 17 | AI implementation consultant | E42 `ai-orchestration` | Nothing | M | - | OB-35 (AI flag OFF) |
| 18 | Data migration | Platform onboarding-import (two-person); Clinic ON-05; catalogue imports; Rad outside-import | Unchanged | P | `onboarding-import.int` passes | Clinic receiver for the platform import still unbuilt (OB-25) |
| 19 | Staff onboarding | Clinic ON-06 invitations; Passport orgs, workspaces, MFA; `staff_links` (Dental 011, Rad) | Nothing new | P | kiorex-account `ka09-orgs.test.ts`, `workspaces.test.ts` | No common invite → staff link → credential capture (OB-17) |
| 20 | Provider Passport | ADR-029 forbids licence claims in tokens | `providerPassportShareEligibility` always `AWAITING_COUNSEL` | B | engine test "counsel-blocked" passes | Counsel; reference-by-pointer design (OB-17) |
| 21 | WhatsApp onboarding | MessagingHub, `wa-templates`, `wa-window`, Meta adapter (MOCK) | Guided bodies on notify | E | `partner-onboarding.service.ts` `notify()` | Consent, flag, approved templates, 24 h window (OB-12) |
| 22 | Contracts, subscriptions, payments | commerce-kernel (plans, billing, lifecycle); Kiorly Pay; `provider-esign` | `agreementsSigned`/`payReady` booleans | NI | `kiorly-commerce-kernel/src/lifecycle.ts`, `provider-esign.ts` | No acceptance record; readiness not read from the kernel or Pay (OB-16) |
| 23 | Marketplace activation | ADR-040 two-person approve, go-live, pause/resume | + RAD/DENTAL kinds, advice shown | E | controller `@SuperAdminOnly approve`; `goLive()` ignores gates | Enforce gates at go-live (OB-11) |
| 24 | Training | Clinic first-run tour, help centre (gt03) | Nothing | P | Clinic `features/help/first-run-tour.tsx` | Other verticals (OB-32) |
| 25 | AI agent architecture | E42 registry, PHI guard, injection screening | Nothing | M | `platform/engines/ai-orchestration.ts` | OB-35 |
| 26 | Exception-driven ops centre | Separate ops queues (partners, leads, import batches, verification requests); Clinic PA-03 queue | + policy, doc-intel, licence-advice, Mode D panels | P | ops pages listed in section 4 | Single inbox, SLA ageing, exception reasons (OB-15) |
| 27 | Continuous credentialing | `credentialExpiry` (S12); Clinic PRVER reverification scheduler; Rad/Pharmacy/Dental registers | Nothing new | P | Rad `credentials.ts` uses `credentialExpiry`; Lab has none | Kiorex never restricts listings on expiry; Lab register (OB-18, OB-27) |
| 28 | Provider success | - | Nothing | M | - | OB-36 |
| 29 | Enterprise bulk onboarding | Platform org import (SQL/file) | Mode D advice | P | `enterprise-policy` route | Parent/child applications, bulk provisioning (OB-21) |
| 30 | Security | HMAC intake, one-time enrolment codes, two-person approval, field crypto | Dental intake key encrypted at rest (`b213556`) | E | intake int tests pass | Forgeable doc-intel in readiness; no malware scan before analysis (OB-13, OB-07) |
| 31 | Events | ProviderVerificationDecided / UpdateRequested (Clinic) | Nothing | M | kiorex-contracts `events/` | Lifecycle events (OB-05) |
| 32 | APIs | Partner intake and ops routes | + enterprise-policy, document-intelligence, licence-advice | P | `openapi-contract` passes after `498b3994` | Unified application API (OB-09) |
| 33 | Scalability and load | Generic `platform/ops/api-load.k6.js` | Nothing | M | - | OB-34 |
| 34 | Observability and KPIs | Clinic `verification-review-metrics.ts` | Nothing | P | Clinic node test passes | Onboarding funnel KPIs (OB-19) |
| 35 | Target maturity | - | Not produced | M | - | This matrix is the first; OB-37 |
| 36 | Cost model | - | Not produced | M | - | OB-37 |
| 37 | E2E (6 verticals × org structures × ~30 exceptions) | e2e `19-org-onboarding`, kx-test `10`, `10b`, `10c` | Unit "composition smoke"; intake int for RAD/DENTAL | P | `onboarding-e2e-smoke.unit.spec.ts` (unit, not e2e) | Cross-product Playwright and exception catalogue (OB-33) |
| 38 | UI/UX | Ops onboarding pages, Clinic ON-04 | Strips and panels | P | see section 7 | Applicant portal, Rad/Dental Connect screens, staff app (OB-14, OB-29, OB-30, OB-31) |
| 39 | Phases | - | Tracker "done" list | E | `IMPLEMENTATION_TRACKER_2026-12-04.md` | Phased plan: section 7 of this report |
| 40 | Docs | - | Checkpoint, tracker, map, gap, ADR-109 | E | `_docs/onboarding/*` | Claims overstate the code (section 1) |
| 41 | Methodology | Evidence labels | Labels used | E | - | CI bypassed (OB-20) |
| 42 | Definition of done | - | Not met | P | platform CI red; PR #2 merged without checks; Dental `[skip ci]` | OB-20 |
| 43 | Final report format | - | Checkpoint only | M | - | OB-37 |
| 44 | Non-negotiables | Founder rules | Mostly respected | P | see section 5 | OB-12, OB-13, OB-22, OB-03 |

**Counts.**

| Class | Sections |
|---|---|
| F | 0 |
| P | 19 |
| E | 10 |
| NI | 5 |
| M | 8 |
| R | 0 |
| B | 2 |

**Sub-capability notes.**
- **Fully implemented (5):**
  - ADR-040 two-person approval;
  - HMAC intake with one-time enrolment codes for all six kinds;
  - the government-registry human gate;
  - "fixture never activates" in the engine's `transition()`;
  - licence-advice 403 while its flag is OFF (restored in `c550a6ca`).
- **Redundant (1):** the same vertical→pack→seed→risk→gates adapter appears six times:
  - platform `provider-policy-advice.ts` (178 lines);
  - Clinic `provider-policy.ts` (93);
  - Pharmacy (53) and Lab (53);
  - Radiology and Dental, inline in `kiorex-connect.ts`.

  Fix in OB-06.

## 3. Product coverage matrix

Key:
- **Y**: built.
- **P**: partial or advice only.
- **N**: absent.
- **-**: not applicable.

Nurse runs inside the Clinic (edition NURSE).

| Capability | Kiorex | Clinic | Dental | Lab | Pharmacy | Radiology | Nurse |
|---|---|---|---|---|---|---|---|
| E09 `providerPolicy` advice | Y (intake + ops) | Y (ON-04, unflagged) | Y (connect GET) | Y | Y | Y | Y (Clinic edition) |
| Mode B Connect to Kiorex | Y (receiver) | Y (KiorexConnectService) | Y (`1b2a606`; D-0 fixed `99d2bae`) | Y | Y | Y (`4570fcb`) | Y |
| Connect UI in product web | - | Y | N | Y (strip) | Y (strip) | N | Y |
| Two-person marketplace approval | Y | - | - | - | - | - | - |
| Durable application record | N (PartnerConnection only) | P (ON-04 progress) | N | N | N | N | P |
| Document intelligence | P (fixture, ungated) | P (fixture, ungated) | N | N | N | N | P |
| Staff credential register on `credentialExpiry` | - | Y (PRVER, own logic) | Y (`wc-staff.ts`) | **N** | Y (credentials module) | Y (`credentials.ts`) | Y (`nurse.credential_alerts`) |
| Credential events to Kiorex | N (no consumer) | P (verification decisions only) | N | N | N | N | P |
| Setup template / plan | - | Y (onboarding-plan, ON-08) | Y (`onboarding.ts`) | Y (`setup-plan`) | Y (`setup-plan`) | Y (`setup.ts`) | Y |
| Data import | Y (org import) | Y (ON-05; receiver for platform import N) | N | Y (catalogue) | Y (catalogue/supplier) | Y (outside priors) | Y |
| Staff invite / Passport link | Y (Passport orgs) | Y (ON-06) | Y (`staff_links`) | P | P | Y (Passport sign-in, simulated) | Y |
| Guided WhatsApp/e-mail | P (no consent) | P (patient side only) | N | N | N | N | P |
| Training / tours | N | Y | N | N | N | N | Y |
| Onboarding KPIs | N | P (review metrics) | N | N | N | N | P |

## 4. Defects

**From the earlier verification today.** I re-checked each at the tip.

| ID | Defect | Status at tip | Evidence |
|---|---|---|---|
| D-0 | Dental Kiorex-Connect write deadlock | **FIXED** | `99d2bae`, then `b213556` (fails closed without `INTEGRATION_KEK`, intake key encrypted); kx-test smoke 19/19 |
| D-1 | licence-advice answered 200 with `KX_WIRE_KYC_LICENCE` OFF | **FIXED** | `c550a6ca`; `wire-kyc-licence.int` passes here; service line 336 throws 403 `WIRING_OFF` |
| D-2 | kiorex-platform PR #2 merged without checks; platform CI never green | **OPEN** | `gh run list`: the 5 latest `main` runs failed, tip `070e0a56` included (OB-20) |
| D-3 | Partner-supplied `verificationMode` trusted by risk advice | **FIXED** | `provider-policy-advice.ts` takes a separate Kiorex `verification` input; `provider-policy-trust.unit.spec.ts` passes |

**New in this pass.**

| ID | Severity | Defect | Where | Proof | Backlog |
|---|---|---|---|---|---|
| N-1 | MEDIUM | Fixture document intelligence runs in every environment with no flag. It never reads the document and returns `ACCEPT`, confidence 0.93 and the fabricated fields `FIXTURE NAME` / `EG-12345` for any real upload. This simulates integration success (rule 3). | engine `analyseDocumentFixture`; platform `POST …/:id/document-intelligence`; Clinic `POST /onboarding/document-intelligence` | code read; `decisionRequired: true` stops an auto-approval, but ops see a fake "accept" | OB-07, OB-22 |
| N-2 | MEDIUM | A partner can forge document-intelligence advice. Intake keeps the whole partner `readiness` object, so `readiness.documentIntelligence` from a resubmission is shown to ops as Kiorex analysis. Same class as D-3. | `partner-onboarding.service.ts` (intake spread at line 112; `analyseDocument` writes into `readiness`) | `intake-validation.ts:38` passes `readiness` through unchanged | OB-13 |
| N-3 | MEDIUM | Guided WhatsApp goes to any partner-supplied `readiness.whatsapp`. No opt-in, no flag, a free-text body under an unapproved template key, no 24-hour window. MOCK today; it would message unconsented numbers in real mode. | `partner-onboarding.service.ts` `notify()` | code read | OB-12 |
| N-4 | MEDIUM | Clinic ON-04 now always shows the E09 strip (fixture risk "MEDIUM", EG document list) and a sample document-intelligence action. There is no flag and no founder-approved modification row. It is not deployed yet and rides the next Clinic deploy. | Clinic `onboarding.service.ts:152-173`, `onboarding-checklist.tsx:278`, `caed2b6e` | not an ancestor of the deployed `ad3ee064` | OB-22 |
| N-5 | MEDIUM | The regulator mapping is unverified and partly wrong. NURSE, PHYSIO and DENTAL map to the EMS registry, although Egypt has separate syndicates. Pharmacists need a syndicate card document with no matching credential. LAB has no professional licence. An independent-professional radiologist must hold an MOH facility credential. | `EGYPT_POLICY_PACK_V1`, `defaultRegistriesForVertical` | probe P5/P6 | OB-03 |
| N-6 | MEDIUM (latent) | `activationGates()` opens all five gates for an application with no tasks (vacuous `every`) and ignores status (REJECTED → all open). Current callers seed tasks first, so they are not affected. Any future persisted use would be. | engine | probe P1/P4 | OB-01 |
| N-7 | LOW | `EXPIRED` is terminal, so the declared `EXPIRED → AWAITING_SUBMISSION` renewal is unreachable, and nothing enters `EXPIRED`. `SANCTIONS_HIT` tiering is dead code. | engine | probe P3 | OB-01 |
| N-8 | LOW | Adapters ignore the market: the EG pack is applied to every market. Harmless while launch is EG-only. | platform `adviceForConnection` | code read | OB-02 |
| N-9 | LOW | 1,711 build files committed under `apps/api/dist-w9a3` (since 25 Nov, before Cursor). Scan noise. | kiorex-platform | `git ls-tree` | OB-40 |

## 5. Rule contradictions

1. **Clinic rule 16 and "neutral by default"** (handoff sections 7 and 9). An existing Clinic feature (ON-04) changed without a flag or founder approval (N-4).
2. **Rule 3, "never invent integration success, interfaces or legal wording".**
   - The document fixture returns ACCEPT with invented fields in every environment (N-1).
   - The policy pack encodes regulator requirements with no counsel or regulatory review (N-5).
3. **Rule 2 / ADR-101, consent-aware messaging.** Guided WhatsApp has no opt-in (N-3). Products correctly use the hub only; no provider SDK was added.
4. **ADR-023, flag-OFF returns 403.** Breached by `55914cc8`, fixed by `c550a6ca`. The new routes (document-intelligence, enterprise-policy) have no flag at all.
5. **Git rule 9 and "Dental pushes without [skip ci]".** PR #2 was merged with no checks. Dental `1b2a606` went out with `[skip ci]`.
6. **Rules respected (verified):**
   - **ADR-011:** no tax-authority client; tax and commercial registration are document evidence only.
   - **ADR-029:** no licence claim in Passport tokens; the share scaffold is counsel-blocked.
   - **Clinical AI:** stays OFF.
   - **Mock verification never activates:** `transition()` refuses ACTIVATED unless the mode is PRODUCTION; `straightThroughEligible` is false on fixtures; approval is human and two-person.
   - **No second engine:** E09 composes ADR-040.
   - **Dr Ahmed's live data:** untouched; Cursor's Clinic commit carries `[skip ci]` and is not deployed.

## 6. External blockers

| Blocker | Needed for | Owner |
|---|---|---|
| MoHP facility licence lookup: no confirmed API or terms | Section 10, OB-38 | Founder + counsel |
| Medical, Dentists, Pharmacists, Nursing and Physiotherapy syndicates: no registry API confirmed | Sections 9, 10, OB-38, OB-03 | Founder + counsel |
| EDA (pharmacy establishments): no API confirmed | Section 10, OB-38 | Founder + counsel |
| Commercial Registry / GAFI (KYB) | Section 9, OB-10 | Founder + counsel (evidence-only until then) |
| KYC/liveness vendor, OCR vendor, e-signature vendor | Sections 8, 9, 22, OB-39 | Founder (vendor contracts) |
| Counsel: Provider Passport credential reuse across organisations; e-signature validity for provider agreements; Egypt law 151/2020 for provider personal data | Sections 20, 22, 30 | Counsel |
| Meta WhatsApp template approval | Section 21, OB-12 | Founder (Meta Business account) |
| G-XP-01 live Passport client credentials for Radiology | Section 23, OB-29 | Founder (D15 hostnames, issuer settings) |
| Branch protection requiring CI | Section 42, OB-20 | Founder (GitHub setting) |

## 7. Build split (waves, no file overlap; detail in the backlog)

- **Wave 1: shared packages.** Two owners work in parallel.
  - pay-sdk owns `platform/engines/provider-onboarding.ts` and the new `provider-ocr` / `provider-risk-signals` engines: OB-01, OB-03, OB-06, OB-07, OB-08, then the pack loader from OB-02.
  - close-platform owns kiorex-contracts: the OB-02 schema and EG pack, OB-04 and OB-05.
  - Publish engines 0.14.x and the contracts bump.
- **Wave 2: Kiorex.**
  - close-platform owns kiorex-platform (OB-09 to OB-16, OB-18 to OB-21, OB-40) and kiorex-account (OB-17).
  - pay-sdk adds the commerce-kernel readiness query (OB-16).
- **Wave 3: products in parallel, one owner per repo.** OB-22 is independent and should start now.
  - close-clinic: OB-22 to OB-25.
  - close-pharmacy: OB-26.
  - close-lab: OB-27, OB-28.
  - close-rad-dental: OB-29, OB-32.
  - dental-prod: OB-30.
  - mobile-sync: OB-31.
- **Wave 4: proof, then gated items.**
  - close-platform: OB-33 (cross-product E2E plus the exception catalogue), OB-34, OB-37, OB-35, OB-36.
  - OB-38 and OB-39 wait for the founder, regulators and counsel.

**The 15 MUST gaps to do first, in order:**
1. OB-22: flag the Clinic ON-04 change.
2. OB-12: WhatsApp consent.
3. OB-13: Kiorex-only verification record.
4. OB-07: real document port and fixture fencing.
5. OB-01: engine gate fixes.
6. OB-20: CI as a merge gate.
7. OB-11: go-live enforces the gates.
8. OB-09: durable application store and API.
9. OB-03: regulator mapping.
10. OB-04: domain model contracts.
11. OB-05: lifecycle events.
12. OB-18: expiry restricts the marketplace listing.
13. OB-27: Lab credential register.
14. OB-10: KYC and KYB.
15. OB-33: cross-product E2E.

The other MUST rows are OB-02, OB-14 and OB-16, plus the blocked OB-38 and OB-39.
