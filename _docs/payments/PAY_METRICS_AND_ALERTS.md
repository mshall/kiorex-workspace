# Kiorly Pay metrics and alert definitions (WS2, 3 December 2026)

Source: `kiorex-platform/apps/api/src/pay/pay-metrics.service.ts`. Endpoints for ops roles only: `GET /api/v1/admin/payments/metrics` (JSON) and `GET /api/v1/admin/payments/metrics.prom` (Prometheus text). Every metric is an aggregate. Labels are provider account ids, states, failure classes, currencies and PSP names. No payer, card, booking, amount-per-person or clinical value is ever a label or a value. WS4 wires these rules into the monitoring stack (dashboards, paging). Status: **BUILT, FIXTURE_TESTED** (`test/pay-load.int.spec.ts`, metrics case). Nothing is scraped in any environment yet.

## Metrics

| Metric | Meaning | SLI it feeds |
|---|---|---|
| `kiorly_pay_attempts_last_hour{account,state,failure_class}` | Provider attempts started in the last hour | Provider availability and success rate per account; internal failures (no account) and provider failures are separate |
| `kiorly_pay_no_route_last_hour` | Payments refused because no account was eligible | Configuration health |
| `kiorly_pay_unknown_attempts` | Attempts with an unknown outcome (never failed over) | Financial safety |
| `kiorly_pay_unknown_oldest_age_seconds` | Age of the oldest unknown attempt | Resolution delay |
| `kiorly_pay_webhook_inbox{state}` | Inbox rows: RECEIVED, PROCESSING, PROCESSED, IGNORED, FAILED, DEAD | Webhook delay, dead letters |
| `kiorly_pay_webhook_invalid_signatures_total{psp}` | Signature rejections since the process started | Attack or misconfiguration |
| `kiorly_pay_kill_switches_active` | Emergency stops in force | Operations |
| `kiorly_pay_ledger_imbalance_minor{currency}` | Debits minus credits per currency (must be 0) | Ledger integrity |
| `kiorly_pay_payout_in_transit_oldest_age_seconds` | Oldest payout submitted and not yet confirmed | Settlement delay |
| `kiorly_pay_disputes_evidence_due_soon` | Open disputes without evidence, due within 3 days | Dispute deadlines |
| `kiorly_pay_refunds_requested_over_24h` | Refunds still REQUESTED after 24 hours | Refund failures |

## Alert rules (Prometheus syntax; thresholds are starting values for founder or finance approval)

```yaml
groups:
- name: kiorly-pay
  rules:
  - alert: KiorlyPayLedgerImbalance          # P1, page: must never happen (the database refuses unbalanced and edited postings)
    expr: max(abs(kiorly_pay_ledger_imbalance_minor)) > 0
    for: 0m
  - alert: KiorlyPayUnknownOutcomesAccumulating   # P1: possible duplicate-charge exposure; resolve by inquiry or reconciliation, never by failover
    expr: kiorly_pay_unknown_attempts > 5 or kiorly_pay_unknown_oldest_age_seconds > 3600
    for: 5m
  - alert: KiorlyPayWebhookDeadLetters        # P2: a verified provider event could not be applied
    expr: kiorly_pay_webhook_inbox{state="DEAD"} > 0
    for: 0m
  - alert: KiorlyPayWebhookBacklog            # P2: events waiting for retry
    expr: kiorly_pay_webhook_inbox{state="FAILED"} > 20
    for: 10m
  - alert: KiorlyPayInvalidWebhookSpike       # P2 (security): forged or misconfigured webhook source
    expr: increase(kiorly_pay_webhook_invalid_signatures_total[10m]) > 20
  - alert: KiorlyPayProviderFailureSpike      # P2: one account's failure share in the last hour
    expr: sum by (account) (kiorly_pay_attempts_last_hour{state=~"FAILED|UNKNOWN"}) / sum by (account) (kiorly_pay_attempts_last_hour) > 0.2 and sum by (account) (kiorly_pay_attempts_last_hour) >= 20
    for: 10m
  - alert: KiorlyPayNoEligibleProvider        # P2: configuration change or outage leaves payments without a route
    expr: kiorly_pay_no_route_last_hour > 0
    for: 5m
  - alert: KiorlyPayKillSwitchActive          # P3 (information): an emergency stop is in force
    expr: kiorly_pay_kill_switches_active > 0
    for: 30m
  - alert: KiorlyPayPayoutNotConfirmed        # P2: a submitted payout has no bank confirmation after 3 business days
    expr: kiorly_pay_payout_in_transit_oldest_age_seconds > 259200
  - alert: KiorlyPayDisputeEvidenceDue        # P2: a dispute deadline is close and no evidence has been sent
    expr: kiorly_pay_disputes_evidence_due_soon > 0
  - alert: KiorlyPayRefundsStuck              # P2
    expr: kiorly_pay_refunds_requested_over_24h > 0
```

Also in the mandate, but not here yet: configuration changes (the `growth.config.*` and `pay.*` audit rows already record every change with the actor), credential expiry (WS4 secret store), and reconciliation freshness (`ReconciliationRun.createdAt`; WS4 adds the gauge).

## Runbook pointers

- Ledger imbalance: stop payouts (`KX_PAY_PAYOUT_LIFECYCLE` keeps them REQUESTED), then run `GET /admin/payments/reconciliation`. The database triggers make an imbalance impossible through the application, so an imbalance means tampering by a table owner: escalate to security.
- Unknown outcomes: `POST /admin/payments/control-plane/resolve-unknown`. This only ever asks the original provider account. Escalated attempts (24 h or more) go to reconciliation against the provider report. Never retry on another provider.
- Dead letters: `GET /admin/payments/webhook-inbox?state=DEAD`. Fix the cause, then `POST /admin/payments/webhook-inbox/:id/replay` with a written reason (audited).
- Provider failure spike: put the kill switch on the account (`POST /admin/payments/control-plane/kill-switches`, one person). New payments then route to the next eligible account. Lifting it needs a second person.
