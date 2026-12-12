# e-Prescription and Digital Trust: threat model (design level)

Work package WP9, matrix rows SEC-01 and SEC-02. Spec section 31. This repository is public, so this document names **threat, control and test** only. It contains no description of how real code could be attacked and no findings about deployed systems. Findings from code review go to the private notes folder of the programme.

Method: STRIDE-style, one row per threat. "Owner" is the work package that builds the control. Test ids are `ERX-SEC-Tnn-x`.

Evidence labels: **FIXTURE_TESTED** (a test exists in a repo and runs in CI), **PLANNED** (the owning package must add the test; the row stays open until it does), **NEEDS_HUMAN** (needs a person or vendor, not code). Nothing here is claimed as legally approved or externally certified.

Spec section 31 lists 17 threats. Anti-replay appears in the spec control list but not in the threat list, so it is added as T18 to keep the controls honest.

| # | Threat | STRIDE | Controls (design level) | Owner | Test id | Evidence |
|---|---|---|---|---|---|---|
| T01 | Forged prescription | S, T | Signed content bound to the canonical `rx.v2` document; verification fails closed on any mismatch; unknown issuer or key means "not verified", never "valid"; eight-verdict result | WP2, WP4 | ERX-SEC-T01-forged-document-not-verified | PLANNED |
| T02 | Compromised doctor account | S, E | MFA and step-up before every signing; privileged staff pool with required MFA; signing needs a fresh authorisation for the specific document; anomaly alerts on signing bursts; fast session and credential revocation | WP1, WP2 | ERX-SEC-T02-signing-requires-fresh-stepup | PLANNED |
| T03 | Expired or invalid professional licence | S, E | Licence and status check at the moment of signing, using the credential-expiry engine; expired or unknown fails closed; periodic re-check; policy decides the grace (none by default) | WP2, WP7 | ERX-SEC-T03-expired-licence-blocks-sign | PLANNED |
| T04 | Stolen signing credentials | S, I | Keys held by the provider or an HSM/KMS, never in application storage; credentials and secrets only by reference; short-lived provider tokens; certificate revocation propagates to verification; rotation runbook | WP1, WP10 | ERX-SEC-T04-no-key-material-in-store-or-logs | PLANNED |
| T05 | Signature substitution | T, S | Signature evidence stores the digest of the exact signed bytes and the signer identity; verifier recomputes the digest from what it received; a signature from another document, signer or version is a distinct failure verdict | WP1, WP2 | ERX-SEC-T05-signature-bound-to-digest-and-signer | PLANNED |
| T06 | Prescription document modification | T | Deterministic PDF generated from the signed canonical content; stored document is write-once; hash checked on every download and verify; revisions create a new version and supersede the old one | WP2, WP4 | ERX-SEC-T06-modified-content-fails-verify | PLANNED |
| T07 | QR token enumeration | I | High-entropy opaque tokens, no sequential ids; per-IP and per-token rate limits; uniform response timing and shape for unknown, expired and revoked tokens at the public level; alerts on scan patterns; short validity | WP4 | ERX-SEC-T07-public-verify-uniform-and-rate-limited | PLANNED |
| T08 | Unauthorized pharmacy access | I, E | Pharmacy sees a prescription only through an authorised relay with a consent or assignment grant and purpose; professional verification requires an authenticated licensed pharmacy; access is audited | WP4, WP5 | ERX-SEC-T08-unassigned-pharmacy-denied | PLANNED |
| T09 | Cross-tenant data leakage | I | Tenant id in every query path; default-deny policy engine; country dimension added to isolation (SEC-02); public and professional verify never return another tenant's records | WP9 | e03-tenant-isolation.integration.test.ts (Clinic) plus ERX-SEC-T09-country-isolation | PLANNED for the country part; the tenant part is FIXTURE_TESTED in Clinic |
| T10 | Duplicate dispensing | T, R | Dispensing entitlement ledger with reserve, commit, release, correct; idempotency key on every call; optimistic concurrency; reservation expiry; refusals counted and surfaced in the Ops centre | WP5 | ERX-SEC-T10-concurrent-commit-single-winner | PLANNED |
| T11 | Forged provider or national callbacks | S, T | Signed webhooks verified before any processing; per-provider secret by reference; timestamp window and nonce store; unknown source rejected and counted | WP1, WP7 | ERX-SEC-T11-unsigned-callback-rejected | PLANNED |
| T12 | Malicious administrators | E, R | No role can edit signed content, sign for a doctor, authorise dispensing or bypass policy; maker-checker on provider and policy changes; privileged actions need step-up and are audit-chained; Ops views are read-first | WP9, WP7 | ERX-SEC-T12-ops-cannot-modify-signed-rx | PLANNED |
| T13 | Regulatory policy manipulation | T, E | Policy documents are versioned, effective-dated and approved through maker-checker; the active version is recorded in every audit and verification record; unknown or missing policy fails closed; changes are audit-chained | WP7 | ERX-SEC-T13-policy-change-needs-second-approver | PLANNED |
| T14 | Unauthorized patient data disclosure | I | Minimal payloads in events and logs; protected references; authorised retrieval; short-lived download URLs; no clinical content in push, SMS or email by default; consent and purpose checks | WP9, WP6 | ERX-SEC-T14-event-payloads-carry-no-clinical-content | FIXTURE_TESTED (contract test, Step 2 of WP9) |
| T15 | Supply chain compromise | T | Pinned dependencies with lockfiles; automated dependency and secret scanning in CI; signed tarballs for vendored packages; provider adapter contract tests; least-privilege deploy roles | WP9, WP10 | ERX-SEC-T15-lockfile-and-scan-gates | NEEDS_HUMAN for vendor review; CI gates exist in the workspace security-scan workflow |
| T16 | AI-related clinical data leakage | I, E | AI never signs, prescribes, substitutes or dispenses; AI inputs pass a redaction and purpose guard; AI outputs are drafts that a clinician must accept; no prompts or outputs in general event streams or logs | WP3 | ERX-SEC-T16-ai-cannot-perform-clinical-action | PLANNED |
| T17 | Fraudulent medication orders | S, R | Prescriber identity and licence at signing; controlled-medication rules from policy; quantity and duplicate-therapy checks; refill authorisation by the prescriber only; suspicious-pattern queue in the Ops centre | WP3, WP5 | ERX-SEC-T17-refill-requires-prescriber-authorisation | PLANNED |
| T18 | Replay of captured valid requests (anti-replay) | R, T | Idempotency keys; nonce and timestamp on signed service calls and webhooks; single-use signing sessions; event replay safeguards (see the event catalogue) | WP9 | ERX-SEC-T18-replayed-request-is-noop-or-rejected | PLANNED |

