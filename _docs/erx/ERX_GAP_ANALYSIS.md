# eRx and Pharmacy Fulfillment: gap analysis (read-only assessment)

Date: 29 Nov 2026. Method: read-only code and doc survey of every repo in the workspace (no code changed, nothing pulled or reset, no deploys). Evidence is a file path relative to the workspace root `kiorex-v2/`. Nothing here is a founder decision; open decisions are in `ERX_BACKLOG.md` section 5.

Scope note: the founder spec (modes A-F, sections 4-24 and 29) reached me as a summary, not as the full text. Where a row names a spec concept in my own words (for example "4 trust levels") the mapping is my reading; confirm against the spec when a row is picked up. The "29.12 test list" was not in my brief, so `ERX_BACKLOG.md` section 4 proposes a list from the rules in the brief and flags it for reconciliation.

Repos read: clinics-management (branch kiorex), kiorex-platform (api, web, ops, mobile), kiorly-pharmacy (uncommitted work by other agents on the catalogue left untouched and not relied on), kiorly-lab (no eRx content), kiorly (staff app), kiorex-account, kiorex-contracts, kiorex-pay-contract (no eRx content), infra (no eRx content), `_docs`.

## 1. Classification key and counts

| Code | Meaning |
|---|---|
| FV | Fully implemented and verified (code plus a test that exercises it) |
| IC | Implemented but incomplete |
| NI | Implemented but not integrated (exists, nothing calls it or it is not wired across products) |
| DF | Implemented but defective (a real flaw found in the code) |
| MS | Missing |
| MK | Mocked (works only through a mock adapter) |
| EX | Dependent on an external provider or regulatory approval |

| Code | eRx (E-01..E-84) | Fulfillment (F-01..F-35) | Total |
|---|---|---|---|
| FV | 19 | 5 | 24 |
| IC | 25 | 18 | 43 |
| NI | 0 | 0 | 0 |
| DF | 7 | 0 | 7 |
| MS | 26 | 11 | 37 |
| MK | 4 | 1 | 5 |
| EX | 3 | 0 | 3 |
| All | 84 | 35 | 119 |

NI is zero: nothing found that is built but unused. The closest case is `PrescriptionVerificationToken.revokedAt` (read, never written), classified DF.

## 2. What exists today (one paragraph per product)

**Kiorly Clinic (clinics-management, branch kiorex).** There is no prescription entity. A prescription is an `Encounter` whose lines are `EncounterMedication` rows (`apps/api/prisma/schema.prisma` ~2376). "Signed" means `Encounter.signedAt` and `signedByUserId` were set when the visit was finalized (`apps/api/src/encounters/encounters.service.ts` ~1196-1204). There is no content hash, no signature and no version: an amended visit changes what the printed and public verification views show. Signed Rx can be printed with a QR, sent as a WhatsApp PDF link, or handed to Pharmacy as a `PrescriptionIssued` outbox event after patient consent (`apps/api/src/clinical/rx-share.service.ts`, `rx-verification-token.ts`, `PrescriptionVerificationToken` model ~4178). Drug catalogue (Egypt dataset, ingredients), interaction/allergy/duplicate safety checks and `rx.prescribe` scope gating (physician and dentist only) exist and are tested.

**Kiorex (kiorex-platform).** Holds a patient-vault copy of a shared Rx (`SharedRecord` kind PRESCRIPTION) and issues its own stateless HMAC token `kxrx1.<recordId>.<mac>` (`apps/api/src/records/rx.ts`); `GET /rx/verify?t=` answers validity, clinic id, signed date (`records.service.ts` verifyRx). The marketplace pharmacy order flow (cart, order, payment capture, Rx validation call, partial-fulfilment settlement, commission snapshot) is built and reconciled (`apps/api/src/pharmacy/pharmacy.service.ts`).

**Kiorly Pharmacy (kiorly-pharmacy).** The most complete eRx consumer: `Prescription`, `PrescriptionLine` (with `qtyDispensed`), `Prescriber` directory, `RxRefill`, `RxTransfer`, `Dispensing` with DB-enforced pharmacist sign-off, FEFO lot reservation, six safety checks, substitution rules, controlled register, paper and manual intake, verification queue, partial fills, refills with reminders, label printing. e-Rx intake from the Clinic event is consent-gated and idempotent (`apps/api/src/modules/prescriptions/prescriptions.service.ts` intakeEvent). Standalone tenants get 403 STANDALONE_MODE on the e-Rx webhook.

**Kiorly staff app (kiorly).** Clinic prescriptions screen and Pharmacy Rx list and detail screens exist (`app/(tabs)/(more)/clinic/prescriptions.tsx`, `pharmacy/rx/*`); Rx sign-off and complete are online-only by design (`Docs/OFFLINE_SYNC.md`).

