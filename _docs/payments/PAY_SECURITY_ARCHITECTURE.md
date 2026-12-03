# Kiorly Pay: security architecture

Owner: WS4 (Kiorly Pay programme). Written 3 Dec 2026 against the code at origin/main that day. Mandate sections 27, 28, 38; gaps G15, G17. Companion documents: `PAY_THREAT_MODEL.md`, `PAY_PCI_READINESS.md`, `PAY_INCIDENT_RUNBOOK.md`, `PAY_SECRET_ROTATION_RUNBOOK.md`, `PAY_DR_RUNBOOK.md`.

Evidence labels follow the programme tracker. Nothing in this document has been verified in production; Kiorly Pay has no live provider and no real card payment as of this date.

## 1. Principles

1. **No card data in Kiorex.** Card numbers (PAN), CVV and PINs are entered only on the provider's hosted page. Kiorex stores provider references and tokens, plus brand, last 4 digits and a peppered fingerprint where the provider returns them. (BUILT: `PspCapabilities.hostedCheckout`, `PaymentIntent` has no PAN field.)
2. **No medical data to providers.** Provider requests carry the amount, currency, an opaque payment id and the return URLs. They never carry a diagnosis, prescription, clinical record or service description that reveals care. (Mandate 27. Check point: provider contract tests; threat T-I3.)
3. **Secrets by reference, cloud-neutral.** Configuration holds `secret:/kiorex/<env>/<purpose>` (a bare path is refused in platform code). The environment's `SECRET_STORE` (AWS Secrets Manager, Huawei Cloud CSMS, or local for development) resolves it at run time through `@kiorex/engines` `secretStore`. Resolution fails closed. (FIXTURE_TESTED in engines 0.11.1; adopted by pay-core, see section 6.)
4. **Two people for money-moving configuration.** Real mode, provider credentials, routes, fees and payouts need maker-checker. (BUILT for real mode: `INTEGRATION_MODES`, `mode-guard.ts`. The control plane for the rest is WS2.)
5. **Append-only financial records.** The ledger balances per currency at commit and refuses UPDATE and DELETE at the database. (Platform: balance at commit BUILT. Append-only and per-currency balance are P0 for WS2, G16.)
6. **Fail closed.** A missing secret, an unknown provider outcome, an invalid route or an unverifiable webhook stops the operation. It never falls back to a default or to a second provider. (Mandate 15. Unknown outcomes are not failed over, which is BUILT for the circuit-open case only; the full attempt model is WS2.)
7. **Observable without leaking.** Metrics use bounded labels only. Logs carry ids and classes, never values. See `platform/observability/payments` (WS4).

## 2. Components and trust boundaries

```mermaid
flowchart LR
  subgraph Patient["Patient device (untrusted)"]
    W[Kiorex web / app]
  end
  subgraph PSP["Licensed provider (PCI DSS Level 1 service provider, to confirm per provider)"]
    HP[Hosted payment page]
    PAPI[Provider API]
  end
  subgraph Kx["Kiorex platform (Kiorly Pay) — production cloud: AWS today, Huawei Cloud Egypt planned"]
    API[platform-api: pay, commissions]
    JOBS[platform-jobs: reconciliation, settlement, payouts, outbox]
    DB[(PostgreSQL: intents, attempts, ledger, webhook inbox, audit)]
    SS[secretStore resolver]
    CP[Payment Control Center / ops API]
  end
  subgraph Cloud["Cloud secret service"]
    SM[AWS Secrets Manager + KMS]
    CSMS[Huawei CSMS + DEW/KMS]
  end
  subgraph Products["Kiorly products (Clinic, Pharmacy, Lab, Radiology, Dental)"]
    PR[Product APIs]
  end
  W -- "1 create checkout (JWT)" --> API
  API -- "2 create session (secret from SS)" --> PAPI
  W -- "3 full-page redirect / system browser" --> HP
  HP -- "4 card data (never touches Kiorex)" --> PAPI
  PAPI -- "5 signed webhook" --> API
  HP -- "6 redirect back (no card data)" --> W
  PR -- "signed service request" --> API
  API --> DB
  JOBS --> DB
  JOBS -- "status, settlement files, payouts" --> PAPI
  SS -- "workload identity" --> SM
  SS -- "workload identity" --> CSMS
  CP -- "staff SSO + MFA, maker-checker" --> API
```

