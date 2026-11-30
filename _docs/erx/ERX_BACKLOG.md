# eRx and Fulfillment: architecture recommendation, phased backlog, founder decisions

Companion to `ERX_GAP_ANALYSIS.md` (row ids E-nn and F-nn refer to it). Date 29 Nov 2026. Sizes: S up to 2 days, M 3 to 5 days, L 1 to 2 weeks, XL over 2 weeks of one agent. Nothing here is built or deployed; it is a plan. Standing rules apply to every item: no deploys, Clinic changes go to both `kiorex` and `main` (with `[skip ci]` on main), mock providers by default, no PHI in logs or analytics, no tax-authority integration, bilingual AR/EN strings, no invented legal or clinical wording (use `TODO_NEEDS_HUMAN` placeholders).

## 1. Architecture recommendation

### 1.1 Extend, do not add a service
The rule "products never share a DB or import each other's source" (KX-01) and "no new service" (growth ADRs) point to: a shared published library plus per-product modules.

1. **`@kiorex/erx-core`** (new package, own repo or inside `kiorex-contracts/consumer`; decision D-12). Pure TypeScript, no I/O: canonical JSON (RFC 8785 style) of an `ErxDocument`, SHA-256 content hash, signature envelope (JWS compact, `kid`), compact QR payload, token format, lifecycle state machine, line-balance arithmetic, policy shapes, FHIR mappers (later). Published like `@kiorly/commerce-kernel` and consumed by Clinic, Pharmacy and Kiorex. Contracts (JSON Schemas for events) stay in `kiorex-contracts`.
2. **Clinic** gains a real `Prescription` aggregate (new tables `Prescription`, `PrescriptionVersion`, `PrescriptionLine`, `PrescriptionSignature`), created from the encounter at sign time as an immutable snapshot. `EncounterMedication` stays the drafting surface. The existing token table is kept and gains revocation writers.
3. **Kiorex** gains an **Rx Registry** module in `kiorex-platform/apps/api/src/erx-registry` (modular monolith, own tables in the Kiorex DB): `RegistryRx` (id, issuer, contentHash, kid, status, validity, line quantities, refills), `RegistryClaim` (pharmacy, line, qty, state), `RegistryEvent` (append-only, hash-chained). No PHI beyond an opaque patient reference; patient identity stays with the issuer and is only released to a pharmacy that presents a valid token and consent.
4. **Pharmacy** extends the existing `Prescription` intake to accept a signed `ErxDocument`, verify signature and status, claim line balances before dispensing, and report results. A new `fulfilment` module owns pickup and delivery.

### 1.2 Where the authoritative record lives
| Trust network | Content and signature (authoritative) | Status and balances (authoritative) | Copies |
|---|---|---|---|
| Kiorly network (Clinic issues, any pharmacy dispenses) | Issuing Clinic (DB plus signed snapshot) | Kiorex Rx Registry | Kiorex vault copy (patient), Pharmacy working copy |
| Standalone Clinic, no Kiorex | Issuing Clinic | Clinic (issuer-local status; pharmacies verify the signature offline, claim online only if the clinic runs a claim endpoint, otherwise paper-style local tracking with a warning) | Pharmacy working copy |
| Standalone Pharmacy, paper or external Rx | The pharmacy's own intake record (clinical authority is the paper) | The pharmacy | none; duplicate protection is local plus optional registry lookup by external fingerprint |
| Independent pharmacy on the verification network | Issuer (as above) | Kiorex Rx Registry through the verification portal or a light API client | Local working copy if they use their own software |
| External national scheme (if one exists in a market) | The scheme | The scheme, adapter in the registry (EX) | mirror only |

Rule: signature authority never moves; balance authority is single per network. Offline pharmacies may dispense on a verified signature and a cached status, mark the dispense `OFFLINE_CLAIM`, and reconcile later; double-dispense found at reconciliation raises an alert (decision D-6 on whether offline dispensing is allowed for chronic and controlled Rx).

