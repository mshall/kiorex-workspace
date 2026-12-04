# Kiorly Pay metrics catalogue (GENERATED from definitions.ts; do not edit)

Emitters wire these; WS4 defines them. Status `emitted` = kiorex-platform PayMetricsService exposes it today under this name; `planned` = specified, not yet emitted (rules on it cannot fire yet). Labels are bounded vocabularies or opaque ids only; no patient, card, amount, reference or free text.

| Metric | Type | Labels | Emitter | Status | Meaning |
|---|---|---|---|---|---|
| `kiorly_pay_provider_requests_total` | counter | `provider`, `provider_account`, `country`, `method`, `operation`, `outcome`, `error_class` | WS2 pay-core | planned | Provider operations by outcome |
| `kiorly_pay_provider_latency_seconds` | histogram | `provider`, `operation` | WS2 pay-core | planned | Provider call latency |
| `kiorly_pay_provider_up` | gauge | `provider`, `country` | WS2 pay-core | planned | 1 when the provider circuit is closed and the last health probe passed, 0 otherwise |
| `kiorly_pay_payments_total` | counter | `provider`, `merchant`, `country`, `currency`, `method`, `outcome` | WS2 pay-core | planned | Payment intents reaching a terminal or pending state |
| `kiorly_pay_unknown_attempts` | gauge | none | WS2 pay-core | emitted | Attempts whose provider outcome is unknown (never failed over) |
| `kiorly_pay_unknown_oldest_age_seconds` | gauge | none | WS2 pay-core | emitted | Age of the oldest unknown attempt |
| `kiorly_pay_duplicate_charge_suspects_total` | counter | `provider`, `country` | WS2 pay-core | planned | More than one successful capture for one payment intent or idempotency key (must stay 0) |
| `kiorly_pay_webhooks_total` | counter | `provider`, `result` | WS2 pay-core | planned | Inbound provider webhooks by verification and processing result |
| `kiorly_pay_routing_decisions_total` | counter | `country`, `method`, `provider`, `decision` | WS2 pay-core | planned | Routing engine decisions |
| `kiorly_pay_queue_depth` | gauge | `queue` | WS2 pay-core | planned | Pending items per payment queue |
| `kiorly_pay_queue_oldest_seconds` | gauge | `queue` | WS2 pay-core | planned | Age of the oldest pending item per payment queue |
| `kiorly_pay_financial_exceptions_total` | counter | `exception`, `provider`, `country` | WS2 pay-core | planned | Financial integrity exceptions raised by the ledger and reconciliation |
| `kiorly_pay_ledger_imbalance_minor` | gauge | `currency` | WS2 pay-core | emitted | Debits minus credits per currency in minor units, over the whole ledger (must be 0) |
| `kiorly_pay_attempts_last_hour` | gauge | `account`, `state`, `failure_class` | WS2 pay-core | emitted | Provider attempts started in the last hour |
| `kiorly_pay_no_route_last_hour` | gauge | none | WS2 pay-core | emitted | Payments refused because no provider account was eligible (last hour) |
| `kiorly_pay_webhook_inbox` | gauge | `state` | WS2 pay-core | emitted | PSP webhook inbox rows by state |
| `kiorly_pay_webhook_invalid_signatures_total` | counter | `psp` | WS2 pay-core | emitted | Rejected webhook signatures since process start (exposed with TYPE gauge; resets on restart) |
| `kiorly_pay_kill_switches_active` | gauge | none | WS2 pay-core | emitted | Emergency stops in force |
| `kiorly_pay_payout_in_transit_oldest_age_seconds` | gauge | none | WS2 pay-core | emitted | Age of the oldest submitted, unconfirmed payout |
| `kiorly_pay_disputes_evidence_due_soon` | gauge | none | WS2 pay-core | emitted | Open disputes without evidence due within 3 days |
| `kiorly_pay_refunds_requested_over_24h` | gauge | none | WS2 pay-core | emitted | Refunds still REQUESTED after 24 hours |
| `kiorly_pay_ledger_check_timestamp_seconds` | gauge | none | WS2 pay-core | planned | Unix time of the last completed ledger integrity check |
| `kiorly_pay_reconciliation_last_success_timestamp_seconds` | gauge | `provider`, `country` | WS2 pay-core | planned | Unix time of the last successful reconciliation run per provider |
| `kiorly_pay_reconciliation_runs_total` | counter | `provider`, `outcome` | WS2 pay-core | planned | Reconciliation runs by outcome |
| `kiorly_pay_reconciliation_unmatched` | gauge | `provider` | WS2 pay-core | planned | Unmatched lines after the last reconciliation run |
| `kiorly_pay_settlement_delay_seconds` | gauge | `provider`, `country`, `stage` | WS2 pay-core | planned | Age of the oldest captured payment not yet settled, per provider |
| `kiorly_pay_payouts_total` | counter | `provider`, `country`, `outcome` | WS2 commissions | planned | Payout attempts by outcome |
| `kiorly_pay_refunds_total` | counter | `provider`, `country`, `outcome` | WS2 pay-core | planned | Refunds by outcome |
| `kiorly_pay_disputes_open` | gauge | `provider`, `country` | WS2 pay-core | planned | Open disputes and chargebacks |
| `kiorly_pay_config_changes_total` | counter | `change`, `actor_kind`, `approved` | WS2 pay-core | planned | Payment configuration changes (control plane), approved = maker-checker completed |
| `kiorly_pay_secret_resolutions_total` | counter | `store`, `secret_outcome` | WS4 secret store | planned | Secret store resolutions (engines secretStore onEvent), reference never exported |
| `kiorly_pay_secret_expiry_seconds` | gauge | `store`, `provider` | WS4 secret store | planned | Seconds until the earliest payment secret or provider credential expires (store expiresAt or recorded vendor key expiry) |

