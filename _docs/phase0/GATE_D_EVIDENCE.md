# Gate D (financial integrity): evidence pack, 3 Dec 2026

Gate D asks for financial invariants that are tested, not asserted: double-entry postings balance, idempotent replay posts nothing twice, no negative balances, refund bounds, and reversal symmetry. This page collects the evidence from every ledger. **Marking the gate satisfied is a founder decision** (handoff, founder-only items); this page states what was tested, where, and what it does not cover. Labels: everything below is LOCAL (private Postgres, synthetic data, sandbox-fake or mock PSPs). Nothing was run against a deployed environment or a real PSP.

| Ledger | Suite and commit | What it proves | How it was run |
|---|---|---|---|
| Kiorex Pay (E30, E31, E32) | kiorex-platform `8619b3c2` test(gate-d) financial-invariants suite | Three seeded runs of 30 mixed operations (checkout, signed capture webhooks delivered twice, amount and currency mismatches, partial, repeated and over refunds, out-of-order captures, completion and no-show releases, clinic cancellation, double payout run), invariants recomputed after every step: balanced single-sided integer entries, no negative liability or clearing balance, refunded <= captured, one capture transaction per captured payment, HELD and PAYABLE equal the payment rows, replaying every webhook posts nothing. Positive control catches a planted drift. | platform integration suite, private Postgres |
| Kiorly Clinic (E25, E29, E35) | workspace `e2e/test/xp/xp-98-gate-d-clinic.xp.ts` (16be57f) and `clinicLedgerInvariants` in `e2e/src/xp.ts` | A real desk payment (split across two methods) sent twice in parallel and again with the same Idempotency-Key posts one payment and one revenue row per method; the same key with another body is refused. CL1 to CL9 over the whole private database (synthetic demo seed plus every suite of the run): no negative credit wallet, signed ledger sums to the balance, open grant lots equal the balance, reservations within the balance, no negative usage units, allocations within the payment, refunds within the payment, one payment per idempotency key, refunds positive; C1 to C2 one Kiorex deposit per payment and per appointment. | cross-product harness, run `xp-2026-12-03T00-24-08-576Z` |
| Kiorly Pharmacy (E25, E26, E30, E31) | kiorly-pharmacy `067ae44` test(gate-d) | Three seeded runs x 30 mixed operations (cash, card, split and credit sales, returns, voids, customer credit payments, supplier invoices and payments, replays): exact money, balances equal entries within limits, payments cover, refund and reversal symmetry, stock conservation, idempotent replay; positive control. Defect found and fixed: a retried customer credit payment posted twice. | Pharmacy e2e 459 |
| Kiorly Lab (E25, E29) | kiorly-lab `3e66f2a` test(gate-d) | Every organisation nets to zero, API balance equals entries, no shared postings across organisations; parallel voids post one reversal; six identical payment requests post one entry; a void mirrors its invoice and a refund its payment; invoice + void and payment + full refund net to zero with exact decimals; UPDATE and DELETE on LedgerEntry refused by the database. | Lab API e2e 520 |
| Cross-product money chain | workspace `e2e/test/xp/xp-06-payment.xp.ts`, `xp-99-invariants.xp.ts`, legacy `40-edge-money.e2e.ts` | Deposit captured once under a double completion, released on visit completion, one payout recorded at the Clinic, a settlement file imported twice is one file, reconciliation flags an unknown PSP line and finds no ledger discrepancy, a payment whose callback never arrives is never marked paid; the run-wide sweep D1 to D7 (balanced transactions, trial balance, single capture, no negative liability, refund bounds, no money without a capture) holds over everything the run wrote. | cross-product harness, run `xp-2026-12-03T00-24-08-576Z` |

## What this does not cover (still open for Gate D)

- Real PSP behaviour (Paymob, Fawry, InstaPay, card gateway, Stripe live): signature formats, settlement file layouts and chargebacks are FIXTURE_TESTED only (handbook 06, Real-Provider Readiness Pack).
- Counsel's funds-flow approval per market (COM-3 gate) and the payout route: blocked in real mode until counsel approves.
- Dental billing and Radiology charges: Radiology records charges locally (`RadiologyChargeCaptured`) with no Kiorex money path; no dedicated invariant suite yet.
- Restore of a ledger from backup and replay after restore (that is Gate F operations evidence).

## Founder decision (3 Dec 2026)

**Decision 1C: Gate D stays OPEN.** The LOCAL evidence above is accepted as the engineering part. The gate closes only when, in addition:

1. a real PSP **sandbox** run is evidenced for each PSP used in the pilot (signatures, capture, refund, settlement file, chargeback where the sandbox supports it), recorded per provider in handbook 06 (Real-Provider Readiness Pack); no real transaction is simulated;
2. counsel's written **funds-flow approval** (COM-3 gate) is on file for the pilot market;
3. **Dental** and **Radiology** have money-check (invariant) suites of the same shape as the four above (balanced entries or charge records, idempotent replay, refund and reversal bounds, positive control). Implementation: close-rad-dental, running.

Until then the status is OPEN; no code, test or document records the gate as satisfied.
