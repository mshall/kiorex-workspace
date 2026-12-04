# payment_alarms

Kiorly Pay alarms for an environment without Prometheus (kx-test today). AWS only; on Huawei Cloud the same definitions are meant for AOM, which has not been verified yet.

- **Source of truth:** `platform/observability/payments/definitions.ts` (`CLOUDWATCH_METRICS`, `CLOUDWATCH_ALARMS`), rendered to `generated/cloudwatch-alarms.json` by `generate.ts`. Change the definitions, regenerate, then plan.
- **Feed:** the host timer `kx-pay-metrics` (`infra/tofu/deploy/pay-metrics/`, installed over SSM with `install.sh` because host user data is near its 16 KB limit) reads the platform's token-scoped `GET pay/metrics.prom` once a minute and publishes into `Kiorex/<env>` (dimension `Env`). The host role already allows `cloudwatch:PutMetricData` in that namespace. The token is the key `PAY_METRICS_TOKEN` in the `platform` secret bag; it never appears in git, state, logs or chat.
- **Creates:** 1 SNS topic `<prefix>-pay-alerts` with **no subscriptions** (the founder chooses recipients), 8 alarms `<prefix>-pay-*`, 1 dashboard `<prefix>-kiorly-pay`.
- **Cost (eu-central-1 list price):** alarms USD 0.10 each per month, so 0.80. The 9 custom metrics and about 43,000 PutMetricData calls a month fit in the CloudWatch free tier only while the account publishes no more than 1 other custom metric (today: `Kiorex/test BackupOk`). Beyond that, each metric costs USD 0.30 per month. Dashboards are free up to 3 per account.
- The SNS topic is not KMS-encrypted: CloudWatch can publish to an encrypted topic only with a customer-managed key policy, and the alarm text carries no personal or payment data.
