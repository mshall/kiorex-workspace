# ADR-066: eRx signing, key management and the `RxSigner` interface

**Status: Proposed (30 Nov 2026).** Nothing in this ADR is enabled, deployed or paid for. Backlog items P1-5 (signer adapter) and P1-6 (KMS modules in tofu, plan and validate only). Founder decisions D-1 (minimum trust level per market and drug class) and D-2 (L3 and L4) are still open and are not assumed here.

## Context
The gap analysis (E-16, E-18, E-21) found no cryptographic integrity in any product: "signed" is a database flag. Since 29 Nov 2026 the Clinic stores an immutable snapshot with a SHA-256 digest of its canonical JSON (`PrescriptionSnapshot`, `@kiorex/erx-core` `digestOfContent`). A digest proves the stored bytes did not change; it does not prove WHO issued them. A signature over the digest, made with a key the Clinic cannot export, closes that gap and lets a pharmacy verify offline against a published key set.

Founder-approved fail-safe defaults (29 Nov 2026) apply: a printable signed paper-equivalent exists for every prescription until counsel clears e-script alone; prescriber and pharmacy checks fail closed; data stays in the country region; 10 year retention floor; the product never says "integrated" or "legally valid" without written confirmation. A signature is a technical integrity control, not a statement of legal validity.

## Decision
1. **Interface, not a vendor.** `RxSigner` (in `@kiorex/erx-core`): `kid`, `kind`, `signEs256(data) -> 64 byte r||s`, `publicJwk()`. Products depend on the interface only.
2. **Algorithm: ECDSA P-256 with SHA-256 (JOSE `ES256`).** Supported natively by AWS KMS (`ECC_NIST_P256`, `ECDSA_SHA_256`) and by Huawei DEW/KMS. Compact JWS (RFC 7515), header `{alg, kid, typ: "kxrx+jws"}`, payload the canonical JSON of a small statement `{v, rxId, version, issuer, digestSha256, signedAt}`. The signature covers the digest and identifiers, never prescription content or patient data; the content itself is bound through the digest.
3. **Two implementations now, both off by default.**
   - `LocalDevSigner`: in-memory or caller-supplied PEM. Its `kid` always starts with `dev-`; `verifyRxJws` refuses a `dev-` key unless the caller passes `allowDevKeys`, and `createRxSigner` refuses it when `NODE_ENV=production`. It can never be mistaken for a production signature.
   - `AwsKmsSigner`: takes an injected client with two calls (`signMessage` with KMS `Sign`, `MessageType RAW`, `ECDSA_SHA_256`; `getPublicKeyDer`). It converts the DER signature KMS returns to JOSE r||s. `erx-core` imports no AWS SDK; the Clinic builds the client lazily (`apps/api/src/clinical/rx-signer.ts`) and only when the flag asks, so no package is added until a key exists.
4. **Feature flag (environment, default `off`).** `ERX_SIGNER=off|local-dev|aws-kms`, plus `ERX_SIGNER_KMS_KEY_ID` and optional `ERX_SIGNER_KID`. Absent or unknown means off and the factory returns `null`: nothing signs and nothing breaks. This is a deployment switch for a security control that is being built, not a product feature flag; when the signer is wired into sign-off, `erx.signing_required` becomes a per-market policy (P4-3) and is never a launch flag (ADR-023/025 "safety never flags").
5. **Key model.** One asymmetric `SIGN_VERIFY` key per market and per environment (kx-test, pilot, production never share a key), in the market's cloud region. The key policy allows `kms:Sign` and `kms:GetPublicKey` to the Clinic API task role only, denies `ScheduleKeyDeletion` and `DisableKey` to every role except a break-glass human role, and grants no export (asymmetric KMS keys cannot be exported). Rotation is a new key and a new `kid`: the old public key stays in the JWKS for the retention floor (10 years) so old prescriptions keep verifying; automatic rotation is not available for asymmetric keys, so rotation is a runbook step.
6. **Verification.** The Clinic publishes `GET /.well-known/kiorex-erx/jwks.json` (public keys only, `kid`, `alg`, `use: sig`); Kiorex mirrors the set for the registry. A pharmacy verifies the JWS offline with `verifyRxJws`; unknown `kid`, wrong algorithm, a `dev-` key or a bad signature all fail closed.
7. **Fail closed at issuance.** When a market policy requires a signature (P4-3) and the signer is off, errors or times out, signing a prescription is refused with a clear error; the doctor can still print the unsigned paper form (the paper-equivalent default), marked "not electronically signed". Nothing falls back to a weaker signer silently. Verification of old signatures never depends on KMS availability.
8. **Trust levels.** A KMS signature is level L2 (server signature, managed key). A `dev-` signature is never L2. L3 (practitioner-bound) and L4 (national or qualified) are separate adapters (P4-5, P4-6) and need D-2.
9. **Huawei.** The same interface; a `HuaweiKmsSigner` follows the same shape once the production cloud decision is made (the open Huawei prod decision). Not built now.

## What is built (30 Nov 2026) and what is not
- Built: the interface, both signers, JWS sign and verify, DER to JOSE conversion, the flag factory and tests (`kiorex-erx-core` 0.1.0, 33 tests; Clinic `rx-signer.node.test.ts`).
- Not built: storing a signature on `PrescriptionSnapshot` (needs a Clinic migration, P1-4 follow-up and a decision on backfilling legacy rows as L1), the JWKS route, calling the signer from sign-off, the Huawei signer, any tofu module.
- **Not created: no KMS key, no IAM policy, no secret, no paid resource.** `infra` still has KMS only for database encryption.

## Cost and approvals (for the founder)
An asymmetric KMS key is a paid resource (a monthly key charge plus a per-request charge; amounts to be confirmed on the provider's price page at the time, not quoted here). Creating it is a human step after D-1, in the market's region, via the P1-6 tofu module (plan and validate only until approved).

## Consequences
- One shared definition of canonical form, digest and signature envelope for Clinic, Pharmacy and Kiorex (`@kiorex/erx-core`), so a pharmacy can verify a Clinic's signature without calling home.
- The digest already stored on every snapshot is the thing that gets signed; no migration of existing digests.
- Until a key exists and a policy requires it, prescriptions remain L1 (platform attestation plus digest) and the paper-equivalent remains the legal fallback.

## Open questions for the founder
D-1 minimum trust level per market and drug class; whether signing failure blocks issuance for all drugs or only chronic ones; who holds the break-glass key-admin role; production cloud (AWS or Huawei) for the first live market; whether the JWKS lives on the Clinic host, on `verify.kiorex.com` (D-9), or both.