| Boundary | Crossing | Control | Status |
|---|---|---|---|
| B1 patient to Kiorex | create checkout, view status | Patient JWT; org and patient scoping; rate limits | BUILT |
| B2 Kiorex to provider | session creation, status, refund, payout | TLS; provider credential from the secret store; idempotency key per operation; circuit breaker; timeouts | BUILT (idempotency per operation is WS2 P0) |
| B3 patient to provider | card entry | Hosted page on the provider's domain; full-page redirect (web `window.location.assign`), system browser sheet (app `expo-web-browser`); no iframe, no Kiorex script on the payment page | BUILT; see PCI pack for what this implies |
| B4 provider to Kiorex | webhooks | HMAC or provider signature, timestamp tolerance (`webhookToleranceSec`), dedupe by event id; durable inbox and authorised replay | Signature and dedupe BUILT. Durable inbox is WS2 P0 (Phase 0 finding 1). |
| B5 product to Kiorly Pay | product payment API | Signed service requests (no provider credentials in products), org scoping | Partial; the unified product API is WS2 and WS5 |
| B6 Kiorex to secret store | resolve secret | Workload identity only (ECS task role on AWS, CCE workload agency on Huawei), read-only policy on payment secrets, KMS decrypt only through the secret service | IaC written (`infra/tofu/modules/payment_secrets`), not applied |
| B7 staff to control plane | configuration, refunds, payouts | SSO, MFA, role permissions, maker-checker, audit hash chain (E48) | Partly BUILT; control center is WS6 |

## 3. Identity and access

- **Workloads:** no long-lived cloud keys in containers. AWS uses the ECS task role (container credentials endpoint) and Huawei uses the CCE workload agency, which supplies an IAM token for `X-Auth-Token`. The payment workload's read policy covers only the payment secrets and decryption through the secret service (`reader_policy_json` output).
- **Least privilege by environment:** each environment has its own key and its own secret set (`/kiorex/test/...`, `/kiorex/prod/...`). The resolver refuses a reference for another environment (`WRONG_ENVIRONMENT`) and refuses the local store in staging, pilot and production.
- **Humans:** production read access to payment secrets is limited to the break-glass role, and every use is alerted (`KiorlyPayBreakGlassUsed`). Writing secret values is a founder or delegated-finance action under the rotation runbook. Nobody pastes secret values into chat, tickets, tfvars or OpenTofu state.
- **Segregation of duties:** the person who requests real mode, a route change, a fee change or a payout batch cannot approve it (`makerChecker` engine). Developers have no production write access to payment tables.
- **Tenant isolation:** every payment row carries the organisation and merchant. Queries are scoped, and the tenant sweep test kit (`@kiorex/engines/testkit` `tenantSweep`) covers the pay routes. Merchant-specific provider accounts keep credentials separate per merchant (scenario E, WS2).

## 4. Data protection

| Data | Where | Protection |
|---|---|---|
| Provider credentials, webhook secrets, fingerprint pepper | Cloud secret service only | KMS-encrypted with a dedicated payment key that rotates yearly. Values never leave the secret service except into the process that uses them. `SecretHandle` prints `[redacted]`. |
| Payment intents, attempts, refunds, disputes, ledger | PostgreSQL | Encrypted volume and backups (infra `database` module); TLS in transit; append-only ledger (G16) |
| Card facts (brand, last 4, fingerprint) | PostgreSQL | No PAN and no CVV. The fingerprint is an HMAC with a pepper from the secret store. |
| Webhook raw bodies | Webhook inbox (WS2) | Kept for audit and replay. May hold the provider's masked card data; never PAN. Retention to be set with counsel. |
| Logs and metrics | Log service, metrics | Ids and classes only. `redactText` scrubs known secret values from vendor error text before logging. |

Residency: Egypt production data and secrets stay in the Huawei Cloud Egypt region once that region and its services are verified (founder action). There is no cross-region copy of payment data or secrets without written approval (mandate 28). DR copies stay inside the residency boundary (`PAY_DR_RUNBOOK.md`).

## 5. Cloud portability (G15, scenario J)

```mermaid
flowchart TB
  CFG["Payment configuration<br/>secret:/kiorex/prod/paymob-secret-key"] --> R[secretStore.SecretResolver]
  ENV["Deployment variables<br/>SECRET_STORE, SECRET_ENVIRONMENT, endpoint ids"] --> R
  R -->|SECRET_STORE=aws-sm| A[AwsSecretsManagerStore<br/>SigV4 GetSecretValue]
  R -->|SECRET_STORE=huawei-csms| H[HuaweiCsmsStore<br/>ShowSecretVersion latest]
  R -->|SECRET_STORE=local, dev only| L[LocalDevStore]
```

The provider adapters and the payment configuration name only neutral references. The cloud is a deployment fact, so moving an environment between AWS and Huawei Cloud changes deployment variables and IaC, not payment code or configuration. Scenario J (`platform/test/pay-cloud-portability.test.ts`) checks this automatically. Known AWS-specific path that remains: the platform container's database-secret bootstrap (`docker-entrypoint.mjs`), which is outside payment code. It is allow-listed and recorded.