### 1.3 Federation of verify.kiorex.com, standalone Clinic and Pharmacy
- QR carries a compact payload `{v, rxId, issuer, hash, kid, exp}` plus a short opaque token, not patient data. A pharmacy can (a) verify the signature offline against the issuer key set (JWKS) it fetched earlier, (b) ask `verify.kiorex.com` for status and balance by `rxId`.
- Key directory: Kiorex publishes JWKS for Kiorly Clinics (keys held in KMS per market, rotated, `kid` per clinic or per practitioner depending on trust level). A standalone Clinic with no Kiorex publishes its own JWKS at its own host; the verification portal can proxy lookups for known issuers.
- Status push: issuer to registry events `RxIssued`, `RxAmended` (supersede), `RxCancelled`, `RxExpired`; pharmacy to registry `RxClaimed`, `RxDispensed`, `RxClaimReleased`. All idempotent on eventId, HMAC signed like the existing Kiorex partner scheme.
- Public portal rules: no PHI, throttled, one-time reveal of line detail only to an authenticated pharmacy (Passport pharmacy account) or to the patient's token; enumeration-resistant (token entropy at least 128 bits, constant-time compare, uniform errors).
- Trust levels (my mapping, confirm against spec section 7): L1 platform attestation (exists), L2 server signature with managed key (KMS adapter, aws or huawei), L3 practitioner-bound signature (step-up passkey or hardware key per signature), L4 national or qualified signature (EX). The registry accepts any level and each market policy states the minimum per drug class.

### 1.4 Alternatives considered
New standalone eRx microservice: rejected (violates no-new-service direction, adds a fourth DB and a cross-product coupling that the standalone products must not depend on). Keep Clinic as the only verifier: rejected (cannot prevent cross-pharmacy duplicates, and independent pharmacies have no entry point). Put the registry in Passport: rejected (Passport must carry no clinical data, `forbiddenClaims`).

## 2. Phased eRx backlog

Dependencies use item ids. "Repo owner" is the single agent that may edit those paths; cross-repo needs go through the contract item first. Pharmacy and Lab trees currently have uncommitted work from other agents (catalogue maintenance in Pharmacy); items touching `kiorly-pharmacy` must rebase on that work and avoid `prisma/schema.prisma` conflicts by coordinating migrations by timestamp.

### Phase 0: stop the bleeding (no new architecture; start immediately; all independent)
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P0-1 | **[DONE in Clinic code 29 Nov 2026, not deployed; see clinics-management/Docs/ERX_P0_CLINIC.md]** Revoke verification tokens on amend and on cancel; write `revokedAt`; show "superseded" in public view; tests | E-23, E-33 | clinics-management (both branches) | S | none |
| P0-2 | **[DONE in Clinic code 29 Nov 2026 behind setting erx.require_verified_prescriber (OFF for existing orgs, ENFORCE for new, WARN mode); not deployed]** Block signing and `rx.prescribe` for clinicians not VERIFIED for their profession (market-pack option for grace); owner and legacy accounts handled; 403 code `PRACTITIONER_NOT_VERIFIED`; contract test | E-07 | clinics-management | M | none |
| P0-3 | **[DONE in Pharmacy code 29 Nov 2026 (row lock at draft, atomic conditional increment plus Rx lock at completion, DB CHECK NOT VALID, concurrency e2e); not deployed; see kiorly-pharmacy/Docs/ERX_P0.md]** Concurrency-safe Rx line balance: conditional update `qtyDispensed + n <= quantity` at completion, row lock on Rx lines at draft, test with parallel dispensings | E-41 | kiorly-pharmacy api | S | none |
| P0-4 | **[Clinic side DONE 29 Nov 2026 (throttle, uniform 404, access log); Kiorex side open]** Fail closed when `RX_VERIFY_HMAC_SECRET` is the dev default outside local; throttle public verify routes in Clinic and Kiorex; add forgery, replay and enumeration tests | E-24, E-27, E-71 | kiorex-platform api (Kiorex side), clinics-management (Clinic side) | S | none |
| P0-5 | **[Clinic half DONE 29 Nov 2026: snapshot-sourced events, contracts 1.15.0 vendored, per-version hand-off; Pharmacy half open; not deployed]** **Contracts 1.15.0 DONE (tag v1.15.0, vendored in kiorex-platform; Kiorex vault consumes and stores quantity, validity, prescriber); Pharmacy side DONE 29 Nov 2026 (stores prescriber, facility, validUntil, quantitySource; UNSPECIFIED forces pharmacist review; not deployed); Clinic emit pending.** Carry prescriber name and licence number in `PrescriptionIssued` additively (contracts minor), Pharmacy stores them instead of placeholders | E-09 | kiorex-contracts, then clinics-management, then kiorly-pharmacy | M | contract first |
| P0-6 | **Kiorex side DONE 29 Nov 2026 (order intent carries `prescription.lines`, `validUntil`, `prescriber` from the signed vault copy, additive); Pharmacy side DONE 29 Nov 2026 (Rx lines from `prescription.lines`, SKU-not-on-Rx refused, verify with `p=<pharmacyId>`; not deployed).** Marketplace order Rx lines taken from the shared Rx content when the vault copy has items, not from SKUs | E-48 | kiorly-pharmacy api, kiorex-platform api | M | P0-5 |

