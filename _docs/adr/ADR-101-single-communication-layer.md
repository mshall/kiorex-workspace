# ADR-101: Single communication layer (the Kiorex MessagingHub sends for every product)

**Status: Accepted (2 Dec 2026, founder decision).** Contract: `@kiorex/contracts` **1.28.0** (`openapi/kiorex-communications.v1.openapi.json`, API 1.0.0, draft). Client: `@kiorex/engines` **0.9.0** `commsClient` (`platform/engines/comms-client.ts`). Every flag is launch-locked (effective OFF). Nothing is connected to a real provider; nothing in this ADR deploys, applies infrastructure or creates a provider account.

Related: ADR-099 and ADR-100 (shared engines, no copies), ADR-023/024/025 (flags; safety is never a flag), ADR-096 (manifests and fitness), `kiorex-platform/Docs/CHANNEL_CONFIGURATION.md` (per-environment channel document), `kiorex-contracts/docs/NOTIFICATION_LAYER.md` (notify layer), handbook `06_Provider_Configs_and_Integrations.md` (the diagrams for this ADR).

## Context

Five products send messages to patients and staff, each with its own adapters, provider settings and secrets. Configuring a real WhatsApp number, SMS sender ID, e-mail domain or push key today means doing it up to six times, with six sets of templates, opt-out lists and retry rules that drift apart. The platform hub already holds the most complete implementation: provider order per channel, throttling, STOP words in Arabic and English, masking, the real-mode approval gate, WhatsApp templates and the 24 h window, delivery webhooks and a suppression list. Everything is FIXTURE_TESTED; no real provider has been called.

### Inventory of current senders (2 Dec 2026)

| Product | Channels | Where (paths relative to the repo) | Callers that send |
|---|---|---|---|
| **Kiorex platform (hub)** | WhatsApp (Meta Cloud, gateway), SMS (Twilio, aggregator, gateway), e-mail (SES, SMTP, gateway), push (FCM, APNs, Expo), in-app inbox | `apps/api/src/messaging/`: `messaging.hub.ts` (send, failover, suppression, webhooks), `provider-select.ts`, `adapters.ts` (`ApprovalGatedAdapter` = real-mode gate, test-mode allow-list), `messaging-config.ts` (`MESSAGING_CHANNELS` maker-checker kind), `throttle.ts`, `unsubscribe.ts`, `notification.bridge.ts`, `whatsapp/` (templates, window, Meta adapter), `smtp.adapter.ts`; vendors in `common/providers/` and `common/providers/vendors/`; channel document in `channel-config/`; notify layer in `engagement/notification.layer.ts` | booking, waitlist, leads, partner onboarding, homecare, assistant, WhatsApp booking, pharmacy relay, records, Passport OTP |
| **Clinic** (`kiorly-clinics-management`) | WhatsApp (Meta Cloud and HTTP gateway), SMS, e-mail, push | `apps/api/src/messaging/`: `whatsapp-send.service.ts`, `whatsapp.provider.ts`, `whatsapp-meta-cloud.provider.ts`, `whatsapp-market-config.ts`, `whatsapp-failure-policy.ts`, `whatsapp-webhook.*`, `meta-cloud-events.ts`, `providers/` (`sms.service.ts`, `sms.provider.ts`, `sms.port.ts`, `sms.mapping.ts`, `email-http.provider.ts`, `whatsapp-http.provider.ts`, `delivery-receipt.service.ts`, `provider-webhooks.controller.ts`), `email.service.ts`, `email.provider.ts`, `email-outbox.service.ts`, `email-templates.ts`, `email-bounce.controller.ts`, `outbound-message.worker.ts` (the `outbound_message` queue); `mobile/mobile-push.service.ts`; vendors `common/vendors/push.ts`, `common/vendors/twilio-sms.ts` | `appointment-reminder.scheduler.ts`, `appointment-outbox.service.ts`, `waitlist-autofill.service.ts`, `installment-reminders.service.ts`, `digests.service.ts`, `scheduled-reports.service.ts`, `owner-notifications.service.ts`, `review-invitation.ts`, `whatsapp-inbound-replies.service.ts`, `whatsapp-ai-receptionist.*`, `auth/auth-password-reset.service.ts`, `nurse/family-update.service.ts` |
| **Pharmacy** (`kiorly-pharmacy`) | WhatsApp, SMS, e-mail, push | `apps/api/src/providers/`: `messaging-provider.ts`, `push-provider.ts`, `vendors/{meta-whatsapp,twilio-sms,ses}.ts`, `vendor-kit.ts`, `provider-env.ts`, `provider-webhooks.controller.ts`, `provider-events.service.ts`, `host/provider-host.service.ts` (ProviderHost, staff push behind `KX_PROVIDER_HOST_PUSH`) | `platform/adapters/notifications.service.ts`, `modules/mobile/push.service.ts`, `modules/mobile/mobile-alerts.service.ts`, `modules/admin/alerts.service.ts`; refill reminders and expiry alerts |
| **Lab** (`kiorly-lab`) | WhatsApp, SMS, e-mail, push (voice placeholder) | `apps/api/src/providers/`: `messaging-provider.ts`, `vendors/{meta-whatsapp,twilio-sms,ses}.ts`, `vendor-kit.ts`, `provider-webhooks.controller.ts`, `provider-events.service.ts`; `adapters/messaging.adapter.ts` (`NotificationAttempt` rows), `adapters/mobile-push.adapter.ts` | `modules/critical/critical.service.ts` (critical-value escalation to the referring doctor and staff), `modules/mobile-alerts/mobile-alerts.service.ts`, report delivery |
| **Radiology** (`kiorly-radiology/apps/api`) | webhook notifier, staff push | `src/production-adapters.ts` (`webhookNotifier`, `unconfiguredNotifier`, the `NotificationPort`), `src/providers.ts` (E38 push to staff through ProviderHost, `radiology.provider_push`), `src/deps.ts` | `src/clinical.ts` (report released, critical-finding levels), `src/ris.ts` (queued notifications) |
| **Dental** (`kiorly-radiology/apps/dental-api`) | reminders (simulated `Notifier`) | `src/main.ts` (simulated notifier), `src/core.ts` (`Notifier`), `src/schedule.ts` (reminders table and worker) | appointment reminders, recalls (behind `dental.messaging`) |

