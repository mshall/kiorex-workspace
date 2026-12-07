# Per-market daily cost cap (founder 7 Dec 2026)

## Default

| Setting | Value |
|---|---|
| Cap | **10,000 EGP / market / day** |
| Storage | `ASSISTANT_POLICY.budgets.costPerMarketDayMinor` = **1_000_000** (EGP has 2 minor digits) |
| Warn | **80%** (`COST_CAP_WARN_BP`, default `8000`) |
| At 100% | Breaker trips → deterministic WhatsApp booking path until midnight Africa/Cairo |

## Configurable

1. **Cap amount:** Growth config draft `ASSISTANT_POLICY` → change `budgets.costPerMarketDayMinor` → two-person approve (maker-checker).  
2. **Warn %:** env `COST_CAP_WARN_BP` (basis points, 1–10000).  
3. **Who gets alerts:** env (secrets/config on the host, never commit real numbers):

```bash
COST_CAP_ALERT_EMAILS=ops@kiorly.com,founder@example.com
COST_CAP_ALERT_PHONES=+2010XXXXXXXX,+9715XXXXXXXX
```

## Notifications (Email + SMS + WhatsApp)

On **warn** and on **trip**, MessagingHub sends the same clear bilingual (EN+AR) message on all three channels to every configured recipient. Mock mode still writes `MessageLog` rows. Live Meta/SMS/email need existing MessagingHub REAL gates and templates.

If recipients are unset: audit + ops banner only (no throw).

## Scope

This cap meters **assistant / AI gateway spend** recorded in `AssistantUsageDaily` (the launch-guide “per-market daily cost cap”). Campaign ad spend uses separate campaign daily budgets. SaaS hosting is not included.
