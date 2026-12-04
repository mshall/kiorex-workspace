// Billing port for subscription renewals (Kiorly SaaS, operating model C). The charge goes through the Kiorly Pay product client (saved method, MIT) for
// the Kiorly SaaS merchant, never the organisation's own merchant, so SaaS money never enters the provider's books. LIVE PAYMENTS ARE OFF: the mock is the
// default, and the Kiorly Pay adapter refuses to charge unless the product's flag check says yes for that organisation. No vendor SDK: the Kiorly Pay call
// is an injected function (the product passes its @kiorex/pay-contract client call), so the kernel has no dependency.
//
// The answer is "pending" or "failed" for a real charge: the invoice is PAID only when the signed PaymentIntentStatusChanged callback says SUCCEEDED
// (SubscriptionEngine.applyRenewalOutcome). An unknown outcome (timeout, 5xx) stays pending and is never charged again under another key.

export interface ChargeRequest { orgId: string; tokenRef: string; amountMinor: number; currency: string; invoiceId: string; idempotencyKey: string }
export interface ChargeResult { providerRef: string; status: "succeeded" | "failed" | "pending" }
export interface BillingChargePort { charge(req: ChargeRequest): Promise<ChargeResult> }

/** Deterministic mock: a token containing "fail" is declined, "pending" stays pending; the same idempotency key always gives the same answer. */
export class MockBillingCharge implements BillingChargePort {
  private readonly seen = new Map<string, ChargeResult>();
  /** Every distinct charge the mock accepted (tests assert "charged once"). */
  readonly calls: ChargeRequest[] = [];
  async charge(req: ChargeRequest): Promise<ChargeResult> {
    const prev = this.seen.get(req.idempotencyKey); if (prev) return prev;
    this.calls.push({ ...req });
    const r: ChargeResult = { providerRef: `mock_${req.idempotencyKey}`, status: req.tokenRef.includes("fail") ? "failed" : req.tokenRef.includes("pending") ? "pending" : "succeeded" };
    this.seen.set(req.idempotencyKey, r); return r;
  }
}

/** Kiorly Pay error codes that are a definite refusal (nothing was charged): the renewal fails and dunning takes over. Union of Lab's and Pharmacy's lists. */
export const KIORLY_PAY_REFUSED = new Set(["SAVED_METHOD_NOT_FOUND", "SAVED_METHOD_NOT_ACTIVE", "MIT_CONSENT_MISSING", "MERCHANT_SCOPE", "MERCHANT_NOT_CONFIGURED", "MERCHANT_NOT_ACTIVE", "CAPABILITY_NOT_AVAILABLE", "PROVIDER_LIFECYCLE", "INVALID_AMOUNT", "UNSUPPORTED_CURRENCY", "NO_ELIGIBLE_PROVIDER"]);

/** What the product's Kiorly Pay client call returns (the intent) or throws (a PayApiError-shaped error: { status, body: { code } }). */
export type KiorlyPayChargeSavedMethod = (i: { tokenId: string; payerOrgRef: string; amountMinor: number; currency: string; subjectId: string; idempotencyKey: string }) => Promise<{ id: string; status: string }>;
export class BillingDisabledError extends Error { readonly code = "KIORLY_PAY_DISABLED"; constructor(orgId: string) { super(`Kiorly Pay renewals are off for organisation ${orgId} (live payments stay OFF until the product flag allows it)`); this.name = "BillingDisabledError"; } }

/** Error codes that mean "not configured, nothing was sent" in any product (the product can add its own with `isConfigError`). */
export const CONFIG_ERROR_CODES = new Set(["PROVIDER_NOT_CONFIGURED", "KIORLY_PAY_NOT_CONFIGURED", "NOT_CONFIGURED", "MISSING_CONFIGURATION", "KIORLY_PAY_DISABLED"]);
/**
 * Classify what the Kiorly Pay call threw: a listed refusal = failed (dunning); our own request refused (4xx otherwise) or a configuration error = rethrow
 * (an operator must look, nothing was charged); timeout, network, 5xx = pending (unknown outcome, never retried under another key).
 * A configuration error is recognised by `CONFIG_ERROR_CODES`, by the error's name (`*NotConfigured*`, `ProviderError` with a config code), or by the
 * product's own `isConfigError` predicate: name your configuration errors there, or they read as "pending" (safe for money, but hidden from operators).
 */
export function classifyPayError(e: unknown, isConfigError?: (e: unknown) => boolean): "failed" | "rethrow" | "pending" {
  const x = e as { status?: unknown; body?: { code?: unknown } } | null;
  const status = typeof x?.status === "number" ? x.status : undefined; const code = typeof x?.body?.code === "string" ? x.body.code : undefined;
  if (status !== undefined && status < 500 && code && KIORLY_PAY_REFUSED.has(code)) return "failed";
  if (status !== undefined && status < 500) return "rethrow";
  const ec = (e as { code?: unknown } | null)?.code; const name = (e as { name?: unknown } | null)?.name;
  if ((typeof ec === "string" && CONFIG_ERROR_CODES.has(ec)) || (typeof name === "string" && /not_?configured/i.test(name)) || isConfigError?.(e)) return "rethrow";
  return "pending";
}

export class KiorlyPayBillingCharge implements BillingChargePort {
  private readonly call: KiorlyPayChargeSavedMethod;
  private readonly enabled: (orgId: string) => Promise<boolean>;
  private readonly isConfigError?: (e: unknown) => boolean;
  /** `opts.isConfigError`: the product's own "not configured" errors (e.g. `e => e instanceof ProviderError`), so they reach an operator instead of reading as pending. */
  constructor(call: KiorlyPayChargeSavedMethod, enabled: (orgId: string) => Promise<boolean>, opts: { isConfigError?: (e: unknown) => boolean } = {}) { this.call = call; this.enabled = enabled; if (opts.isConfigError) this.isConfigError = opts.isConfigError; }
  async charge(req: ChargeRequest): Promise<ChargeResult> {
    if (!(await this.enabled(req.orgId))) throw new BillingDisabledError(req.orgId);
    try {
      const i = await this.call({ tokenId: req.tokenRef, payerOrgRef: req.orgId, amountMinor: req.amountMinor, currency: req.currency, subjectId: req.invoiceId, idempotencyKey: req.idempotencyKey });
      return { providerRef: i.id, status: i.status === "FAILED" || i.status === "CANCELED" ? "failed" : "pending" };
    } catch (e) {
      const k = classifyPayError(e, this.isConfigError); if (k === "rethrow") throw e;
      return { providerRef: "", status: k };
    }
  }
}

/** Mode switch read at each charge, so a configuration change needs no restart. Anything other than "real" is the mock (live payments OFF by default). */
export class ModeSelectedBillingCharge implements BillingChargePort {
  private readonly mock = new MockBillingCharge();
  private readonly mode: () => string | undefined;
  private readonly real: () => BillingChargePort;
  constructor(mode: () => string | undefined, real: () => BillingChargePort) { this.mode = mode; this.real = real; }
  charge(req: ChargeRequest): Promise<ChargeResult> { return (this.mode() === "real" ? this.real() : this.mock).charge(req); }
}