The `@kiorex/engines` 0.8.0 provider host (push, APNs, OTP families), adopted by Pharmacy and Radiology, stays the vendor layer **inside the hub**, not in products.

## Decision

1. **The Kiorex platform `MessagingHub` is the only component that talks to SMS, WhatsApp, e-mail and push providers**, for every product and environment. Clinic, Pharmacy, Lab, Radiology and Dental remove their SMS, WhatsApp, e-mail and push senders after cut-over. They keep only their **in-app inbox and staff dashboard** (INAPP is not a hub channel), which is also the safety fallback.
2. **Products request; the hub decides.** A product sends a *communication request*: purpose, template key, typed variables, recipient and consent assertion. The hub chooses channel and provider, renders the template, enforces consent, opt-out, quiet hours, deduplication, rate limits and real-mode approval, and reports status back. Products never send rendered text.
3. **Two ingress paths, one contract** (`@kiorex/contracts` 1.28.0):
   - **Synchronous:** `POST /api/v1/comms/v1/requests`, HMAC-signed with the existing product-key scheme (`X-Kiorex-Product-Key`, the same canonical string as the control plane; the secret is never sent), idempotent on `(product key, orgId, idempotencyKey)`.
   - **Asynchronous:** the `CommunicationRequested` event through the product's existing transactional outbox to Kiorex. It carries no contact data; the hub fetches contact points through the product's signed recipient lookup (`contactRef`).
4. **Product-side durable outbox** (`commsClient.CommsDispatcher` over a `CommsOutboxStore` port). A product never calls the hub from inside a request path that must succeed: it writes a `comms_outbox` row in the same transaction as the domain change, and a dispatcher sends it with backoff, jitter and a circuit breaker. With Kiorex offline the product keeps working and keeps every message until it expires.
5. **Safety never depends on the hub.** For `SAFETY_ALERT` (critical lab value, critical radiology finding, unsafe home visit) the product writes its local in-app/staff-dashboard alert first and runs its own escalation ladder; the hub request is an extra delivery path that is queued, not awaited (`sendWithLocalFallback`). The Lab critical escalation and the Radiology critical-finding levels stay local and unchanged.
6. **Provider accounts are configured in exactly one place:** the hub's per-environment channel document (`channel-config/`, `CHANNEL_CONFIG_FILE`) plus secret-store references, with the `MESSAGING_CHANNELS` maker-checker configuration for per-market routing. After cut-over, product repos lose every `SMS_*`, `WHATSAPP_*`, `EMAIL_*` and `PUSH_*` variable. They hold only `KIOREX_COMMS_URL`, the product key id and two secret references (request secret, callback secret).

## Alternatives

| Option | Why not |
|---|---|
| Keep per-product senders and share code through `@kiorex/engines` | The code is already shared; the problem is six provider accounts, six template sets and six opt-out lists. Sharing code does not give one place to configure. |
| A new standalone communication microservice | Premature split (master prompt §2). The hub already exists in kiorex-platform with the real-mode gate, templates, suppression and webhooks; a new service would duplicate it. The ingress is a module of the platform API and can be extracted later behind the same contract. |
| Events only | OTP and confirmations need an immediate answer (accepted, suppressed, unreachable) and a status read. Events stay the right path for asynchronous bulk (reminders, result-ready). |
| Products keep a local SMS fallback for when the hub is down | Brings back the second provider account and second consent list this ADR removes. Safety is covered by the local in-app/staff path and the product's escalation; other messages wait in the outbox. |

## Ingress API (contract 1.28.0)

`openapi/kiorex-communications.v1.openapi.json`, base `/api/v1/comms/v1`, security `productKeyHmac`.

| Operation | Purpose |
|---|---|
| `POST /requests` (`commsCreateRequest`) | One communication. The `Idempotency-Key` header must equal `body.idempotencyKey`. 202 `ACCEPTED`, `SCHEDULED` (quiet hours or `notBefore`) or `SUPPRESSED` (opt-out or dedupe; not an error); 200 `DUPLICATE` (same key and body: original id). `dryRun: true` is shadow mode: validate, route, render, record the decision, send nothing. |
| `GET /requests/{communicationId}` | Status with attempts (channel, provider, status, time, failure code). Own product only. |
| `GET /requests/by-key/{idempotencyKey}?orgId=` | Status by key, for outbox reconciliation after a timeout. |
| `POST /requests/{communicationId}/cancel` | Cancel before hand-off (appointment cancelled, report revoked). 409 `NOT_CANCELLABLE` once handed to a provider. |
| `POST /opt-outs` | The consent owner (product, E19) records or lifts an opt-out so the hub suppresses too. |
| `GET /purposes?market=` | The purpose catalogue with the effective chains for a market. |
| `GET /usage?orgId&from&to` | Messages, billable units and provider cost per channel and purpose (cost attribution). An unknown cost is absent, never invented. |
| webhook `communicationStatus` | Hub to product: `CommunicationDelivered`, `CommunicationRead`, `CommunicationFailed`, `CommunicationOptOutRecorded` envelopes, `signWebhook` scheme, default path `/api/v1/webhooks/kiorex/communications`. |
| webhook `communicationReply` | Hub to the sending product only: an inbound reply (button payload or text). Signed REST, never an event (it contains contact data). Default `/api/v1/webhooks/kiorex/communications/replies`. |
| webhook `recipientLookup` | Hub to product, signed with the hub's product key at the product: contact points for a `contactRef` (async path). 404 = gone or no consent. Default `/api/v1/comms/recipients/{contactRef}`. |

