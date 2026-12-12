# eRx: gap analysis and backlog

eRx is never described as integrated with a national system or legally valid. Signing runbook: `ERX_SIGNING_RUNBOOK.md`. Digital Trust programme (12 Dec 2026, extends and partly supersedes this gap analysis): `digital-trust/README.md`, documentation index `digital-trust/05_DOCUMENTATION_INDEX.md`.

> Consolidated 1 Dec 2026 from 2 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. eRx and Pharmacy Fulfillment: gap analysis (read-only assessment)
2. eRx and Fulfillment: architecture recommendation, phased backlog, founder decisions

---

## eRx and Pharmacy Fulfillment: gap analysis (read-only assessment)

_Former file: `_docs/erx/ERX_GAP_ANALYSIS.md`_

Date: 29 Nov 2026. Method: read-only code and doc survey of every repo in the workspace (no code changed, nothing pulled or reset, no deploys). Evidence is a file path relative to the workspace root `kiorex-v2/`. Nothing here is a founder decision; open decisions are in `ERX_STATUS.md` section 5.

Scope note: the founder spec (modes A-F, sections 4-24 and 29) reached me as a summary, not as the full text. Where a row names a spec concept in my own words (for example "4 trust levels") the mapping is my reading; confirm against the spec when a row is picked up. The "29.12 test list" was not in my brief, so `ERX_STATUS.md` section 4 proposes a list from the rules in the brief and flags it for reconciliation.

Repos read: clinics-management (branch kiorex), kiorex-platform (api, web, ops, mobile), kiorly-pharmacy (uncommitted work by other agents on the catalogue left untouched and not relied on), kiorly-lab (no eRx content), kiorly (staff app), kiorex-account, kiorex-contracts, kiorex-pay-contract (no eRx content), infra (no eRx content), `_docs`.

### 1. Classification key and counts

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

### 2. What exists today (one paragraph per product)

**Kiorly Clinic (clinics-management, branch kiorex).** There is no prescription entity. A prescription is an `Encounter` whose lines are `EncounterMedication` rows (`apps/api/prisma/schema.prisma` ~2376). "Signed" means `Encounter.signedAt` and `signedByUserId` were set when the visit was finalized (`apps/api/src/encounters/encounters.service.ts` ~1196-1204). There is no content hash, no signature and no version: an amended visit changes what the printed and public verification views show. Signed Rx can be printed with a QR, sent as a WhatsApp PDF link, or handed to Pharmacy as a `PrescriptionIssued` outbox event after patient consent (`apps/api/src/clinical/rx-share.service.ts`, `rx-verification-token.ts`, `PrescriptionVerificationToken` model ~4178). Drug catalogue (Egypt dataset, ingredients), interaction/allergy/duplicate safety checks and `rx.prescribe` scope gating (physician and dentist only) exist and are tested.

**Kiorex (kiorex-platform).** Holds a patient-vault copy of a shared Rx (`SharedRecord` kind PRESCRIPTION) and issues its own stateless HMAC token `kxrx1.<recordId>.<mac>` (`apps/api/src/records/rx.ts`); `GET /rx/verify?t=` answers validity, clinic id, signed date (`records.service.ts` verifyRx). The marketplace pharmacy order flow (cart, order, payment capture, Rx validation call, partial-fulfilment settlement, commission snapshot) is built and reconciled (`apps/api/src/pharmacy/pharmacy.service.ts`).

**Kiorly Pharmacy (kiorly-pharmacy).** The most complete eRx consumer: `Prescription`, `PrescriptionLine` (with `qtyDispensed`), `Prescriber` directory, `RxRefill`, `RxTransfer`, `Dispensing` with DB-enforced pharmacist sign-off, FEFO lot reservation, six safety checks, substitution rules, controlled register, paper and manual intake, verification queue, partial fills, refills with reminders, label printing. e-Rx intake from the Clinic event is consent-gated and idempotent (`apps/api/src/modules/prescriptions/prescriptions.service.ts` intakeEvent). Standalone tenants get 403 STANDALONE_MODE on the e-Rx webhook.

**Kiorly staff app (kiorly).** Clinic prescriptions screen and Pharmacy Rx list and detail screens exist (`app/(tabs)/(more)/clinic/prescriptions.tsx`, `pharmacy/rx/*`); Rx sign-off and complete are online-only by design (`Docs/OFFLINE_SYNC.md`).

**Kiorex Passport (kiorex-account).** Prescription data is explicitly a forbidden token claim (`config/idp.json` forbiddenClaims). No eRx role.

**Contracts (kiorex-contracts).** Events `PrescriptionIssued` (items carry no pack quantity, no refills, no validity, no licence, no hash or signature), `PRESCRIPTION_SHARED`, `RECORD_SHARE_REVOKED`, `MedicationOrderShared`, `OrderReady`, `OrderOutForDelivery`, `OrderRejected`, `DispenseCompleted`. There is no event that flows Rx state (revoked, cancelled, dispensed, balance) back to the issuer or to a registry.

**Lab, pay-contract, infra, Passport:** no eRx content. Infra has KMS for database encryption only (`infra/tofu/modules/database/*`); no signing key.

### 3. Findings: headline defects and gaps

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

### 4. Capability classification (eRx, spec sections 4-24)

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

### 5. Fulfillment (spec section 29): pickup and home delivery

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

### 6. Interpretation of the 29 section for architecture

Fulfillment depends on three things that do not exist yet: an authoritative Rx balance (E-42), a dispensing entitlement concept (F-24), and a delivery abstraction (F-19). Build them in that order; do not add driver features to the existing `OUT_FOR_DELIVERY` flag-like status before the entitlement rule is defined, otherwise a failed delivery can restore an Rx balance for stock that left the building.

