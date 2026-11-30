# erx_signing_kms

The asymmetric key that signs electronic prescriptions (ADR-066, backlog P1-6). **Written and validated only: it has never been applied and no key exists.** Creating the key is a paid, human step (a monthly key charge plus a per-request charge; confirm the amounts on the provider's price page at the time). `plan` and `validate` never create anything.

Same interface on both providers, like `secrets` and `database`: `erx_signing_kms/aws` and `erx_signing_kms/huawei` take the same variables and return the same outputs, so the stack can switch cloud with `provider_name`.

| | AWS (kx-test, AWS KMS) | Huawei (Egypt launch, DEW/KMS) |
|---|---|---|
| Key | `ECC_NIST_P256`, `SIGN_VERIFY` (ES256) | `EC_P256`, `SIGN_VERIFY` (ES256) |
| Who may sign | key policy: `kms:Sign` and `kms:GetPublicKey` only to `signer_principal_arns` (the Clinic API task role); explicit Deny for everyone else | a grant per `signer_agency_ids` limited to `sign`, `describe-key`, `get-publickey` |
| Who may destroy or disable | only the break-glass role in `break_glass_principal_arns`; explicit Deny of `ScheduleKeyDeletion`, `DisableKey`, `PutKeyPolicy` for every other principal | `pending_days` (deletion delay) at its maximum; deletion and disabling are IAM actions only the break-glass human holds (document and enforce in the IAM policy of the account; the provider has no key policy) |
| Export | impossible (asymmetric KMS keys cannot be exported) | impossible (DEW keys cannot be exported) |
| Rotation | not available for asymmetric keys: a runbook step (new key, new `kid`, old key stays published 10 years) | same |

**Inputs:** name_prefix, tags, market, env, signer_principal_arns (AWS) / signer_agency_ids (Huawei), break_glass_principal_arns, account_id (AWS), deletion_window_days.
**Outputs:** key_id, key_arn (AWS), key_alias, algorithm, usage, config_for_clinic (the three environment values the Clinic needs, no secret among them).

One key per market and per environment: kx-test, pilot and production never share a key (ADR-066 point 5). The module takes `market` and `env` into the alias, so a second market is a second module call.

## What the Clinic needs after a human applies it
```
ERX_SIGNER=aws-kms | huawei-kms
ERX_SIGNER_KMS_KEY_ID=<key_id output>
ERX_SIGNER_KID=<a new kid, for example kms-eg-test-2027-01>   # every key gets its own kid; never reuse one
ERX_JWKS_ENABLED=1  ERX_JWKS_PUBLIC_URL=https://<clinic host>/.well-known/kiorex-erx/jwks.json
```
The pharmacy side lists that URL in `ERX_TRUSTED_JWKS_URLS` and turns on `ERX_SIGNATURE_VERIFY`. `ERX_TRUST_ENFORCE` is switched on last, per market, after the pilot (see `_docs/erx/ERX_BACKLOG.md`).

## Validate and plan
`scripts/validate-all.sh` validates both modules and both examples (no cloud calls, no credentials).
- **AWS:** `examples/aws-plan` uses fake provider settings that skip every credential and account check, so a real plan runs without touching a cloud (checked 30 Nov 2026: 2 to add, 0 to change, 0 to destroy; the key and its alias):
  ```
  cd modules/erx_signing_kms/examples/aws-plan && tofu init -backend=false && tofu plan -input=false
  ```
- **Huawei:** validated only. The Huawei provider authenticates when it is configured (tried with fake keys on 30 Nov 2026: `Authentication failed`), so a plan needs real read-only credentials, which is a human step. Before the first human plan, confirm the attribute names of `huaweicloud_kms_key` and `huaweicloud_kms_grant` against the provider version in use, and that the Egypt region offers `EC_P256` signing keys (not verified here).
