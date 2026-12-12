# eRx signing: what is built, the switches, key rotation and the order to turn things on

See also the Digital Trust programme documents in `digital-trust/` (architecture, runbooks, guides, partner packages; index `digital-trust/05_DOCUMENTATION_INDEX.md`).

Date 30 Nov 2026. Companion to `ADR-066-erx-signing-and-kms.md` (Proposed) and `ERX_STATUS.md`. **Everything below is built, tested and OFF by default. No key exists, nothing is deployed, nothing is paid.** A signature is a technical integrity control; nothing here says it is legally valid in any market (counsel decides that).

## 1. The chain, end to end

```
Clinic sign-off ──► snapshot (canonical JSON + SHA-256)  ──► RxSigner (KMS, ES256) ──► PrescriptionSignature (detached JWS, kid, level, retainUntil 10 y)
        │                                                                                      │
        │  hand-off: PrescriptionIssued { ..., signature: { jws (detached), kid, digestSha256, contentSha256, version, issuer, signedAt, jwksUrl } }
        ▼
Kiorex relay (stores the envelope untouched) ──► Pharmacy intake ──► verify against a TRUSTED key set + the content RECEIVED ──► erxTrustLevel
                                                                                      │
Clinic  GET /.well-known/kiorex-erx/jwks.json  (public keys only, cacheable)  ◄─────────┘  (JwksCache: 1 h fresh, stale up to 24 h, unknown kid refetches once a minute)
```

What is signed: the statement `{v:1, rxId, version, issuer(clinicId), digestSha256 (the Clinic's snapshot), signedAt (= issuedAt), contentSha256}`. `contentSha256` is the SHA-256 of the canonical JSON of the hand-off content a pharmacy acts on (`prescriptionId, clinicId, issuedAt, validUntil, validityDays, prescriber, items`; `handoffContentDigest` in erx-core). The pharmacy recomputes it from what it received, so a changed drug, quantity, validity or prescriber fails verification. The detached JWS stores no payload; the verifier rebuilds the statement from its own copy.

Trust levels (computed by the verifier from the key, never copied from the sender): managed KMS key = L2, dev key = L0 and refused unless a non-production stack allows it, unsigned = L1, anything invalid = L0, key set not trusted or not reachable = L1 (unverifiable). Controlled medicines never pass when enforcement is on (D-1).

## 2. Switches (all default OFF)

| Where | Setting | Effect |
|---|---|---|
| Clinic | `ERX_SIGNER=off\|local-dev\|aws-kms\|huawei-kms`, `ERX_SIGNER_KMS_KEY_ID`, `ERX_SIGNER_KID` | which signer signs at sign-off; `local-dev` refused in production |
| Clinic | AWS: `AWS_REGION` (+ package `@aws-sdk/client-kms`). Huawei: `HUAWEICLOUD_SDK_AK`, `HUAWEICLOUD_SDK_SK`, `HUAWEICLOUD_PROJECT_ID`, `HUAWEICLOUD_KMS_ENDPOINT` (+ package `@huaweicloud/huaweicloud-sdk-kms`) | cloud client; neither package is a dependency yet (added on purpose when the key exists); the access key pair comes from the CSMS secret at deploy time |
| Clinic | `ERX_JWKS_ENABLED=1`, `ERX_JWKS_PUBLIC_URL=https://<clinic host>/.well-known/kiorex-erx/jwks.json` | serve the key set (404 while off); the URL goes into the event |
| Clinic | `ERX_TRUST_ENFORCE=on` | sign-off fails closed (409 `ERX_TRUST_LEVEL_TOO_LOW` before, `ERX_SIGNING_FAILED` when signing fails); off: a signing failure leaves the Rx at L1 |
| Clinic | `ERX_DOCTOR_NOTICES=on` | in-app notices for the prescribing doctor (cancel or amend by someone else, patient chose or changed the pharmacy) and the inbound `marketplace/v1/erx/events` route |
| Pharmacy | `ERX_SIGNATURE_VERIFY=on`, `ERX_TRUSTED_JWKS_URLS=<exact url>[,...]` or `ERX_TRUSTED_JWKS_JSON={"keys":[...]}` | verify at intake and store `erxSigStatus`, `erxTrustLevel`; the URL in an event is a hint that must be on the list |
| Pharmacy | `ERX_TRUST_ENFORCE=on`, `ERX_TRUST_POLICY={...}` | sign-off and completion refused below the policy (e-Rx hand-offs; marketplace orders keep the Kiorex re-check) |
| Pharmacy | `ERX_ALLOW_DEV_KEYS=1` | accept `dev-` keys outside production only (test stacks) |
| Pharmacy | `CONSENT_MODE=real`, `CONSENT_REGISTRY=kiorex` | consent token checked with Kiorex (needs Kiorex `ERX_CONSENT_INTROSPECT=on`); default is the mock |
| Kiorex | `ERX_PATIENT_NOTICES=on` | patient told on cancel, supersede, pharmacy chosen or changed |
| Kiorex | `ERX_CLINIC_NOTICES=on` | `PrescriptionPharmacyChosen` sent to the issuing Clinic |
| Kiorex | `ERX_CONSENT_INTROSPECT=on` | answers the pharmacy's consent question |
| infra | `erx_signing.enabled = true` in a stack | creates the KMS key (paid; a human applies it) |

