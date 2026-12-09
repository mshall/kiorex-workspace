# Insurance RCM final qualification (V4.2 Wave 1 item 8), 9 Dec 2026

Evidence labels only. Nothing here is LOCAL_E2E_TESTED in a browser, and no live insurer, claim or money was used.

## Where each change is

| Repo | Ref | SHA | State |
|---|---|---|---|
| clinics-management | `kiorex` | `d533c852` | pushed, FIXTURE_TESTED |
| clinics-management | `main` | `cf056d70` | DEPLOYED to AWS with founder approval, run 48380489228 success, post-deploy smoke (health, login) OK; the new money paths were not exercised on live |
| kiorex-workspace (engines 0.21.0) | `main` | `3df0e9a` | pushed, architecture run 48367388592 success |
| kiorly-lab | `main` | `d87b0bb` | pushed; CI superseded by a newer push, run 48373185767 (`5a7b0e6`) pending at write time |
| kiorly-radiology | `main` | `d87bf23` | pushed; `ci` run 48372196784 and checkout-integrity 48372197167 success |

## What was wrong (re-verified at `ad3fa4a7`, live until this deploy)

1. Approval did not check payer, currency, batch, outstanding balance or claim changes.
2. Approval marked the line PAID with the receipt amount, so a partial or an overpayment was wrong.
3. Proposals were overwritten; there was no revocation and no reversal.
4. Auto-match compared with the claimed amount, not the outstanding one.
5. The review list returned a BigInt, which cannot be serialised to JSON.
6. A part-paid line could be rejected.
7. Engine `ClaimBook.remit` (Lab, Radiology) marked a short payment PAID and allowed no second remittance.

On the live pilot, propose, approve and review are behind `clinic.payers_tpa`. `POST /claims/remittances` is **not** behind that flag (it was not before this work either). The V4.1 report said the rewrite was behind the flag; that was wrong for this route.

## Controls now (Clinic, `kiorex`)

- Every proposal, approval and revocation locks the receipt row, then the claim line.
- Proposals are immutable versions (database trigger); one open proposal per receipt; approval names the exact version and is compare-and-set.
- Maker and checker must differ, for settlement and for reversal.
- `ClaimSettlementEntry` is append-only (database trigger). A correction is a compensating REVERSAL row.
- Ledger entry, line balance, audit row and outbox event commit in one transaction.
- Manual CSV statement import rejects the whole file on any bad row.
- Queues endpoint and a claims-page panel (EN and AR): to review, awaiting approval, conflicts, part-paid with age, ledger drift.

## The 23 regression cases

`apps/api/src/billing/e2-remittance-financial.integration.test.ts`, real Postgres: cases 01 to 23 plus serialisation, part-paid rejection and CSV import. Red first (22 failing before the fix, behavioural failures included), then green.

| Check | Result |
|---|---|
| API integration, fresh database seeded as CI does | 1504 pass, 0 fail, 1 not run |
| Money-path coverage, fresh database | pass (it failed once when re-run on a used database, in `ws5-kiorly-pay`) |
| Typecheck, web unit, API unit, api and web build | pass |
| Radiology | radiology-api 342 pass; root `contracts-pin` test fails (pin 1.74.0, index 1.82.0), not from this change |
| Lab | typecheck, lint, unit, insurance e2e pass; one `staff-credentials` e2e failure in the full run passed on re-run |

## Status and residual risk

| Item | Status |
|---|---|
| Clinic settlement invariants | IMPLEMENTED_UNVERIFIED (deployed; no browser E2E, no runtime exercise of the money paths) |
| Claim-to-ledger reconciliation | PARTIAL: claim settlement subledger only. No `RevenueEntry` is posted on settlement, because claim batches are built from invoice amounts already recorded as paid; posting again could double count. **Needs a founder or accountant decision.** |
| Insurance Control Center | PARTIAL: queues and four actions. Reversal has an API but no screen; CSV import has no screen |
| Lab, Radiology partial remittance | FIXTURE_TESTED. No maker-checker, no reversal, no durable receipts on these per-claim paths |
| Pharmacy, Dental | not on `ClaimBook.remit`; remittance paths not re-qualified |
| Live insurance | NO-GO (flag stays off) |
