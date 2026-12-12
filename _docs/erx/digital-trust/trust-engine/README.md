# Digital Trust Engine (WP1)

Pure TypeScript, no I/O, in `platform/engines/digital-trust-*.ts`. Tests: `platform/test/digital-trust-engine.test.ts` (run with `cd platform && node --test test/digital-trust-engine.test.ts`).
Evidence labels: everything here is **BUILT** and **FIXTURE_TESTED** against the mock only. No real provider, certificate, timestamp authority or government endpoint exists. Nothing claims legal validity (`legalValidity: 'NOT_ASSESSED'`).

| File | What it holds | Matrix rows |
|---|---|---|
| `digital-trust-types.ts` | `DocumentClass` (13 classes), closed `SignatureAssurance`, `deriveAssurance` (only producer of QUALIFIED_PERSONAL), render rule table (EN/AR), provider lifecycle and kind, `SignatureEvidence`, `TrustPolicy`, `AlgorithmPolicy` | DT-01, DT-02, DT-05, DT-07 |
| `digital-trust-provider.ts` | `DigitalTrustProvider` port, 16 operations, capability flags | DT-08 |
| `digital-trust-lifecycle.ts` | NOT_CONFIGURED to DECOMMISSIONED, maker-checker transitions, kind ceilings, production gate | DT-11, scenario 31 |
| `digital-trust-session.ts` | signing session state machine, actor guard, nonce ledger, `signingOutcome` | DT-06, scenarios 19, 36 |
| `digital-trust-validators.ts` | `CertificateValidator`, `SignatureValidator`, `TimestampAuthority`, `RevocationChecker`, `TrustAnchorStore` ports and mock implementations, deterministic MOCK-NONPROD certificates | DT-03, DT-04 |
| `digital-trust-verifier.ts` | verifier lattice (meet of checks), `verifyEvidence` | DT-04, DT-05, DT-07, scenarios 17, 18, 40 |
| `digital-trust-router.ts` | `routeSigning`: eligibility, health, cost, enrolment; failover never changes identity (`ENROLMENT_REQUIRED`) | DT-10, scenario 19 |
| `digital-trust-mock.ts` | full mock provider, scenario switches `#timeout #down #revoked #expired #untrusted #lostresponse #unverified`, signed mock webhooks | DT-12, scenarios 20, 21 |
| `digital-trust-flow.ts` | breaker + idempotency wrapper, `runSigningFlow`, `reconcileSession` | DT-10, scenarios 19, 36 |

## Rules the types enforce
- A stamp, QR code or platform hash maps to VISUAL_STAMP or PLATFORM_APPROVAL, never QUALIFIED_PERSONAL. QUALIFIED_PERSONAL needs a cryptographic method, a PERSON certificate with provider-verified ownership and a valid chain, and a PRODUCTION-kind provider that declares the capability and is at least SANDBOX_VERIFIED. The mock can never produce it. This is an engine classification, not a legal conclusion.
- An organisation seal never satisfies a personal-signature requirement.
- Only a human USER with a role allowed for the document class, an active licence and prescribing authority, signing for themself, can start an Rx session. AI, JOB, ADMIN, OPS and STAFF actors are refused.
- Any failure, expiry, hash mismatch, nonce replay, or rejected evidence ends FAILED/EXPIRED and `signingOutcome` returns `SIGNATURE_FAILED`. A lost provider response is `OUTCOME_UNKNOWN` (`PENDING`) until reconciliation.
- Production gate: only a PRODUCTION-kind provider in PRODUCTION_ENABLED is usable in `prod`; mock and sandbox are refused, and the verifier refuses any non-production evidence in prod mode.
- Router: unknown or missing status is not eligible (fail closed). When the only healthy provider is one where the doctor has no active, owner-verified, policy-compatible certificate, the answer is `ENROLMENT_REQUIRED` and the prescription stays pending.

## For other work packages
- WP2: import `DocumentClass`, `SignatureAssurance`, `SigningSession`, `signingOutcome`, `startSession`, `SignatureEvidence`. Store `SIGNATURE_FAILED` for any outcome other than `SIGNED`.
- WP4: use `verifyEvidence` and `VerifierVerdict`; map verdicts onto the eight public verdicts there.
- WP7: provides the policy that fills `TrustPolicy` (`personalSignatureRequired`, `requiredAssurance`, `algorithms`, accepted certificate policies). Until then callers pass the policy in.
- WP9: audit events to emit: lifecycle transitions (`LifecycleEvent`), session state changes (`SigningSession.history`), routing decisions, verification reports.

## Not built (by design)
No PAdES/CAdES generation, no X.509 parsing, no OCSP/CRL/RFC 3161 client, no real provider adapters (see `ADR-library-decision.md`). Egypt provider adapters stay `NOT_CONFIGURED` (WP10, register rows).