### 7. Recommended architecture (summary; detail and rationale in ERX_STATUS.md section 1)

- **Extend the existing domains; do not create a new product or a fourth database.** Add a shared pure library `@kiorex/erx-core` (published like `@kiorly/commerce-kernel`) for canonical form, hashing, signature envelope, token format, lifecycle machine and policy shapes. Each product keeps its own DB (hard rule KX-01).
- **Authoritative record per trust network:** the issuing Clinic (or the issuing system) is authoritative for content and the signature; Kiorex hosts a thin **Rx Registry** module (inside kiorex-platform, no new service) that is authoritative only for what the issuer cannot know: status mirror, line balances and dispense claims across pharmacies. It stores no PHI (hash, ids, status, quantities).
- **verify.kiorex.com** is a public front for the registry; standalone Clinics federate by publishing a signing key set and, optionally, pushing signed status events; pharmacies verify signatures offline and claim balances online (queue and reconcile when offline).
- **Fulfillment** becomes its own bounded module in Pharmacy (fulfilment state machine, pickup code, delivery tasks, courier adapters) mirrored one-way to Kiorex for marketplace orders; Kiorex stays the owner of payment and patient-facing order, Pharmacy the owner of dispensing and fulfilment.

---

## eRx and Fulfillment: architecture recommendation, phased backlog, founder decisions

_Former file: `_docs/erx/ERX_BACKLOG.md`_

Companion to `ERX_STATUS.md` (row ids E-nn and F-nn refer to it). Date 29 Nov 2026. Sizes: S up to 2 days, M 3 to 5 days, L 1 to 2 weeks, XL over 2 weeks of one agent. Nothing here is built or deployed; it is a plan. Standing rules apply to every item: no deploys, Clinic changes go to both `kiorex` and `main` (with `[skip ci]` on main), mock providers by default, no PHI in logs or analytics, no tax-authority integration, bilingual AR/EN strings, no invented legal or clinical wording (use `TODO_NEEDS_HUMAN` placeholders).

### 1. Architecture recommendation

#### 1.1 Extend, do not add a service
The rule "products never share a DB or import each other's source" (KX-01) and "no new service" (growth ADRs) point to: a shared published library plus per-product modules.

1. **`@kiorex/erx-core`** (new package, own repo or inside `kiorex-contracts/consumer`; decision D-12). Pure TypeScript, no I/O: canonical JSON (RFC 8785 style) of an `ErxDocument`, SHA-256 content hash, signature envelope (JWS compact, `kid`), compact QR payload, token format, lifecycle state machine, line-balance arithmetic, policy shapes, FHIR mappers (later). Published like `@kiorly/commerce-kernel` and consumed by Clinic, Pharmacy and Kiorex. Contracts (JSON Schemas for events) stay in `kiorex-contracts`.
2. **Clinic** gains a real `Prescription` aggregate (new tables `Prescription`, `PrescriptionVersion`, `PrescriptionLine`, `PrescriptionSignature`), created from the encounter at sign time as an immutable snapshot. `EncounterMedication` stays the drafting surface. The existing token table is kept and gains revocation writers.
3. **Kiorex** gains an **Rx Registry** module in `kiorex-platform/apps/api/src/erx-registry` (modular monolith, own tables in the Kiorex DB): `RegistryRx` (id, issuer, contentHash, kid, status, validity, line quantities, refills), `RegistryClaim` (pharmacy, line, qty, state), `RegistryEvent` (append-only, hash-chained). No PHI beyond an opaque patient reference; patient identity stays with the issuer and is only released to a pharmacy that presents a valid token and consent.
4. **Pharmacy** extends the existing `Prescription` intake to accept a signed `ErxDocument`, verify signature and status, claim line balances before dispensing, and report results. A new `fulfilment` module owns pickup and delivery.

#### 1.2 Where the authoritative record lives
| Trust network | Content and signature (authoritative) | Status and balances (authoritative) | Copies |
|---|---|---|---|
| Kiorly network (Clinic issues, any pharmacy dispenses) | Issuing Clinic (DB plus signed snapshot) | Kiorex Rx Registry | Kiorex vault copy (patient), Pharmacy working copy |
| Standalone Clinic, no Kiorex | Issuing Clinic | Clinic (issuer-local status; pharmacies verify the signature offline, claim online only if the clinic runs a claim endpoint, otherwise paper-style local tracking with a warning) | Pharmacy working copy |
| Standalone Pharmacy, paper or external Rx | The pharmacy's own intake record (clinical authority is the paper) | The pharmacy | none; duplicate protection is local plus optional registry lookup by external fingerprint |
| Independent pharmacy on the verification network | Issuer (as above) | Kiorex Rx Registry through the verification portal or a light API client | Local working copy if they use their own software |
| External national scheme (if one exists in a market) | The scheme | The scheme, adapter in the registry (EX) | mirror only |

Rule: signature authority never moves; balance authority is single per network. Offline pharmacies may dispense on a verified signature and a cached status, mark the dispense `OFFLINE_CLAIM`, and reconcile later; double-dispense found at reconciliation raises an alert (decision D-6 on whether offline dispensing is allowed for chronic and controlled Rx).

