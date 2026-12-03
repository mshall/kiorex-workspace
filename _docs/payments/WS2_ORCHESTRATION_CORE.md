# Kiorly Pay WS2: orchestration core and control plane (3 December 2026)

This is the engineering reference for what WS2 built in `kiorex-platform/apps/api/src/pay`. WS7 folds it into the mandate's document set. Evidence labels follow the mandate. **No provider has been called; nothing here is SANDBOX_VERIFIED.** Gate D stays open.

## 1. Flags and environment (all default off)

| Flag | Effect when `true` |
|---|---|
| `KX_PAY_WEBHOOK_INBOX` | A verified PSP webhook is stored before the PSP gets its answer, so it is acknowledged only after it is durably saved. Our own retries handle failures, a business rejection goes straight to DEAD, and ops can replay an event once a written reason is given. |
| `KX_PAY_ORCHESTRATION` | Turns on the product payment API `/api/v1/kiorly-pay/v1/*`, the orchestrator, and the job that resolves unknown outcomes. |
| `KX_PAY_ENVIRONMENT` | `SIMULATED` (default), `SANDBOX` or `LIVE`. It selects which provider accounts are eligible. |
| `KX_PAY_DEPOSIT_ROUTING` | G10: the booking deposit checkout orders PSPs by the unified routing (organisation preference, observed success). |
| `KX_PAY_CAPTURE_ON_CONFIRM` | G9: an AUTHORIZED deposit is captured when the clinic confirms the booking. The capture goes through the outbox, once per payment. |
| `KX_PAY_PAYOUT_LIFECYCLE` | G3: payouts start REQUESTED and go through the full state machine and the payout-file rail. |

With every flag off, the legacy paths behave exactly as before. The full integration suite passes at the commit listed in the tracker.

## 2. Data (three additive migrations)

- `20270506091500_pay_ledger_append_only`: UPDATE and DELETE on `LedgerTx` and `LedgerEntry` are refused (`LEDGER_APPEND_ONLY`). The only exception is the demo purge: rows keyed `demo:%`, inside a transaction that set `kiorex.ledger_demo_purge`. Balance is now checked per currency. Corrections are reversals (`reverseLedgerTx`).
- `20270506092000_pay_webhook_inbox`: `PayWebhookInbox`. The event and the raw body are AES-GCM encrypted, and there is one row per (psp, eventId).
- `20270506093000_pay_canonical_model`:
  - `PaymentAttempt`: provider, provider account, adapter version, merchant, config version and routing decision. A trigger fixes these once written; attempts cannot be deleted, and a final state cannot be reopened.
  - `PayRoutingDecision`.
  - `PayKillSwitch`: a CHECK constraint requires two people to lift it.
  - `PaymentMethodToken`: never a PAN. Merchant-initiated charges need recorded consent (CHECK).
  - New columns on `PaymentIntent`, `Payout` and `PaymentDispute`, and a link from `CommissionSavedMethod`.

Authoritative ownership: the attempt history is owned by WS2. The PaymentIntent lifecycle is owned by PayService; the orchestrator only adds attempts and routing. The ledger keeps one book per operating model:
- MARKETPLACE: the existing accounts.
- STANDALONE: `STANDALONE:<merchant>:*`, the merchant's own record. It is never paid out by Kiorex and carries no commission.
- SAAS: `SAAS:<tenant>:*`.

## 3. Control plane

The control plane is the growth-config kind `PAY_CONTROL_PLANE` at GLOBAL scope, running on the existing maker-checker engine. That engine provides:
- draft and submit by a super admin;
- approval by a different super admin;
- effective dates;
- immutable versions (database trigger);
- diff;
- rollback as a new version;
- a propagation monitor.

The document holds legal entities, providers (adapter and version), provider accounts, merchants with their provider accounts, country payment profiles, routing policy, scoped overrides (with locks) and restrictions. Each provider account carries its environment, lifecycle, countries, currencies, operating models, ownership, secret reference names, capability grants (eight eligibility layers), limits and cost.

