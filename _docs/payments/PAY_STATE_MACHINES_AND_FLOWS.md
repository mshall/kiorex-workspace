# Kiorly Pay state machines, routing flow and sequences

Mandate section 42, items 12, 13, 14 and 16 to 20. Part of the set indexed in [`README.md`](README.md). The diagrams are drawn from the code, so the code is the source if they ever differ:

| Machine | Code |
|---|---|
| Payment, attempt, refund, payout and dispute | `kiorex-pay-contract/src/domain.ts` 1.2.0 (`STATE_MACHINES`) |
| Provider lifecycle | `kiorex-platform/apps/api/src/pay/orchestration/types.ts` (`LIFECYCLE_TRANSITIONS`, `LIFECYCLE_ALLOWS`) |
| Routing | `orchestration/routing.ts` |
| Failover | `pay/failure-class.ts` |

## 1. Payment state machines (item 12)

### 1.1 Payment intent (what a product sees)

```mermaid
stateDiagram-v2
  [*] --> REQUIRES_METHOD
  REQUIRES_METHOD --> REQUIRES_ACTION
  REQUIRES_METHOD --> PROCESSING
  REQUIRES_METHOD --> AUTHORIZED
  REQUIRES_METHOD --> SUCCEEDED
  REQUIRES_METHOD --> CANCELED
  REQUIRES_METHOD --> FAILED
  REQUIRES_METHOD --> UNKNOWN
  REQUIRES_ACTION --> PROCESSING
  REQUIRES_ACTION --> AUTHORIZED
  REQUIRES_ACTION --> SUCCEEDED
  REQUIRES_ACTION --> CANCELED
  REQUIRES_ACTION --> FAILED
  REQUIRES_ACTION --> UNKNOWN
  REQUIRES_ACTION --> REQUIRES_METHOD
  PROCESSING --> REQUIRES_ACTION
  PROCESSING --> AUTHORIZED
  PROCESSING --> SUCCEEDED
  PROCESSING --> FAILED
  PROCESSING --> UNKNOWN
  PROCESSING --> CANCELED
  AUTHORIZED --> SUCCEEDED: capture
  AUTHORIZED --> CANCELED: void
  AUTHORIZED --> UNKNOWN
  SUCCEEDED --> PARTIALLY_REFUNDED
  SUCCEEDED --> REFUNDED
  PARTIALLY_REFUNDED --> PARTIALLY_REFUNDED
  PARTIALLY_REFUNDED --> REFUNDED
  FAILED --> REQUIRES_METHOD: new attempt, nothing charged
  FAILED --> PROCESSING
  FAILED --> REQUIRES_ACTION
  UNKNOWN --> PROCESSING: inquiry or verified webhook only
  UNKNOWN --> REQUIRES_ACTION
  UNKNOWN --> AUTHORIZED
  UNKNOWN --> SUCCEEDED
  UNKNOWN --> FAILED
  UNKNOWN --> CANCELED
  REFUNDED --> [*]
  CANCELED --> [*]
```

UNKNOWN never becomes FAILED without an inquiry result. Only the original provider account resolves it: by status inquiry, by verified webhook, or by reconciliation after 24 hours.

### 1.2 Payment attempt (one call to one provider account)

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> SUBMITTED
  CREATED --> FAILED
  CREATED --> CANCELED
  SUBMITTED --> REQUIRES_ACTION
  SUBMITTED --> PENDING
  SUBMITTED --> AUTHORIZED
  SUBMITTED --> CAPTURED
  SUBMITTED --> FAILED
  SUBMITTED --> CANCELED
  SUBMITTED --> UNKNOWN
  REQUIRES_ACTION --> PENDING
  REQUIRES_ACTION --> AUTHORIZED
  REQUIRES_ACTION --> CAPTURED
  REQUIRES_ACTION --> FAILED
  REQUIRES_ACTION --> CANCELED
  REQUIRES_ACTION --> UNKNOWN
  PENDING --> AUTHORIZED
  PENDING --> CAPTURED
  PENDING --> FAILED
  PENDING --> CANCELED
  PENDING --> UNKNOWN
  AUTHORIZED --> CAPTURED
  AUTHORIZED --> VOIDED
  AUTHORIZED --> UNKNOWN
  UNKNOWN --> PENDING
  UNKNOWN --> AUTHORIZED
  UNKNOWN --> CAPTURED
  UNKNOWN --> VOIDED
  UNKNOWN --> FAILED
  UNKNOWN --> CANCELED
  CAPTURED --> [*]
  VOIDED --> [*]
  FAILED --> [*]
  CANCELED --> [*]