#### 1.3 Federation of verify.kiorex.com, standalone Clinic and Pharmacy
- QR carries a compact payload `{v, rxId, issuer, hash, kid, exp}` plus a short opaque token, not patient data. A pharmacy can (a) verify the signature offline against the issuer key set (JWKS) it fetched earlier, (b) ask `verify.kiorex.com` for status and balance by `rxId`.
- Key directory: Kiorex publishes JWKS for Kiorly Clinics (keys held in KMS per market, rotated, `kid` per clinic or per practitioner depending on trust level). A standalone Clinic with no Kiorex publishes its own JWKS at its own host; the verification portal can proxy lookups for known issuers.
- Status push: issuer to registry events `RxIssued`, `RxAmended` (supersede), `RxCancelled`, `RxExpired`; pharmacy to registry `RxClaimed`, `RxDispensed`, `RxClaimReleased`. All idempotent on eventId, HMAC signed like the existing Kiorex partner scheme.
- Public portal rules: no PHI, throttled, one-time reveal of line detail only to an authenticated pharmacy (Passport pharmacy account) or to the patient's token; enumeration-resistant (token entropy at least 128 bits, constant-time compare, uniform errors).
- Trust levels (my mapping, confirm against spec section 7): L1 platform attestation (exists), L2 server signature with managed key (KMS adapter, aws or huawei), L3 practitioner-bound signature (step-up passkey or hardware key per signature), L4 national or qualified signature (EX). The registry accepts any level and each market policy states the minimum per drug class.

#### 1.4 Alternatives considered
New standalone eRx microservice: rejected (violates no-new-service direction, adds a fourth DB and a cross-product coupling that the standalone products must not depend on). Keep Clinic as the only verifier: rejected (cannot prevent cross-pharmacy duplicates, and independent pharmacies have no entry point). Put the registry in Passport: rejected (Passport must carry no clinical data, `forbiddenClaims`).

### 2. Phased eRx backlog

Dependencies use item ids. "Repo owner" is the single agent that may edit those paths; cross-repo needs go through the contract item first. Pharmacy and Lab trees currently have uncommitted work from other agents (catalogue maintenance in Pharmacy); items touching `kiorly-pharmacy` must rebase on that work and avoid `prisma/schema.prisma` conflicts by coordinating migrations by timestamp.

#### Phase 0: stop the bleeding (no new architecture; start immediately; all independent)
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P0-1 | **[DONE in Clinic code 29 Nov 2026, not deployed; see clinics-management/Docs/ERX_P0_CLINIC.md]** Revoke verification tokens on amend and on cancel; write `revokedAt`; show "superseded" in public view; tests | E-23, E-33 | clinics-management (both branches) | S | none |
| P0-2 | **[DONE in Clinic code 29 Nov 2026 behind setting erx.require_verified_prescriber (OFF for existing orgs, ENFORCE for new, WARN mode); not deployed]** Block signing and `rx.prescribe` for clinicians not VERIFIED for their profession (market-pack option for grace); owner and legacy accounts handled; 403 code `PRACTITIONER_NOT_VERIFIED`; contract test | E-07 | clinics-management | M | none |
| P0-3 | **[DONE in Pharmacy code 29 Nov 2026 (row lock at draft, atomic conditional increment plus Rx lock at completion, DB CHECK NOT VALID, concurrency e2e); not deployed; see kiorly-pharmacy/Docs/ERX_P0.md]** Concurrency-safe Rx line balance: conditional update `qtyDispensed + n <= quantity` at completion, row lock on Rx lines at draft, test with parallel dispensings | E-41 | kiorly-pharmacy api | S | none |
| P0-4 | **[Clinic side DONE 29 Nov 2026 (throttle, uniform 404, access log); Kiorex side open]** Fail closed when `RX_VERIFY_HMAC_SECRET` is the dev default outside local; throttle public verify routes in Clinic and Kiorex; add forgery, replay and enumeration tests | E-24, E-27, E-71 | kiorex-platform api (Kiorex side), clinics-management (Clinic side) | S | none |
| P0-5 | **[Clinic half DONE 29 Nov 2026: snapshot-sourced events, contracts 1.15.0 vendored, per-version hand-off; Pharmacy half open; not deployed]** **Contracts 1.15.0 DONE (tag v1.15.0, vendored in kiorex-platform; Kiorex vault consumes and stores quantity, validity, prescriber); Pharmacy side DONE 29 Nov 2026 (stores prescriber, facility, validUntil, quantitySource; UNSPECIFIED forces pharmacist review; not deployed); Clinic emit pending.** Carry prescriber name and licence number in `PrescriptionIssued` additively (contracts minor), Pharmacy stores them instead of placeholders | E-09 | kiorex-contracts, then clinics-management, then kiorly-pharmacy | M | contract first |
| P0-6 | **Kiorex side DONE 29 Nov 2026 (order intent carries `prescription.lines`, `validUntil`, `prescriber` from the signed vault copy, additive); Pharmacy side DONE 29 Nov 2026 (Rx lines from `prescription.lines`, SKU-not-on-Rx refused, verify with `p=<pharmacyId>`; not deployed).** Marketplace order Rx lines taken from the shared Rx content when the vault copy has items, not from SKUs | E-48 | kiorly-pharmacy api, kiorex-platform api | M | P0-5 |

