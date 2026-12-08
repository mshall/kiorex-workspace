# Insurance Financial Ledger Integration

## Boundaries

| Concern | Owner |
|---------|-------|
| Patient co-pay / self-pay / refunds | Kiorly Pay (orchestration) |
| Insurance receivable | Product ledger + insurance-rcm helpers |
| Payer settlement | Remittance import / partner adapter |
| Platform SaaS fees | KiorlyInvoice — never patient Invoice |

## Split example (EGP minor)

Contracted 100000; payer 80000; patient 20000 → collect patient via Pay; receivable 80000 until remittance; short-pay 5000 stays classified — never auto-shifted to patient.

Helper: `buildFundingSplit` / `splitShare`.
Clinic existing commission paths must remain unchanged without parity tests.