`PayControlPlaneService` adds the following on top of the engine:
- typed validation;
- transition checks: lifecycle moves (strict for LIVE accounts), no removal of an account history refers to, and provider, legal entity and environment fixed per account;
- retirement only when nothing is open: unknown or pending attempts, open refunds or disputes, payouts in flight, authorised payments not yet captured;
- dry run, with a routing simulation of recent payments;
- last-known-good: a version that no longer validates is never applied, and the event is audited;
- kill switches: one person turns one on, and a different second person lifts it.

Lifecycle (mandate section 16): ACTIVE and DEGRADED take new payments. SUSPENDED, DRAINING and DISABLED still serve captures, voids, refunds, inquiries, webhooks, disputes, settlement and payouts. RETIRED only records late webhooks and reports.

## 4. Routing and failover

`routing.ts` is pure and deterministic. It applies hard constraints first:
- lifecycle and kill switch;
- environment, country, currency and amount limits;
- capability and method, with all eight eligibility layers (production approval only for LIVE);
- country profile and legal entity;
- the merchant's accounts and restrictions.

It then applies one strategy: PRIORITY, WEIGHTED (deterministic bucket per payment), MERCHANT_PREFERENCE, SUCCESS_RATE (needs a minimum number of samples) or COST (an unknown fee is never treated as cheaper). Canary, shadow (recorded beside the live decision, never sent) and an ops override are supported. Every live decision is stored with all candidates and the reasons each one was rejected.

Failover (`failure-class.ts`, same class names as pay-contract 1.0.0):
- A provider call runs outside any database transaction, after its attempt row has been committed.
- Failover to the next account happens only when the call provably did nothing: breaker open, rate limited, or rejected as 400/401.
- A timeout, connection reset, 5xx or unreadable 2xx is UNKNOWN. The payment becomes UNKNOWN, no other provider is tried, and only the original account resolves it (inquiry or verified webhook), with reconciliation after 24 h.
- A decline is final.
- Captures, voids, refunds and inquiries always use the payment's own provider account.

## 5. Product API (agreed with WS1)

The API lives under `/api/v1/kiorly-pay/v1`. It is signed with the product-key HMAC (`X-Kiorex-Product-Key`, `signControlPlaneRequest`) and requires `Idempotency-Key` on every POST; reusing a key for a different body returns 409 `IDEMPOTENCY_KEY_REUSED`.
- `GET methods`
- `POST payment-intents`; `GET payment-intents/:id`; `POST payment-intents/:id/confirm`, `/capture`, `/cancel`, `/refunds`
- `GET refunds/:id`

Intent states: REQUIRES_METHOD, REQUIRES_ACTION, PROCESSING, AUTHORIZED, SUCCEEDED, PARTIALLY_REFUNDED, REFUNDED, CANCELED, FAILED, UNKNOWN. A product sees only its own organisation's payments.

Error codes added for WS1's OpenAPI: FEATURE_DISABLED (404), IDEMPOTENCY_KEY_REQUIRED (400), IDEMPOTENCY_KEY_REUSED (409), MERCHANT_NOT_CONFIGURED, MERCHANT_NOT_ACTIVE, NO_ELIGIBLE_PROVIDER (422), MERCHANT_SCOPE (403), PAYMENT_NOT_FOUND, REFUND_NOT_FOUND (404), NOT_AUTHORIZED, NOT_CANCELABLE, NOT_REFUNDABLE, DISPUTE_OPEN, PROVIDER_LIFECYCLE, ADAPTER_UNAVAILABLE (409), REFUND_EXCEEDS_CAPTURE, PARTIAL_REFUND_NOT_SUPPORTED, INVALID_AMOUNT, UNSUPPORTED_CURRENCY (400).

## 6. Adding a provider (scenario A)

