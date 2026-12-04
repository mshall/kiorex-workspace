/**
 * Kiorly Pay observability as code (mandate section 38; WS4). Single source for the payment metrics catalogue, the alert rules and the dashboards.
 * `generate.ts` renders it into portable artefacts (Prometheus alerting rules, usable by Amazon Managed Prometheus and by Huawei AOM's Prometheus-compatible engine,
 * and Grafana dashboard JSON). Nothing here is applied: wiring the emitters is WS2 (pay-core), deploying rules and dashboards is a reviewed human step.
 *
 * Privacy rule (mandate 27, 38): labels are bounded enums or opaque ids. Never a patient, a person, a card fragment, an amount, a reference, an email, a phone,
 * a diagnosis or free text. `FORBIDDEN_LABELS` is enforced by the test.
 */

export type MetricType = 'counter' | 'gauge' | 'histogram';
/** `emitted`: kiorex-platform `PayMetricsService.prometheus()` exposes it today under exactly this name (reconciled with WS2 on 4 Dec 2026; the test checks the
 *  platform source when the sibling checkout is present). Every other metric is PLANNED: specified here, not yet emitted, so rules on it cannot fire until WS2 adds it. */
export interface MetricDef { name: string; type: MetricType; help: string; labels: string[]; unit?: string; emitter: 'WS2 pay-core' | 'WS4 secret store' | 'WS2 commissions'; buckets?: number[]; emitted?: true }

/** Bounded label vocabularies (documented so the emitter can enforce them). `merchant` and `provider_account` are opaque ids (cuid), never names. */
export const LABELS: Record<string, string> = {
  provider: 'PSP id from the provider registry (paymob, fawry, stripe, instapay, bank_ipn, card, kiorex_pay, synthetic)',
  provider_account: 'opaque provider-account id (merchant-specific credentials, scenario E)',
  merchant: 'opaque merchant id',
  country: 'ISO 3166-1 alpha-2 market',
  currency: 'ISO 4217 code',
  method: 'card | wallet | instapay | fawry_ref | bank_transfer | apple_pay | google_pay | qr | terminal | bnpl',
  operation: 'authorize | capture | sale | refund | void | payout | status | tokenize | charge_saved',
  outcome: 'success | failure | pending | unknown',
  error_class: 'mandate failure classes: TIMEOUT | NETWORK | RATE_LIMITED | UNAUTHORIZED | REJECTED | INVALID_REQUEST | PROVIDER_UNAVAILABLE | BAD_RESPONSE | DECLINED | FRAUD_BLOCKED | CONFIG',
  result: 'webhook: accepted | duplicate | invalid_signature | replayed | out_of_order | unknown_provider | parse_error',
  decision: 'routing: primary | fallback | rejected_no_route | rejected_unsafe_failover | rejected_config',
  queue: 'outbox | webhook_inbox | settlement_import | payout | reconciliation',
  exception: 'ledger_imbalance | duplicate_capture | refund_exceeds_capture | settlement_mismatch | orphan_webhook | currency_precision',
  change: 'provider | route | country | merchant | fee | secret_ref | mode',
  actor_kind: 'maker | checker | system | break_glass',
  approved: 'true | false (false = applied without a checker: unauthorised)',
  store: 'aws-sm | huawei-csms | local | env',
  secret_outcome: 'hit | miss | error | stale_served | rotated',
  stage: 'pending_settlement | settled | paid_out',
  account: 'opaque provider-account id as emitted by PayMetricsService (same domain as provider_account)',
  state: 'attempt state (STARTED | SUCCEEDED | FAILED | UNKNOWN ...) or webhook inbox state, bounded enums from the platform schema',
  failure_class: 'mandate failure class or NONE',
  psp: 'PSP id from the provider registry (same domain as provider)',
};
export const FORBIDDEN_LABELS = ['patient', 'patient_id', 'user', 'user_id', 'email', 'phone', 'name', 'card', 'pan', 'last4', 'bin', 'amount', 'reference', 'order_id', 'booking_id', 'payment_id', 'intent_id', 'diagnosis', 'prescription', 'token', 'secret', 'value', 'ip', 'message'];