## 3. Order to turn on (per market, after counsel and the founder say go)

1. Human applies the tofu module for the market and environment (kx-test AWS now, Egypt Huawei later). Record `key_id`. One key per market and environment.
2. Clinic: `ERX_SIGNER`, `ERX_SIGNER_KMS_KEY_ID`, a fresh `ERX_SIGNER_KID` (for example `kms-eg-test-2027-01`), `ERX_JWKS_ENABLED`, `ERX_JWKS_PUBLIC_URL`. The first signature registers the public key (`ErxSigningKey`).
3. Pharmacy: `ERX_TRUSTED_JWKS_URLS` and `ERX_SIGNATURE_VERIFY=on`. Check a few prescriptions show "Verified (L2)" on the Rx detail.
4. Only then `ERX_TRUST_ENFORCE=on` at Clinic and Pharmacy (Kiorex reports L1 for marketplace tokens, so the Pharmacy gate applies to e-Rx hand-offs only). Turning it on with no key blocks every prescription: it is a decision, not a default.
5. Notices (`ERX_DOCTOR_NOTICES`, `ERX_PATIENT_NOTICES`, `ERX_CLINIC_NOTICES`) and the Kiorex consent check are independent of signing and can follow their own plan; WhatsApp template ids stay placeholders (NEEDS_HUMAN).

## 4. JWKS design

- **What is published:** public keys only (`kty EC, crv P-256, x, y, kid, use sig, alg ES256`). `publicOnlyJwk` refuses any `d` and any other algorithm, so a private member can never be served. The set comes from the `ErxSigningKey` table: every key the Clinic ever signed with.
- **Cache:** `Cache-Control: public, max-age=3600, stale-if-error=86400` and a strong `ETag` (304 on `If-None-Match`). Consumers use erx-core `JwksCache`: fresh 1 h, serve stale up to 24 h when the Clinic is down (old prescriptions must keep verifying), refetch once per minute at most when a `kid` is unknown, fail closed when there is neither a fresh nor a usable stale copy.
- **Trust anchor:** the pharmacy decides which key sets it trusts (exact URLs or a pinned set). Nothing in an event can add a key.
- **Where it lives:** on the Clinic host. Whether it also lives on `verify.kiorex.com` (D-9) and whether Kiorex mirrors it is still open (founder question below).

## 5. Key rotation (a runbook step: asymmetric KMS keys cannot rotate themselves)

1. Create the new key with the tofu module (human; new `key_id`). Choose a NEW `kid`; a `kid` is never reused (the Clinic refuses a known `kid` with a different public key, and a retired `kid`).
2. Set `ERX_SIGNER_KMS_KEY_ID` and `ERX_SIGNER_KID` to the new values and restart the Clinic API. The first sign-off registers the new key as ACTIVE and marks the previous one RETIRED with `retiredAt`.
3. The key set now lists both. The retired key stays published until `retiredAt + 10 years` (`publishableKeys`), so every prescription signed under it keeps verifying for the retention floor.
4. Pharmacies pick the new key up by themselves (unknown `kid` triggers one refetch). With a pinned set, add the new key to `ERX_TRUSTED_JWKS_JSON` first.
5. Never delete the old KMS key inside the retention floor (the module sets the maximum deletion window; the key policy denies everyone but the break-glass role). Compromise of a key: retire it at once, then decide with counsel whether to cancel and re-issue what it signed (the signatures it made stay verifiable, which is why the incident decision is a human one).

## 6. Retention (10-year floor)

- Clinic: a visit that issued a prescription cannot be hard deleted (`409 RX_RETENTION_HOLD`, even when amended); every signature carries `retainUntil = signedAt + 10 years`; retired keys stay in the key set for 10 years from retirement.
- Pharmacy: no code deletes prescriptions, lines, lifecycle events or tokens (a source guard test fails the build if one appears).
- Kiorex relay: delivered rows keep ids and codes for 10 years (hard delete only with `RX_RELAY_HARD_DELETE=true` and after the floor); payloads are shorter-lived (section 37 of the handoff).

## 7. What a human must do or decide

1. Approve and apply the KMS module (paid): kx-test on AWS now; the Egypt launch is Huawei (confirm the region offers `EC_P256` signing keys and the DEW attribute names with a real read-only plan).
2. Add `@aws-sdk/client-kms` (and later `@huaweicloud/huaweicloud-sdk-kms`) to the Clinic when the key exists, and confirm the Huawei SDK class names in `kmsClientFromHuaweiSdk` against the real package.
3. Decide `ERX_TRUST_ENFORCE` per market after the pilot; who holds the break-glass role; whether JWKS is also on `verify.kiorex.com`.
4. Meta/WhatsApp template ids and final AR/EN copy for the four patient notices (`RX_CANCELLED`, `RX_SUPERSEDED`, `RX_PHARMACY_CHOSEN`, `RX_PHARMACY_CHANGED`); the copy deliberately avoids the word prescription (the PHI guard blocks it on SMS, push and WhatsApp).
5. Counsel: whether a server signature counts for anything in each market; nothing in the product says "legally valid".
