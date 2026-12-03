# payment_secrets

Kiorly Pay payment secrets (mandate sections 27 and 28, gap G15). **Written and validated only (`tofu validate`, 3 Dec 2026): never applied, no key or secret exists.** Creating the key and secrets is a paid, human step (KMS key monthly charge and per-secret charges on both clouds; check the price pages at the time).

Same interface on both clouds, like `secrets` and `erx_signing_kms`: `payment_secrets/aws` and `payment_secrets/huawei` take the same variables and return the same outputs.

| | AWS (kx-test, pilot) | Huawei Cloud (Egypt production) |
|---|---|---|
| Key | dedicated symmetric KMS key, automatic rotation (`key_rotation_days`), alias `alias/<prefix>-pay-secrets-<env>` | dedicated DEW/KMS `AES_256` key, `rotation_enabled`, `rotation_interval` |
| Secrets | one Secrets Manager secret per purpose, id `<product>/<env>/<purpose>`, no version (reads NOT_FOUND until the founder puts one) | one CSMS secret per purpose, name `<product>-<env>-<purpose>` (max 64), initial value `__UNSET__` (reads NOT_FOUND) |
| Who reads | inline role policy on `reader_principals`: `GetSecretValue`, `DescribeSecret` on these secrets; `kms:Decrypt` only via Secrets Manager | custom policy (`huaweicloud_identity_role`, type XA) for the workload agency; **action names UNVERIFIED**, see `csms_read_actions` |
| Events | none in the module (CloudTrail + the WS4 alert on `kiorly_pay_secret_*`) | optional `huaweicloud_csms_event` to an SMN topic; **event type names UNVERIFIED** |
| Expiry | n/a | optional `expire_time` on every secret; the engines resolver refuses expired values and warns 7 days before |

Names match `@kiorex/engines` `secretStore` exactly: `AwsSecretsManagerStore.secretId("/kiorex/prod/x") = "kiorex/prod/x"`, `HuaweiCsmsStore.secretName("/kiorex/prod/x") = "kiorex-prod-x"`. Payment configuration holds the neutral reference `secret:/kiorex/<env>/<purpose>` (output `reference_prefix`); the workload's `SECRET_STORE` (output `workload_binding`) picks the cloud. Moving Egypt production between clouds changes the deployment variables, not the payment configuration (scenario J).

**Inputs:** name_prefix, tags, product, env, purposes (default = `PSP_SECRETS` purposes at 3 Dec 2026), reader_principals, key_deletion_window_days, key_rotation_days, secret_recovery_window_days (AWS), secret_expiry_epoch_ms, notification_target_urn, csms_event_types, csms_read_actions (Huawei).
**Outputs:** kms_key_id, secret_names, reference_prefix, workload_binding, reader_policy_json.

Not wired into `modules/stack` yet: wiring changes every environment's plan and is a reviewed human step (add `module "payment_secrets_<cloud>"` beside `secrets_<cloud>` with `count = local.is_<cloud> ? 1 : 0`).

## Before the first human plan on Huawei (founder actions)
1. Verify the Huawei Cloud region for Egypt and that DEW (KMS and CSMS) is offered there; replace `REPLACE_AFTER_REGION_VERIFICATION`.
2. Take the CSMS endpoint host from Huawei's official Regions and Endpoints page and set `HUAWEI_CSMS_ENDPOINT` for the workload (the engines adapter has no default host on purpose).
3. Confirm `csms_read_actions` and `csms_event_types` against the DEW permissions and event-notification pages.
4. Values: put each secret per `_docs/payments/PAY_SECRET_ROTATION_RUNBOOK.md`; never in tfvars, state, chat or tickets.

## Validate
```
cd infra/tofu/modules/payment_secrets/examples/aws-plan && tofu init -backend=false && tofu validate
cd ../huawei-example && tofu init -backend=false && tofu validate
```
(`scripts/validate-all.sh` picks up both modules and both examples.)