**Request body** (`CommunicationRequest`, `additionalProperties: false`): `idempotencyKey` (8 to 128 characters of `[A-Za-z0-9._:-]`), `orgId`, `branchId?`, `market?`, `purpose`, `templateKey` (`<product>.<name>`), `templateVersion?`, `locale?` (`ar` or `en`), `recipient` (`ref`, `kind`, `subjectRef?` = Passport subject, `phone?` E.164, `email?`, `push?` [{`deviceRef`, `token`, `platform`, `app`}], `contactRef?`, `firstName?`, `preferredChannels?`, `quietHours?`), `variables?` (at most 20 typed values of at most 200 characters), `consent` (`basis`: TRANSACTIONAL, OPTED_IN, SECURITY, SAFETY, LEGAL_OBLIGATION; `consentRef?`, `capturedAt?`), `channels?` (a restriction inside the purpose chain), `notBefore?`, `expiresAt?`, `dedupe?` {`key`, `windowSeconds`}, `deepLink?` {`kind`, `ref`}, `correlationId?`, `causationId?`, `dryRun?`. There is no `body`, `text` or `html` field.

**Error codes** (closed, `COMMS_ERROR_CODES`, each with HTTP status and retryability): 400 `VALIDATION_FAILED` (paths only, never values), `IDEMPOTENCY_KEY_MISMATCH`; 401 `PRODUCT_KEY_REQUIRED`, `UNKNOWN_PRODUCT_KEY`, `HMAC_MISSING_HEADERS`, `HMAC_STALE_TIMESTAMP` (retry), `HMAC_BAD_SIGNATURE`, `NONCE_REUSED` (retry); 403 `SOURCE_NOT_ALLOWED`, `ORG_NOT_ALLOWED`, `PURPOSE_NOT_ALLOWED`, `CHANNEL_NOT_ALLOWED`, `COMMS_DISABLED`; 404 `COMMUNICATION_NOT_FOUND`, `TEMPLATE_UNKNOWN`; 409 `IDEMPOTENCY_KEY_REUSED`, `NOT_CANCELLABLE`; 413 `PAYLOAD_TOO_LARGE` (32 KiB); 422 `TEMPLATE_VARIABLE_MISSING`, `TEMPLATE_VARIABLE_NOT_ALLOWED`, `PHI_NOT_ALLOWED`, `CONSENT_REQUIRED`, `RECIPIENT_UNREACHABLE`, `EXPIRED`; 429 `RATE_LIMITED` (Retry-After); 503 `HUB_UNAVAILABLE`. Final failure codes in status reads and events (`COMMS_FAILURE_CODES`): opted out, no consent, no route, invalid or suppressed address, template not approved, WhatsApp window closed, all channels failed, provider rejected, expired, cancelled, real mode not approved, test-mode recipient blocked, rate limit exhausted, sample recipient.

**Events** (all `additionalProperties: false`; opaque ids, closed codes and times; the contracts PHI ratchet passes with no baseline entry):

| Event | Producer | Key fields |
|---|---|---|
| `CommunicationRequested` | any Kiorly product (outbox) | `idempotencyKey`, `orgId`, `purpose`, `templateKey`, `recipientRef`, `recipientKind`, `contactRef?`, `subjectRef?`, `variables?` (keys that look personal or clinical are refused by the schema), `consentBasis`, `channels?`, `notBefore?`, `expiresAt?`, `dedupeKey?`, `deepLinkKind?`, `deepLinkRef?`, `dryRun?` |
| `CommunicationDelivered` | kiorex | `communicationId`, `idempotencyKey`, `orgId`, `recipientRef?`, `purpose`, `channel`, `attemptNo`, `fallbackUsed`, `deliveredAt` |
| `CommunicationRead` | kiorex | the same ids, `channel`, `readAt` (optional signal, never used for safety) |
| `CommunicationFailed` | kiorex | the same ids, `failureCode`, `channelsTried`, `lastChannel`, `resubmittable`, `deadDeviceRefs` (the product revokes those devices), `failedAt` |
| `CommunicationOptOutRecorded` | kiorex | `orgId?`, `market`, `recipientRef?`, `communicationId?`, `channel` (or ALL), `scope` (MARKETING or ALL_NON_ESSENTIAL), `source` (STOP keyword, unsubscribe link, bounce, complaint, product, ops), `lifted`, `recordedAt` |

These realise the master prompt's E38 candidates `NotificationDelivered` and `NotificationFailed` under the founder's names; no `Notification*` events are added.

## Purpose catalogue and routing policy

The catalogue (`COMMS_PURPOSES`, 20 purposes since contracts 1.32.0) fixes, per purpose, the **class**, the **default fallback chain**, quiet-hours behaviour, the default expiry, the consent basis, the products allowed to use it and whether a local fallback is mandatory. Configuration may narrow a chain per market or organisation; it never widens one.