```

The attempt row is committed before the provider call. Its provider, account, adapter version, merchant, configuration version and routing decision are fixed by a database trigger. A final state cannot be reopened, and attempts are never deleted.

### 1.3 Refund

```mermaid
stateDiagram-v2
  [*] --> REQUESTED
  REQUESTED --> SUBMITTED
  REQUESTED --> FAILED
  SUBMITTED --> PENDING
  SUBMITTED --> SUCCEEDED
  SUBMITTED --> FAILED
  SUBMITTED --> UNKNOWN
  PENDING --> SUCCEEDED
  PENDING --> FAILED
  PENDING --> UNKNOWN
  UNKNOWN --> PENDING
  UNKNOWN --> SUCCEEDED
  UNKNOWN --> FAILED
  SUCCEEDED --> [*]
  FAILED --> [*]
```

A refund always goes to the payment's original provider account. Cumulative refunds never exceed the captured amount (`REFUND_EXCEEDS_CAPTURE`). Each refund is idempotent on its key.

### 1.4 Payout (mandate section 22)

```mermaid
stateDiagram-v2
  [*] --> REQUESTED
  REQUESTED --> APPROVED: maker-checker
  REQUESTED --> CANCELED
  APPROVED --> SUBMITTED
  APPROVED --> CANCELED
  SUBMITTED --> PROCESSING
  SUBMITTED --> CONFIRMED
  SUBMITTED --> FAILED
  PROCESSING --> CONFIRMED
  PROCESSING --> FAILED
  PROCESSING --> RETURNED
  CONFIRMED --> RECONCILED: matched statement line
  CONFIRMED --> RETURNED
  RETURNED --> RECONCILED
  RECONCILED --> [*]
  FAILED --> [*]
  CANCELED --> [*]
```

SUBMITTED is not evidence of receipt. A payout that FAILED before money left gives back its netted commission. A RETURNED payout keeps its netting.

### 1.5 Dispute and chargeback

```mermaid
stateDiagram-v2
  [*] --> OPENED
  OPENED --> EVIDENCE_REQUIRED
  OPENED --> UNDER_REVIEW
  OPENED --> ACCEPTED
  OPENED --> WON
  OPENED --> LOST
  EVIDENCE_REQUIRED --> EVIDENCE_SUBMITTED
  EVIDENCE_REQUIRED --> ACCEPTED
  EVIDENCE_REQUIRED --> LOST
  EVIDENCE_SUBMITTED --> UNDER_REVIEW
  EVIDENCE_SUBMITTED --> WON
  EVIDENCE_SUBMITTED --> LOST
  UNDER_REVIEW --> WON
  UNDER_REVIEW --> LOST
  WON --> CLOSED
  LOST --> CLOSED
  ACCEPTED --> CLOSED
  CLOSED --> [*]
```

Disputes arrive by manual intake today. Paymob and Fawry notice formats are BLOCKED_EXTERNAL (LG-INT-PAY-6).

## 2. Provider lifecycle (item 13)

Lifecycle is scoped per provider account (and per market and capability where the control plane sets it).

```mermaid
stateDiagram-v2
  [*] --> REGISTERED
  REGISTERED --> CONFIGURED
  REGISTERED --> RETIRED
  CONFIGURED --> SANDBOX_PENDING
  CONFIGURED --> RETIRED
  SANDBOX_PENDING --> SANDBOX_VERIFIED
  SANDBOX_PENDING --> CONFIGURED
  SANDBOX_VERIFIED --> CERTIFIED
  SANDBOX_VERIFIED --> ACTIVE: SANDBOX or SIMULATED accounts only
  SANDBOX_VERIFIED --> CONFIGURED
  CERTIFIED --> APPROVED
  CERTIFIED --> CONFIGURED
  APPROVED --> ACTIVE
  APPROVED --> DISABLED
  ACTIVE --> DEGRADED
  ACTIVE --> SUSPENDED
  ACTIVE --> DRAINING
  ACTIVE --> DISABLED
  DEGRADED --> ACTIVE
  DEGRADED --> SUSPENDED
  DEGRADED --> DRAINING
  DEGRADED --> DISABLED
  SUSPENDED --> ACTIVE
  SUSPENDED --> DRAINING
  SUSPENDED --> DISABLED
  DRAINING --> DISABLED
  DRAINING --> ACTIVE
  DISABLED --> ACTIVE
  DISABLED --> DRAINING
  DISABLED --> RETIRED: nothing open
  RETIRED --> [*]
