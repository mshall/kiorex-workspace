# FD-R05 — Marketplace imaging payment (founder 7 Dec 2026)

## Merchant vs PSP

- **Merchant of record:** the **radiology facility** (provider organisation).
- **Kiorly Pay:** orchestration only (intents, ledger, callbacks) — not a stored-value wallet.
- **Payment channels (rails):** common Egypt methods via licensed PSPs when sandboxes/LIVE exist — bank cards, Fawry, InstaPay, Vodafone Cash, we Cash, etc. Channel list is not a merchant decision.

## When the patient is charged

1. **10%** of the radiology fee when the **booking is confirmed** (deposit / hold intent).  
2. **Remainder** when the patient is at the facility, **before the session starts**.

Refunds/cancellations follow facility policy + Pay reconciliation; no live charge until `Pay-sandbox` + `Gate-D` are closed.

## Eng next

Deposit + balance payment intents behind product Pay flags OFF; simulator first.