**Kiorex Passport (kiorex-account).** Prescription data is explicitly a forbidden token claim (`config/idp.json` forbiddenClaims). No eRx role.

**Contracts (kiorex-contracts).** Events `PrescriptionIssued` (items carry no pack quantity, no refills, no validity, no licence, no hash or signature), `PRESCRIPTION_SHARED`, `RECORD_SHARE_REVOKED`, `MedicationOrderShared`, `OrderReady`, `OrderOutForDelivery`, `OrderRejected`, `DispenseCompleted`. There is no event that flows Rx state (revoked, cancelled, dispensed, balance) back to the issuer or to a registry.

**Lab, pay-contract, infra, Passport:** no eRx content. Infra has KMS for database encryption only (`infra/tofu/modules/database/*`); no signing key.

## 3. Findings: headline defects and gaps

1. **No cryptographic integrity anywhere.** No canonical document, hash, signature or KMS signing key in any repo (grep of Clinic, Kiorex, Pharmacy: none). "Signed" is a database flag set by whoever finalizes the visit.
2. **The prescription is not immutable.** Print, PDF and public verification read the live encounter lines (`rx-share.service.ts` loadSignedEncounter). After an amend the old QR shows the new content, and nothing records which version a pharmacy dispensed.
3. **Token revocation is dead code.** `PrescriptionVerificationToken.revokedAt` is read by verify and pdf but no code ever sets it (grep). Cancelling or amending an Rx cannot invalidate a QR that was already printed or sent.
4. **Signing does not check practitioner verification.** `ClinicianVerification.status` gates Kiorex marketplace listing (`kiorex-marketplace-gate.ts`) but not signing or `rx.prescribe`; the scope guard checks profession only (`scope-of-practice/scope.guard.ts`). An UNVERIFIED, EXPIRED or REJECTED physician can sign and hand off an Rx.
5. **Two unrelated verification systems.** Clinic: random token, 14-day TTL, public Clinic URL `APP_WEB_URL/rx/<token>`. Kiorex: stateless HMAC token that never expires, answers at `kiorex.com/rx/verify` (`common/hosts.ts`). Neither knows what the other has seen. There is no `verify.kiorex.com` portal in `_docs/registry/service-url-registry.yaml`.
6. **Kiorex token is replayable and unscoped.** It is not bound to a pharmacy, has no one-time or dispensed state, and the HMAC secret defaults to `rx_dev_verify_secret_change_me` (`common/config.ts` line 77), so a missing env var in production silently accepts forged tokens. No throttling decorator on the public verify routes of Clinic or Kiorex.
7. **Duplicate dispensing is not prevented across pharmacies and is racy inside one.** Nothing records a dispense against the Rx at the issuer or registry. Inside Pharmacy the remaining-quantity check runs when a dispensing is drafted (`dispensing.service.ts` ~101) and `qtyDispensed` is incremented at completion (~333) with no re-check or row lock, so two open drafts for the same line can both complete.
8. **e-Rx loses the prescriber identity.** Pharmacy stores `Clinic prescriber <last6>` and licence `KIORLY:<id>` with badge true (`prescriptions.service.ts` intakeEvent) because the event carries no name or licence. The Kiorex-order path stores `KIOREX-ERX`. The pharmacist cannot check a licence on an e-Rx.
9. **Quantities and validity are guessed.** `PrescriptionIssued` sends `quantity: 1` ("Pharmacy confirms quantity"); validity is a hardcoded 30 days and refill validity 180 days (`DEFAULT_RX_VALIDITY_DAYS`, `REFILL_VALIDITY_DAYS`), both flagged NEEDS_HUMAN, not market-pack config.
10. **No lifecycle round trip.** Pharmacy never tells the Clinic or Kiorex that an Rx was dispensed, partially dispensed or refused; the doctor cannot cancel an issued Rx; Kiorex vault status is ACTIVE or REVOKED only.
11. **Delivery is a status, not a capability.** The only delivery features are the `OUT_FOR_DELIVERY` state and flat fee/radius settings. No drivers, couriers, tracking, proof of delivery, coverage check, COD, pickup code, failed-delivery handling or standalone customer orders.
12. **No FHIR, no OCR, no KSA/UAE, no maker-checker for eRx config, no admin UI for eRx policy.**

Strengths worth keeping (verified by tests): consent-gated e-Rx intake with idempotency on eventId (`test/rx-dispense.e2e.test.ts`), DB-enforced pharmacist sign-off and safety-check precondition, FEFO reservation, substitution rules, partial fills and refills (`test/rx-suite.e2e.test.ts`), scope-of-practice contract test that every write Rx route requires `rx.prescribe` (`clinics-management/apps/api/src/scope-of-practice/prsop-scope-contract.integration.test.ts`), PHI-minimal public verification (`clinical/cl03-rx-share.integration.test.ts`), Kiorex-side idempotent order, refund and reconciliation pattern.

