# ADR-113: Canonical accounting model (management accounting)

**Status: ACCEPTED. Approved by the founder on 10 Dec 2026 (FA-04, [record](../founder-approvals/ANSWERS_2026-12-10.md)). No separate finance owner or accountant review is recorded. Nothing here is implemented or changes any running behaviour.**

## Context

Each product keeps its own authoritative money records (Clinic: invoices, `BillingPayment`, `RevenueEntry` posted when money is collected, the claim
settlement subledger; Pharmacy and Lab: their own sale, payment and ledger tables; Kiorex marketplace money: the platform `LedgerTx`/`LedgerEntry`).
The products do not yet share one written definition of when revenue exists, what a receivable is, or what a collection does. This ADR proposes that
definition. It creates **no new ledger**: it is a posting contract that each existing authoritative store must map to.

Limits: management accounting only. No statutory accounting, tax treatment or filing is decided or assumed here (providers file their own taxes,
ADR-011). VAT is left out of the examples on purpose.

## Decision

1. **Revenue is recognised when the service is delivered** (accrual), at the agreed price after agreed discounts. Money received is not revenue.
2. **Collecting a receivable reduces the receivable.** It never creates revenue.
3. Money received before delivery is a **customer deposit (liability)** until the service is delivered.
4. Every amount owed has one debtor: patient or payer. Moving it between debtors is its own entry, only where the contract or policy allows it.
5. Posted entries are never edited or deleted. A correction is a compensating entry that names the one it reverses.
6. One business event posts once: each entry carries an idempotency key built from the source document.
7. Entries balance, per currency, in integer minor units. No mixed-currency entry.
8. "Cash collected" stays available as its own measure, clearly named, so cash views do not change meaning silently.

| Event | Debit | Credit |
|---|---|---|
| Service delivery (earns revenue) | Patient receivable, Payer receivable | Service revenue |
| Invoice issuance | none: the invoice is the document for the receivable; issuing it again posts nothing | |
| Deposit before delivery | Cash or Bank | Customer deposits |
| Deposit applied at delivery | Customer deposits | Patient receivable |
| Cash collection / payment allocation | Cash or Bank | the receivable it settles; any excess to Unallocated receipts |
| Remittance settlement | Bank | Payer receivable; excess to Unallocated receipts |
| Adjustment (contractual disallowance) | Contractual adjustments (reduces revenue) | Payer receivable |
| Transfer to patient (where allowed) | Patient receivable | Payer receivable |
| Write-off (uncollectable) | Bad-debt expense | the receivable |
| Refund approved | Refunds and returns (reduces revenue) | Refunds payable |
| Refund paid | Refunds payable | Cash or Bank |
| Reversal | the original entry with sides swapped, referencing it | |

## Journal examples (EGP, independently worked, no VAT)

**A. Self-pay, 1,000.** Delivery: Dr Patient receivable 1,000 / Cr Revenue 1,000. Collection: Dr Cash 1,000 / Cr Patient receivable 1,000.
Result: revenue 1,000, cash 1,000, receivable 0.

**B. Insured, 1,000 with 200 co-payment; payer pays 700 of 800.**
1. Delivery: Dr Patient receivable 200, Dr Payer receivable 800 / Cr Revenue 1,000.
2. Co-payment: Dr Cash 200 / Cr Patient receivable 200.
3. Remittance: Dr Bank 700 / Cr Payer receivable 700.
4. Disallowance of 60: Dr Contractual adjustments 60 / Cr Payer receivable 60.
5. 40 moved to the patient (only if the contract allows): Dr Patient receivable 40 / Cr Payer receivable 40.
6. Patient cannot pay the 40, approved write-off: Dr Bad-debt expense 40 / Cr Patient receivable 40.
Result: revenue 1,000, adjustments 60, bad debt 40, cash and bank 900, both receivables 0.

**C. Overpayment.** Payer receivable 800, remittance 900: Dr Bank 900 / Cr Payer receivable 800, Cr Unallocated receipts 100.
Unallocated stays a liability until it is allocated or returned.

**D. Refund of example A.** Approval: Dr Refunds and returns 1,000 / Cr Refunds payable 1,000. Payment: Dr Refunds payable 1,000 / Cr Cash 1,000.
Result: net revenue 0, cash 0.

**E. Remittance posted in error (700).** Dr Payer receivable 700 / Cr Bank 700, referencing the original. The correct allocation is then posted anew.

**F. Deposit 300 for a 1,000 service.** Receipt: Dr Cash 300 / Cr Customer deposits 300. Delivery: Dr Patient receivable 1,000 / Cr Revenue 1,000, then
Dr Customer deposits 300 / Cr Patient receivable 300. Result: revenue 1,000 on the delivery date, 700 still owed.

## Alternatives

- **Cash basis** (revenue = money collected). Simple and close to how visit revenue is posted today, but insurer work shows no revenue until the
  remittance arrives and receivables sit outside the books.
- **Hybrid** (cash for self-pay, accrual for insured). Two definitions of one number; reports cannot be added up.

## Consequences

- Each product writes a posting map from its own records to these events; reports that now read collections as revenue are renamed or re-based.
- No history is rewritten. A cut-over date is chosen; earlier periods keep their old definition and are labelled.
- Claim-to-ledger reconciliation can then be defined: receivable opened = settled + adjusted + transferred + written off + still open.

## Approved answers (10 Dec 2026)

| Question | Decision |
|---|---|
| Accrual or cash basis for management reports | Accrual: revenue when the service is delivered |
| When a service is delivered | Clinic: visit closed. Lab and Radiology: report released. Pharmacy: goods handed over. Dental: procedure marked completed |
| May a payer shortfall be moved to the patient | Only where the contract allows, approved by a finance manager |
| Who approves write-offs and refunds | One person requests and a different person approves. No amount limits are set |
| Cut-over | The first day of a month after this is built. Past periods are not restated |

## Open points

- **Amount limits** for write-offs and refunds. Until limits are set, every write-off and refund needs the second person.
- **Cut-over date.** Chosen once the posting maps are built.