#### Phase 1: eRx core, snapshot and signing (foundation)
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P1-1 | ADR "eRx domain, trust levels, registry" (Proposed) and spec freeze of `ErxDocument` v1 fields, states, token | E-01, E-02, E-32 | workspace `_docs/adr` | M | founder D-1..D-5 |
| P1-2 | **[erx-core 0.3.0 and 0.4.0 added (30 Nov 2026, 51 tests, tags v0.3.0 and v0.4.0 on `mshall/kiorex-erx-core`): detached JWS, `verifyRxSignature`, `handoffContentDigest`, `HuaweiKmsSigner`, JWKS publication and rotation helpers, `JwksCache`, `retainUntil`; consumed by Clinic, Platform and Pharmacy; earlier: 0.1.0 canonical JSON, digest, kxrx2 token, QR payload, lifecycle machine, validity and balance rules, controlled-drug rules, ES256 JWS and RxSigner; 0.2.0 the 14 day default and the trust policy; the `ErxDocument` type and FHIR are not built; not deployed]** `@kiorex/erx-core` v0: canonical JSON, hash, JWS envelope, compact QR payload, lifecycle machine, balance math, golden vectors | E-01, E-16 | new package (owner: erx-core agent) | L | P1-1 |
| P1-3 | **[PARTLY DONE 30 Nov 2026: contracts 1.16.0 tag v1.16.0 adds `PrescriptionCancelled` and `PrescriptionSuperseded` (additive), vendored in platform and pharmacy; `ErxDocument`, registry events and the registry/verify OpenAPI wait for P1-1 and D-1..D-5; no emitter or consumer yet]** Contracts 1.16.0 (1.15.0 was used by P0-5): `ErxDocument` schema, events `RxIssued` (v2 of PrescriptionIssued, additive), `RxStatusChanged`, `RxClaimed`, `RxDispensed`, `RxClaimReleased`, OpenAPI for registry and verify | E-45 | kiorex-contracts | M | P1-1 |
| P1-4 | Clinic: `Prescription` aggregate with immutable versions, created at sign; amend creates a new version and supersedes; backfill of existing signed encounters (hash only, trust level L1 "legacy") | E-02, E-17, E-80 | clinics-management | L | P1-2 |
| P1-5 | **[BUILT IN CODE 30 Nov 2026, ALL OFF BY DEFAULT, NO KEY, NOT DEPLOYED (LLM_HANDOFF 40, `ERX_SIGNING_RUNBOOK.md`): `RxSigner` with `LocalDevSigner`, `AwsKmsSigner`, `HuaweiKmsSigner` (injected clients, selected by `ERX_SIGNER`); Clinic additive migration (`PrescriptionSignature` one detached ES256 JWS per snapshot version with 10 year `retainUntil`, `ErxSigningKey` public keys with rotation), the sign-off hook (signs the snapshot digest and the hand-off content digest inside the sign-off transaction; with `ERX_TRUST_ENFORCE` a failure refuses the sign-off, otherwise the Rx stays L1), `GET /.well-known/kiorex-erx/jwks.json` (public keys only, cacheable, 404 until `ERX_JWKS_ENABLED`), contracts 1.22 and 1.24 `signature` on PrescriptionIssued. NOT done: the real KMS key (human, paid), the cloud SDK packages, Huawei SDK class names unconfirmed against the real package, L3 and L4]** Clinic: `RxSigner` adapter (interface), implementations `local-dev` (file key), `aws-kms`, `huawei-kms`; per-market key policy; JWKS endpoint | E-18, E-21, E-73 | clinics-management (adapter) | L | P1-2 |
| P1-6 | **[BUILT AND VALIDATED 30 Nov 2026, NEVER APPLIED: `infra/tofu/modules/erx_signing_kms/{aws,huawei}` (same interface; AWS `ECC_NIST_P256` SIGN_VERIFY with a key policy that lets only the Clinic API role sign and only the break-glass role disable or schedule deletion; Huawei `EC_P256` with a sign-only grant), optional wiring in `modules/stack` (`erx_signing.enabled`, default false, no diff for existing envs); `tofu validate` ok for both modules, both examples, the stack and the three env roots; `tofu plan` of the AWS example: 2 to add (key and alias); Huawei plan needs real read-only credentials (the provider authenticates when configured), a human step]** Infra: KMS signing key modules in tofu for aws and huawei (asymmetric, sign only, rotation, key policy). Plan and validate locally only | E-18, E-73 | infra | M | P1-5 interface |
| P1-7 | **[PARTLY DONE 30 Nov 2026: Clinic visit form has quantity, unit and refills (EN/AR, RTL, as entered, never derived) on top of the existing API; Pharmacy staff app confirms an unstated quantity (Pharmacy web already did); NOT done: validity field, diagnosis link, controlled flag, structured sig; not deployed]** Quantity, refills, validity, diagnosis link, controlled flag on Clinic issuance (UI and API); structured sig | E-11, E-12, E-15 | clinics-management api and web | L | P1-4 |