const LAT_BUCKETS = [0.1, 0.25, 0.5, 1, 2, 4, 8, 15, 30];

export const METRICS: MetricDef[] = [
  { name: 'kiorly_pay_provider_requests_total', type: 'counter', help: 'Provider operations by outcome', labels: ['provider', 'provider_account', 'country', 'method', 'operation', 'outcome', 'error_class'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_provider_latency_seconds', type: 'histogram', help: 'Provider call latency', unit: 'seconds', labels: ['provider', 'operation'], buckets: LAT_BUCKETS, emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_provider_up', type: 'gauge', help: '1 when the provider circuit is closed and the last health probe passed, 0 otherwise', labels: ['provider', 'country'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_payments_total', type: 'counter', help: 'Payment intents reaching a terminal or pending state', labels: ['provider', 'merchant', 'country', 'currency', 'method', 'outcome'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_unknown_attempts', type: 'gauge', help: 'Attempts whose provider outcome is unknown (never failed over)', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_unknown_oldest_age_seconds', type: 'gauge', help: 'Age of the oldest unknown attempt', unit: 'seconds', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_duplicate_charge_suspects_total', type: 'counter', help: 'More than one successful capture for one payment intent or idempotency key (must stay 0)', labels: ['provider', 'country'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_webhooks_total', type: 'counter', help: 'Inbound provider webhooks by verification and processing result', labels: ['provider', 'result'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_routing_decisions_total', type: 'counter', help: 'Routing engine decisions', labels: ['country', 'method', 'provider', 'decision'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_queue_depth', type: 'gauge', help: 'Pending items per payment queue', labels: ['queue'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_queue_oldest_seconds', type: 'gauge', help: 'Age of the oldest pending item per payment queue', unit: 'seconds', labels: ['queue'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_financial_exceptions_total', type: 'counter', help: 'Financial integrity exceptions raised by the ledger and reconciliation', labels: ['exception', 'provider', 'country'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_ledger_imbalance_minor', type: 'gauge', help: 'Debits minus credits per currency in minor units, over the whole ledger (must be 0)', labels: ['currency'], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_attempts_last_hour', type: 'gauge', help: 'Provider attempts started in the last hour', labels: ['account', 'state', 'failure_class'], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_no_route_last_hour', type: 'gauge', help: 'Payments refused because no provider account was eligible (last hour)', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_webhook_inbox', type: 'gauge', help: 'PSP webhook inbox rows by state', labels: ['state'], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_webhook_invalid_signatures_total', type: 'counter', help: 'Rejected webhook signatures since process start (exposed with TYPE gauge; resets on restart)', labels: ['psp'], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_kill_switches_active', type: 'gauge', help: 'Emergency stops in force', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_payout_in_transit_oldest_age_seconds', type: 'gauge', help: 'Age of the oldest submitted, unconfirmed payout', unit: 'seconds', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_disputes_evidence_due_soon', type: 'gauge', help: 'Open disputes without evidence due within 3 days', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_refunds_requested_over_24h', type: 'gauge', help: 'Refunds still REQUESTED after 24 hours', labels: [], emitter: 'WS2 pay-core', emitted: true },
  { name: 'kiorly_pay_ledger_check_timestamp_seconds', type: 'gauge', help: 'Unix time of the last completed ledger integrity check', unit: 'seconds', labels: [], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_reconciliation_last_success_timestamp_seconds', type: 'gauge', help: 'Unix time of the last successful reconciliation run per provider', unit: 'seconds', labels: ['provider', 'country'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_reconciliation_runs_total', type: 'counter', help: 'Reconciliation runs by outcome', labels: ['provider', 'outcome'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_reconciliation_unmatched', type: 'gauge', help: 'Unmatched lines after the last reconciliation run', labels: ['provider'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_settlement_delay_seconds', type: 'gauge', help: 'Age of the oldest captured payment not yet settled, per provider', unit: 'seconds', labels: ['provider', 'country', 'stage'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_payouts_total', type: 'counter', help: 'Payout attempts by outcome', labels: ['provider', 'country', 'outcome'], emitter: 'WS2 commissions' },
  { name: 'kiorly_pay_refunds_total', type: 'counter', help: 'Refunds by outcome', labels: ['provider', 'country', 'outcome'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_disputes_open', type: 'gauge', help: 'Open disputes and chargebacks', labels: ['provider', 'country'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_config_changes_total', type: 'counter', help: 'Payment configuration changes (control plane), approved = maker-checker completed', labels: ['change', 'actor_kind', 'approved'], emitter: 'WS2 pay-core' },
  { name: 'kiorly_pay_secret_resolutions_total', type: 'counter', help: 'Secret store resolutions (engines secretStore onEvent), reference never exported', labels: ['store', 'secret_outcome'], emitter: 'WS4 secret store' },
  { name: 'kiorly_pay_secret_expiry_seconds', type: 'gauge', help: 'Seconds until the earliest payment secret or provider credential expires (store expiresAt or recorded vendor key expiry)', unit: 'seconds', labels: ['store', 'provider'], emitter: 'WS4 secret store' },
];

export type Severity = 'page' | 'ticket';
export interface AlertDef { name: string; expr: string; for: string; severity: Severity; summary: string; runbook: string; owner: string; covers: string }

const RB = '_docs/payments/PAY_INCIDENT_RUNBOOK.md';
/** Mandate 38 alert classes, each mapped to at least one rule (checked by the test). */
export const REQUIRED_ALERT_CLASSES = ['failure spike', 'provider outage', 'unknown-outcome accumulation', 'duplicate-charge indicator', 'invalid webhook spike', 'ledger imbalance', 'reconciliation failure', 'settlement delay', 'payout failure', 'unauthorised config change', 'credential expiry'] as const;

export const ALERTS: AlertDef[] = [
  { name: 'KiorlyPayProviderFailureSpike', covers: 'failure spike', severity: 'page', owner: 'payments on-call', runbook: `${RB}#provider-failure-spike`, for: '10m',
    summary: 'Provider {{ $labels.provider }} failure rate above 20% for 10 minutes',
    expr: 'sum by (provider) (rate(kiorly_pay_provider_requests_total{outcome="failure",error_class!~"DECLINED|FRAUD_BLOCKED"}[10m])) / clamp_min(sum by (provider) (rate(kiorly_pay_provider_requests_total[10m])), 0.001) > 0.2 and sum by (provider) (rate(kiorly_pay_provider_requests_total[10m])) > 0.02' },
  { name: 'KiorlyPayDeclineSpike', covers: 'failure spike', severity: 'ticket', owner: 'payments ops', runbook: `${RB}#decline-spike`, for: '30m',
    summary: 'Decline rate on {{ $labels.provider }} {{ $labels.country }} above 40%',
    expr: 'sum by (provider, country) (rate(kiorly_pay_provider_requests_total{error_class="DECLINED"}[30m])) / clamp_min(sum by (provider, country) (rate(kiorly_pay_provider_requests_total{operation=~"sale|authorize"}[30m])), 0.001) > 0.4' },
  { name: 'KiorlyPayProviderDown', covers: 'provider outage', severity: 'page', owner: 'payments on-call', runbook: `${RB}#provider-outage`, for: '5m',
    summary: 'Provider {{ $labels.provider }} ({{ $labels.country }}) down or circuit open', expr: 'max by (provider, country) (kiorly_pay_provider_up) == 0' },
  { name: 'KiorlyPayProviderLatencyHigh', covers: 'provider outage', severity: 'ticket', owner: 'payments on-call', runbook: `${RB}#provider-outage`, for: '15m',
    summary: 'Provider {{ $labels.provider }} p95 latency above 8s', expr: 'histogram_quantile(0.95, sum by (provider, le) (rate(kiorly_pay_provider_latency_seconds_bucket[15m]))) > 8' },
  { name: 'KiorlyPayUnknownOutcomesAccumulating', covers: 'unknown-outcome accumulation', severity: 'page', owner: 'payments on-call', runbook: `${RB}#unknown-outcomes`, for: '15m',
    summary: '{{ $value }} unresolved unknown outcomes (no failover allowed until resolved)', expr: 'kiorly_pay_unknown_attempts > 5' },
  { name: 'KiorlyPayUnknownOutcomeStale', covers: 'unknown-outcome accumulation', severity: 'page', owner: 'payments on-call', runbook: `${RB}#unknown-outcomes`, for: '5m',
    summary: 'An unknown outcome is older than 1 hour', expr: 'kiorly_pay_unknown_oldest_age_seconds > 3600' },
  { name: 'KiorlyPayDuplicateChargeSuspected', covers: 'duplicate-charge indicator', severity: 'page', owner: 'payments on-call + finance', runbook: `${RB}#duplicate-charge`, for: '0m',
    summary: 'Possible duplicate charge on {{ $labels.provider }}', expr: 'sum by (provider, country) (increase(kiorly_pay_duplicate_charge_suspects_total[15m])) > 0 or sum by (provider, country) (increase(kiorly_pay_financial_exceptions_total{exception="duplicate_capture"}[15m])) > 0' },
  { name: 'KiorlyPayInvalidWebhookSpike', covers: 'invalid webhook spike', severity: 'page', owner: 'security + payments on-call', runbook: `${RB}#invalid-webhooks`, for: '10m',
    summary: 'Invalid webhook signatures for {{ $labels.psp }} (possible forgery or a rotated secret)', expr: 'sum by (psp) (increase(kiorly_pay_webhook_invalid_signatures_total[10m])) > 10' },
  { name: 'KiorlyPayLedgerImbalance', covers: 'ledger imbalance', severity: 'page', owner: 'finance + payments on-call', runbook: `${RB}#ledger-imbalance`, for: '0m',
    summary: 'Ledger out of balance in {{ $labels.currency }}', expr: 'max by (currency) (abs(kiorly_pay_ledger_imbalance_minor)) != 0' },
  { name: 'KiorlyPayLedgerCheckStale', covers: 'ledger imbalance', severity: 'ticket', owner: 'payments on-call', runbook: `${RB}#ledger-imbalance`, for: '30m',
    summary: 'Ledger integrity check has not completed for 26 hours', expr: 'time() - kiorly_pay_ledger_check_timestamp_seconds > 93600' },
  { name: 'KiorlyPayReconciliationFailing', covers: 'reconciliation failure', severity: 'ticket', owner: 'finance ops', runbook: `${RB}#reconciliation`, for: '0m',
    summary: 'Reconciliation failed for {{ $labels.provider }}', expr: 'sum by (provider) (increase(kiorly_pay_reconciliation_runs_total{outcome="failure"}[6h])) > 0' },
  { name: 'KiorlyPayReconciliationStale', covers: 'reconciliation failure', severity: 'ticket', owner: 'finance ops', runbook: `${RB}#reconciliation`, for: '1h',
    summary: 'No successful reconciliation for {{ $labels.provider }} in 36 hours', expr: 'time() - max by (provider) (kiorly_pay_reconciliation_last_success_timestamp_seconds) > 129600' },
  { name: 'KiorlyPaySettlementDelayed', covers: 'settlement delay', severity: 'ticket', owner: 'finance ops', runbook: `${RB}#settlement-delay`, for: '1h',
    summary: 'Captured funds on {{ $labels.provider }} unsettled for more than 4 days', expr: 'max by (provider, country) (kiorly_pay_settlement_delay_seconds{stage="pending_settlement"}) > 345600' },
  { name: 'KiorlyPayPayoutFailures', covers: 'payout failure', severity: 'page', owner: 'finance ops', runbook: `${RB}#payout-failure`, for: '0m',
    summary: 'Payout failures on {{ $labels.provider }}', expr: 'sum by (provider, country) (increase(kiorly_pay_payouts_total{outcome="failure"}[1h])) > 0' },
  { name: 'KiorlyPayUnauthorisedConfigChange', covers: 'unauthorised config change', severity: 'page', owner: 'security', runbook: `${RB}#unauthorised-config-change`, for: '0m',
    summary: 'Payment configuration changed without maker-checker ({{ $labels.change }} by {{ $labels.actor_kind }})', expr: 'sum by (change, actor_kind) (increase(kiorly_pay_config_changes_total{approved="false"}[5m])) > 0' },
  { name: 'KiorlyPayBreakGlassUsed', covers: 'unauthorised config change', severity: 'page', owner: 'security', runbook: `${RB}#unauthorised-config-change`, for: '0m',
    summary: 'Break-glass access changed payment configuration', expr: 'sum (increase(kiorly_pay_config_changes_total{actor_kind="break_glass"}[5m])) > 0' },
  { name: 'KiorlyPayCredentialExpiring', covers: 'credential expiry', severity: 'ticket', owner: 'payments on-call', runbook: '_docs/payments/PAY_SECRET_ROTATION_RUNBOOK.md#planned-rotation', for: '1h',
    summary: 'A payment credential for {{ $labels.provider }} expires within 14 days', expr: 'min by (store, provider) (kiorly_pay_secret_expiry_seconds) < 1209600' },
  { name: 'KiorlyPaySecretResolutionErrors', covers: 'credential expiry', severity: 'page', owner: 'payments on-call', runbook: '_docs/payments/PAY_SECRET_ROTATION_RUNBOOK.md#resolution-failures', for: '5m',
    summary: 'Payment secrets failing to resolve from {{ $labels.store }} (fail-closed: payments refused)', expr: 'sum by (store) (increase(kiorly_pay_secret_resolutions_total{secret_outcome="error"}[5m])) > 0' },
  { name: 'KiorlyPayQueueBacklog', covers: 'settlement delay', severity: 'ticket', owner: 'payments on-call', runbook: `${RB}#queue-backlog`, for: '15m',
    summary: 'Payment queue {{ $labels.queue }} oldest item older than 30 minutes', expr: 'max by (queue) (kiorly_pay_queue_oldest_seconds) > 1800' },
  { name: 'KiorlyPayPayoutInTransitStale', covers: 'payout failure', severity: 'ticket', owner: 'finance ops', runbook: `${RB}#payout-failure`, for: '1h',
    summary: 'A submitted payout has not been confirmed for 3 days', expr: 'kiorly_pay_payout_in_transit_oldest_age_seconds > 259200' },
  { name: 'KiorlyPayRefundsStuck', covers: 'payout failure', severity: 'ticket', owner: 'payments ops', runbook: `${RB}#refunds-stuck`, for: '30m',
    summary: '{{ $value }} refunds still REQUESTED after 24 hours', expr: 'kiorly_pay_refunds_requested_over_24h > 0' },
  { name: 'KiorlyPayDisputeEvidenceDue', covers: 'settlement delay', severity: 'ticket', owner: 'finance ops', runbook: `${RB}#dispute-evidence-due`, for: '30m',
    summary: '{{ $value }} open disputes need evidence within 3 days', expr: 'kiorly_pay_disputes_evidence_due_soon > 0' },
  { name: 'KiorlyPayKillSwitchActive', covers: 'unauthorised config change', severity: 'ticket', owner: 'payments on-call', runbook: `${RB}#kill-switch-active`, for: '0m',
    summary: '{{ $value }} payment kill switches in force', expr: 'kiorly_pay_kill_switches_active > 0' },
];

export interface Panel { title: string; kind: 'timeseries' | 'stat' | 'table'; exprs: Array<{ expr: string; legend?: string }>; unit?: string }
export interface Dashboard { uid: string; title: string; description: string; variables: string[]; panels: Panel[] }

export const DASHBOARDS: Dashboard[] = [
  { uid: 'kiorly-pay-executive', title: 'Kiorly Pay: executive', description: 'Volume, success and health across providers, countries and methods', variables: ['country', 'provider'], panels: [
    { title: 'Payment success rate', kind: 'stat', unit: 'percentunit', exprs: [{ expr: 'sum(rate(kiorly_pay_payments_total{outcome="success",country=~"$country",provider=~"$provider"}[1h])) / clamp_min(sum(rate(kiorly_pay_payments_total{country=~"$country",provider=~"$provider"}[1h])), 0.001)' }] },
    { title: 'Payments by outcome', kind: 'timeseries', exprs: [{ expr: 'sum by (outcome) (rate(kiorly_pay_payments_total{country=~"$country",provider=~"$provider"}[5m]))', legend: '{{outcome}}' }] },
    { title: 'Payments by method', kind: 'timeseries', exprs: [{ expr: 'sum by (method) (rate(kiorly_pay_payments_total{country=~"$country",provider=~"$provider"}[5m]))', legend: '{{method}}' }] },
    { title: 'Providers up', kind: 'table', exprs: [{ expr: 'max by (provider, country) (kiorly_pay_provider_up)' }] },
    { title: 'Open disputes', kind: 'stat', exprs: [{ expr: 'sum(kiorly_pay_disputes_open{country=~"$country"})' }] },
  ] },
  { uid: 'kiorly-pay-providers', title: 'Kiorly Pay: provider health and routing', description: 'Per-provider latency, errors by class, routing decisions, unknown outcomes, webhooks', variables: ['provider', 'country'], panels: [
    { title: 'Latency p50 / p95', kind: 'timeseries', unit: 's', exprs: [{ expr: 'histogram_quantile(0.5, sum by (provider, le) (rate(kiorly_pay_provider_latency_seconds_bucket{provider=~"$provider"}[5m])))', legend: 'p50 {{provider}}' }, { expr: 'histogram_quantile(0.95, sum by (provider, le) (rate(kiorly_pay_provider_latency_seconds_bucket{provider=~"$provider"}[5m])))', legend: 'p95 {{provider}}' }] },
    { title: 'Errors by class', kind: 'timeseries', exprs: [{ expr: 'sum by (provider, error_class) (rate(kiorly_pay_provider_requests_total{outcome="failure",provider=~"$provider",country=~"$country"}[5m]))', legend: '{{provider}} {{error_class}}' }] },
    { title: 'Routing decisions', kind: 'timeseries', exprs: [{ expr: 'sum by (decision) (rate(kiorly_pay_routing_decisions_total{country=~"$country"}[5m]))', legend: '{{decision}}' }] },
    { title: 'Unknown outcomes open', kind: 'timeseries', exprs: [{ expr: 'kiorly_pay_unknown_attempts', legend: 'unknown' }] },
    { title: 'Webhooks by result', kind: 'timeseries', exprs: [{ expr: 'sum by (provider, result) (rate(kiorly_pay_webhooks_total{provider=~"$provider"}[5m]))', legend: '{{provider}} {{result}}' }] },
  ] },
  { uid: 'kiorly-pay-financial', title: 'Kiorly Pay: financial integrity', description: 'Ledger balance, exceptions, reconciliation freshness, settlement delay, payouts, refunds', variables: ['provider', 'country'], panels: [
    { title: 'Ledger imbalance (must be 0)', kind: 'stat', exprs: [{ expr: 'max by (currency) (kiorly_pay_ledger_imbalance_minor)' }] },
    { title: 'Financial exceptions', kind: 'timeseries', exprs: [{ expr: 'sum by (exception) (increase(kiorly_pay_financial_exceptions_total{country=~"$country"}[1h]))', legend: '{{exception}}' }] },
    { title: 'Hours since last reconciliation', kind: 'table', exprs: [{ expr: '(time() - max by (provider) (kiorly_pay_reconciliation_last_success_timestamp_seconds)) / 3600' }] },
    { title: 'Unmatched reconciliation lines', kind: 'timeseries', exprs: [{ expr: 'sum by (provider) (kiorly_pay_reconciliation_unmatched{provider=~"$provider"})', legend: '{{provider}}' }] },
    { title: 'Oldest unsettled capture (days)', kind: 'table', exprs: [{ expr: 'max by (provider, country) (kiorly_pay_settlement_delay_seconds{stage="pending_settlement"}) / 86400' }] },
    { title: 'Payouts and refunds by outcome', kind: 'timeseries', exprs: [{ expr: 'sum by (outcome) (increase(kiorly_pay_payouts_total[1h]))', legend: 'payout {{outcome}}' }, { expr: 'sum by (outcome) (increase(kiorly_pay_refunds_total[1h]))', legend: 'refund {{outcome}}' }] },
  ] },
  { uid: 'kiorly-pay-security', title: 'Kiorly Pay: security and governance', description: 'Config changes and approvals, webhook verification failures, secret store health, credential expiry, queues', variables: [], panels: [
    { title: 'Config changes by approval', kind: 'timeseries', exprs: [{ expr: 'sum by (change, approved, actor_kind) (increase(kiorly_pay_config_changes_total[1h]))', legend: '{{change}} approved={{approved}} {{actor_kind}}' }] },
    { title: 'Invalid webhook signatures', kind: 'timeseries', exprs: [{ expr: 'sum by (psp) (increase(kiorly_pay_webhook_invalid_signatures_total[10m]))', legend: '{{psp}}' }] },
    { title: 'Secret resolutions by outcome', kind: 'timeseries', exprs: [{ expr: 'sum by (store, secret_outcome) (rate(kiorly_pay_secret_resolutions_total[5m]))', legend: '{{store}} {{secret_outcome}}' }] },
    { title: 'Days to earliest credential expiry', kind: 'table', exprs: [{ expr: 'min by (store, provider) (kiorly_pay_secret_expiry_seconds) / 86400' }] },
    { title: 'Queue depth and age', kind: 'timeseries', exprs: [{ expr: 'max by (queue) (kiorly_pay_queue_depth)', legend: 'depth {{queue}}' }, { expr: 'max by (queue) (kiorly_pay_queue_oldest_seconds)', legend: 'oldest s {{queue}}' }] },
  ] },
];

/**
 * kx-test CloudWatch bridge (founder-approved 4 Dec 2026, coordinator option A). There is no Prometheus on kx-test: the host timer `kx-pay-metrics`
 * reads the platform's token-scoped `GET pay/metrics.prom` once a minute and publishes these values into namespace `Kiorex/<env>` (dimension Env), and
 * `infra/tofu/modules/payment_alarms` turns CLOUDWATCH_ALARMS into alarms (it reads generated/cloudwatch-alarms.json). 9 metrics, 8 alarms, 1 dashboard.
 * `from` names the emitted Prometheus metric and how the publisher reduces it to one number (sum, max-abs, or increase since the previous run).
 */
export interface CwMetric { name: string; from: string; reduce: 'sum' | 'max_abs' | 'increase' | 'heartbeat'; unit: 'Count' | 'Seconds' | 'None' }
export const CLOUDWATCH_METRICS: CwMetric[] = [
  { name: 'kiorly_pay_metrics_scrape_ok', from: '(publisher: 1 when the scrape returned HTTP 200 and parsed, else 0)', reduce: 'heartbeat', unit: 'Count' },
  { name: 'kiorly_pay_ledger_imbalance_minor', from: 'kiorly_pay_ledger_imbalance_minor', reduce: 'max_abs', unit: 'None' },
  { name: 'kiorly_pay_unknown_attempts', from: 'kiorly_pay_unknown_attempts', reduce: 'sum', unit: 'Count' },
  { name: 'kiorly_pay_unknown_oldest_age_seconds', from: 'kiorly_pay_unknown_oldest_age_seconds', reduce: 'sum', unit: 'Seconds' },
  { name: 'kiorly_pay_webhook_invalid_signatures_increase', from: 'kiorly_pay_webhook_invalid_signatures_total', reduce: 'increase', unit: 'Count' },
  { name: 'kiorly_pay_payout_in_transit_oldest_age_seconds', from: 'kiorly_pay_payout_in_transit_oldest_age_seconds', reduce: 'sum', unit: 'Seconds' },
  { name: 'kiorly_pay_refunds_requested_over_24h', from: 'kiorly_pay_refunds_requested_over_24h', reduce: 'sum', unit: 'Count' },
  { name: 'kiorly_pay_disputes_evidence_due_soon', from: 'kiorly_pay_disputes_evidence_due_soon', reduce: 'sum', unit: 'Count' },
  { name: 'kiorly_pay_kill_switches_active', from: 'kiorly_pay_kill_switches_active', reduce: 'sum', unit: 'Count' },
];
export interface CwAlarm { name: string; alert: string; metric: string; statistic: 'Maximum' | 'Minimum' | 'Sum'; period: number; evaluationPeriods: number; threshold: number; comparison: 'GreaterThanThreshold' | 'LessThanThreshold'; missing: 'breaching' | 'notBreaching' | 'missing'; description: string }
/** Each alarm mirrors the Prometheus rule `alert` (same threshold and wait); the feed alarm is CloudWatch-only and catches a dead publisher or a refused token. */
export const CLOUDWATCH_ALARMS: CwAlarm[] = [
  { name: 'pay-metrics-feed-missing', alert: 'KiorlyPayMetricsFeedMissing', metric: 'kiorly_pay_metrics_scrape_ok', statistic: 'Minimum', period: 300, evaluationPeriods: 2, threshold: 1, comparison: 'LessThanThreshold', missing: 'breaching', description: 'The pay metrics publisher has not scraped successfully for 10 minutes: every other payment alarm is blind (PAY_INCIDENT_RUNBOOK.md#metrics-feed-missing)' },
  { name: 'pay-ledger-imbalance', alert: 'KiorlyPayLedgerImbalance', metric: 'kiorly_pay_ledger_imbalance_minor', statistic: 'Maximum', period: 60, evaluationPeriods: 1, threshold: 0, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'Ledger debits differ from credits in some currency (PAY_INCIDENT_RUNBOOK.md#ledger-imbalance)' },
  { name: 'pay-unknown-outcomes-accumulating', alert: 'KiorlyPayUnknownOutcomesAccumulating', metric: 'kiorly_pay_unknown_attempts', statistic: 'Minimum', period: 300, evaluationPeriods: 3, threshold: 5, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'More than 5 attempts with unknown outcome for 15 minutes (PAY_INCIDENT_RUNBOOK.md#unknown-outcomes)' },
  { name: 'pay-unknown-outcome-stale', alert: 'KiorlyPayUnknownOutcomeStale', metric: 'kiorly_pay_unknown_oldest_age_seconds', statistic: 'Minimum', period: 300, evaluationPeriods: 1, threshold: 3600, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'An unknown outcome is older than 1 hour (PAY_INCIDENT_RUNBOOK.md#unknown-outcomes)' },
  { name: 'pay-invalid-webhook-spike', alert: 'KiorlyPayInvalidWebhookSpike', metric: 'kiorly_pay_webhook_invalid_signatures_increase', statistic: 'Sum', period: 600, evaluationPeriods: 1, threshold: 10, comparison: 'GreaterThanThreshold', missing: 'notBreaching', description: 'More than 10 rejected webhook signatures in 10 minutes (PAY_INCIDENT_RUNBOOK.md#invalid-webhooks)' },
  { name: 'pay-payout-in-transit-stale', alert: 'KiorlyPayPayoutInTransitStale', metric: 'kiorly_pay_payout_in_transit_oldest_age_seconds', statistic: 'Minimum', period: 3600, evaluationPeriods: 1, threshold: 259200, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'A submitted payout is unconfirmed after 3 days (PAY_INCIDENT_RUNBOOK.md#payout-failure)' },
  { name: 'pay-refunds-stuck', alert: 'KiorlyPayRefundsStuck', metric: 'kiorly_pay_refunds_requested_over_24h', statistic: 'Minimum', period: 1800, evaluationPeriods: 1, threshold: 0, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'Refunds still REQUESTED after 24 hours (PAY_INCIDENT_RUNBOOK.md#refunds-stuck)' },
  { name: 'pay-dispute-evidence-due', alert: 'KiorlyPayDisputeEvidenceDue', metric: 'kiorly_pay_disputes_evidence_due_soon', statistic: 'Minimum', period: 1800, evaluationPeriods: 1, threshold: 0, comparison: 'GreaterThanThreshold', missing: 'missing', description: 'Open disputes need evidence within 3 days (PAY_INCIDENT_RUNBOOK.md#dispute-evidence-due)' },
];
