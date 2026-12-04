# @kiorly/commerce-kernel

The Kiorly commerce kernel (engine E33, with E06 entitlements and E24 price book). One implementation of plans, entitlements, the price book, the subscription lifecycle (plan activation, renewal, dunning, downgrade to Lite with a read-only grace window, the signed Kiorly Pay renewal callback) and the ledger, credit wallet and order settlement seams, for every Kiorly product.

It was extracted from the `local-kernel.ts`, `subscription-policy.ts`, `billing.port.ts` and `SubscriptionService` that Kiorly Lab and Kiorly Pharmacy each carried (NH-LB-022, KCV-202, PH-F09, ADR-027).

- **Ports and adapters.** No framework, no database, no vendor SDK, no `process.env`. The product implements the `SubscriptionStore` port over its own tables and injects its Kiorly Pay client call.
- **Money is integer minor units** of an ISO 4217 currency, with exact decimals at the edges and half-up rounding on tax lines. An unknown currency is refused.
- **Live payments are OFF.** `ModeSelectedBillingCharge` uses the mock unless the mode is `"real"`. `KiorlyPayBillingCharge` refuses to charge unless the product's flag check returns true for that organisation. A real charge is only ever `pending` or `failed` until the signed `PaymentIntentStatusChanged` arrives.
- **No tax-authority content** (ADR-011). Tax is a configurable presentation line.

## Modules

| Module | What it holds |
|---|---|
| `money` | `toMinor`, `toDecimal`, `applyBps` (half up), `invoiceLines` (subtotal + tax = total, always) |
| `plans` | `PlanCatalog` (validated edition matrix, Lite lowest), `decideEntitlement` (plan, bought add-on, SUSPENDED, read-only grace after a downgrade), `checkLimit`, `KernelEntitlements` / `EntitlementsPort` |
| `price-book` | `resolvePrice` (explicit list, then default list, newest valid version; null when none, never zero), `nextPrice` and `nextPlanPrice` (append-only: a new version starts strictly after the newest, otherwise `PriceBookError` `PRICE_NOT_AFTER_LATEST` { newestEffectiveFrom, newestVersion }, which is HTTP 409 in the product; close the open row and open the next version; `skipUnchanged` writes nothing for the same price), `planPriceFor` |
| `policy` | SUB-01 rules under the same names as the products: `parseSubscriptionPolicy`, `policyFromJson`, `decidePeriodEnd`, `reminderOffsetsDue`, `nextOutsideQuietHours`, `computeDowngradeImpact`, `liteGraceActive`, `effectiveAutoRenew`, `addPeriod` |
| `billing` | `BillingChargePort`, `MockBillingCharge`, `KiorlyPayBillingCharge`, `ModeSelectedBillingCharge`, `classifyPayError`, `KIORLY_PAY_REFUSED` |
| `store` | `SubscriptionStore` / `StoreTx` port, `MemoryStore` reference implementation |
| `lifecycle` | `SubscriptionEngine`: `ensure`, `view`, `impact`, `setAutoRenew`, `setPaymentMethod` (card numbers refused), `forceAutoRenew`, `downgradeToLite`, `activate` / `reactivate`, `runDaily`, `applyRenewalOutcome`. `LifecycleHooks` (`onEvent`, `onNotice`) are the dunning hooks: they run after commit only |
| `ledger` | `ledgerBalances` (per currency, sums to zero), `LedgerPort`, `CreditWalletPort` + `MemoryCreditWallet` (idempotent, never negative), `SettlementPort` + `MemorySettlement` + `orderFee` (rate in bps, recorded once) |

## Adopting it (Lab, Pharmacy, Radiology E33:R, Dental)

1. Pack and vendor it, like engines:

   ```bash
   cd kiorly-commerce-kernel && npm run pack:vendor
   ```

   Copy `kiorly-commerce-kernel-<version>.tgz` into the product's `vendor/` and add `"@kiorly/commerce-kernel": "file:../../vendor/kiorly-commerce-kernel-<version>.tgz"`.