```

| State | New payments | Capture, void, refund, payout | Inquiry, webhooks, disputes, settlement import, reconciliation |
|---|---|---|---|
| REGISTERED to APPROVED | no | no | no |
| ACTIVE, DEGRADED | yes | yes | yes |
| SUSPENDED, DRAINING, DISABLED | no | yes | yes |
| RETIRED | no | no | yes (records only) |

An account can be retired only when nothing is open: no unknown or pending attempts, no open refunds or disputes, no payouts in flight, and no authorised payments still waiting for capture. The control plane checks this. History is never deleted (scenarios C and I, FIXTURE_TESTED).

## 3. Routing flow (item 14)

```mermaid
flowchart TB
  IN[Product API: create or confirm a payment intent] --> KS{Kill switch on account or scope?}
  KS -->|yes| X1[candidate rejected: KILL_SWITCH]
  KS -->|no| HC[Hard constraints, in order:<br/>lifecycle allows NEW_PAYMENT, environment,<br/>country, currency, amount limits,<br/>capability and method with all 8 layers,<br/>country profile, legal entity,<br/>merchant's own accounts, restrictions]
  HC -->|none left| NE[422 NO_ELIGIBLE_PROVIDER, decision stored]
  HC --> OV{Ops override?}
  OV -->|yes| PICK
  OV -->|no| ST[One strategy from the policy:<br/>PRIORITY, WEIGHTED by payment bucket,<br/>MERCHANT_PREFERENCE, SUCCESS_RATE with minimum samples,<br/>COST where an unknown fee is never cheaper]
  ST --> CAN{Canary rule?}
  CAN --> PICK[Chosen account]
  ST -.-> SH[Shadow decision: recorded, never sent]
  PICK --> REC[(PayRoutingDecision: every candidate and why it was rejected)]
  REC --> ATT[Commit PaymentAttempt, then call the provider outside any DB transaction]
  ATT --> RES{Result class}
  RES -->|success, pending, requires action| DONE[Update attempt and intent]
  RES -->|declined| FAILD[FAILED, final, no failover]
  RES -->|"provably not sent:<br/>breaker open, rate limited, 400 or 401"| NEXT[Fail over to the next candidate]
  RES -->|timeout, reset, 5xx, unreadable 2xx| UNK[UNKNOWN: no other provider;<br/>inquiry or webhook on the same account;<br/>reconciliation after 24 h]
  NEXT --> ATT
```

The eight capability eligibility layers, each required for a LIVE payment: implemented, documented, country-available, merchant-enabled, contract-approved, sandbox-verified, production-approved, operational.

## 4. Payment sequence (item 16)

The target flow through the product API, behind flag `KX_PAY_ORCHESTRATION` (FIXTURE_TESTED).

```mermaid
sequenceDiagram
  autonumber
  participant Prod as Product (Clinic, Pharmacy...)
  participant API as Kiorly Pay product API
  participant Orc as Orchestrator
  participant CP as Control plane
  participant DB as Pay DB
  participant PSP as Provider (account X)
  participant Inbox as Webhook inbox
  Prod->>API: POST payment-intents (HMAC, Idempotency-Key)
  API->>DB: intent REQUIRES_METHOD (idempotent on key)
  Prod->>API: POST payment-intents/{id}/confirm (method family)
  API->>Orc: confirm
  Orc->>CP: inForce() document (last-known-good on invalid)
  Orc->>Orc: route (hard constraints, strategy)
  Orc->>DB: store PayRoutingDecision, commit PaymentAttempt CREATED
  Orc->>PSP: create hosted session (outside DB transaction)
  PSP-->>Orc: session URL
  Orc->>DB: attempt SUBMITTED, intent REQUIRES_ACTION
  API-->>Prod: checkout action (redirect URL)
  Note over Prod,PSP: Patient pays on the provider's page; the redirect is never trusted
  PSP->>Inbox: signed webhook
  Inbox->>DB: store encrypted event (unique psp + eventId), then 200
  Inbox->>Orc: process in background
  Orc->>DB: attempt CAPTURED, intent SUCCEEDED, ledger posting, outbox event
  Orc-->>Prod: PaymentIntentStatusChanged (signed, sequence per payment)
```

Booking deposits on the legacy path (`PayService.createDepositIntent`) work the same way. G10 adds unified routing (`KX_PAY_DEPOSIT_ROUTING`). G9 captures an AUTHORIZED deposit when the clinic confirms the booking, once through the outbox (`KX_PAY_CAPTURE_ON_CONFIRM`).

## 5. Refund sequence (item 17)

```mermaid
sequenceDiagram
  autonumber
  participant Prod as Product or ops
  participant API as Product API
  participant Core as Pay core
  participant DB as Pay DB
  participant PSP as Original provider account
  Prod->>API: POST payment-intents/{id}/refunds (amount, Idempotency-Key)
  API->>Core: refund
  Core->>DB: check refundable: captured - refunded >= amount, no open dispute
  alt over the captured amount
    Core-->>Prod: 400 REFUND_EXCEEDS_CAPTURE
  else allowed
    Core->>DB: Refund REQUESTED (unique key), ledger REFUND_REQUEST
    Core->>PSP: refund on the SAME account (never routed)
    alt success
      Core->>DB: SUCCEEDED, ledger REFUND_SETTLED, intent PARTIALLY_REFUNDED or REFUNDED
    else timeout
      Core->>DB: UNKNOWN; resolved by inquiry or webhook, never resent blindly
    end
    Core-->>Prod: PaymentRefundStatusChanged
  end
```

A refund that follows a commission claim triggers the commission reversal in the commissions engine (CREDIT_DUE when the commission was already collected).

## 6. Settlement sequence (item 18)

```mermaid
sequenceDiagram
  autonumber
  participant PSP as Provider
  participant Ops as Finance (ops console)
  participant Imp as Settlement import
  participant Led as Ledger
  participant Pay as Payouts
  participant Bank as Bank rail (payout file)
  PSP-->>Ops: settlement report (dashboard export; layout BLOCKED_EXTERNAL)
  Ops->>Imp: upload file (configurable mapping)
  Imp->>Led: lines: gross, fees, refunds, chargebacks (idempotent per file and line)
  Pay->>Pay: payout REQUESTED per organisation (commission netted)
  Ops->>Pay: approve (a different person)
  Pay->>Bank: payout file (SIMULATED rail)
  Bank-->>Pay: confirmation or return
  Pay->>Led: CONFIRMED or RETURNED, ledger posting
```

## 7. Reconciliation sequence (item 19)

```mermaid
sequenceDiagram
  autonumber
  participant Job as Reconciliation run (daily)
  participant Led as Ledger and intents
  participant Stl as Settlement lines
  participant Bank as Bank statement lines (IPN file)
  participant Ops as Finance review queue
  Job->>Led: captured, refunded, fees per provider account and day
  Job->>Stl: provider-reported lines
  Job->>Job: match by provider reference and amount (sandbox never against live)
  Job->>Bank: payout and IPN matches (PayMatchSignal)
  alt all matched
    Job->>Led: ReconciliationRun CLEAN
  else differences
    Job->>Ops: findings (missing, amount mismatch, unknown reference)
    Ops->>Led: resolve by reversal or manual match, never by edit
  end
```

Commission reconciliation runs alongside and checks that collected, deducted and invoiced amounts equal the run's claims (`commission-collect.ts` `reconcileRun`).

## 8. Subscription payment sequence (item 20)

E33 owns the subscription logic (trial, renewal, proration, dunning). Kiorly Pay owns only the charge. The charge goes through saved methods on the product API in the Clinic, Pharmacy and Lab (WS5, 4 Dec). It is SIMULATED only: no provider token API is verified (G4, D18), so real-mode renewals keep the legacy path with `KIORLY_PAY_TOKEN_CHARGE` off.

```mermaid
sequenceDiagram
  autonumber
  participant E33 as E33 Subscriptions (Clinic, Pharmacy, Lab)
  participant API as Product API
  participant Core as Pay core
  participant DB as Pay DB
  participant PSP as Token's provider account
  E33->>API: POST saved-methods/{id}/charges (MIT, Idempotency-Key, renewal ref)
  API->>Core: charge
  Core->>DB: check token active and MIT consent recorded (DB CHECK)
  Core->>PSP: chargeToken on the token's own account (never routed, never failed over)
  alt success
    Core-->>E33: SUCCEEDED, renewal paid
  else declined
    Core-->>E33: FAILED, E33 dunning schedules the retry
  else timeout
    Core-->>E33: UNKNOWN, E33 waits for the status event; no blind retry
  end
```