### Phase 1: eRx core, snapshot and signing (foundation)
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P1-1 | ADR "eRx domain, trust levels, registry" (Proposed) and spec freeze of `ErxDocument` v1 fields, states, token | E-01, E-02, E-32 | workspace `_docs/adr` | M | founder D-1..D-5 |
| P1-2 | **[erx-core 0.3.0 and 0.4.0 added (30 Nov 2026, 51 tests, tags v0.3.0 and v0.4.0 on `mshall/kiorex-erx-core`): detached JWS, `verifyRxSignature`, `handoffContentDigest`, `HuaweiKmsSigner`, JWKS publication and rotation helpers, `JwksCache`, `retainUntil`; consumed by Clinic, Platform and Pharmacy; earlier: 0.1.0 canonical JSON, digest, kxrx2 token, QR payload, lifecycle machine, validity and balance rules, controlled-drug rules, ES256 JWS and RxSigner; 0.2.0 the 14 day default and the trust policy; the `ErxDocument` type and FHIR are not built; not deployed]** `@kiorex/erx-core` v0: canonical JSON, hash, JWS envelope, compact QR payload, lifecycle machine, balance math, golden vectors | E-01, E-16 | new package (owner: erx-core agent) | L | P1-1 |
| P1-3 | **[PARTLY DONE 30 Nov 2026: contracts 1.16.0 tag v1.16.0 adds `PrescriptionCancelled` and `PrescriptionSuperseded` (additive), vendored in platform and pharmacy; `ErxDocument`, registry events and the registry/verify OpenAPI wait for P1-1 and D-1..D-5; no emitter or consumer yet]** Contracts 1.16.0 (1.15.0 was used by P0-5): `ErxDocument` schema, events `RxIssued` (v2 of PrescriptionIssued, additive), `RxStatusChanged`, `RxClaimed`, `RxDispensed`, `RxClaimReleased`, OpenAPI for registry and verify | E-45 | kiorex-contracts | M | P1-1 |
| P1-4 | Clinic: `Prescription` aggregate with immutable versions, created at sign; amend creates a new version and supersedes; backfill of existing signed encounters (hash only, trust level L1 "legacy") | E-02, E-17, E-80 | clinics-management | L | P1-2 |
| P1-5 | **[BUILT IN CODE 30 Nov 2026, ALL OFF BY DEFAULT, NO KEY, NOT DEPLOYED (LLM_HANDOFF 40, `ERX_SIGNING_RUNBOOK.md`): `RxSigner` with `LocalDevSigner`, `AwsKmsSigner`, `HuaweiKmsSigner` (injected clients, selected by `ERX_SIGNER`); Clinic additive migration (`PrescriptionSignature` one detached ES256 JWS per snapshot version with 10 year `retainUntil`, `ErxSigningKey` public keys with rotation), the sign-off hook (signs the snapshot digest and the hand-off content digest inside the sign-off transaction; with `ERX_TRUST_ENFORCE` a failure refuses the sign-off, otherwise the Rx stays L1), `GET /.well-known/kiorex-erx/jwks.json` (public keys only, cacheable, 404 until `ERX_JWKS_ENABLED`), contracts 1.22 and 1.24 `signature` on PrescriptionIssued. NOT done: the real KMS key (human, paid), the cloud SDK packages, Huawei SDK class names unconfirmed against the real package, L3 and L4]** Clinic: `RxSigner` adapter (interface), implementations `local-dev` (file key), `aws-kms`, `huawei-kms`; per-market key policy; JWKS endpoint | E-18, E-21, E-73 | clinics-management (adapter) | L | P1-2 |
| P1-6 | **[BUILT AND VALIDATED 30 Nov 2026, NEVER APPLIED: `infra/tofu/modules/erx_signing_kms/{aws,huawei}` (same interface; AWS `ECC_NIST_P256` SIGN_VERIFY with a key policy that lets only the Clinic API role sign and only the break-glass role disable or schedule deletion; Huawei `EC_P256` with a sign-only grant), optional wiring in `modules/stack` (`erx_signing.enabled`, default false, no diff for existing envs); `tofu validate` ok for both modules, both examples, the stack and the three env roots; `tofu plan` of the AWS example: 2 to add (key and alias); Huawei plan needs real read-only credentials (the provider authenticates when configured), a human step]** Infra: KMS signing key modules in tofu for aws and huawei (asymmetric, sign only, rotation, key policy). Plan and validate locally only | E-18, E-73 | infra | M | P1-5 interface |
| P1-7 | **[PARTLY DONE 30 Nov 2026: Clinic visit form has quantity, unit and refills (EN/AR, RTL, as entered, never derived) on top of the existing API; Pharmacy staff app confirms an unstated quantity (Pharmacy web already did); NOT done: validity field, diagnosis link, controlled flag, structured sig; not deployed]** Quantity, refills, validity, diagnosis link, controlled flag on Clinic issuance (UI and API); structured sig | E-11, E-12, E-15 | clinics-management api and web | L | P1-4 |