## 4. Capability classification (eRx, spec sections 4-24)

Row ids are stable references for the backlog. "Spec" column names the founder-spec topic.

| Id | Spec | Capability | Class | Evidence and note |
|---|---|---|---|---|
| E-01 | 4 domain | Shared eRx domain package (types, state machine, canonical form) used by Clinic, Pharmacy, Kiorex | MS | No such package; each product models Rx alone (Clinic `Encounter`/`EncounterMedication`; Pharmacy `Prescription`; Kiorex `SharedRecord`) |
| E-02 | 4 | Authoritative prescription entity, versioned and immutable once issued | MS | `clinics-management/apps/api/prisma/schema.prisma` (no Prescription model); rx-share.service.ts reads live encounter |
| E-03 | 4 | Structured drug identity (ingredient, strength, form, catalogue id) | IC | `DrugProduct`, `DrugProductIngredient`, `EncounterMedication.drugProductId`; free text allowed (`drugUnverified`); no national code mapping |
| E-04 | 4 | Per-market drug dataset (Egypt) with import and version | FV | `clinical/drug-dataset-import.service.ts`, `DrugDatasetVersion`, `clinical/drug-catalog.integration.test.ts`; reference catalogue feed ADR-063 |
| E-05 | 5 | Practitioner verification states and review queue | IC | `ClinicianVerification` (UNVERIFIED, PENDING, VERIFIED, REJECTED, EXPIRED), `clinician-verification/*`, tests `on03`, `pa03`, `prsop-prver`. No SUSPENDED or REVOKED state |
| E-06 | 5 | Licence number, specialty, expiry, periodic re-verification | FV | `ProfessionalRegistration`, `profession-reverification.scheduler.ts`, `profession-verification.node.test.ts` |
| E-07 | 5 | Verification enforced at signing and prescribing | DF | `encounters.service.ts` finalize and `scope.guard.ts` do not read `ClinicianVerification`; only listing gate `kiorex-marketplace-gate.ts` |
| E-08 | 5 | Live check against the national syndicate or regulator register | EX | Manual document review only (`verification-review-policy.ts`); no registry client; needs regulator access |
| E-09 | 5 | Prescriber identity visible to the pharmacist (name, licence, badge) | DF | Pharmacy stores placeholder `Clinic prescriber xxxxxx` / `KIORLY:<id>` (`prescriptions.service.ts` intakeEvent); event lacks name and licence |
| E-10 | 5 | Pharmacy-side prescriber directory with pharmacist verification (paper Rx) | FV | `Prescriber` model, `test/rx-suite.e2e.test.ts` |
| E-11 | 6 | Issuance field set (dose, route, frequency, duration, instructions) | IC | `EncounterMedication` has them; no quantity or pack count, refills, validity date, diagnosis link, Rx number, patient age or weight, priority, controlled flag |
| E-12 | 6 | Structured sig and Arabic sig | IC | `clinical/rx-sig-ar.ts`; sig is free text pieces |
| E-13 | 6 | Prescribing scope by profession (nurse, physio cannot prescribe) | FV | `scope-of-practice/*`, `prsop-scope-contract.integration.test.ts`, `scope-of-practice.node.test.ts` |
| E-14 | 6 | Multi-medication Rx per visit | FV | `encounters/encounter-prescription-multi.integration.test.ts` |
| E-15 | 6 | Controlled-drug issuance rules (separate form, limits, duplicate copy) | MS | No controlled flag on Clinic lines; Pharmacy blocks controlled ordering only (KPRX05) |
| E-16 | 7 | Content hash of the canonical Rx | MS | No hash of Rx content in any repo (only token hash and file `sha256` for uploads) |
| E-17 | 7 | Trust level 1: platform attestation (who signed, when) | IC | `signedAt`, `signedByUserId`, `EncounterAmendment` trail; mutable and unsigned |
| E-18 | 7 | Trust level 2: server-side digital signature with a managed key (KMS/HSM) | MS | Infra KMS is for DB encryption only (`infra/tofu/modules/database/aws/main.tf`); no signing adapter; cloud-agnostic key interface absent |
| E-19 | 7 | Trust level 3: practitioner-bound signature (own key, device or step-up auth) | MS | Passport passkeys exist for login (`kiorex-account/config/idp.json`) but not tied to signing |
| E-20 | 7 | Trust level 4: national or qualified e-signature or regulator registration | EX | Requires regulator or trust-service provider; none integrated; Egypt, KSA, UAE schemes differ |
| E-21 | 7 | Offline-verifiable signature (public key or JWKS, no call home) | MS | No signature; verification always hits the issuing host |
| E-22 | 8 | Clinic QR with opaque random token, hashed at rest, TTL, view count | IC | `rx-verification-token.ts`; `PrescriptionVerificationToken`; TTL from market pack `clinicalConfig.rxVerification.tokenTtlDays` (default 14) |
| E-23 | 8 | Token revocation | DF | `revokedAt` never written (grep `revokedAt` in `clinics-management/apps/api/src`) |
| E-24 | 8 | Kiorex HMAC token (`kxrx1`) | DF | `kiorex-platform/apps/api/src/records/rx.ts`: never expires, not pharmacy-bound, dev default secret in `common/config.ts:77` | **[Kiorex side fixed 29 Nov 2026 (kxrx2: expiry, purpose/pharmacy binding, revocation, fail-closed secret)]**
| E-25 | 8 | PHI-minimal public verification view | FV | `rx-print.ts` toVerificationView (patient initials only); `cl03-rx-share.integration.test.ts` "verification page shows no more PHI" |
| E-26 | 8 | One verification endpoint and portal (verify.kiorex.com) usable by any pharmacy | MS | Two endpoints (Clinic public route, Kiorex `/rx/verify`); host absent from `_docs/registry/service-url-registry.yaml` |
| E-27 | 8 | Rate limiting, enumeration and replay protection on public verify | MS | No throttle on `PublicRxVerifyController` or Kiorex `rx/verify`; no test | **[Kiorex side fixed 29 Nov 2026 (throttle, uniform answers, access log, tests)]**
| E-28 | 9 | Patient receives Rx (WhatsApp PDF link with approved template, consent check) | MK | `rx-share.service.ts` sendToPatient; messaging is mock-first (CLAUDE.md); document-header template held until DPO/CMO OD-02 (KX-24) |
| E-29 | 9 | Patient vault copy with QR in Kiorex app and web | IC | `records/vault.controller.ts`, `apps/web/src/components/PrescriptionCard.tsx`, `pages/RecordDetailPage.tsx`; shows items only when the clinic sent them |
| E-30 | 9 | Patient consent to share Rx with a pharmacy, revocable | IC | Scope-level `PRESCRIPTIONS` record share (`marketplace/record-share.service.ts`, `RECORD_SHARE_REVOKED`); not per prescription or per pharmacy |
| E-31 | 9 | Patient chooses a pharmacy or shares a code with any pharmacy | MS | Handoff goes to "Pharmacy via Kiorex" generically (`PrescriptionIssued`); no per-pharmacy targeting or patient-held share code |
| E-32 | 10 | Lifecycle states (draft, issued, active, partially dispensed, dispensed, expired, cancelled, revoked, superseded) | IC | Clinic: encounter DRAFT/FINALIZED/AMENDED only; Pharmacy `RxStatus` (RECEIVED..TRANSFERRED_OUT); Kiorex ACTIVE/REVOKED. No shared machine |
| E-33 | 10 | Doctor cancels or supersedes an issued Rx and downstream copies update | MS | No endpoint; amend does not notify Pharmacy or Kiorex |
| E-34 | 10 | Expiry computed from issuer policy | DF | Hardcoded 30 days (`DEFAULT_RX_VALIDITY_DAYS`) in Pharmacy; not carried by the event |
| E-35 | 11 | Pharmacist validation queue, urgent first | FV | `verificationQueue`, `test/rx-suite.e2e.test.ts` |
| E-36 | 11 | Pharmacist sign-off enforced in the database | FV | `Dispensing` CHECK (migration), `test/rx-dispense.e2e.test.ts` golden flow |
| E-37 | 11 | Safety checks (interaction, allergy, duplicate therapy, dose, pregnancy, renal) before sign-off | IC | `modules/prescriptions/safety/rx-safety-engine.ts` + tests; rules are SYNTHETIC starter data pending clinical pharmacist review (NH-PH-009) |
| E-38 | 11 | Substitution with pharmacist decision and patient consent | FV | `dispensing.service.ts` ~104-118; `rx-dispense.e2e.test.ts` substitution |
| E-39 | 11 | Partial dispense with balance owed | FV | `prescriptions.service.ts` balance/partialFills; `rx-suite.e2e.test.ts` partial fill |
| E-40 | 11 | Refills (limits, interval, early reason, reminders, controlled never) | IC | `refills.service.ts`, `rx-suite.e2e.test.ts`; refill authority is set by pharmacy staff at intake, not carried from an e-Rx |
| E-41 | 11 | Duplicate-dispense prevention inside one pharmacy | DF | check at draft, increment at completion, no lock or conditional update (`dispensing.service.ts` ~101 vs ~333) |
| E-42 | 11 | Duplicate-dispense prevention across pharmacies and across channels | MS | No shared ledger of dispenses; Kiorex token never marks used |
| E-43 | 11 | Controlled-substance register, ID capture, countersign | IC | `ControlledRegisterEntry`, `ControlledSubstanceLogEntry`, `ControlledCountersign`, stop-ship tests; per-country schedule limits not market-driven |
| E-44 | 11 | Rx transfer between pharmacies | IC | `RxTransfer`, `transfers.service.ts`, test; local record only, counterparty not notified electronically |
| E-45 | 11 | Dispense result returned to the issuer and patient | MS | No event Pharmacy to Clinic; `DispenseCompleted` goes to Kiorex for marketplace orders only |
| E-46 | 12 | Marketplace order with Rx: validate token, pharmacist validation before acceptance | FV | `kiorex-platform/.../pharmacy.service.ts` createOrder/submit; `kiorly-pharmacy/.../marketplace.service.ts` validatePrescription (KPMKT04); `marketplace.e2e.test.ts` |
| E-47 | 12 | Rx drives the basket (lines come from the Rx, match to stocked products, availability across pharmacies) | MS | Cart is SKU based with `prescriptionRecordId` attached (`PharmacyCart`); J4 "Rx to nearby stock" not built |
| E-48 | 12 | Rx lines of a Kiorex order reflect the signed Rx | DF | Marketplace creates Pharmacy `Prescription` lines from the ordered SKUs, not from the Rx (`marketplace.service.ts` ~144-147) | **[Kiorex side fixed 29 Nov 2026 (intent carries signed lines; Pharmacy consumption pending)]**
| E-49 | 12 | Controlled medicines never orderable on Kiorex | FV | `pharmacy.service.ts` line 87, Pharmacy ingest reject, stop-ship tests |
| E-50 | 13 | Pharmacy receives e-Rx by event, idempotent, consent-gated | FV | `rx-dispense.e2e.test.ts` (dedupe, consent token stored as hash) |
| E-51 | 13 | Standalone Pharmacy can receive an e-Rx without Kiorex | MS | Webhook returns 403 STANDALONE_MODE by design (`rx-suite.e2e.test.ts` last case); only paper, manual, transfer |
| E-52 | 13 | Inventory linkage (ATP, FEFO reservation, recall block, stock decrement on sign-off) | FV | `dispensing.service.ts`, `inventory-suite.e2e.test.ts`, `rx-dispense.e2e.test.ts` recall case |
| E-53 | 13 | Pharmacist alerted on new Rx | MK | `prescriptions.service.ts` notifyRxWaiting (mock push, `Docs/MOBILE.md`) |
| E-54 | 14 | Paper Rx scan or manual keying | FV | `intakePaper`, `rx-suite.e2e.test.ts` manual entry |
| E-55 | 14 | Patient uploads a paper Rx in Kiorex vault | IC | `records.service.ts` upload (local storage adapter), `KIOREX_UPLOAD` source; no authenticity check |
| E-56 | 14 | OCR or AI extraction of paper Rx | MS | No OCR dependency (grep ocr/textract/vision) |
| E-57 | 14 | Authenticity score, tamper and duplicate detection for external Rx | MS | None |
| E-58 | 15 | Deterministic Rx safety engine (no LLM in the decision) | FV | Clinic `rx-safety-check.service.ts` + `cl02-rx-safety.*` tests; Pharmacy engine + `rx-safety-engine.node.test.ts` |
| E-59 | 15 | AI Rx drafting from consultation (suggest only, clinician confirms) | MK | `clinic-ai/scribe-stt.provider.ts` (mock STT), `clinic-ai.service.ts` draftRx; `assistant` prompt scopes profession |
| E-60 | 15 | AI safeguards for eRx (no autonomous sign, audit, disclosure, model change control) | IC | KX-11 principles and `AI_PROCESSING` consent exist; no eRx-specific AI policy or evaluation set |
| E-61 | 16 | FHIR mapping (MedicationRequest, Practitioner, Patient, MedicationDispense) | MS | No `fhir` reference in any code or contract; `_docs` none |
| E-62 | 17 | Country policy pack, Egypt | IC | Market `clinicalConfig` (token TTL), Egypt profession pack, drug catalogue; validity, refills, controlled schedules and licence formats hardcoded |
| E-63 | 17 | Country policy pack, KSA and UAE | MS | Egypt is the only live market (CLAUDE.md); no KSA or UAE packs; regulator approvals EX |
| E-64 | 18 | Super admin configuration of eRx policy (validity, TTL, refills, schedules, trust-level per market) | MS | Only TTL via market JSON; no UI or API; Kiorex control plane flags exist (`clinic.eprescription_handoff`, `pharmacy.kiorex_orders`, `kiorex.pharmacy_orders` in `kiorex-contracts/flags/catalogue.json`) |
| E-65 | 18 | Maker-checker on eRx policy changes | MS | Maker-checker exists for commissions (`kiorex-platform/apps/api/src/commissions/commission-policy.service.ts`) and market audit second approver (Clinic migration `20270307090000`), not for eRx |
| E-66 | 18 | Feature flags with safety controls never flags | FV | ADR-023/025, `flags/safety-never-flags.json`, `flags-off.e2e.test.ts` |
| E-67 | 19 | Notifications to patient (Rx ready, expiring, refill due) | MK | Clinic template `prescription_ready` (mock), Pharmacy `rx.refill_reminder` (mock WhatsApp, consent-checked, `refills.service.ts`); no Rx-expiry reminder |
| E-68 | 19 | Notifications to doctor (dispensed, refused, safety recall) | MS | None |
| E-69 | 19 | Real provider wiring (WhatsApp templates, SMS, push) | EX | Provider go-live pass pending; approved template ids are `TODO_NEEDS_HUMAN` (`kiorex-platform/apps/api/src/engagement/templates.ts`) |
| E-70 | 20 | Tenant isolation and PHI minimisation tests on eRx | FV | `cl03-rx-share.integration.test.ts`, `tenancy.e2e.test.ts`, Kiorex `rx.unit.spec.ts` |
| E-71 | 20 | Security test suite for forgery, replay, enumeration, token brute force, concurrent dispense | MS | None of these cases exist as tests |
| E-72 | 20 | Audit trail of issue, share, handoff, dispense | IC | Clinic audit actions `RX_VERIFICATION_ISSUED`, `RX_SENT_TO_PATIENT`, `RX_HANDOFF_PHARMACY`; Pharmacy `rx.intake`, `rx.refill`; no tamper-evident chain |
| E-73 | 21 | Cloud-agnostic signing and storage adapters (aws or huawei) | IC | Storage and PSP adapters exist (`platform/adapters/*`, `infra/tofu` aws or huawei switch); no signing or key adapter |
| E-74 | 22 | Doctor UI (compose, safety alerts, print, send, hand off) | IC | `apps/web/src/features/prescriptions/*`, `features/clinical/rx-safety-alerts.tsx`; typecheck-level UI coverage (COMPLETENESS_MATRIX note) |
| E-75 | 22 | Patient UI (vault Rx, QR, share) | IC | Kiorex web and mobile vault; no share-with-pharmacy chooser, no status or balance view |
| E-76 | 22 | Pharmacist UI (queue, validate, dispense, labels, refill, partial) | FV | `kiorly-pharmacy/apps/web/src/pages/RxQueue.tsx`, `RxDetail.tsx`, staff app `pharmacy/rx/*`, `src/__tests__/pharmacy-rx-actions.test.ts` |
| E-77 | 22 | Admin UI (verification review exists; eRx policy and registry console absent) | IC | `platform-verifications.controller.ts`; no eRx console |
| E-78 | 22 | Public verification portal UI for any pharmacy | IC | Clinic `features/prescriptions/public-rx-verify-page.tsx` (Clinic host only); Kiorex `/rx/verify` JSON only |
| E-79 | 23 | Observability (metrics, dashboards, alerts for eRx funnel and failures) | IC | Outbox monitor exists (KXMOP03); no eRx specific metrics |
| E-80 | 24 | Migration plan for existing data (versions, backfill hashes, token reissue) | MS | Not planned; legacy encounters have no snapshot to hash |
| E-81 | Modes | Standalone Clinic works with no Kiorex (print, QR on Clinic host) | IC | Works online; verifiability depends on Clinic host being reachable |
| E-82 | Modes | Standalone Clinic or Pharmacy offline behaviour for eRx | MS | Pharmacy offline is POS only; Rx sign-off and complete are online only (`kiorly/Docs/OFFLINE_SYNC.md`); no offline verify |
| E-83 | Modes | Independent pharmacy on the verification network (no Kiorly Pharmacy product) | MS | No onboarding, auth or claim API for pharmacies outside Kiorly Pharmacy |
| E-84 | Modes | Doctor orders to nurse (home care MAR) from shared Rx | IC | `MedicationOrderShared`, `clinics-management/apps/api/src/nurse/doctor-order.service.ts` (photo upload needs nurse confirmation; shared path stores consent token) |

