# Financial automation qualification (V5.1 Part 14), 12 Dec 2026

Scope of this report: the shared engines in `platform/engines`. Product repositories (Clinic, Pharmacy, Dental, Radiology, Lab) were **not** modified and their finance screens were **not** re-inspected beyond the fiscal search, so product-level status is labelled NOT_INSPECTED rather than guessed.

| Part | Requirement | Engine status | Product status |
|---|---|---|---|
| 76 | Internal invoice automation, duplicate prevention | `invoice` flows exist per product; commerce kernel has idempotent invoice creation (`createInvoice` returns DUPLICATE) | PREEXISTING, NOT_INSPECTED here; no tax submission anywhere (guard) |
| 77 | Cash reconciliation (opening, sales, refunds, expenses, movements, expected, counted, difference, review) | `financial-close.ts` `closeCash`: BUILT, FIXTURE_TESTED. A count is a human input; the reviewer differs from the counter | NOT_WIRED |
| 78 | Bank reconciliation: exact, candidate, partial, grouped, unmatched | `matchBank`: only EXACT (same currency, amount, reference) is final; near, partial and grouped matches are candidates needing a second person (`confirmCandidate`); never crosses currencies or settled receipts. Existing `reconcile.ts` kept | NOT_WIRED; no bank import or live bank connection built (read-only bank integrations remain unqualified) |
| 79 | Payment-provider reconciliation | Existing Kiorly Pay reconciliation and `provider-idempotency` untouched; Gate D stays closed | PREEXISTING |
| 80 | Receivables: ageing, reminders, disputes | `insurance-rcm.ts` ageing and denial work items exist; reminder policy not changed | PREEXISTING |
| 81 | Payables, supplier liabilities, three-way match | `procurement.ts` `matchPurchaseOrder` exists | PREEXISTING; procurement session owns extensions |
| 82 | Expense classification | NOT_DONE (belongs to the document-intelligence and finance-agent work; tax treatment is never decided by AI) | NOT_DONE |
| 83 | Financial closing preparation | `prepareClose`: unresolved material items block finalisation; receivables/payables informational; approver must differ from preparer; non-material items do not block | BUILT, FIXTURE_TESTED; NOT_WIRED |
| 84 | Provider tax reporting and export ends at export | `accounting-package.ts`; no step submits | BUILT, FIXTURE_TESTED |
| 85 | Integrity: integer minor units, currency, provenance, maker-checker, no invented balancing entries | All new code uses integer minor units; no function creates an adjusting entry; mixed currency refused | FIXTURE_TESTED |

## Not done
Product wiring and screens; bank statement import; expense classification; any payment, refund or transfer execution (none is built, by design); automated period finalisation (a person finalises; the engine only says whether it may).

## Automation level
Everything here is A0 to A2 (observe, recommend, prepare). No financial action is executed by these engines, so no approval or compensation path is needed; the Autopilot A3/A4 levels still cap financial commitments.
