# Kiorly Pay: incident runbook

Owner: WS4. Written 3 Dec 2026. Each alert in `platform/observability/payments/definitions.ts` links to a section here by its anchor (the test `platform/test/pay-observability.test.ts` checks that every link resolves). Alerts are defined but not deployed. Escalation owners are roles; the founder assigns names before go-live.

## General procedure

1. **Acknowledge** within 15 minutes for `page` alerts, and within one working day for `ticket` alerts.
2. **Protect money first.** If a payment could be lost or charged twice, stop the affected path (drain the provider, disable the route, or pause payouts) before you diagnose. Use the control-plane action with maker-checker. Under break-glass, record the reason; break-glass use pages security.
3. **Never** fail over an attempt whose outcome is unknown. Never retry a capture, refund or payout without the original idempotency key. Never edit ledger rows; post a correcting entry through the supported adjustment flow.
4. **No sensitive data in the incident channel:** no secret values, card data, patient names or medical details. Use payment ids and provider references.
5. **Record:** timeline, impact (count and value per currency, merchants and countries affected), actions taken, follow-ups. Run a post-incident review within 5 working days for every `page` incident.
6. **Notify:** the provider's support for provider faults; finance for anything that touches the ledger, settlement or payouts; security and the founder for suspected fraud or compromise. Acquirer, regulator or customer notification follows the founder's decision with counsel (see "Suspected card data or credential compromise").

Severity: **SEV1** money at risk or all payments down; **SEV2** one provider, country or method degraded; **SEV3** delayed back-office processing.

## Provider failure spike
Alert: `KiorlyPayProviderFailureSpike` (SEV2).
1. On the provider dashboard, look at errors by class. Classes other than `DECLINED`/`FRAUD_BLOCKED` mean a technical fault.
2. `UNAUTHORIZED` across the board: a credential was rotated or revoked. Go to `PAY_SECRET_ROTATION_RUNBOOK.md#resolution-failures`.
3. `INVALID_REQUEST` after a deploy: roll back the deploy or the configuration version (scenario G).
4. `TIMEOUT`/`PROVIDER_UNAVAILABLE`: treat it as an outage (next section).
5. Check the provider's status page and open a ticket with the provider's references.

## Decline spike
Alert: `KiorlyPayDeclineSpike` (SEV3).
1. Compare by method and BIN country on the provider dashboard (not in Kiorex logs).
2. A sudden rise on one merchant suggests card testing: enable the fraud scorer's blocking for that merchant only with checker approval, and tell the provider.
3. A rise on one issuer or brand: the provider escalates to the acquirer.

## Provider outage
Alerts: `KiorlyPayProviderDown` (SEV2, or SEV1 when it is the only provider for a country), `KiorlyPayProviderLatencyHigh`.
1. Confirm on the provider's status page.
2. New checkouts: routing moves to the next eligible provider only where the route allows failover and the attempt sent nothing (circuit open). Otherwise checkout shows "payment temporarily unavailable" and the booking stays held.
3. Attempts in flight become unknown outcomes; see the next section. Do not retry them elsewhere.
4. After recovery, run the status sweep for the outage window, then reconciliation for that day.

## Unknown outcomes
Alerts: `KiorlyPayUnknownOutcomesAccumulating`, `KiorlyPayUnknownOutcomeStale` (SEV2).
1. List the unknown attempts (ops API, WS2) by provider and age.
2. Resolve each one by a provider status query. If the provider has no status API, use the provider dashboard and record the evidence on the attempt.
3. Mark the attempt `succeeded` or `failed` only from provider evidence. A `failed` mark lets the patient pay again. A `succeeded` mark posts to the ledger once (idempotent).
4. If the provider cannot answer within 24 hours, escalate to the provider and hold the booking. Never refund "just in case" before the outcome is known.

## Duplicate charge
Alert: `KiorlyPayDuplicateChargeSuspected` (SEV1).
1. Freeze automatic refunds and payouts for the affected merchant (maker-checker).
2. For each suspect intent, list the captures on the provider and in the ledger.
3. If there are two real captures, refund the later one in full through Kiorly Pay with a new idempotency key that references the duplicate, and tell the patient (template approved by the founder).
4. Find the root cause (idempotency key reuse, failover after an unknown outcome, webhook and poll race) and add a regression test (scenario F).

## Invalid webhooks
Alert: `KiorlyPayInvalidWebhookSpike` (SEV2; security owner).
1. Did we rotate the webhook secret? During a planned rotation the verifier accepts the current and previous versions. If the previous version is missing, restore the overlap (rotation runbook) or re-register at the provider.
2. If no rotation happened: treat as possible forgery. Compare the source addresses with the provider's published ranges where they exist, keep the rejected payloads (the inbox records them), and ask the provider whether they changed the signing scheme.
3. Rejected events never change state. Once the cause is fixed, replay legitimate ones from the inbox with authorised replay (WS2).