## Label vocabularies

| Label | Values |
|---|---|
| `provider` | PSP id from the provider registry (paymob, fawry, stripe, instapay, bank_ipn, card, kiorex_pay, synthetic) |
| `provider_account` | opaque provider-account id (merchant-specific credentials, scenario E) |
| `merchant` | opaque merchant id |
| `country` | ISO 3166-1 alpha-2 market |
| `currency` | ISO 4217 code |
| `method` | card | wallet | instapay | fawry_ref | bank_transfer | apple_pay | google_pay | qr | terminal | bnpl |
| `operation` | authorize | capture | sale | refund | void | payout | status | tokenize | charge_saved |
| `outcome` | success | failure | pending | unknown |
| `error_class` | mandate failure classes: TIMEOUT | NETWORK | RATE_LIMITED | UNAUTHORIZED | REJECTED | INVALID_REQUEST | PROVIDER_UNAVAILABLE | BAD_RESPONSE | DECLINED | FRAUD_BLOCKED | CONFIG |
| `result` | webhook: accepted | duplicate | invalid_signature | replayed | out_of_order | unknown_provider | parse_error |
| `decision` | routing: primary | fallback | rejected_no_route | rejected_unsafe_failover | rejected_config |
| `queue` | outbox | webhook_inbox | settlement_import | payout | reconciliation |
| `exception` | ledger_imbalance | duplicate_capture | refund_exceeds_capture | settlement_mismatch | orphan_webhook | currency_precision |
| `change` | provider | route | country | merchant | fee | secret_ref | mode |
| `actor_kind` | maker | checker | system | break_glass |
| `approved` | true | false (false = applied without a checker: unauthorised) |
| `store` | aws-sm | huawei-csms | local | env |
| `secret_outcome` | hit | miss | error | stale_served | rotated |
| `stage` | pending_settlement | settled | paid_out |
| `account` | opaque provider-account id as emitted by PayMetricsService (same domain as provider_account) |
| `state` | attempt state (STARTED | SUCCEEDED | FAILED | UNKNOWN ...) or webhook inbox state, bounded enums from the platform schema |
| `failure_class` | mandate failure class or NONE |
| `psp` | PSP id from the provider registry (same domain as provider) |

## Alerts

| Alert | Severity | Covers (mandate 38) | Owner | For | Runbook |
|---|---|---|---|---|---|
| KiorlyPayProviderFailureSpike | page | failure spike | payments on-call | 10m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#provider-failure-spike` |
| KiorlyPayDeclineSpike | ticket | failure spike | payments ops | 30m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#decline-spike` |
| KiorlyPayProviderDown | page | provider outage | payments on-call | 5m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#provider-outage` |
| KiorlyPayProviderLatencyHigh | ticket | provider outage | payments on-call | 15m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#provider-outage` |
| KiorlyPayUnknownOutcomesAccumulating | page | unknown-outcome accumulation | payments on-call | 15m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#unknown-outcomes` |
| KiorlyPayUnknownOutcomeStale | page | unknown-outcome accumulation | payments on-call | 5m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#unknown-outcomes` |
| KiorlyPayDuplicateChargeSuspected | page | duplicate-charge indicator | payments on-call + finance | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#duplicate-charge` |
| KiorlyPayInvalidWebhookSpike | page | invalid webhook spike | security + payments on-call | 10m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#invalid-webhooks` |
| KiorlyPayLedgerImbalance | page | ledger imbalance | finance + payments on-call | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#ledger-imbalance` |
| KiorlyPayLedgerCheckStale | ticket | ledger imbalance | payments on-call | 30m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#ledger-imbalance` |
| KiorlyPayReconciliationFailing | ticket | reconciliation failure | finance ops | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#reconciliation` |
| KiorlyPayReconciliationStale | ticket | reconciliation failure | finance ops | 1h | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#reconciliation` |
| KiorlyPaySettlementDelayed | ticket | settlement delay | finance ops | 1h | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#settlement-delay` |
| KiorlyPayPayoutFailures | page | payout failure | finance ops | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#payout-failure` |
| KiorlyPayUnauthorisedConfigChange | page | unauthorised config change | security | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#unauthorised-config-change` |
| KiorlyPayBreakGlassUsed | page | unauthorised config change | security | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#unauthorised-config-change` |
| KiorlyPayCredentialExpiring | ticket | credential expiry | payments on-call | 1h | `_docs/payments/PAY_SECRET_ROTATION_RUNBOOK.md#planned-rotation` |
| KiorlyPaySecretResolutionErrors | page | credential expiry | payments on-call | 5m | `_docs/payments/PAY_SECRET_ROTATION_RUNBOOK.md#resolution-failures` |
| KiorlyPayQueueBacklog | ticket | settlement delay | payments on-call | 15m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#queue-backlog` |
| KiorlyPayPayoutInTransitStale | ticket | payout failure | finance ops | 1h | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#payout-failure` |
| KiorlyPayRefundsStuck | ticket | payout failure | payments ops | 30m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#refunds-stuck` |
| KiorlyPayDisputeEvidenceDue | ticket | settlement delay | finance ops | 30m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#dispute-evidence-due` |
| KiorlyPayKillSwitchActive | ticket | unauthorised config change | payments on-call | 0m | `_docs/payments/PAY_INCIDENT_RUNBOOK.md#kill-switch-active` |