1. Write one adapter file that calls `registerAdapter({adapter, version}, factory)` (example: `orchestration/adapters/kashier.ts`) and import it once from the orchestrator.
2. Put the credentials in the secret store as references.
3. Propose a control-plane version that adds the provider, its account (with capability layers), the merchant links and a routing rule. Run the dry run first.
4. A second super admin approves it.
5. For LIVE, also approve INTEGRATION_MODES for the adapter's key (two people).

No product, booking, order or ledger change is needed. The synthetic provider (`adapter: synthetic`, SIMULATED only) is the reference implementation. WS1's `@kiorex/pay-contract/reference` is the shared one.

## 7. Second Egypt provider: Kashier (step 9)

`orchestration/adapters/kashier.ts` was written only from developers.kashier.io (the pages are cited in the file).
- FIXTURE_TESTED, including the documentation's own HMAC test vector for the order hash.
- Covers hosted payment sessions, webhook signature (sorted `signatureKeys`, URL-encoded values, HMAC-SHA256 with the Payment API Key), the redirect signature, and refund (`PUT fep/v3/orders/:kashierOrderId`).
- Open points are recorded rather than guessed:
  - the unit of the webhook amount (a wrong reading is refused as a mismatch, never captured);
  - the session response fields beyond `sessionUrl`, so no status capability is declared;
  - the mapping to Kashier's order id needed for refunds (REFUND declared not implemented until it is mapped).
- **BLOCKED_EXTERNAL:** a Kashier test merchant account (merchant.kashier.io/signup), the Payment API Key and Secret Key as secret references, and an INTEGRATION_MODES approval for `KASHIER`.

## 8. Known limits (honest list)

- The OpenAPI document and the web/ops generated clients were not regenerated, because those apps are edited by other sessions.
- The Clinic, Pharmacy and Lab still use their own gateways. WS5 moves them onto the product API.

## 9. Second round (3 December 2026)

**Secrets (scenario J, G15).** Payment secrets resolve through `@kiorex/engines` 0.11.1 `secretStore` (`pay/pay-secrets.ts`).
- A payment secret reference must name its store:
  - `secret:/kiorex/<env>/<purpose>` uses the store the deployment binds (`SECRET_STORE` = aws-sm | huawei-csms | local; `SECRET_ENVIRONMENT` pins the environment).
  - `env:NAME` is a variable the runtime injected (the explicit route while no store is bound).
- A bare path is refused (`BARE_PATH`), and so are `aws-sm:` and `huawei-csms:` (`CLOUD_PINNED`). With no binding, a `secret:` reference answers NO_STORE. Nothing ever falls back to AWS by default.
- The same rule applies to provider-account `secretRefs` and product callback secrets in the control plane, and to `channel-config/secret-ref.ts`: a bare path is now invalid there too, and `secret:` follows `SECRET_STORE`.
- Readiness gate: a PSP whose references do not all resolve gets the Unconfigured adapter (fail closed).
- Values refresh every 5 minutes. Webhook verification also accepts the previous version during a rotation.
- Workload credentials live in `common/cloud-credentials.ts` (host wiring); payment code reads no cloud variable.
- WS4's workspace check `platform/test/pay-cloud-portability.test.ts`: J1 to J6 pass, and KNOWN_OPEN is empty.

**Product callbacks.** For an orchestrated payment, every state change queues a contract event in the same transaction: `PaymentIntentStatusChanged` and, for refunds, `PaymentRefundStatusChanged` (contracts 1.46+).
- Events are deduplicated per state and carry a `sequence` per payment, so products order by it.
- Each event is delivered signed (`signWebhook`, the shared Kiorly scheme) to the product's URL in the control plane (`productCallbacks`, maker-checker). The callback secret is a reference.
- A non-2xx answer is retried by the outbox. A product without a callback reads `GET payment-intents/{id}`.