2. Edition matrix: build `new PlanCatalog([...])` from the product's matrix (each plan gets a `rank`, and Lite is rank 0). Lab moves its `EDITION_CAPABILITIES`; Pharmacy moves its `PLANS`, including limits and add-ons.
3. Store adapter: implement `SubscriptionStore` over the product's Prisma tables, with one `$transaction` per `transaction(fn)`. The tables are the ones SUB-01 already has:

   | Port | Product table |
   |---|---|
   | `org`, `setEditionIf` | `tenant.edition`, `tenant.marketCode` |
   | `subscription`, `createSubscription`, `updateSubscription(where)` | `orgSubscription` (`updateMany` with the `where` fields; return `count`) |
   | `createInvoice` | `subscriptionInvoice` (`DUPLICATE` on P2002 of unique (orgId, periodKey)) |
   | `addEvent` | `subscriptionEvent` (+ audit row) |
   | `addNotice` | `subscriptionNotice` (`DUPLICATE` on P2002 of unique (orgId, dedupeKey)) |
   | `planPrice` | `planPrice` |

   Money columns are Decimal today. Convert with `toMinor` / `toDecimal` at the adapter. A minor-unit column migration is optional and additive.

   **Postgres:** implement `createInvoice` and `addNotice` with `INSERT ... ON CONFLICT DO NOTHING` (Prisma: `createMany({ skipDuplicates: true })` and check the count, or `$executeRaw`), and return `DUPLICATE` when nothing was inserted. Do not catch P2002 inside the transaction: in Postgres a unique violation aborts the whole transaction, so every later statement in it fails (found by close-lab while adopting 0.1.0).
4. Wire the engine: `new SubscriptionEngine({ store, billing, catalog, policy: () => policyFromJson(env.SUBSCRIPTION_POLICY_JSON), usage, hooks })`. For `billing`, pass `new ModeSelectedBillingCharge(() => env.BILLING_MODE, () => new KiorlyPayBillingCharge(chargeSavedMethodCall, (orgId) => flags.isOn("<product>.kiorly_pay", orgId), { isConfigError: (e) => e instanceof ProviderError }))`. Pass `isConfigError` for your own "not configured" errors: otherwise they read as an unknown outcome (pending), which is safe for money but hides the problem from operators. The hooks send notices through the MessagingHub and write audit rows. Invoice ids come from `crypto.randomUUID()` unless you pass `newId` (for example `newId: () => createId()` when your id columns expect cuid); Pharmacy's adoption worked with UUIDs.
5. Delete `kernel-adapter/local*` entitlements and plans, `subscription/subscription-policy.ts`, `subscription/billing.port.ts`, and the lifecycle half of `subscription.service.ts`. Keep the controllers and the owner check (authorisation stays in the product).
6. Products with no subscription yet (Radiology E33:R, Dental): define a catalogue, add the SUB-01 tables (additive migration) and wire the engine. Activation refuses without a plan price (`NO_ACTIVE_PRICE`, NEEDS_HUMAN).

## Behaviour changes relative to the local kernels (all covered by tests)

- **A charge error withdraws the fresh invoice** so the next pass retries. Lab already did this; Pharmacy left an ISSUED invoice that every later pass skipped.
- **Monthly periods clamp to the month's end.** Both products used `setUTCMonth`, so a period starting 31 January ended on 3 March.
- **Late Kiorly Pay callbacks after a downgrade:**
  - a FAILED callback no longer puts a Lite organisation back to `PAST_DUE`;
  - a SUCCEEDED callback is recorded as paid and reported as `paid_after_downgrade` with a `payment_needs_review` notice. It never counts as a renewal and never changes the plan silently.
- **Dunning and callback writes are conditional:**
  - a subscription write applies only while it is still `PAST_DUE`;
  - an invoice is paid only while it is still `ISSUED`.
- **Money is in minor units with the currency's exponent.** The products assumed two decimals.
- **`resolvePrice` returns null rather than 0** when nothing is priced. Lab's adapter keeps its catalogue-price fallback.
- **The settlement fee rate is a parameter in basis points.** Pharmacy's 4% default stays NEEDS_HUMAN in the product's configuration.
- **Kiorly Pay is identified with `payerOrgRef`**, the `@kiorex/pay-contract` 1.3.0 `CustomerRef` name. Pharmacy's local wrapper called it `ownerRef`.

## Known limits

- `LedgerPort.post` takes no transaction handle and no posting key, so a product whose ledger posts inside its own transaction keeps its own ledger for now (Lab does). Planned for a later minor version: an optional `tx` and an idempotent `postingKey`.

## Versioning

Semver. 0.x while the first products adopt it. A breaking change bumps the minor version until 1.0.0 and is listed in `CHANGELOG.md`. Always bump before re-packing: lock files record the tarball hash, so a same-version rebuild is silently ignored.

## Tests

```bash
cd kiorly-commerce-kernel && npm test
```

The workspace CI runs these tests through `platform` (`npm test`).
