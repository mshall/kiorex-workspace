# FD-R05 — Marketplace imaging payment

## Merchant vs PSP (confirmed 8 Dec 2026)

- **Merchant of record:** the **radiology facility** (provider organisation).
- Use a **PSP agreement that supports facility-level onboarding and settlement**.
- **Kiorly Pay:** orchestration only (intents, ledger, callbacks) — not a stored-value wallet.
- **Payment channels (rails):** common Egypt methods via licensed PSPs when sandboxes/LIVE exist.

## When the patient is charged — **fork still open**

Founder’s 8 Dec paste listed both columns. Until one of F1 / F2 / F3 is chosen, eng must **not** invent a deposit rate in product code beyond sandboxed prototypes:

| Option | Rule |
|---|---|
| **F1** | Full amount at the facility. Checkout displays **Pay at facility**. Deposit **0%**. |
| **F2** | For eligible scans: **10%** of confirmed patient price at booking (pilot), balance at facility; other scans stay pay-at-facility. Measure conversion / no-shows / refunds before changing the rate. |
| **F3** | Hybrid described in free text by the founder. |

Live charge remains blocked until `Pay-sandbox` + `Gate-D` are closed. See `_docs/founder-approvals/ANSWERS_2026-12-08.md`.

## Eng next

Keep model B behind Pay flags OFF / simulator. Do not enable live marketplace imaging charge until F1|F2|F3 is recorded in `DECISIONS.json` and Gate D closes.