## 5. Fulfillment (spec section 29): pickup and home delivery

Current state in one line: Kiorex to Kiorly Pharmacy marketplace orders support a PICKUP or DELIVERY choice, a flat delivery fee, a radius and prep time, an `OUT_FOR_DELIVERY` hand-over state, partial-fulfilment refunds and a pharmacist-signed dispense. Everything that makes delivery operable (couriers, proof, failure handling, pickup security, COD, standalone orders) is absent.

| Id | Capability | Class | Evidence and note |
|---|---|---|---|
| F-01 | Per-branch opt-in to marketplace, radius, opening hours, prep time, SLA, coordinates | IC | `kiorly-pharmacy/apps/api/prisma/schema.prisma` `BranchMarketplaceSetting` ~1271; `marketplace.service.ts` putSetting; web `pages/KiorexConnect.tsx` |
| F-02 | Mode per branch (pickup only, delivery only, both), suspension toggle, holidays, pickup hours separate from delivery hours, scheduled, same-day, express slots | MS | Pickup is hardcoded true, delivery enabled when radius greater than 0 (`marketplace.service.ts` ~343); one opening-hours JSON |
| F-03 | Fees: fixed fee, distance fee, free-over threshold, minimum order | IC | One tenant-wide flat fee `settings.kiorexDeliveryFeeMinor` (`marketplace.service.ts` ~337, ~385); no distance, threshold or minimum |
| F-04 | Payment methods per pharmacy (prepay, COD, cash on pickup) | MS | Order intent literal `prepaid: true` (`kiorex-platform/.../pharmacy.client.ts`); `KiorexOrder.prepaid` defaults true; no COD path |
| F-05 | Medicine-specific delivery restrictions (cold chain, controlled, age, in-person ID, counselling) | IC | Controlled blocked from Kiorex entirely (FV); `ColdChainReading` is inventory only; no per-item delivery rule or counselling gate |
| F-06 | Config editable without redeploy and synced to Kiorex | IC | Editable via API and UI (FV); Kiorex pulls `GET /pharmacies` (`pharmacy.client.ts`), no push or change event, no maker-checker for Kiorex-side overrides |
| F-07 | Order never marked dispensed on order, payment or preparation | FV | Kiorex moves to DISPENSED only on `DispenseCompleted` with pharmacist sign-off (`pharmacy.service.ts` onPartnerEvent ~289); `marketplace.e2e.test.ts` |
| F-08 | Stock reservation at acceptance | FV | `marketplace.service.ts` ~201 reserves lots through a Dispensing; cancel releases (~300) |
| F-09 | Ready-for-pickup notification | MK | `PHARMACY_ORDER_READY` (`engagement/templates.ts`, id `TODO_NEEDS_HUMAN`), Pharmacy WhatsApp mock |
| F-10 | Secure pickup (QR or OTP), representative pickup with ID, pickup expiry and restock, partial pickup | MS | No pickup code model; `HandoffCode` in Pharmacy is for Passport sign-in hand-off, unrelated |
| F-11 | Delivery address capture and coverage validation (radius, polygon, max distance) | IC | Address stored on cart and order (`PharmacyCart.deliveryAddress`); no distance check or geocoding in Kiorex (`pharmacy/*` grep) |
| F-12 | Delivery fee and ETA quoted before payment | IC | Fee from quote (`quote()`); ETA only optional `estimatedMinutes` at hand-over |
| F-13 | Out for delivery hand-over | FV | `OrderOutForDelivery` event, `markOutForDelivery`, tests in `marketplace.e2e.test.ts`; Kiorex page steps |
| F-14 | Driver assignment, live tracking, ETA updates | MS | No driver, courier or tracking model in any repo |
| F-15 | Proof of delivery (OTP, signature, photo), recipient check | MS | None; DispenseCompleted is the pharmacist's declaration |
| F-16 | Failed, unavailable or refused delivery, reschedule, return to pharmacy, restock rules | MS | None; failed delivery after dispense would have no path |
| F-17 | Cash collection and remittance | MS | None |
| F-18 | Partial delivery and partial fulfilment settlement | IC | Pro-rata refund of unavailable lines and delivery fee policy (`pharmacy.partial_fulfilment`, `policy/policy.calc.ts`, `settlePartial`); manual PARTIAL_REVIEW by ops; no partial delivery drop |
| F-19 | Provider-agnostic delivery layer (own drivers, pharmacy courier, Kiorex network, external last-mile, manual) with quote, book, assign, track, ETA, webhook, cancel, POD, reconcile, fallback; no clinical data to couriers | MS | Adapter pattern with `MODE=mock|real` exists for messaging, PSP, AI (`platform/adapters/*`) but no delivery adapter |
| F-20 | Standalone orders (walk-in, phone, WhatsApp, manual) with delivery and no Kiorex dependency | IC | POS and held carts, pay links, customer accounts exist (`SaleChannel` POS, `PayLink`, `HeldCart`); no order object with fulfilment, address, driver |
| F-21 | Separate coordinated state machines (prescription, order, payment, reservation, dispensing authorisation, fulfilment) | IC | Rx (`RxStatus`), reservation (lot `qtyReserved`), dispensing (`DispensingStatus`), but Kiorex `PharmacyOrder.status` mixes payment and fulfilment; no "dispensing authorisation" concept |
| F-22 | Listed fulfilment states (accepted, preparing, ready, out for delivery, delivered, failed, returned, collected, expired) | IC | Present: RECEIVED, ACCEPTED, PARTIALLY_ACCEPTED, READY, OUT_FOR_DELIVERY, DISPENSED, REJECTED, CANCELLED, EXPIRED. Missing: preparing, delivered distinct from dispensed, failed, returned, collected |
| F-23 | Idempotency, outbox, reconciliation for order and money | FV | Order id as Idempotency-Key, outbox dedupeKey (`marketplace.service.ts`), `refund-partial:<payment>` key, daily reconciliation (Kiorex Pay), `ledger.property.e2e.test.ts` |
| F-24 | Never restore dispensing entitlement from cancel, refund or failed delivery without confirming custody | MS | No entitlement object; today `qtyDispensed` increments only at sign-off so a cancel before sign-off is safe, but there is no rule for post-dispense return |
| F-25 | Country restrictions take priority over commercial settings | IC | Controlled rule wins everywhere (FV); the rest of the rule set (cold chain, age, ID, counselling) is not modelled |
| F-26 | Financial components: subtotal, delivery fee, commission only for marketplace, refund, no double charge | FV | `pharmacy.service.ts` totals, `orderFeeMinor` on fulfilled goods only, `rateSnapshot`, `refundPartial` in one transaction, reconciliation |
| F-27 | Financial components: discounts and tax lines on orders, processing fee split, courier settlement, COD and COP ledgers | MS | Tax display only (no tax authority rule); no courier payable, no COD ledger; discounts exist at POS only |
| F-28 | Pharmacy-side accounting of Kiorex and standalone orders | IC | `Sale` with `KIOREX_PREPAID`, `SettlementEntry`, `WalletEntry`, `Finance.tsx`; delivery fee and courier cost not separated |
| F-29 | Notifications EN and AR across the journey (placed, accepted, ready, pickup code, out for delivery, driver assigned, delivered, failed, rescheduled, refund) | IC | Five Kiorex kinds (`PHARMACY_ORDER_READY`, `_OUT_FOR_DELIVERY`, `_PARTIAL_REFUND`, `_DISPENSED`, `_REJECTED`) with placeholder template ids (MK); the rest MS |
| F-30 | Patient UI: order tracking | IC | `kiorex-platform/apps/web/src/pages/PharmacyOrdersPage.tsx` (steps incl. out-for-delivery) |
| F-31 | Pharmacist UI: order inbox, accept, reject, ready, out for delivery | IC | `kiorly-pharmacy/apps/web/src/pages/Orders.tsx`, staff app mobile routes (`Docs/MOBILE.md` `/kiorex-orders`) |
| F-32 | Driver app or driver view | MS | None (the staff app has Clinic, Nurse, Pharmacy, Lab modules only) |
| F-33 | Super admin: fulfilment policy, courier networks, overrides with maker-checker | IC | Ops can resolve partial orders and re-submit (`/admin/pharmacy/orders/...`); no fulfilment policy console |
| F-34 | Patient pharmacy comparison (price, availability, ETA, fee, distance, rating) | IC | Pharmacy list with fee, radius, prep (`PharmacyDto`); no basket comparison, no ETA ranking |
| F-35 | Multi-branch chain and independent-pharmacy modes | IC | Branch model and per-branch settings exist; independent pharmacies on the verification network have no order channel (see E-83) |

