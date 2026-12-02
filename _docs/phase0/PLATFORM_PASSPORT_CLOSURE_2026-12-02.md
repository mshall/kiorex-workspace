# Kiorex platform and Passport closure pass (2 Dec 2026)

Scope: `kiorex-platform` (API, web, ops, patient app) and `kiorex-account` (Passport). Clean checkouts of origin; tests on a private Postgres (port 55731, throwaway databases), a private Passport (:4491) and a private Kiorex API (:4091). Nothing deployed, no `tofu`, no flag switched on anywhere, no real credentials, no live data. Status words follow the handoff vocabulary: everything below is at most **LOCAL_E2E_TESTED** or **FIXTURE_TESTED**; nothing is DEPLOYED or SIGNED_IN_VERIFIED by this pass.

## Commits (all on `main`)

| Repo | Commits |
|---|---|
| kiorex-platform | `5ba53421` G-P0-03, `bedc6a61` G-P1-07, `e97e087d` contracts pin and clients, `3e9fdfa5` G-P1-02, `26b16a1f` + `3dbd1c70` G-P1-04/05, `8619b3c2` gate D, `ff2869bb` robots, `57e2ec3a` records test, `3af7ee03` web/mobile waitlist, `40114d7c` cohort race, `01d0436b` private-stack e2e, `f135ccd2` contracts 1.29.0 / engines 0.9.0, `dc6fe692` ADR-101 hub, `dd5122d6` lab correction |
| kiorex-account | `282c792` dev-idp tests on a private database |
| workspace | `8967f11` ADR-102, `a823f6f` ADR-103, `e4af1df` registries and handoff |

## Gaps

| Gap | Result | Evidence |
|---|---|---|
| G-P0-03 WAITLIST_OFFER | **Closed (Kiorex side)**: signed route, eventId + offerId dedupe, scope (clinic, clinician, organisation), out-of-order EXPIRED tombstone, late offer kept EXPIRED, E38 notice once, accept/decline through the Clinic (it holds the slot), CONFIRMED booking for the returned appointment, outage 503. Flag `KIORLY_WAITLIST_OFFERS_INBOUND` OFF. Web and app screens EN/AR | `test/waitlist-clinic-offer.int.spec.ts` 10/10 (red 8 first), private-stack e2e, mobile jest |
| G-P1-07 identity events | **Closed (Kiorex side)** by ADR-102: merge re-points links (never across accounts: MERGE_REVIEW), MARKETPLACE_SHARING revoke/grant switches every relay, ordered by occurredAt; other 11 events not consumed | `test/patient-identity-events.int.spec.ts` 7/7 (red 4 first) |
| G-P1-01 contract pin | **Closed for kiorex-platform**: contracts 1.29.0 (index tip), clients regenerated; two OpenAPI description errors fixed at the source | tsc api/web/ops/mobile clean |
| G-P1-02 Kiorex events without emission | 7 INTERNAL events emitted at their decision points, contract-validated; dispositions for the rest recorded in the gap list (REST bodies, OIDC back-channel token for `session.revoked`, no aggregation job for LifecycleDecisionRecorded) | 116/116 in the five suites (red 6 first) |
| G-P1-04/05 shared engines, inbox, replay | **Closed for Kiorex** by ADR-103: inbound DLQ and scoped audited super-admin replay on `inboxRunner` (`KX_INBOUND_DLQ_ENABLED` OFF), `auditChain` seal/verify, flag-gate parity test | inbound-inbox 5, audit-integrity 3, flag-gate-parity 2 |
| G-P0-04 gate D | Kiorex Pay ledger part: financial-invariants suite (3 seeded runs x 30 mixed operations, invariants after every step, replay, positive control). Clinic, Pharmacy and Lab ledgers and gates F and G are outside this pass | `test/financial-invariants.int.spec.ts` 4/4 |
| G-XP-02 lab correction | **Closed (Kiorex side)**: newer version of the same order supersedes older wallet records; `LabReportCorrected` routed and forwarded to the ordering Clinic | `test/lab-correction-wallet.int.spec.ts` 2/2 (red first) |
| G-XP-01 imaging HTTP hop | **Not closed**, see below | |

## Engines touched (evidence)

| Engine | What was proven here |
|---|---|
| E01 Passport | Real OTP + PKCE sign-in accepted by the Kiorex API on a private stack; forged and missing tokens 401; Passport suite 519 pass on a private DB (MFA policy maker-checker, session revocation `session.revoked` back-channel tokens, account deletion). MFA policies unchanged |
| E36 marketplace booking | search, hold, confirm, deposit, clinic cancellation refund, Clinic down 503 (private-stack e2e); existing suites cover adopt-on-timeout, same-key retry, reconciliation, circuit breaker |
| E30/E31/E32 pay | gate D invariants suite; signed webhooks, duplicate and out-of-order callbacks, amount and currency mismatch, refunds, payouts |
| E16 eRx relay | patient chooses the pharmacy, signed Issued reaches only it without the Kiorex subject; controlled medicine never relayed (private-stack e2e) |
| E17/E12 results and records | vault read-through; lab correction supersedes; record share signature refusal |
| E38/E39 notifications | E38 notices through mock providers (KX_WIRE_* OFF); ADR-101 hub ingress core (`kiorex.comms_ingress` OFF): routing, fallback, consent, callbacks, 10 integration + 6 unit tests |
| E46/E48/E06 | ADR-103 items above |
| E49 cohorts | overlapping rollups no longer collide (advisory lock; red first) |

Full platform integration run before the last fixes: 156 suites, 1776 pass, 2 fail (both fixed afterwards: records date time bomb, cohort race). Run at `e53d960c` (after the fixes, the lab correction and ADR-101 brief A steps 1 to 7) on a fresh private database: **159 suites passed, 1 skipped; 1800 tests passed, 0 failed.** Commits after it (`6c50851b`, `d06fb7b8`: contracts 1.33.0, catalogue parity, product callback route, sender profiles) ran their own suites, not a full rerun.

## What cannot be closed here, and why

- **G-XP-01 Kiorex to Radiology HTTP hop:** Radiology exposes `/v1/inbound/events` and patient-token report reads, but (1) there is no centre-facing facility, slot and booking API for Kiorex, (2) no Passport service identity that Radiology accepts as its `SERVICE` principal (client credentials or token exchange), (3) no mapping from an imaging facility to its RADIOLOGY partner registration. These are contract and identity decisions across three repos; building an adapter now would invent an interface.
- **ADR-101 brief A:** built and pushed after the first version of this report (product keys, opt-out fan-out, step timeouts, 429 budgets, async path with recipient lookup, reply routing, template and sender maker-checker, ops page, product callback route with secret references, contracts 1.33.0 catalogue parity, sender profiles applied). Remaining: per-message provider cost, a scheduled audit seal, per-purpose provider order inside a channel (`Docs/CHANNEL_CONFIGURATION.md` 11a).
- **Gate D across products, gates F and G:** other products' ledgers; restore and rollback drills on the real deploy path; counsel and regulator items (founder).
- **Deployment and signed-in verification:** not allowed in this pass; every engine stays below DEPLOYED.
- **Real providers:** all channels stay mock or log; switching needs vendor accounts and the founder's approval.
