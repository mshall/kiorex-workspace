# Kiorly Pay: secret insertion and rotation runbook

Owner: WS4. Written 3 Dec 2026. It covers the payment secrets in `infra/tofu/modules/payment_secrets` (default purposes = `PSP_SECRETS` in kiorex-platform `pay/psp-config.ts`). None of these secrets exists yet; this is the procedure for when they do.

Rules: secret values never go into chat, tickets, e-mail, git, tfvars, OpenTofu state, screenshots or shell history. Put them from a trusted workstation, or from the cloud console with MFA. Only the founder or a delegated finance officer puts production values. Engineers never see them.

## Names (one secret per purpose and environment)

| Reference in configuration (cloud-neutral) | AWS Secrets Manager secret id | Huawei CSMS secret name |
|---|---|---|
| `secret:/kiorex/<env>/<purpose>` | `kiorex/<env>/<purpose>` | `kiorex-<env>-<purpose>` |

`<env>` is `test`, `pilot` or `prod`. The workload's `SECRET_ENVIRONMENT` must match it, otherwise the resolver refuses the reference (`WRONG_ENVIRONMENT`). Sandbox keys go into `test`. Live keys go into `prod` and never into `test`.

## First insertion

1. Confirm the container exists (created by the human-applied IaC) and is empty. On AWS it has no version. On Huawei its value is the sentinel `__UNSET__`, which the resolver treats as missing.
2. Get the value from the provider dashboard (see the founder checklist for each provider's registration and key pages).
3. Put it:
   - AWS console: Secrets Manager, the secret, "Retrieve secret value", then "Edit" (plaintext). Or use the CLI with the value read from a file you delete afterwards, never typed on the command line.
   - Huawei console: Data Encryption Workshop, Cloud Secret Management Service, the secret, "Add Version". The new version becomes the current one.
4. Check presence without reading the value: the Payments connection check (`pay-connection.service.ts` today; the resolver's `describe()` after WS2 adoption) shows `SET` and the version id.
5. Record in the secrets register: purpose, environment, date, who put it, provider key id or last 4 characters as the provider displays them, and the expiry date if the provider has one.

## Planned rotation

Do this every 12 months at least, when a person with access leaves, when a provider asks, or within 14 days of an expiry (`KiorlyPayCredentialExpiring`).

**API keys (provider allows two active keys):**
1. Create a new key at the provider; keep the old key active.
2. Put the new value as a new version (step 3 above).
3. Invalidate the cache with the ops "reload secrets" action, or wait for the TTL (5 minutes).
4. Watch `kiorly_pay_provider_requests_total{error_class="UNAUTHORIZED"}` for 30 minutes.
5. Revoke the old key at the provider. Record the rotation in the register.

**Webhook signing secrets:**
1. Put the new secret as a new version first. On AWS, Secrets Manager labels the version it replaced `AWSPREVIOUS`, and the verifier accepts both. On Huawei, configure `HUAWEI_CSMS_PREVIOUS_STAGE` with a stage that points to the old version; otherwise only the current version is accepted.
2. Change the secret at the provider (or register the new endpoint secret).
3. Watch `kiorly_pay_webhooks_total{result="invalid_signature"}`. It should stay flat.
4. After the provider's retry window (at least 72 hours), the old version may be retired.

**Providers that allow one key only:** schedule a low-traffic window, drain the provider (new checkouts route elsewhere or pause), rotate, check, then undrain.

**Fingerprint pepper (`payment-fingerprint-pepper`):** do not rotate in place. Changing it breaks fingerprint matching for saved methods and fraud features. Rotation is a planned migration (dual-hash period) owned by WS2.

**Encryption keys (KMS):** automatic key-material rotation is on (`key_rotation_days`). It needs no action, because old material stays available for decryption.

## Emergency rotation (suspected compromise)

1. Revoke the key at the provider immediately, accepting the outage. This is the containment step.
2. Create a new key and put it (first insertion steps 3 and 4), then invalidate the caches.
3. For webhook secrets: also check the inbox for events signed with the old secret after the suspected exposure time, and hold them for review.
4. Follow `PAY_INCIDENT_RUNBOOK.md#suspected-card-data-or-credential-compromise`.

## Resolution failures

Alert `KiorlyPaySecretResolutionErrors`. Payments that need the secret are refused; that is the intended fail-closed behaviour.

| `describe()` state / error | Meaning | Action |
|---|---|---|
| `MISSING` / `NOT_FOUND` | No value, or still `__UNSET__` | Put the value (first insertion) |
| `EXPIRED` | The store reports the value expired | Rotate now |
| `REFUSED` / `WRONG_ENVIRONMENT` | The reference names another environment | Fix the configuration (maker-checker); never copy a prod value into test or the reverse |
| `REFUSED` / `LOCAL_STORE_REFUSED` | The local store is configured in a production-class environment | Fix `SECRET_STORE` |
| `NO_STORE` | The pinned store (e.g. `aws-sm:`) is not bound here | Use the neutral `secret:` reference |
| `ERROR` / `BACKEND_ERROR` | The secret service is unreachable or access is denied | Check the workload identity (task role or agency), the read policy, the KMS key state and the VPC endpoint. On Huawei, check `HUAWEI_CSMS_ENDPOINT` and the project id. |
| `INVALID` / `NAME_TOO_LONG` | The CSMS name would exceed 64 characters | Shorten the purpose (max 41 characters for `kiorex-prod-`) |