**Saved methods (G4, SIMULATED).** Tokens are `PaymentMethodToken` rows bound to one provider account. They carry brand and last4, never a PAN.
- Product API: `GET saved-methods`, `POST saved-methods/{id}/revoke`, `POST saved-methods/{id}/charges` (CIT, or MIT only with recorded consent; a database CHECK enforces it too).
- A charge is idempotent on the key and never routed or failed over. An unknown outcome stays UNKNOWN.
- Adapter port: `chargeToken`. The synthetic provider implements it. No vendor token API has been verified (BLOCKED_EXTERNAL); WS5 moves the commission and subscription charge ports onto it.

**Payout failure.** A payout that fails before money left gives its netted commission back: runs reopen, claims are un-allocated, and the netting posting is reversed. The next payout therefore nets it once. A RETURNED payout keeps its netting.

**pay-contract 1.2.0** is vendored (tag v1.2.0).

Known limit: for a PATIENT-owned token the product supplies the owner reference. Tenant binding of patient tokens (ownerRef plus orgId) arrives with WS5's Passport mapping.

## 10. Final-report gaps closed (4 December 2026, `3cb53efe`)

**Threat 6 (T-I3): no medical data reaches a provider.** `pay/provider-bound.ts` holds two allow-lists.
- Port allow-list: the only fields an adapter may receive, per operation (createCheckout, refund, capture, void, status, chargeToken). Every value must be an opaque reference (no spaces), an amount, a currency or an enumerated code. `providerBound()` wraps every adapter that the PSP factory and the control-plane registry return. Any other field, or free text in an allowed field, is refused with `PROVIDER_FIELD_NOT_ALLOWED` before adapter code runs, and the error never repeats the value.
- Wire allow-list: the only body, form and query keys each vendor request may carry (Paymob, Fawry, Stripe, the neutral gateway used by card, Kiorex Pay and InstaPay, and Kashier). Name, description, person and reason fields may hold only fixed labels such as "Kiorex payment" or `refund <id>`.
- CI test `provider-bound.unit.spec.ts` covers every adapter through a recording transport, with clinical text planted in every input:
  - nothing planted reaches the wire, and every key is in the allow-list;
  - a control case shows the test catches a leaky adapter;
  - a coverage check fails when a PSP or registered adapter has no wire fixture.
- Integration test `pay-threat6-merchant-choice` runs the product API end to end: clinical text in metadata, the return URL, the subject and the refund reason never reaches the provider.
- Product `metadata` is not forwarded to any provider.

**Merchant choice (was 422 MERCHANT_AMBIGUOUS).**
- Control-plane fields:
  - `Merchant.isDefault`: at most one per organisation and product;
  - `Merchant.displayName`: English and Arabic;
  - `merchantSelection` rules, scoped by tenantRef, product or country, where the most specific rule wins. Strategies: `DEFAULT_MERCHANT`, `PREFER_OPERATING_MODEL` or `REQUIRE_CHOICE`.
  - All of these are maker-checker and validated. A rule that names a merchant must be scoped to that merchant's organisation.
- Order of selection: an explicit `merchantRef.merchantId`, then the only ACTIVE merchant, then the rule, then the `isDefault` flag. If none of these decides, the product chooses. The service never guesses: a rule that cannot pick exactly one merchant asks the product to choose.
- `GET methods` returns:
  - `merchants`: each one has merchantId, operatingModel, country, legalEntityId, displayName, isDefault and its own methods, and never a provider name;
  - `merchant`: the one selected, with `selectedBy`;
  - `choiceRequired`.
- When the product must choose, `POST payment-intents` and `POST payment-links` still answer 422 `MERCHANT_AMBIGUOUS` (the code is unchanged for existing clients), now with `merchants` and `choiceRequired: true`. A created intent returns `merchant` (`merchantId`, `operatingModel`).
- An organisation's saved methods cover all of its merchants for the product. A saved-method charge uses the token's own merchant.

