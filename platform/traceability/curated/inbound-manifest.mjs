// Explicit manifest of the cross-product inbound surface per product (closes G-P2-02 for the route side).
// A route is "cross-product inbound" when its path matches one of the prefixes below AND no user session is required
// (Nest global auth opted out with @Public(), Clinic controllers without JwtAuthGuard, radiology/dental router auth=false),
// OR when its handler reads a signature header. Such a route MUST verify a signature (HMAC or JWS/JWT) somewhere on its call
// path: a guard's canActivate, the handler body, or a service it calls. scan-inbound.mjs proves this from the TypeScript AST.
// Adding a new partner-facing prefix belongs here; a route that is public on purpose and carries no signature (none today)
// would need an ADR and an entry in fitness-baseline.json inboundWithoutSignature, never a silent exception.

// Not cross-product (deliberately excluded): Clinic /integrations/* is the third-party integration API authenticated by client
// credentials (IntegrationAuthGuard -> hashed secret compare), not a Kiorex/Kiorly product channel.
export const INBOUND = {
  "kiorly-clinic": { src: ["apps/api/src"], auth: "controller-guards", userGuards: ["JwtAuthGuard"], prefixes: [/^\/marketplace\/v1\//, /^\/erx-notices\/events$/, /^\/webhooks\//, /^\/internal\//, /^\/kiorex\/inbound/] },
  "kiorex-platform": { src: ["apps/api/src"], auth: "global-public-optout", prefixes: [/^\/webhooks\//, /^\/pay\/webhooks\//, /^\/pay\/links$/, /^\/lab\/facility-records$/, /^\/partner\//, /^\/internal\//, /^\/integration\//, /^\/comms\//, /^\/kiorly\//, /^\/passport\/(events|backchannel)/] },
  "kiorly-pharmacy": { src: ["apps/api/src"], auth: "global-public-optout", prefixes: [/^\/webhooks\//, /^\/kiorex-orders\//, /^\/integration\//, /^\/partner\//] },
  "kiorly-lab": { src: ["apps/api/src"], auth: "global-public-optout", prefixes: [/^\/integration\//, /^\/webhooks\//, /^\/partner\//, /^\/lab-network\/inbound/] },
  // injections: a function received as a parameter -> the provider wired at the composition root (app.ts:41 passes passportVerifier as `verify`)
  "kiorly-radiology": { src: ["apps/api/src"], auth: "router-flag", injections: { verify: "passportVerifier" }, prefixes: [/^\/partner\//, /^(\/api)?\/v1\/inbound\//, /^(\/api)?\/v1\/webhooks\//, /^\/webhooks\//] },
  "kiorly-dental": { src: ["apps/dental-api/src"], auth: "router-flag", injections: { verify: "passportVerifier" }, prefixes: [/^\/partner\//, /^(\/api)?\/v1\/inbound\//, /^(\/api)?\/v1\/webhooks\//, /^\/webhooks\//] },
};

/** Calls that prove a signature or token signature is checked (crypto primitive level, not names of our own helpers). */
export const VERIFY_RE = /timingSafeEqual|crypto\.verify\(|createVerify\(|jwtVerify\(|compactVerify\(|flattenedVerify\(|jws\.verify\(|jwt\.verify\(|verifyKiorlyRequest\(|verifyCanonicalSignature\(|verifyControlPlaneRequest\(|verifyFawryCallback\(|verifyIntakeSignature\(|verifyPassportToken(Es256)?\(|verifyPaymobHmac\(|verifyReferenceFeedPage\(|verifyRxJws\(|verifyRxSignature\(|verifyWebhook\(/; // the last group are the signature verifiers exported by @kiorex/contracts, pay-contract, erx-core and patient-identity
/** Header names that mark a handler as signature-carrying even outside the prefixes. */
export const SIG_HEADER_RE = /x-[a-z-]*(signature|sig)\b/i;
