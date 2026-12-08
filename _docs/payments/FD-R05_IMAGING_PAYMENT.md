# FD-R05 — Marketplace imaging payment

## Merchant vs PSP (confirmed 8 Dec 2026)

- **Merchant of record:** the **radiology facility** (provider organisation).
- Use a **PSP agreement that supports facility-level onboarding and settlement**.
- **Kiorly Pay:** orchestration only (intents, ledger, callbacks) — not a stored-value wallet.
- **Payment channels (rails):** common Egypt methods via licensed PSPs when sandboxes/LIVE exist.

## When the patient is charged (F2 — closed 8 Dec 2026)

1. For **eligible scans**: collect a **10%** deposit of the confirmed patient price at booking (pilot rate — measure conversion, no-shows, and refunds before changing it).
2. Collect the **balance at the facility**.
3. Keep **pay-at-facility** for scans that are not on the eligible-deposit list.
4. Checkout copy for non-deposit / remainder: **Pay at facility**.

Live charge remains blocked until `Pay-sandbox` + `Gate-D` are closed.

## Eng next

Deposit + balance payment intents behind product Pay flags OFF; simulator first. Do not enable live marketplace imaging charge until Gate D closes.