| Purpose | Class | Default chain | Quiet hours | Expiry | Consent |
|---|---|---|---|---|---|
| OTP | SECURITY | WhatsApp, SMS | bypass | 5 min | security |
| ACCOUNT_SECURITY | SECURITY | e-mail, SMS | bypass | 1 h | security |
| APPOINTMENT_CONFIRMATION | TRANSACTIONAL | WhatsApp, SMS, e-mail | bypass | 24 h | transactional |
| APPOINTMENT_REMINDER | REMINDER | WhatsApp, SMS | respect | until start | transactional |
| APPOINTMENT_CHANGE | TRANSACTIONAL | WhatsApp, SMS, e-mail | respect | 24 h | transactional |
| WAITLIST_OFFER | TRANSACTIONAL | WhatsApp, SMS | respect | 1 h | transactional |
| RESULT_READY | TRANSACTIONAL | push, WhatsApp, SMS, e-mail | respect | 48 h | transactional (never values) |
| ORDER_UPDATE, PRESCRIPTION_UPDATE | TRANSACTIONAL | push, WhatsApp, SMS | respect | 24 h | transactional (no drug or test names) |
| SAFETY_ALERT | SAFETY | push, SMS, WhatsApp | bypass | 15 min | safety; **local fallback mandatory** |
| STAFF_ALERT | TRANSACTIONAL | push, e-mail | respect | 24 h | transactional |
| RECEIPT | TRANSACTIONAL | e-mail, WhatsApp | bypass | 7 days | transactional |
| PAYMENT_REMINDER | REMINDER | WhatsApp, SMS, e-mail | respect | 3 days | transactional |
| REPORT_DELIVERY | TRANSACTIONAL | e-mail | respect | 7 days | transactional (aggregates only) |
| RECALL_REMINDER | REMINDER | WhatsApp, SMS | respect | 7 days | **opt-in** |
| FAMILY_UPDATE | TRANSACTIONAL | WhatsApp, SMS, e-mail | respect | 24 h | **opt-in** (patient-authorised) |
| CONVERSATIONAL_REPLY | TRANSACTIONAL | WhatsApp | bypass | 10 min | transactional, open window only |
| SUPPLIER_ORDER (added in contracts 1.32.0) | TRANSACTIONAL | e-mail, WhatsApp | respect | 7 days | transactional; business contacts only (purchase orders, quotations, dental lab work orders) |
| REVIEW_INVITATION, MARKETING | MARKETING | one channel | respect | 7 days | **opt-in per channel**, never fails over |

**Routing engine in the hub** (built on the existing `sendWithFailover`, `providerOrder`, `RateBudget`, `BackoffGate` and the notify-layer `NotificationService`), evaluated in this order for every request:

1. **Authorise:** product key, source allow-list, organisation binding, purpose allowed for the product, `kiorex.comms_ingress` on for the market and organisation.
2. **Validate:** schema (`validateCommunicationRequest`), template exists and is active, variables declared by the template, PHI guard on variables (`@kiorex/contracts/notify` `phi.ts`), expiry.
3. **Idempotency and dedupe:** `(product key, orgId, idempotencyKey)` kept 30 days with a body hash (same body = `DUPLICATE`, another body = 409); `dedupe.key` per (organisation, recipient, purpose) inside the window = `SUPPRESSED` (`DEDUPED`).
4. **Consent and suppression:** OPT_IN purposes need `OPTED_IN`; the hub suppression list (STOP, unsubscribe, bounce, complaint; keyed hash per market and channel) removes channels; a hard e-mail bounce removes e-mail for every class. SECURITY and SAFETY ignore marketing opt-outs but never invalid addresses.
5. **Chain:** the purpose chain, filtered by the request restriction, re-ordered by the recipient's own preference inside the chain (`plannedChain`), filtered by available addresses, per-market configuration (`MESSAGING_CHANNELS.failoverOrder`) and channel availability (disabled, provider unconfigured, WhatsApp template not approved, WhatsApp window closed for free-form). **Cost** is a tie-breaker only, where the purpose allows reordering, and never for OTP or SAFETY.
6. **Quiet hours:** the recipient's quiet hours, else the market's (`quietUntil`). RESPECT purposes become `SCHEDULED` for the end of the window; BYPASS purposes go now.
7. **Rate limits:** per product key, per organisation and per provider (`RateBudget`), plus vendor throttles (`BackoffGate`). Over budget means deferred inside the hub queue, never dropped; 429 only when the per-product ingress budget is exceeded.
8. **Send with fallback:** first channel; on a provider-level failure, the next provider of the **same channel** (the configured `providers` order, for example aggregator then Twilio for SMS); on a channel failure, or no delivery receipt within the purpose's step timeout (OTP 30 s, SAFETY 60 s, others 10 min), the next channel. MARKETING never falls back. The first DELIVERED wins; later receipts are ignored.
9. **Report:** status row, audit, and `CommunicationDelivered`, `CommunicationFailed` or `CommunicationRead` to the requesting product through the hub's own outbox (signed, retried).

## Templates and localisation

- One **template registry** in the hub. Key `<product>.<name>`, versioned, with an active version per market, EN and AR bodies per channel (SMS segments, WhatsApp template mapping, e-mail subject and HTML, push title and body) and declared, typed variables (`date`, `time`, `datetime`, `money`, `orgName`, `professionalName`, `code`, `linkToken`, `count`). Publication is maker-checker (same machinery as growth configuration). Arabic e-mail HTML is right-to-left (`dir="rtl"`); Arabic-Indic digits only where the market asks for them.
- The **WhatsApp approval lifecycle** stays in `whatsapp/wa-templates.ts` and `PrismaWaTemplateStore` (DRAFT, SUBMITTED, APPROVED, REJECTED, PAUSED, DISABLED from Meta webhooks). A channel whose template is not APPROVED is skipped (`TEMPLATE_NOT_APPROVED`) and the chain continues.
- **Per-organisation branding and sender identity** (a sender profile per organisation, maker-checker): e-mail From display name (for example "Al Nour Clinic via Kiorly") on the platform's verified domain with Reply-To the clinic's address; SMS sender ID per market (shared "Kiorly" by default, a clinic's own alphanumeric ID only once registered with the operator); WhatsApp from the shared Kiorly business number with the clinic name as a template variable (a clinic's own number, one WABA per organisation, is a later option). A request cannot set a display name.

## Consent and opt-out (E19)

- The **product stays the consent owner** for its patients. It asserts the basis in each request and calls `POST /opt-outs` when a patient withdraws in the product.
- The **hub keeps the suppression list** (`CommunicationSuppression`, keyed hash of the address per market and channel) and wins on a conflict: it never sends to a suppressed address whatever the assertion says.
- STOP words (English and Arabic, existing `isStopKeyword`), one-click unsubscribe (RFC 8058, `unsubscribe.ts`) and hard bounces or complaints are captured in the hub. It emits `CommunicationOptOutRecorded` to every product that messaged the recipient for that organisation, and the product updates its consent record.
- Marketing and transactional are separate: an opt-out with scope MARKETING never stops reminders; ALL_NON_ESSENTIAL stops everything except SECURITY and SAFETY.

