# Changelog

## 0.1.0 (4 Dec 2026)

First published version, extracted from the Kiorly Lab and Kiorly Pharmacy local kernels and subscription services.

### Modules

- **Plans and entitlements:** `PlanCatalog`, `decideEntitlement`, `checkLimit`, `KernelEntitlements`.
- **Price book:** `resolvePrice`, `nextPrice`, `planPriceFor`.
- **Policy:** the SUB-01 subscription policy, under the products' names.
- **Billing:** the billing port, with the mock, Kiorly Pay and mode-selected adapters. Live payments are OFF by default.
- **Store:** the `SubscriptionStore` port and `MemoryStore`.
- **Lifecycle:** `SubscriptionEngine`, covering activation, renewal, dunning, downgrade to Lite and the Kiorly Pay callback, with post-commit hooks.
- **Ledger:** ledger balances, the credit wallet and order settlement.

### Fixes relative to the products' copies

- A charge error withdraws the fresh invoice. Pharmacy's copy didn't.
- Monthly periods clamp to the month's end.
- Late callbacks after a downgrade no longer make a Lite organisation past due, and are never counted as a renewal.
- Dunning and callback writes are conditional.
- Money is in minor units with the currency's own exponent.

### Tests

18 tests, all fixture-based:
- money and state invariants over a 400-day randomised run, which passes for 26 seeds;
- red-then-green proofs for the charge-error withdrawal, the month-end clamp and the late callbacks.