## Cross-cutting controls (spec 31 list)

| Control | Where it is built | Note |
|---|---|---|
| RBAC, ABAC, least privilege, tenant and country isolation | Policy engine (`policy.ts`, default-deny), per-product roles, WP7 country policy | Country isolation test is open (SEC-02, scenarios 25 to 27) |
| Purpose-based access | Verification gateway (WP4) and the analytics guard (`erx-analytics-guard.ts`, FIXTURE_TESTED) | |
| MFA, secure sessions | Privileged staff pool with required MFA (ADR on file), Clinic sessions | |
| Encryption, key management, secrets | Cloud KMS and secret store by reference; no keys in the database | Provider-specific key custody is NEEDS_HUMAN |
| Signed webhooks, anti-replay, service-to-service auth | Shared HMAC contract in kiorex-contracts, per-provider adapters | |
| Rate limiting | API layer and public verify | |
| Tamper-evident audit | `audit-chain.ts`, adoption design in `_docs/erx/digital-trust/security/audit-adoption.md` (later) | AUD-01 |
| Security monitoring | Metrics and SLOs in `platform/engines/erx-slo.ts` (authorization failures, webhook failures, duplicate attempts) | OBS-01 |

## How rows close

A row moves from PLANNED to FIXTURE_TESTED when the owning package merges a test with the id above and this table is updated in the same pull request. The programme test `platform/test/erx-threat-model.test.ts` checks that all 18 rows exist and each names a control, an owner and a test id.