## PHI minimisation, retention and masking

- Products send a template key and typed variables; the PHI guard refuses clinical content, identifiers and free text in variables (`PHI_NOT_ALLOWED`). RESULT_READY says that a result is ready, never which one or what it shows.
- The hub stores the recipient's contact points **encrypted** (KMS envelope), purges contact points and variables 7 days after the communication is final (OTP variables at provider acceptance), keeps the keyed address hash for suppression and keeps status rows 13 months (billing and audit). In real mode no rendered body is stored (existing `MessageLog` rule).
- Logs carry `communicationId`, purpose, channel, status and the masked recipient (`maskRecipient`) only. Events carry opaque ids only. Inbound replies go to the sending product by signed REST, never as events.

## Audit (E48)

The hub writes an audit row for: request accepted or refused (with code), routing decision, every channel attempt, provider acceptance, final status, cancellation, opt-out recorded or lifted, template published, sender profile changed and channel configuration changed (already maker-checker). Rows are hash-chained with `auditChain` (E48). The product writes its own audit row when it queues a communication (with the `communicationId` once known), so either side can prove what was asked and what happened.

## Observability and SLOs (E50)

| SLI | Objective |
|---|---|
| Ingress availability (share of signed requests not answered 5xx) | 99.9 % per 30 days |
| Ingress latency p95 (accept) | under 300 ms |
| OTP: accept to provider acceptance p95 | under 5 s |
| SAFETY_ALERT: accept to first provider acceptance p95 | under 10 s |
| Status callback lag p95 (provider receipt to product callback) | under 30 s |
| Product outbox lag (oldest PENDING row) | alert at 5 min, page at 15 min |
| Delivery ratio per purpose and channel | baselined per market after go-live; alert on a 20 % drop |

Metrics are tagged by product, purpose, channel, provider and market, never by recipient. `requestStats` (E50) records the ingress; the ops view shows burn rates per product.

## Security