#### Phase 2: registry, verify portal, one verification path
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P2-1 | Kiorex Rx Registry module: tables, ingest of issuer events, claim API (reserve, confirm, release with TTL), append-only event chain | E-42, E-45 | kiorex-platform api | XL | P1-3 |
| P2-2 | Verify portal (public, throttled, bilingual) and pharmacy login view; new host entry in the registry yaml by the founder (decision D-9) | E-26, E-78 | kiorex-platform web | L | P2-1 |
| P2-3 | Replace Kiorex `kxrx1` token by registry tokens (keep old tokens verifying for a deprecation window); Kiorex vault shows status and balance | E-24, E-29, E-75 | kiorex-platform api and web, mobile | M | P2-1 |
| P2-4 | **[CONSUMER HALF DONE 30 Nov 2026 for the vault: the Kiorex records module consumes `PrescriptionCancelled/Superseded` (`SharedRecord.rxState`, tokens revoked, no new token, order refused, verify answers REVOKED); 11 integration tests; NOT done: Clinic emitting RxIssued/RxStatusChanged to Kiorex, QR pointing to the portal, and a Kiorex relay of Clinic events to Pharmacy (DONE 30 Nov 2026, see the eRx relay line under P3-2 and LLM_HANDOFF 36)]** Clinic: emit RxIssued, RxStatusChanged to Kiorex when connected; QR now points to the portal when connected and to the Clinic host otherwise | E-81, E-26 | clinics-management | M | P1-4, P2-1 |
| P2-5 | **[CHOSEN-PHARMACY HALF DONE 30 Nov 2026 (LLM_HANDOFF 37); NOTIFICATIONS ADDED 30 Nov 2026 (LLM_HANDOFF 40): the patient is told when the choice is recorded or changed (`RX_PHARMACY_CHOSEN` and `RX_PHARMACY_CHANGED`, flag `ERX_PATIENT_NOTICES`, off) and the prescribing doctor is told through the Clinic (`PrescriptionPharmacyChosen`, contracts 1.23.0, flag `ERX_CLINIC_NOTICES`, off); the patient mobile app already has the pharmacy-choice screen (commit df00caa) and push taps for the new kinds open the records list; not done: patient-held code, switching back to a withdrawn pharmacy, automatic reject and refund]** Patient sharing: share to a chosen pharmacy or via patient-held code; per-prescription consent; revoke | E-30, E-31 | kiorex-platform api, web, mobile; clinics-management (consent emit) | L | P2-1 |
| P2-6 | **[EVENT HALF AND DOCTOR NOTICES DONE 30 Nov 2026: Clinic emits `PrescriptionCancelled` and `PrescriptionSuperseded` (LLM_HANDOFF 34) and now writes in-app notices for the prescribing doctor when somebody else cancels or amends their prescription (`ErxNotice`, `GET /erx-notices`, shown on the visit's prescription panel EN/AR, flag `ERX_DOCTOR_NOTICES`, off); the patient is told by Kiorex (`RX_CANCELLED`, `RX_SUPERSEDED`, flag `ERX_PATIENT_NOTICES`, off), so nobody gets two]** Doctor cancel and supersede UI and API; notification to doctor on dispense, refusal | E-33, E-68 | clinics-management | M | P2-4 |

#### Phase 3: Pharmacy dispensing on the registry
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P3-1 | **[LIFECYCLE HALF DONE 30 Nov 2026: Pharmacy consumes `PrescriptionCancelled/Superseded` on the signed webhook (row-locked, idempotent, duplicate-safe, out-of-order safe, completed dispenses never rewritten and flagged `needsReview`, dispensing blocked at draft, sign-off and completion); 7 unit + 8 e2e tests; PHARMACIST SCREENS DONE 30 Nov 2026 (Pharmacy `0fa1257`, staff app `57ee97f`: Needs review queue, resolve with a note, explicit release of open reservations, banner on Rx detail, staff-app indicator; see LLM_HANDOFF 35); NOT done: signed `ErxDocument` intake, validity replacement (D-4), registry claim; not deployed]** Intake of signed `ErxDocument` (verify signature, hash, status, validity, refills from issuer) replacing default 30-day validity; reject on mismatch | E-09, E-34, E-40 | kiorly-pharmacy api | L | P1-3, P2-1 |
| P3-2 | **[FIRST HALVES DONE 30 Nov 2026 (LLM_HANDOFF 36, 37); SIGNATURE VERIFICATION ADDED 30 Nov 2026 (LLM_HANDOFF 40): the Pharmacy verifies the Clinic's detached JWS at intake against a trusted key set (`ERX_TRUSTED_JWKS_URLS` or pinned) and the content received, stores `erxSigStatus` and the computed `erxTrustLevel`, shows it on the Rx detail, and refuses sign-off and completion below the policy when `ERX_TRUST_ENFORCE` is on (controlled never passes); relay metrics (`/admin/rx-relay/metrics`, `/metrics.prom`); the consent token of a relayed hand-off can be checked with Kiorex (`CONSENT_REGISTRY=kiorex`, item 9); not done: Kiorex reports L1 for marketplace tokens]** Claim-before-dispense and release-on-cancel against the registry; offline queue and reconciliation; duplicate alert | E-41, E-42, E-45, E-82 | kiorly-pharmacy api | L | P2-1 |
| P3-3 | Standalone Pharmacy intake by QR scan or code without Kiorex (verification network client mode) | E-51, E-83 | kiorly-pharmacy api and web | L | P2-1, decision D-7 |
| P3-4 | Independent pharmacy onboarding to the network (Passport account, licence check, API key or portal only) | E-83 | kiorex-platform (partner onboarding), kiorex-account | L | P2-2, D-7 |
| P3-5 | Rx-driven basket: from an Rx, match lines to stocked products and show availability per pharmacy | E-47 | kiorex-platform api and web, kiorly-pharmacy api | L | P0-6 |
| P3-6 | Staff app: scan QR, claim, dispense, partial and refill on the new flow | E-76 | kiorly (staff app) | M | P3-2 |
| P3-7 | Pharmacy safety rules reviewed by a clinical pharmacist (NH-PH-009) and rule versioning | E-37 | human gate plus kiorly-pharmacy | S build, external review | none |

#### Phase 4: practitioner trust, policy, admin
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P4-1 | Verification states SUSPENDED and REVOKED, immediate effect on signing and on already-issued Rx (policy: keep valid or flag) | E-05 | clinics-management | M | P0-2, D-3 |
| P4-2 | Registry adapter interface for syndicate/regulator lookup (mock now; real EX) | E-08 | clinics-management | M | none |
| P4-3 | Country policy packs: move validity, refills, schedules, minimum trust level, licence format into market pack; Egypt complete; KSA and UAE skeletons that block issuance until approved | E-62, E-63 | clinics-management (pack), kiorly-pharmacy (consume), kiorex-platform (market) | L | P1-1 |
| P4-4 | Super admin eRx policy console with maker-checker, history and flag gating (reuse commission policy pattern) | E-64, E-65, E-77 | kiorex-platform api and ops | L | P4-3 |
| P4-5 | Practitioner-bound signature (L3): step-up passkey per signature | E-19 | clinics-management, kiorex-account | L | P1-5, D-2 |
| P4-6 | L4 national or qualified signature adapter | E-20 | per market | external | regulator; D-2 |

#### Phase 5: external and paper Rx, AI
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P5-1 | OCR adapter (mock first) for paper and photo Rx with pharmacist confirmation of every field; provider decision | E-56 | kiorly-pharmacy api | L | D-8 |
| P5-2 | Authenticity and duplicate fingerprint for external Rx (perceptual hash, prescriber and date match) | E-57 | kiorly-pharmacy | M | P5-1 |
| P5-3 | Patient upload in Kiorex routed to pharmacies as EXTERNAL source with the same registry claim | E-55 | kiorex-platform | M | P2-1 |
| P5-4 | AI safety: eRx AI policy, evaluation set, disclosure, no autonomous signing, audit; model adapter behind `AI_MODE` | E-59, E-60 | clinics-management, kiorex-platform ai-gateway | M | D-10 |

#### Phase 6: interoperability, notifications, hardening
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P6-1 | FHIR R4 mappers in erx-core (MedicationRequest, Practitioner, Patient minimal, MedicationDispense, Bundle export) and conformance tests; endpoints in registry | E-61 | erx-core, kiorex-platform | L | P1-2, D-11 |
| P6-2 | **[FIRST PART DONE 30 Nov 2026 (cancel, supersede, pharmacy chosen or changed; patient and doctor; EN and AR; mock transport; provider templates stay NEEDS_HUMAN, copy avoids the word prescription because the PHI guard blocks it); not done: issued, expiring, refill due, dispensed, refused]** Notification set (issued, expiring, refill due, dispensed, refused) EN and AR, mock now, provider templates tracked in NEEDS_HUMAN | E-67, E-68, E-69 | kiorex-platform engagement, clinics-management, kiorly-pharmacy | M | P2-4 |
| P6-3 | Security test suite: forgery, replay, enumeration, brute force, concurrent claim, cross-tenant, key rotation, clock skew | E-71 | per repo (tests only) | M | P2-1, P3-2 |
| P6-4 | **[FIRST PART DONE 30 Nov 2026: relay metrics (funnel, delivery lag p50 p95 max, retrying, oldest parked and pending age, per pharmacy, alert flags; JSON and Prometheus text, ops only, aggregates and opaque ids only); not done: claim latency, double-dispense alerts, ops dashboards]** Observability: eRx funnel metrics, claim latency, double-dispense alerts, dashboards in ops | E-79, E-72 | kiorex-platform ops, kiorly-pharmacy | M | P2-1 |
| P6-5 | Hash-chained audit export for regulators | E-72 | kiorex-platform | M | P2-1 |
| P6-6 | Runbook, migration and rollback plan, launch gates (counsel, CMO, DPO) | E-80 | `_docs` | S | all |

### 3. Fulfillment backlog (spec section 29, in current scope)

Order matters: entitlement and config first, then pickup, then delivery abstraction, then money.

| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| FL-0 | ADR "Fulfilment state machines and dispensing entitlement" (separate machines for Rx, order, payment, reservation, dispensing authorisation, fulfilment; rule: entitlement is restored only after custody confirmed by a pharmacist) | F-21, F-22, F-24 | workspace `_docs/adr` | M | P1-1 |
| FL-1 | Pharmacy `FulfilmentConfig` per branch: mode (pickup, delivery, both), suspension, pickup hours, delivery hours, holidays, prep time, scheduled, same-day, express, coverage (radius or polygon), max distance, minimum order, fixed and distance fee, free threshold, payment methods, medicine-class restrictions; API and settings UI; audit log | F-01..F-05, F-25 | kiorly-pharmacy api and web | L | none |
| FL-2 | Sync config to Kiorex when connected (change event plus pull on demand, version stamped); Kiorex patient quote uses it; Kiorex-side overrides through maker-checker | F-06, F-12 | kiorex-contracts, kiorex-platform api, kiorly-pharmacy | L | FL-1 |
| FL-3 | Fulfilment module and state machine in Pharmacy (accepted, preparing, ready, out for delivery, delivered, failed, returned, collected, expired) independent of Rx and payment status; idempotent transitions; outbox events | F-21, F-22, F-23 | kiorly-pharmacy api | L | FL-0 |
| FL-4 | Pickup: pickup code (QR and OTP, hashed, expiry, attempts limit), representative pickup with ID capture, expiry and restock, partial pickup, never dispense before sign-off | F-10, F-08, F-07 | kiorly-pharmacy api and web, kiorly staff app, kiorex-platform web and mobile | L | FL-3 |
| FL-5 | Coverage validation and fee and ETA quote (address geocoding behind an adapter, mock first) | F-11, F-12 | kiorex-platform api, kiorly-pharmacy api | M | FL-1, D-14 |
| FL-6 | Delivery orchestration layer: `DeliveryProvider` adapter interface (quote, book, assign, track, ETA, webhook, cancel, POD, reconcile, fallback), mock provider, pharmacy-own-driver provider, manual assignment; payload minimisation (no clinical data to couriers) | F-14, F-19 | kiorly-pharmacy api | XL | FL-3 |
| FL-7 | Driver view in the staff app (new Delivery module or role): task list, pickup from pharmacy, navigation link, OTP or signature POD, failed-delivery reasons, cash collection | F-14, F-15, F-17, F-32 | kiorly (staff app) | L | FL-6 |
| FL-8 | Proof of delivery and failure handling: OTP, signature, photo; recipient check; failed, refused, reschedule, return to pharmacy and restock rules (custody confirmation before entitlement or stock restore) | F-15, F-16, F-24 | kiorly-pharmacy api | L | FL-6, FL-0 |
| FL-9 | External last-mile and Kiorex-managed courier providers (real adapters, one per provider after the choice) | F-19 | kiorly-pharmacy api | per provider | FL-6, D-15 |
| FL-10 | Standalone orders: walk-in, phone, WhatsApp, manual order entry with delivery or pickup, own payment methods, no Kiorex account, commission or payment dependency | F-20, F-04 | kiorly-pharmacy api and web | L | FL-3 |
| FL-11 | Money: COD and cash on pickup ledger, courier payable and settlement, processing fee split, delivery fee refund rules, no duplicate charge or refund; reuse Kiorex Pay for marketplace and Pharmacy finance for standalone; reconciliation tests | F-17, F-26, F-27, F-28 | kiorex-platform api (pay, pharmacy), kiorly-pharmacy finance | XL | FL-3, D-16 |
| FL-12 | Notifications EN and AR for the full journey (placed, accepted, ready with pickup code, driver assigned, out for delivery, delivered, failed, rescheduled, returned, refunded, expired) with PHI-free bodies; mock providers | F-09, F-29 | kiorex-platform engagement, kiorly-pharmacy | M | FL-3 |
| FL-13 | Patient app: order tracking with ETA and map link, pickup code view, reschedule and cancel rules, pharmacy comparison (price, availability, fee, ETA, distance) | F-30, F-34 | kiorex-platform web and mobile | L | FL-2 |
| FL-14 | Pharmacist console: fulfilment board, assignment, exceptions; Super admin: fulfilment policy console with maker-checker, courier network registry, overrides, reports | F-31, F-33 | kiorly-pharmacy web; kiorex-platform ops | L | FL-3, P4-4 pattern |
| FL-15 | Multi-branch chain and independent-pharmacy modes (chain-level defaults, branch overrides, independent pharmacy order channel on the verification network) | F-35 | kiorly-pharmacy, kiorex-platform | M | FL-1, P3-4 |
| FL-16 | Country restrictions engine for fulfilment (controlled, narcotics, cold chain, counselling, in-person ID, age) taking priority over commercial settings; market pack data | F-05, F-25 | kiorly-pharmacy, market pack | L | P4-3 |

### 4. Proposed test list for section 29.12 (reconcile with the founder spec)

The 29.12 list was not in my brief. These tests follow the rules in the scope message and should be mapped one-to-one to the spec list when it is available. Each is an automated test in the owning repo.

1. Order placed, paid, prepared: Rx never becomes DISPENSED and entitlement is not consumed until pharmacist sign-off.
2. Cancel or refund before dispense restores reserved stock; cancel after dispense does not restore entitlement without custody confirmation.
3. Failed delivery after dispense: stock and entitlement stay consumed until the pharmacist confirms the parcel returned; then restore goes through one audited action.
4. Duplicate order submission with the same idempotency key creates one order, one charge, one reservation.
5. Duplicate webhook from a courier or the pharmacy changes state once.
6. Duplicate refund request produces one refund (key per payment).
7. Pickup code: correct code once; wrong code attempts locked; expired code; reused code; representative needs ID capture; code never contains PHI.
8. Partial pickup and partial delivery: refund pro-rata, balance on the Rx updates once.
9. Coverage: address outside radius or polygon is refused at quote; max distance; fee tiers; free threshold; minimum order.
10. Config: pickup-only branch refuses delivery; suspended branch refuses new orders but finishes open ones; holiday and hours enforced in the branch time zone.
11. Restricted items: controlled and narcotics never delivered or listed on Kiorex; cold chain item refused for a non-cold-chain courier; age or in-person ID rules override a "free delivery" promotion.
12. Courier payload contains no diagnosis, drug name, Rx content or patient national id (snapshot test).
13. Provider failover: provider outage falls back to manual assignment; reconcile finds a booking the provider has and we do not.
14. Standalone order works with Kiorex disabled, no commission posted, no Kiorex Pay call.
15. Marketplace order posts commission only on fulfilled goods; none on standalone orders.
16. COD: cash collected equals order total; remittance reconciles; no double settlement.
17. Concurrency: two pharmacists accept the same order; two drivers claim the same task; two claims on the same Rx line.
18. Tenant isolation and role matrix for driver, pharmacist, owner, super admin.
19. EN and AR notification rendering for every state, RTL snapshots, no PHI in SMS, push or WhatsApp bodies.
20. State machine property test: no illegal transition across Rx, order, payment, reservation, dispensing, fulfilment machines; reconciliation job finds no drift.

### 5. Founder decisions only the founder can make

ERx:
- **[DECIDED 30 Nov 2026: recommended default L2 for standard and chronic, controlled blocked, configurable per market and drug class by super admin and ops; enforcement flag off until signatures exist; see ADR-066]** D-1 Trust model: which minimum trust level per market and drug class (L1 only for launch, L2 required, L3 for controlled and chronic), and the exact definition of the four levels in the spec.
- D-2 Whether to pursue L3 (practitioner-bound signature) and L4 (national or qualified signature) now, and with which regulator or trust-service provider in Egypt, KSA, UAE.
- D-3 Policy when a practitioner becomes suspended or revoked: do already-issued Rx stay valid, become flagged, or are cancelled.
- **[DECIDED 30 Nov 2026: default 14 days, configurable 1 to 90 by org admin, org ops, ops and super admin; Pharmacy no longer hardcodes 30; refill and quantity rules still open]** D-4 Prescription validity, refill rules and quantity rules per market (currently hardcoded 30 and 180 days, NEEDS_HUMAN); controlled-drug rules with counsel and CMO.
- D-5 Whether an Rx may be dispensed in parts at several pharmacies (the registry then arbitrates balances) or only at one pharmacy per fill.
- D-6 Offline dispensing allowed or not, and for which classes; how double dispense found afterwards is handled and who bears it.
- D-7 Independent pharmacies on the verification network: free or paid, who may join (licence evidence), liability and data-processing terms (counsel and DPO).
- D-8 OCR and AI provider choice, data residency, patient consent text, and whether any AI output may pre-fill a pharmacist's screen.
- D-9 Approve the new host `verify.kiorex.com` (registry yaml, DNS, certificate are founder-owned) or keep `kiorex.com/rx/verify`.
- D-10 AI-assisted prescribing disclosure and CMO sign-off.
- D-11 FHIR: which profile and whether export is a launch need or later.
- **[DECIDED 30 Nov 2026: its own repo `mshall/kiorex-erx-core`, tag `v0.2.0`]** D-12 Repo home of `@kiorex/erx-core` (new repo, or inside `kiorex-contracts`).
- D-13 Moving PrescriptionIssued to v2 in place (additive) or a new event name; deprecation window for old tokens already printed and sent.
- D-17 Whether the registry may retain a hash-only fingerprint of dispensed Rx for regulators and how long (retention, counsel).
- D-18 Egyptian regulatory position: whether any national e-prescription scheme or EDA rule applies to Kiorly as a software provider, and who obtains that opinion.

Fulfillment:
- D-14 Geocoding and maps provider and cost.
- D-15 Courier model at launch: pharmacy-own drivers only, pharmacy-managed couriers, Kiorex-managed network (employment, insurance, liability), or external last-mile partners; which providers.
- D-16 Money rules: COD and cash on pickup allowed or not; who is merchant of record for delivery (KX-06 gate "merchant of record and delivery partner decided Q5" is still open); who bears failed-delivery and return costs; courier fee split and whether Kiorex commission applies to the delivery fee (today it applies to goods only).
- D-19 Delivery of prescription medicines: allowed for all classes except controlled, or restricted further (cold chain, antibiotics, psychotropic), minimum age, in-person ID at hand-over; counsel and CMO.
- D-20 Delivery pricing and promotions: minimum order, free-delivery threshold, express surcharge defaults, SLA targets (must not be invented by an agent).
- D-21 Patient comparison ranking rules (price, distance, ETA, rating) and whether Kiorex may promote a pharmacy (marketing launch-lock applies).
- D-22 Driver app: separate app or a module of the staff app Kiorly (ADR-037 allows modules Clinic, Nurse, Pharmacy, Lab; adding Delivery is a naming and store-listing change).
- D-23 Launch order: eRx Phases 0 to 3 before fulfilment FL-6 onward, or in parallel; and which phase is the pilot gate.

### 6. Parallel ownership map (disjoint repos and paths)

| Agent | Owns (only these) | First items |
|---|---|---|
| A contracts | `kiorex-contracts` (events, OpenAPI, SDK, tests) | P0-5 part, P1-3, FL-2 contract |
| B erx-core | new package repo | P1-2, P6-1 |
| C clinic | `clinics-management` (api: clinical, encounters, clinician-verification, scope-of-practice, messaging; web: features/prescriptions, clinical), both branches | P0-1, P0-2, P1-4, P1-5, P1-7, P2-4, P2-6, P4-1, P4-3, P5-4 |
| D kiorex api | `kiorex-platform/apps/api/src/{erx-registry,records,pharmacy,pay,policy,engagement}` | P0-4, P2-1, P2-3, P2-5, FL-2, FL-11 |
| E kiorex ui | `kiorex-platform/apps/{web,mobile,ops,widget}` | P2-2, P2-3 UI, P4-4 UI, FL-13, FL-14 admin |
| F pharmacy api | `kiorly-pharmacy/apps/api` (prescriptions, dispensing, marketplace, new fulfilment module) | P0-3, P3-1, P3-2, P3-3, FL-1, FL-3, FL-4, FL-6, FL-8, FL-10 |
| G pharmacy web | `kiorly-pharmacy/apps/web` | UI parts of P3-3, FL-1, FL-14 |
| H staff app | `kiorly` | P3-6, FL-4 staff side, FL-7 |
| I infra | `infra/tofu` KMS signing modules (plan and validate only) | P1-6 |
| J docs and governance | `_docs/adr`, `_docs/erx`, launch guide rows, NEEDS_HUMAN | P1-1, FL-0, P6-6 |
| K identity | `kiorex-account` (pharmacy partner accounts) | P3-4 identity part, P4-5 |

Shared-file hazards: `kiorly-pharmacy/apps/api/prisma/schema.prisma` and `clinics-management/apps/api/prisma/schema.prisma` need one owner at a time (agents F and C respectively); the openapi exports of each product are regenerated by the owner only; `_docs/LAUNCH_PREPARATION_GUIDE.md` rows are added by agent J.

### 7. Suggested critical path

P0 (days) then P1-1, P1-2, P1-3 (about 2 weeks) then P1-4, P1-5, P2-1 (about 3 weeks, in parallel) then P2-2..P2-5 and P3-1, P3-2 (about 3 weeks) then pilot gate. Fulfilment FL-0, FL-1, FL-3 can start with Phase 1; FL-4 pickup lands after P3-2; FL-6 and later wait on the courier decision D-15 except the mock and manual-assignment providers.