## 6. Interpretation of the 29 section for architecture

Fulfillment depends on three things that do not exist yet: an authoritative Rx balance (E-42), a dispensing entitlement concept (F-24), and a delivery abstraction (F-19). Build them in that order; do not add driver features to the existing `OUT_FOR_DELIVERY` flag-like status before the entitlement rule is defined, otherwise a failed delivery can restore an Rx balance for stock that left the building.

## 7. Recommended architecture (summary; detail and rationale in ERX_BACKLOG.md section 1)

- **Extend the existing domains; do not create a new product or a fourth database.** Add a shared pure library `@kiorex/erx-core` (published like `@kiorly/commerce-kernel`) for canonical form, hashing, signature envelope, token format, lifecycle machine and policy shapes. Each product keeps its own DB (hard rule KX-01).
- **Authoritative record per trust network:** the issuing Clinic (or the issuing system) is authoritative for content and the signature; Kiorex hosts a thin **Rx Registry** module (inside kiorex-platform, no new service) that is authoritative only for what the issuer cannot know: status mirror, line balances and dispense claims across pharmacies. It stores no PHI (hash, ids, status, quantities).
- **verify.kiorex.com** is a public front for the registry; standalone Clinics federate by publishing a signing key set and, optionally, pushing signed status events; pharmacies verify signatures offline and claim balances online (queue and reconcile when offline).
- **Fulfillment** becomes its own bounded module in Pharmacy (fulfilment state machine, pickup code, delivery tasks, courier adapters) mirrored one-way to Kiorex for marketplace orders; Kiorex stays the owner of payment and patient-facing order, Pharmacy the owner of dispensing and fulfilment.