- **Per-product credentials:** one product key per product and environment (`X-Kiorex-Product-Key`). The request secret and the callback secret are secret-store references on both sides (`aws-sm:/kiorex/<env>/comms-<product>-request`, `.../comms-<product>-callback`). No value is ever in a repo, an environment file or chat.
- **Rotation:** two active secrets per key (current and next) with a 7-day overlap; the hub verifies against both. Callbacks are verified against current and previous (`verifyCommsCallback` reports which one matched, so the product can alert if the old one is still in use after the overlap).
- **Replay:** 5-minute timestamp window and single-use nonces. The platform's in-process nonce map (`ProductKeyGuard`) moves to a shared store (database unique index or Redis) before more than one hub instance serves the ingress. Callbacks: timestamp window plus de-duplication on `X-Kiorly-Event-Id` in the product inbox (E46).
- **Allow-lists:** optional source IP allow-list per product key (the product's NAT egress); per-product purpose allow-list (catalogue `products`); organisation binding (a product key may only send for organisations registered to that product).
- **Body limit** 32 KiB; JSON only; TLS only.

## Multi-tenancy and cost attribution

Every request carries `orgId` (and `branchId` when known); the product key binds the product; the hub stores both on every row and scopes every query by them (the E03 tenant-isolation sweep covers the ingress). Usage is metered per organisation, branch, purpose, channel and provider in billable units (SMS segments, WhatsApp conversations by category, e-mails, pushes), with the provider's cost when the provider reports it. `GET /usage` feeds subscription billing (E33) and the products' own usage meters (the Clinic `UsageMeterService` reads it instead of counting sends).

## Resilience and the standalone rule

- **Products keep working with Kiorex offline.** The dispatcher keeps rows PENDING with full-jitter backoff (2 s base, 15 min cap, 12 attempts) and a circuit breaker (5 consecutive transient failures, 30 s cooldown, one probe). A row is never sent after its `expiresAt` (OTP 5 minutes, a reminder at the appointment start). Rows reconcile by idempotency key after a timeout (`GET /requests/by-key`). A crash after the hub accepted but before the row was marked SENT re-sends with the same key and gets `DUPLICATE`: exactly once from the patient's point of view.
- **OTP while the hub is down:** the sign-in screen says the code could not be sent and offers a retry. Passport OTP runs inside kiorex-platform, so it is down only when the platform is.
- **Safety-critical alerts:** local first (in-app inbox, staff dashboard banner, worklist flag, the existing escalation ladder with acknowledgement), hub second. The local alert is written and committed before any hub call; the clinical path never awaits the hub. A `CommunicationFailed`, or no `CommunicationDelivered` within the purpose step timeout, makes the product escalate to the next level locally (the existing Lab and Radiology logic). No clinical safety path depends on the hub being up.

## Fit with the 50 engines and Passport

| Engine | Role |
|---|---|
| E38 Notification | Owner. The hub (routing, templates, status) and `commsClient` in products; owns `CommunicationRequested`, `CommunicationDelivered`, `CommunicationRead`, `CommunicationFailed`. |
| E39 Communication | The WhatsApp transport and inbound routing move into the hub; conversations (AI receptionist, booking bot) stay in their products and receive replies by signed REST. |
| E19 Consent | The product owns consent; the hub owns suppression; `POST /opt-outs` and `CommunicationOptOutRecorded` keep both in step. |
| E45 Integration | The contract (versioned OpenAPI, events) and the vendor adapters inside the hub. |
| E46 Outbox and inbox | Product `comms_outbox` (dispatcher with lease), product inbox for status callbacks, hub outbox for callbacks. |
| E48 Audit | Both sides, hash-chained. |
| E50 SLO | The SLOs above; `requestStats` on the ingress. |
| E07, E06 | Per-market routing configuration (maker-checker) and the six launch-locked flags. |
| Passport | Passport OTP and account-security messages call the hub in-process (same deployable, same routing engine, purpose OTP or ACCOUNT_SECURITY). Products that need a code use Passport sign-in, not their own OTP. `recipient.subjectRef` lets the hub use Passport-held contact points and preferences. |

## Provider configuration in one place, and the ops view

- **One per-environment channel document** in kiorex-platform (`channel-config/`, `CHANNEL_CONFIG_FILE` or `CHANNEL_CONFIG_JSON`): mode per channel (simulated, sandbox, live), provider order, plain settings and secret references, validated at boot and fail closed (`CHANNEL_CONFIGURATION.md`). Switching to a real provider edits this document and the secret store, nothing else.
- **Per-market routing** in `MESSAGING_CHANNELS` (maker-checker): failover order per class, quiet hours, sender IDs, rate budgets, WhatsApp template names.
- **Real mode** still needs the `INTEGRATION_MODES` second-approver gate (`ApprovalGatedAdapter`) and, in staging, the test-mode recipient allow-list.
- **Ops view** ("Communications" in the platform ops console, next to the Integrations Control Center): per product and organisation volumes, accept and failure rates by code, provider health and breaker state, queue depth and oldest deferred message, WhatsApp template approval status, sender profiles, suppression lookups by hash, usage and cost, and the shadow-mode parity report per product. Read-only, except template, sender-profile and routing changes, which are maker-checker.

## Migration plan (per product, flags default OFF)

Flags (contracts 1.28.0, all launch-locked, so effective OFF): `kiorex.comms_ingress`; `clinic.comms_via_hub`, `pharmacy.comms_via_hub`, `lab.comms_via_hub`, `radiology.comms_via_hub`, `dental.comms_via_hub` (each depends on `kiorex.comms_ingress`). Under the product flag, a per-organisation setting `commsHub.mode` is `shadow` (default) or `primary`.

| Stage | What happens | Exit criterion |
|---|---|---|
| 0. Contract and client | This ADR, contracts 1.28.0, engines 0.9.0. | Done. |
| 1. Hub ingress | Platform builds the ingress, routing, templates, callbacks and ops view behind `kiorex.comms_ingress` (OFF). | Contract tests, tenant sweep, local E2E with simulated providers. |
| 2. Product adoption, flag OFF | The product adds `comms_outbox`, the dispatcher, the callback receiver and the recipient lookup; nothing changes for users. | Product suite green with the flag off (flag-off contract test). |
| 3. Shadow | Flag ON for named test organisations, mode `shadow`: the legacy sender still sends and the product also sends `dryRun: true` requests; `shadowDiff` results are counted per purpose. Never two real messages. | 7 days and 500 shadow decisions per purpose with no unexplained mismatch; parity report attached to the gate. |
| 4. Cut-over per organisation | Mode `primary` for an allow-list of organisations: the hub sends and the legacy sender for that organisation is skipped. Staging first, one product at a time, one provider channel at a time (as in the go-live runbook). | 14 days within SLO, no duplicate sends, opt-out round trip proven. |
| 5. All organisations | Mode `primary` by default under the flag. | 30 days stable. |
| 6. Removal | Separate PRs delete the legacy senders, vendor code and provider environment variables from the product. After this point, rollback is a revert. | Founder approval. |

**Rollback** before stage 6: set the organisation back to `shadow`, or the product flag OFF. Queued `comms_outbox` rows for that organisation are cancelled (`POST /cancel`) or left to expire, and the legacy path resumes. The hub never sends a `dryRun: true` request, so shadow mode cannot double-send.

## Consequences

- One place to configure providers, templates, sender identity, opt-outs and costs; products shrink (each loses its vendor code and provider secrets).
- The hub becomes a dependency for non-safety messaging; the outbox and expiry rules make an outage a delay, not a loss. Safety alerts are unaffected by design.
- Kiorex now processes contact data for Kiorly tenants who are not on the marketplace. The data-processing terms between Kiorly tenants and Kiorex must cover communication delivery and the retention above (NEEDS_HUMAN: counsel).
- Cross-product inbound (a patient replying from WhatsApp to the shared number) is routed by the hub to the product that sent the last message to that number inside the window. Ambiguous replies (two products messaged the same number in the window) go to the most recent and are logged for ops.

## Implementation

Rules for every brief: additive only, flags OFF, no deploy, no `tofu apply`, no real credentials, no provider accounts; never touch Dr Ahmed's live data or the live Clinic; fetch and rebase before every push, never force-push; Clinic changes go to both branches per the Clinic rule. Consume `@kiorex/contracts` 1.28.0 and `@kiorex/engines` 0.9.0 as vendored tarballs (`kiorex-contracts`: `npm run pack:local`; `kiorex-engines`: `npm run pack:vendor`; copy into the product's `vendor/`).

### A. kiorex-platform (hub ingress and routing engine)