Huawei facts used (official API reference, read 3 Dec 2026): ShowSecretVersion `GET /v1/{project_id}/secrets/{secret_name}/versions/{version_id}`, `latest` accepted, `X-Auth-Token`; response `version.secret_string`, `version.version_metadata.{id, create_time, expire_time, version_stages}`; `secret_name` `^[a-zA-Z0-9_-]{1,64}$`. Not verified: the CSMS endpoint host for the Egypt region, the region itself, the IAM action names and the event type names. These are founder actions, and the code does not guess them.

## 6. Secrets lifecycle

- **Create:** IaC creates empty containers (`payment_secrets` module). On AWS a secret has no version until one is put. On Huawei CSMS a secret needs an initial value, so it starts with the sentinel `__UNSET__`, which resolves as NOT_FOUND.
- **Put:** the founder or a delegated finance officer puts the value in the cloud console or CLI, following `PAY_SECRET_ROTATION_RUNBOOK.md`.
- **Use:** pay-core resolves at adapter construction and calls `reveal()` only at the vendor call. The readiness gate (`assertAll`) refuses real mode while any reference is missing, expired or refused.
- **Rotate:** put a new version. The resolver sees the new version id after its TTL (5 minutes) or immediately on `invalidate`. Webhook verifiers accept the current and previous versions during the provider's overlap window. Rotation raises the `rotated` event.
- **Expire:** where the store reports an expiry (CSMS `expire_time`, or a recorded vendor key expiry), the resolver warns 7 days ahead (alert at 14 days) and refuses the value after expiry.
- **Revoke:** disable the key at the provider first, then put a new value and invalidate. The incident runbook covers suspected compromise.

Integration status: adopted by WS2 on 3 Dec 2026 (kiorex-platform `47203bba`, `9facb911`): `pay/pay-secrets.ts` resolves every PSP secret through `secretStore`. A reference must name its store (`secret:` or `env:`); bare paths and cloud-pinned references are refused. Pilot and production refuse real mode when no store is bound. Scenario J passes (`PAY_SCENARIO_J_EVIDENCE.md`). Comms and provider channel configuration use the same resolver since 4 Dec 2026 (kiorex-platform `9a8582c7`).

## 7. Webhook authentication and replay

Per provider: Paymob HMAC-SHA512 over the documented field order; Stripe signature header with timestamp; neutral providers `X-Webhook-Timestamp` and `X-Webhook-Signature = HMAC-SHA256(secret, "<ts>.<rawBody>")`. Every provider has a timestamp tolerance window, dedupe on the provider event id, and state changes guarded by the current status, so a late event cannot move a payment backwards. Invalid and replayed webhooks are counted (`kiorly_pay_webhooks_total{result}`) and alerted. A signature-valid event is never trusted for the amount alone: the amount and currency are compared with the intent (WS2 check, threat T-T2).

## 8. Monitoring, audit and response

- Metrics, alerts and dashboards: `platform/observability/payments` (definitions, generated Prometheus rules and Grafana JSON; not deployed).
- Audit: configuration changes and money actions write audit rows into the hash chain (E48), with the maker and checker recorded.
- Incident response: `PAY_INCIDENT_RUNBOOK.md`. Secret compromise and rotation: `PAY_SECRET_ROTATION_RUNBOOK.md`. Disaster recovery: `PAY_DR_RUNBOOK.md`.
- Dependency and code scanning: gitleaks and semgrep results exist in `platform/ops/results`. Running them in CI on the pay paths is a WS4 follow-up recorded in the tracker.

## 9. Release gates (mandate 27) and where they stand

| Gate | Status 3 Dec 2026 |
|---|---|
| No PAN or CVV in Kiorex | BUILT (hosted checkout only); attest per PCI pack |
| Hosted checkout preference | BUILT for card |
| Secrets management, rotation, cloud-neutral | Engine FIXTURE_TESTED and adopted by pay (scenario J PASS); IaC validated, not applied |
| Webhook auth and replay protection | BUILT; durable inbox WS2 P0 |
| Tenant isolation | LOCAL_TESTED; merchant credential isolation (scenario E) WS2 |
| Ledger immutability | NOT_IMPLEMENTED (G16, WS2 P0) |
| Maker-checker | BUILT for real mode; control plane WS2 and WS6 |
| Monitoring and alerting | Definitions as code (WS4); emitters WS2; deployment human |
| Threat model, incident response, DR runbooks | Written (WS4, this set) |
| PCI evidence | Readiness pack written; SAQ type to be confirmed with the acquirer or a QSA |
| Funds-flow legal review | NEEDS_HUMAN (counsel, CBE); regulated functions stay disabled |