### Phase 2: registry, verify portal, one verification path
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P2-1 | Kiorex Rx Registry module: tables, ingest of issuer events, claim API (reserve, confirm, release with TTL), append-only event chain | E-42, E-45 | kiorex-platform api | XL | P1-3 |
| P2-2 | Verify portal (public, throttled, bilingual) and pharmacy login view; new host entry in the registry yaml by the founder (decision D-9) | E-26, E-78 | kiorex-platform web | L | P2-1 |
| P2-3 | Replace Kiorex `kxrx1` token by registry tokens (keep old tokens verifying for a deprecation window); Kiorex vault shows status and balance | E-24, E-29, E-75 | kiorex-platform api and web, mobile | M | P2-1 |
| P2-4 | **[CONSUMER HALF DONE 30 Nov 2026 for the vault: the Kiorex records module consumes `PrescriptionCancelled/Superseded` (`SharedRecord.rxState`, tokens revoked, no new token, order refused, verify answers REVOKED); 11 integration tests; NOT done: Clinic emitting RxIssued/RxStatusChanged to Kiorex, QR pointing to the portal, and a Kiorex relay of Clinic events to Pharmacy (DONE 30 Nov 2026, see the eRx relay line under P3-2 and LLM_HANDOFF 36)]** Clinic: emit RxIssued, RxStatusChanged to Kiorex when connected; QR now points to the portal when connected and to the Clinic host otherwise | E-81, E-26 | clinics-management | M | P1-4, P2-1 |
| P2-5 | **[CHOSEN-PHARMACY HALF DONE 30 Nov 2026 (LLM_HANDOFF 37); NOTIFICATIONS ADDED 30 Nov 2026 (LLM_HANDOFF 40): the patient is told when the choice is recorded or changed (`RX_PHARMACY_CHOSEN` and `RX_PHARMACY_CHANGED`, flag `ERX_PATIENT_NOTICES`, off) and the prescribing doctor is told through the Clinic (`PrescriptionPharmacyChosen`, contracts 1.23.0, flag `ERX_CLINIC_NOTICES`, off); the patient mobile app already has the pharmacy-choice screen (commit df00caa) and push taps for the new kinds open the records list; not done: patient-held code, switching back to a withdrawn pharmacy, automatic reject and refund]** Patient sharing: share to a chosen pharmacy or via patient-held code; per-prescription consent; revoke | E-30, E-31 | kiorex-platform api, web, mobile; clinics-management (consent emit) | L | P2-1 |
| P2-6 | **[EVENT HALF AND DOCTOR NOTICES DONE 30 Nov 2026: Clinic emits `PrescriptionCancelled` and `PrescriptionSuperseded` (LLM_HANDOFF 34) and now writes in-app notices for the prescribing doctor when somebody else cancels or amends their prescription (`ErxNotice`, `GET /erx-notices`, shown on the visit's prescription panel EN/AR, flag `ERX_DOCTOR_NOTICES`, off); the patient is told by Kiorex (`RX_CANCELLED`, `RX_SUPERSEDED`, flag `ERX_PATIENT_NOTICES`, off), so nobody gets two]** Doctor cancel and supersede UI and API; notification to doctor on dispense, refusal | E-33, E-68 | clinics-management | M | P2-4 |

### Phase 3: Pharmacy dispensing on the registry
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P3-1 | **[LIFECYCLE HALF DONE 30 Nov 2026: Pharmacy consumes `PrescriptionCancelled/Superseded` on the signed webhook (row-locked, idempotent, duplicate-safe, out-of-order safe, completed dispenses never rewritten and flagged `needsReview`, dispensing blocked at draft, sign-off and completion); 7 unit + 8 e2e tests; PHARMACIST SCREENS DONE 30 Nov 2026 (Pharmacy `0fa1257`, staff app `57ee97f`: Needs review queue, resolve with a note, explicit release of open reservations, banner on Rx detail, staff-app indicator; see LLM_HANDOFF 35); NOT done: signed `ErxDocument` intake, validity replacement (D-4), registry claim; not deployed]** Intake of signed `ErxDocument` (verify signature, hash, status, validity, refills from issuer) replacing default 30-day validity; reject on mismatch | E-09, E-34, E-40 | kiorly-pharmacy api | L | P1-3, P2-1 |
| P3-2 | **[FIRST HALVES DONE 30 Nov 2026 (LLM_HANDOFF 36, 37); SIGNATURE VERIFICATION ADDED 30 Nov 2026 (LLM_HANDOFF 40): the Pharmacy verifies the Clinic's detached JWS at intake against a trusted key set (`ERX_TRUSTED_JWKS_URLS` or pinned) and the content received, stores `erxSigStatus` and the computed `erxTrustLevel`, shows it on the Rx detail, and refuses sign-off and completion below the policy when `ERX_TRUST_ENFORCE` is on (controlled never passes); relay metrics (`/admin/rx-relay/metrics`, `/metrics.prom`); the consent token of a relayed hand-off can be checked with Kiorex (`CONSENT_REGISTRY=kiorex`, item 9); not done: Kiorex reports L1 for marketplace tokens]** Claim-before-dispense and release-on-cancel against the registry; offline queue and reconciliation; duplicate alert | E-41, E-42, E-45, E-82 | kiorly-pharmacy api | L | P2-1 |
| P3-3 | Standalone Pharmacy intake by QR scan or code without Kiorex (verification network client mode) | E-51, E-83 | kiorly-pharmacy api and web | L | P2-1, decision D-7 |
| P3-4 | Independent pharmacy onboarding to the network (Passport account, licence check, API key or portal only) | E-83 | kiorex-platform (partner onboarding), kiorex-account | L | P2-2, D-7 |
| P3-5 | Rx-driven basket: from an Rx, match lines to stocked products and show availability per pharmacy | E-47 | kiorex-platform api and web, kiorly-pharmacy api | L | P0-6 |
| P3-6 | Staff app: scan QR, claim, dispense, partial and refill on the new flow | E-76 | kiorly (staff app) | M | P3-2 |
| P3-7 | Pharmacy safety rules reviewed by a clinical pharmacist (NH-PH-009) and rule versioning | E-37 | human gate plus kiorly-pharmacy | S build, external review | none |

### Phase 4: practitioner trust, policy, admin
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P4-1 | Verification states SUSPENDED and REVOKED, immediate effect on signing and on already-issued Rx (policy: keep valid or flag) | E-05 | clinics-management | M | P0-2, D-3 |
| P4-2 | Registry adapter interface for syndicate/regulator lookup (mock now; real EX) | E-08 | clinics-management | M | none |
| P4-3 | Country policy packs: move validity, refills, schedules, minimum trust level, licence format into market pack; Egypt complete; KSA and UAE skeletons that block issuance until approved | E-62, E-63 | clinics-management (pack), kiorly-pharmacy (consume), kiorex-platform (market) | L | P1-1 |
| P4-4 | Super admin eRx policy console with maker-checker, history and flag gating (reuse commission policy pattern) | E-64, E-65, E-77 | kiorex-platform api and ops | L | P4-3 |
| P4-5 | Practitioner-bound signature (L3): step-up passkey per signature | E-19 | clinics-management, kiorex-account | L | P1-5, D-2 |
| P4-6 | L4 national or qualified signature adapter | E-20 | per market | external | regulator; D-2 |

### Phase 5: external and paper Rx, AI
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P5-1 | OCR adapter (mock first) for paper and photo Rx with pharmacist confirmation of every field; provider decision | E-56 | kiorly-pharmacy api | L | D-8 |
| P5-2 | Authenticity and duplicate fingerprint for external Rx (perceptual hash, prescriber and date match) | E-57 | kiorly-pharmacy | M | P5-1 |
| P5-3 | Patient upload in Kiorex routed to pharmacies as EXTERNAL source with the same registry claim | E-55 | kiorex-platform | M | P2-1 |
| P5-4 | AI safety: eRx AI policy, evaluation set, disclosure, no autonomous signing, audit; model adapter behind `AI_MODE` | E-59, E-60 | clinics-management, kiorex-platform ai-gateway | M | D-10 |

### Phase 6: interoperability, notifications, hardening
| Id | Item | Rows | Repo owner | Size | Depends |
|---|---|---|---|---|---|
| P6-1 | FHIR R4 mappers in erx-core (MedicationRequest, Practitioner, Patient minimal, MedicationDispense, Bundle export) and conformance tests; endpoints in registry | E-61 | erx-core, kiorex-platform | L | P1-2, D-11 |
| P6-2 | **[FIRST PART DONE 30 Nov 2026 (cancel, supersede, pharmacy chosen or changed; patient and doctor; EN and AR; mock transport; provider templates stay NEEDS_HUMAN, copy avoids the word prescription because the PHI guard blocks it); not done: issued, expiring, refill due, dispensed, refused]** Notification set (issued, expiring, refill due, dispensed, refused) EN and AR, mock now, provider templates tracked in NEEDS_HUMAN | E-67, E-68, E-69 | kiorex-platform engagement, clinics-management, kiorly-pharmacy | M | P2-4 |
| P6-3 | Security test suite: forgery, replay, enumeration, brute force, concurrent claim, cross-tenant, key rotation, clock skew | E-71 | per repo (tests only) | M | P2-1, P3-2 |
| P6-4 | **[FIRST PART DONE 30 Nov 2026: relay metrics (funnel, delivery lag p50 p95 max, retrying, oldest parked and pending age, per pharmacy, alert flags; JSON and Prometheus text, ops only, aggregates and opaque ids only); not done: claim latency, double-dispense alerts, ops dashboards]** Observability: eRx funnel metrics, claim latency, double-dispense alerts, dashboards in ops | E-79, E-72 | kiorex-platform ops, kiorly-pharmacy | M | P2-1 |
| P6-5 | Hash-chained audit export for regulators | E-72 | kiorex-platform | M | P2-1 |
| P6-6 | Runbook, migration and rollback plan, launch gates (counsel, CMO, DPO) | E-80 | `_docs` | S | all |

## 3. Fulfillment backlog (spec section 29, in current scope)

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

## 4. Proposed test list for section 29.12 (reconcile with the founder spec)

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

## 5. Founder decisions only the founder can make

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

## 6. Parallel ownership map (disjoint repos and paths)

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

## 7. Suggested critical path

P0 (days) then P1-1, P1-2, P1-3 (about 2 weeks) then P1-4, P1-5, P2-1 (about 3 weeks, in parallel) then P2-2..P2-5 and P3-1, P3-2 (about 3 weeks) then pilot gate. Fulfilment FL-0, FL-1, FL-3 can start with Phase 1; FL-4 pickup lands after P3-2; FL-6 and later wait on the courier decision D-15 except the mock and manual-assignment providers.