1. **Module** `apps/api/src/comms/` (new; imports only `messaging-public.ts` and the public surfaces of `engagement` and `channel-config`): `comms.controller.ts` (the seven operations of the OpenAPI; the global prefix gives `/api/v1/comms/v1/...`), `comms.service.ts`, `comms-routing.ts` (pure: the nine routing steps, unit-tested without Nest), `comms-templates.ts`, `comms-callbacks.ts`, `comms.module.ts`. Guard: reuse `ProductKeyGuard` (`control-plane/product-key.guard.ts`) extended with (a) a shared nonce store (table `CommsNonce(keyId, nonce, seenAt)` with a unique index and a 10-minute purge) and (b) the product's source IP allow-list and organisation binding. Validate with `validateCommunicationRequest` from `@kiorex/contracts`; refuse a mismatch between the `Idempotency-Key` header and the body.
2. **Data** (additive Prisma migration): `Communication` (id, productKey, orgId, branchId, market, purpose, templateKey, templateVersion, locale, recipientRef, recipientKind, subjectRef, contactCiphertext (KMS envelope), variablesCiphertext, consentBasis, consentRef, idempotencyKey, bodyHash, state, failureCode, plannedChannels, notBefore, expiresAt, dryRun, correlationId, timestamps; unique (productKey, orgId, idempotencyKey)), `CommunicationAttempt` (communicationId, channel, provider, messageLogId, status, failureCode, at), `CommunicationDedupe` (orgId, recipientRef, purpose, key, until), `CommsSenderProfile` (orgId, market, emailFromName, replyTo, smsSenderId, whatsappMode; maker-checker), `CommsTemplate` (key, version, market, EN/AR channel bodies, typed variables, status; maker-checker), `CommsUsage` (orgId, branchId, purpose, channel, provider, day, messages, units, costMinor, currency), `CommsCallbackOutbox` (event envelope, product key, attempts, nextAttemptAt; reuse the platform outbox if it fits). Retention job: purge ciphertexts 7 days after final, OTP variables at acceptance.
3. **Routing engine:** drive `MessagingHub.send` per attempt (it keeps `MessageLog`, adapters, the real-mode gate, the test-mode allow-list, suppression and push-token revocation); add SAFETY to the failover classes (`messaging-config.ts`, additive); per-provider failover inside a channel via `providerOrder`; per-organisation and per-product `RateBudget`; quiet hours via `quietUntil`; WhatsApp window and template status via the existing stores; step timeouts per purpose; `plannedChain` from contracts.
4. **Status:** map `MessageLog` status changes (provider webhooks are already handled in `handleStatusWebhook`) to `Communication` state; emit `CommunicationDelivered`, `CommunicationRead` and `CommunicationFailed` through the callback outbox, signed with `signWebhook` and the product's callback secret; emit `CommunicationOptOutRecorded` from `suppress()` (STOP, unsubscribe, SES bounce or complaint) to every product that messaged the recipient for the organisation in the last 13 months.
5. **Inbound routing:** `receive()` resolves the last outbound `Communication` to that number inside the WhatsApp window and forwards to that product's reply endpoint (`communicationReply`, signed). STOP handling stays first.
6. **Async path:** accept `CommunicationRequested` in the platform's partner webhook receivers (`/api/v1/webhooks/{clinic|pharmacy|lab|radiology|dental}`), validate with `validateEvent`, de-duplicate on `eventId`, fetch contact points with the signed `recipientLookup` call, then run the same pipeline.
7. **Passport and platform callers** use the same service in-process (`CommsService.request(...)` with product `kiorex`), so Passport OTP and platform notifications get the same routing, audit and usage rows; `engagement/notification.layer.ts` keeps working underneath.
8. **Ops view** in `apps/ops`: the Communications page described above; read-only API under `/ops/comms/*` with the ops permission; a parity-report endpoint for shadow mode.
9. **Configuration:** product-key registry rows for `kiorly-clinic`, `kiorly-pharmacy`, `kiorly-lab`, `kiorly-radiology` and `kiorly-dental` with dev secrets only (`comms_dev_secret_change_me`), callback URLs, purpose allow-lists, empty IP allow-lists in dev. Document in `Docs/CHANNEL_CONFIGURATION.md` (new section "Products send through the hub") and `Docs/INTEGRATION_RUNBOOK_MESSAGING.md`.
10. **Tests:** contract (every operation and error code against the OpenAPI); signature and replay (stale, reused nonce, wrong key, another product's communication = 404); tenant isolation (E03 sweep over `/comms/v1/*`); idempotency (same body, other body, concurrent identical requests = one row); routing table (purpose x consent x suppression x quiet hours x availability); fallback chains (WhatsApp failure then SMS for OTP; e-mail for receipts); provider failover inside SMS; MARKETING never falls back; `dryRun` sends nothing; flag off = 403 `COMMS_DISABLED`; PHI guard; callbacks signed and retried.

### B. Clinic (`kiorly-clinics-management`)

1. Vendor contracts 1.28.0 and engines 0.9.0. Prisma model `CommsOutbox` mirroring `COMMS_OUTBOX_DDL` (tenantId as orgId); implement `CommsOutboxStore` (`claimDue` with `FOR UPDATE SKIP LOCKED` in a raw query); a `CommsHubModule` with a `CommsClient` (http = `fetch` with `AbortSignal.timeout`), a `CommsDispatcher` tick every 5 s under the existing scheduler conventions, and `onFinal` writing the product audit row.
2. **Seam:** in `outbound-message.worker.ts`, `email-outbox.service.ts` and `mobile/mobile-push.service.ts`, when `clinic.comms_via_hub` is on for the tenant: mode `shadow` = legacy send plus a `dryRun` request and a `shadowDiff` counter; mode `primary` = enqueue a request instead of calling `WhatsAppSendService`, `SmsService`, `EmailService` or `PushSender`. Purposes: reminders `APPOINTMENT_REMINDER`, confirmations `APPOINTMENT_CONFIRMATION`, reschedule and cancel `APPOINTMENT_CHANGE`, waitlist `WAITLIST_OFFER`, instalments `PAYMENT_REMINDER`, digests and scheduled reports `REPORT_DELIVERY`, owner notifications `STAFF_ALERT`, review invitations `REVIEW_INVITATION` (opt-in only), password reset `ACCOUNT_SECURITY`, nurse family updates `FAMILY_UPDATE`, AI receptionist and inbound replies `CONVERSATIONAL_REPLY`. Template keys `clinic.<snake_name>`; move the copy in `email-templates.ts` and the WhatsApp market templates into the hub registry as a seed file (`clinic.*`), not as product code.
3. Keep the sample-patient rule (`isSamplePatient`) before enqueue; `MessagingConsentService` asserts `consent.basis`; `UsageMeterService` reads hub usage in primary mode.
4. **Receivers:** `POST /api/v1/webhooks/kiorex/communications` (verify with `verifyCommsCallback` and the two secret references, de-duplicate on event id through the existing inbox, update `outbound_message` and e-mail outbox rows by `idempotencyKey`, revoke `deadDeviceRefs`, apply `CommunicationOptOutRecorded` to `MessagingConsentService`); `POST .../replies` (hand to `whatsapp-inbound-replies.service.ts` and the AI receptionist); `GET /api/v1/comms/recipients/:contactRef` (signed by the hub; contact points only for patients with a valid basis, 404 otherwise).
5. **Tests:** flag off = no behaviour change (existing suites); shadow never double-sends; primary enqueues and does not call the legacy provider; hub down = rows stay PENDING and the API keeps answering; callback signature and replay; opt-out round trip. Both branches per the Clinic rule; no deploy (`[skip ci]` on main).

### C. Pharmacy (`kiorly-pharmacy`)

1. Vendor the tarballs; Prisma `CommsOutbox` model and store; dispatcher in the existing scheduler module.
2. **Seam** in `platform/adapters/notifications.service.ts` (the `messageProvider(...)` calls) and `modules/mobile/push.service.ts` / `providers/push-provider.ts`, shadow or primary under `pharmacy.comms_via_hub`. Purposes: order ready and out for delivery `ORDER_UPDATE`, eRx received `PRESCRIPTION_UPDATE`, refill reminders `RECALL_REMINDER` (opt-in), expiry, stock and mobile alerts `STAFF_ALERT`, receipts `RECEIPT`. Template keys `pharmacy.*`; no drug names in variables.
3. The ProviderHost push family (`providers/host/`, `KX_PROVIDER_HOST_PUSH`) stays until cut-over and is removed in stage 6; staff devices go in `recipient.push` with `deviceRef` = `MobileDevice.id`.
4. Receivers as in B.4 (status updates the `Notification` row; opt-outs update the customer's consent; no reply endpoint unless WhatsApp ordering is enabled).
5. Tests as in B.5; flag-off contract test.

### D. Lab (`kiorly-lab`)

1. Vendor the tarballs; Prisma `CommsOutbox` model and store; dispatcher.
2. **Seam** in `adapters/messaging.adapter.ts` (the single place `messageProvider` is used) and `adapters/mobile-push.adapter.ts`, under `lab.comms_via_hub`: each `NotificationAttempt` becomes one request (`idempotencyKey` = attempt id) and status callbacks update the attempt. Purposes: report released `RESULT_READY` (never values or test names), home collection `ORDER_UPDATE`, critical values `SAFETY_ALERT`, staff mobile alerts `STAFF_ALERT`, receipts `RECEIPT`.
3. **Critical values** (`modules/critical/critical.service.ts`): keep the `CriticalAlert` dashboard, acknowledgement and escalation ladder exactly as today. Call `sendWithLocalFallback` so the alert row and dashboard flag are committed before the request is queued. Treat `CommunicationFailed`, or no `CommunicationDelivered` within the level timeout, as "not delivered" for that level (the existing `CriticalDeliveryIssue` path), never as acknowledged. VOICE stays out of scope (no hub channel).
4. Receivers as in B.4 (status updates `NotificationAttempt`; opt-outs go to the patient consent record).
5. Tests as in B.5, plus "hub down during a critical value: the dashboard alert is present, escalation continues, nothing waits on the hub".

### E. Radiology and Dental (`kiorly-radiology`)

1. **Radiology** (`apps/api`): a `NotificationPort` adapter over `commsClient` (in `production-adapters.ts`, next to `webhookNotifier`) and a `comms_outbox` table from `COMMS_OUTBOX_DDL` with an organisation-scoped `CommsOutboxStore` over the existing `db.tenant` helper, selected by `radiology.comms_via_hub` and the organisation mode. Report released `RESULT_READY`; critical findings `SAFETY_ALERT` through `sendWithLocalFallback`, with the worklist flag and level escalation in `clinical.ts` unchanged; queued notifications in `ris.ts` map to purposes by their template. In primary mode the ProviderHost push path in `providers.ts` (`pushToUser`) is replaced by `recipient.push` from `push_devices`.
2. **Dental** (`apps/dental-api`): a `Notifier` implementation over `commsClient`, wired in `main.ts` and used by the reminder worker in `schedule.ts`: appointment reminders `APPOINTMENT_REMINDER`, recalls `RECALL_REMINDER` (opt-in, as today), selected by `dental.comms_via_hub` (which depends on `dental.enabled`); `dental.messaging` keeps meaning "messaging allowed at all".
3. **Manifests:** declare `radiology.comms_via_hub` and `dental.comms_via_hub` in the Radiology and Dental manifests (`packages/radiology-domain`, `packages/dental-domain/src/manifest.ts`) so the workspace flag-drift test passes; declare `CommunicationRequested` as produced if the async path is used.
4. Receivers as in B.4 on both apps (status, opt-out; no reply endpoint needed).
5. Tests as in B.5, plus "hub down during a critical finding" for Radiology.

### F. Cross-product E2E

Scenarios on the local stack with simulated providers only: (1) OTP via Passport: WhatsApp fails, SMS delivers, one `CommunicationDelivered`; (2) Clinic reminder in shadow mode: one legacy send, zero hub sends, one parity record; (3) Clinic reminder in primary mode: the hub sends once and the callback updates the Clinic row; (4) hub down for 10 minutes: Lab and Pharmacy keep working, rows queue, all are delivered once after recovery, OTP rows expire unsent; (5) Lab critical value with the hub down: dashboard alert and escalation proceed; (6) STOP reply on WhatsApp: suppression in the hub, `CommunicationOptOutRecorded` reaches the Clinic, the next marketing message is SUPPRESSED, the next reminder still goes; (7) tenant isolation: a product key cannot read or cancel another product's communication and cannot send for an unbound organisation; (8) replay: the same signed request twice = `NONCE_REUSED`, the same idempotency key re-signed = `DUPLICATE`; (9) no PHI: the logs and events of the run contain no phone number, e-mail address, token or variable value.