## Ledger imbalance
Alerts: `KiorlyPayLedgerImbalance` (SEV1; finance and payments), `KiorlyPayLedgerCheckStale`.
1. Stop payouts for the affected currency.
2. Run the integrity check by account and day to find the unbalanced transaction.
3. Never edit or delete rows. Post a correcting transaction through the adjustment flow, with maker-checker and a reference to this incident.
4. Find how an unbalanced posting was committed; the per-currency balance check should make this impossible (G16). Treat it as a defect of that guarantee.

## Reconciliation
Alerts: `KiorlyPayReconciliationFailing`, `KiorlyPayReconciliationStale` (SEV3).
1. Failure to fetch: check the settlement file credentials (secret store) and the provider's file availability.
2. Parse failure: has the provider changed the layout? Keep the file, raise it with the provider, and update the parser in the adapter with a fixture.
3. Unmatched lines: work through them in the financial operations view. Anything unmatched after 3 days goes to finance.

## Settlement delay
Alerts: `KiorlyPaySettlementDelayed`, `KiorlyPayQueueBacklog` (SEV3).
1. Compare with the provider's settlement calendar (holidays, weekends in the country).
2. Ask the provider for the settlement batch reference for the oldest captured payment.
3. Merchant statements show "pending settlement"; do not pay out unsettled funds.

## Payout failure
Alert: `KiorlyPayPayoutFailures` (SEV2; finance).
1. Read the failure class: wrong bank details, a beneficiary bank rejection, or a provider fault.
2. Wrong details: the merchant updates the bank account through the verified flow (maker-checker). Never type bank details from an e-mail.
3. Re-issue with the original payout's idempotency key only if the provider confirms that the first payout did not execute.

## Queue backlog
Alert: `KiorlyPayQueueBacklog` (SEV3).
1. Check that platform-jobs is running and holds its leases.
2. Look for a poison message (the same item failing repeatedly). Move it to the dead-letter list, open a defect, and replay it after the fix.

## Unauthorised config change
Alerts: `KiorlyPayUnauthorisedConfigChange`, `KiorlyPayBreakGlassUsed` (SEV1; security).
1. Identify the change, the actor and the configuration version from the audit chain.
2. If the change was not approved, roll back to the previous configuration version (scenario G) and suspend the actor's access pending review.
3. If break-glass was used, the user files the reason within 1 hour. Security reviews it within 1 working day.
4. If the change touched a secret reference, a route to a new account or a payout destination: treat it as suspected fraud (next section).

## Suspected card data or credential compromise
Triggered manually or from any of the above (SEV1).
1. Contain: revoke the affected provider keys at the provider dashboard, put new values (rotation runbook, emergency path), invalidate caches, drain the affected provider if needed.
2. Preserve evidence: cloud audit trail (CloudTrail or Huawei CTS), application audit chain, inbox payloads. Do not wipe hosts before an image is taken.
3. If cardholder data may be involved (a compromised checkout page or redirect), notify the acquirer and the affected providers without delay, following their contracts, and engage a PCI Forensic Investigator if they require one. The founder decides on regulator, data-protection and customer notification with counsel (Egypt Personal Data Protection Law; card brand rules).
4. Review: root cause, fixes, the PCI readiness gaps involved, and updates to this runbook.

## Refunds stuck
Alert: `KiorlyPayRefundsStuck` (SEV3; payments ops).
1. List refunds still `REQUESTED` after 24 hours (ops API). Each one is a patient waiting for money.
2. Check the provider dashboard for the refund reference. If the provider executed it, the status update was lost: run the status sweep. If not, retry through Kiorly Pay with the original idempotency key.
3. If the provider refused it (for example the capture is too old), use the refund destination flow and tell the patient (template approved by the founder).

## Dispute evidence due
Alert: `KiorlyPayDisputeEvidenceDue` (SEV3; finance ops).
1. List disputes due soon (`GET admin/payments/disputes-due`).
2. Collect the evidence (booking, attendance, invoice, communication log) without medical detail, and submit it before the provider's deadline. A missed deadline loses the dispute by default.

## Kill switch active
Alert: `KiorlyPayKillSwitchActive` (SEV3, awareness).
1. Confirm that the stop is intended: look up who set it, when and why in the control-plane audit.
2. If nobody owns it, treat it as an unauthorised config change (above). Lift it only through the control plane with maker-checker.

## Metrics feed missing
Alert: `pay-metrics-feed-missing` (CloudWatch, kx-test; SEV3). Every other payment alarm is blind while this is firing.
1. On the host: `systemctl status kx-pay-metrics.timer` and `journalctl -u kx-pay-metrics -n 20`. The log shows the HTTP status only, never the token.
2. HTTP 404: the platform has no `PAY_METRICS_TOKEN` (env reference unset, so the route stays closed). HTTP 401: the token in the `platform` secret bag differs from the one the running API loaded; re-render the env and restart the API, or rotate both (rotation runbook).
3. No status at all: the platform API is down; that is a platform incident first.
