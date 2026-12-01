# Provider adapters (1 Dec 2026)

Repo `kiorex-platform`, branch `prov/adapters` (code in `apps/api/src/providers/**`, catalogue in `apps/api/src/channel-config/provider-catalog.families.ts`). **Every adapter is FIXTURE_TESTED: built to the vendor's documented API shape or the open standard and exercised against recorded fixtures through an injected transport. None has been verified against a real provider.** Nothing is deployed; every family flag is OFF; no credentials exist anywhere (secret REFERENCES only, fake fixture values in tests).

> **Update (1 Dec 2026, ADR-100):** the framework-free parts of this layer now live in `@kiorex/engines` 0.5.0 (`import { providers } from "@kiorex/engines"`): ports and the ten fixture/vendor families (`providers.maps`, `.push`, `.bank`, `.esign`, `.nid`, `.otp`, `.insurance`, `.kyc`, `.lab`, `.malware`, `.pacs`), the runtime (`ProviderRuntime`, `assertLive`, `withRetry`, `CircuitBreaker`, idempotency and replay ports, `sanitizeAudit`, webhook verify), `FixtureTransport`, the legacy push/APNs/SigV4 senders. In `kiorex-platform` what remains is the NestJS adapter: `providers/*.ts` (module, controller, service, config, Prisma stores) and `providers/transports.ts` (real fetch and TCP transports) plus `common/providers/vendors/apns.ts` `nodeHttp2`. The unit specs moved to `platform/test/providers/` (64 tests, node:test). Every other product imports the same code from the package.

## What the layer is

| Piece | Where | What it does |
|---|---|---|
| Typed ports | `families/<family>/*.ts` | One interface per family; every method takes an idempotency key unless it is read-only. |
| Adapters | same files | One per vendor class plus a deterministic `fixture` (simulated mode). HTTP, byte-stream (clamd, MLLP, ASTM) and HTTP/2 (APNs) transports are **injected**. |
| Runtime | `core/runtime.ts` | The only place an outbound call is made: guards, tenant-scoped idempotency (derived key `kx_<hash>` sent to the vendor on every attempt), circuit breaker per adapter and environment, full-jitter retry, audit row, provenance stamp. |
| Never simulate success | `core/runtime.ts`, `core/types.ts` | A fixture adapter can only yield `SIMULATED`; a vendor adapter in sandbox yields `SANDBOX`; only a vendor adapter in `live` (prod only) yields `LIVE`. A fixture in live, a sandbox in prod and a live mode outside prod are refused before any call. `assertLive(result)` throws for anything but `LIVE`. A real mode never falls back to the fixture (unresolved secret = `SECRET_UNRESOLVED`, unknown provider = `NOT_CONFIGURED`). |
| Webhooks | `core/webhook.ts`, `providers.service.ts` | HMAC signature schemes (hex, base64, `sha256=` prefixed, optional timestamp window), constant-time compare, event-id replay protection in Postgres (`ProviderWebhookReceipt`), audit row for OK / REPLAY / BAD_SIGNATURE. Receiver: `POST /api/v1/admin/provider-adapters/webhooks/:family/:adapter` (public, signature-verified). |
| Audit | `ProviderAudit` table | One row per outbound call and per inbound event: ids and codes only. The sanitiser replaces anything that is not a short token (no PHI, no URL, no email, no secret). The business idempotency key is stored only as a hash prefix. |
| Config | channel-config layer, extended | New channels in the same per-environment document (`channels.<family>.{mode, order, providers}`), same modes (`simulated` / `sandbox` / `live`), same environment policy (live only in prod, sandbox never in prod), same secret references (`aws-sm:`, `huawei-csms:`, `env:`). Nothing AWS-specific. |
| Ops | `GET /api/v1/admin/provider-adapters` and friends | Per family and environment: configured and effective mode, adapter, fidelity, health, last error, breaker state, flag. `POST :family/health` (ops), `POST :family/test` (super admin; simulated or sandbox only, refused in live), `POST :family/flip` (super admin, reason required, audited). |
| The flip | `providers.service.ts` | OFF unless `PROVIDERS_FLIP_ENABLED`. It can only **lower** the mode the document grants (the document, changed by a deploy, is what grants live). In prod only the kill switch to `simulated` works unless `PROVIDERS_ALLOW_PROD_FLIP` is set. Every flip writes an `AuditLog` row. |

Note: the ops route is `/admin/provider-adapters`, because `/admin/providers` already belongs to the marketplace providers.

## Flags and configuration (all default OFF)

Environment variables: `PROVIDERS_<FAMILY>_ENABLED` per family (`MAPS`, `PUSH`, `MALWARE_SCAN`, `IDENTITY_NID`, `IDENTITY_OTP`, `ESIGN`, `KYC_IDENTITY`, `KYC_LICENCE`, `INSURANCE`, `PACS`, `LAB_ANALYSER`, `BANK_FEED`), `PROVIDERS_FLIP_ENABLED`, `PROVIDERS_ALLOW_PROD_FLIP`. A caller of `ProvidersService.port(family, {tenantId})` gets `FLAG_OFF` while the flag is off. (They are environment flags, like the eRx notice flags, not catalogue flags, so no contracts bump and no registry snapshot change was needed.)

Migration `20270421090000_provider_adapters`: six new tables (`ProviderAudit`, `ProviderIdempotency`, `ProviderWebhookReceipt`, `ProviderHealth`, `ProviderModeOverride`, `ProviderOtp`), additive, no backfill.

## Tests run (counts are from runs in this session)

| Suite | Result |
|---|---|
| `src/providers/**` unit (12 suites) | 69 passed |
| `test/provider-adapters.int.spec.ts` (real app, throwaway Postgres 17 in Docker on port 55601) | 9 passed |
| OpenAPI contract integration (`openapi`) | passed after regenerating the spec (782 operations) |
| Existing payments, messaging, channel-config, common/providers unit suites (18 suites) | 292 passed |
| Whole unit project | 2316 passed, 1 failed: `public-site/url-policy` (`/:cc/preferences`, `/:cc/invite/:code` routes in `apps/web`), which failed the same way before any change of mine and is unrelated |
| `npm run lint` (tsc, boundaries, SAST) | clean |
| Whole integration project (144 suites, throwaway Postgres) | 1724 passed, 3 failed, 1 skipped. `public-site` sitemap shard: fails identically on a clean origin/main checkout (pre-existing). `diagnostics-wallet`: a flaky regex (random ciphertext containing "90"), passed on rerun. `growth-cohorts` language cut: failed only on a database reused from earlier runs, passed 7 of 7 on a fresh database with my branch and on origin/main. None touches providers. |

## Per family

Config key names are the `channels.<channel>` keys of the per-environment document; field names are under `providers.<id>`. Secret fields are references.

### Payments (E30): existing, bridged, not rebuilt

| | |
|---|---|
| Built (earlier, in `src/pay`, not touched) | Paymob (cards and wallet rail), Fawry, card gateway, InstaPay gateway, Stripe (test mode), Kiorex Pay: adapters, webhook signature checks per vendor, per-PSP circuit breaker, idempotency keys on checkout, capture, void and refund, mode guard, ledger, reconciliation; sandbox fake. 18 existing unit suites above. |
| Added now | The payments channel appears on the new ops page as a bridged entry (mode and provider from the document). Payments keep their own breaker, ledger and idempotency; they do **not** run through the new runtime. |
| Config | `channels.payments` (`paymob`: `secretKey`, `publicKey`, `hmacSecret`, `integrationIds`; `fawry`: `merchantCode`, `secureKey`; `stripe`; `kiorex_pay`). |
| Still needed from outside | Paymob merchant account, integration ids, HMAC secret, callback URL registered; Fawry merchant code and secure key; funds-flow counsel gate (FD-04); a sandbox payment end to end. Never verified against a real PSP. |

### Messaging (E38, E39): SMS, email, WhatsApp existing; push built now

| | |
|---|---|
| Existing (`src/messaging`, not touched) | Meta WhatsApp Cloud API, SES, SMTP, regional SMS aggregator, Twilio-style SMS; consent, quiet hours, templates, dead letters, delivery webhooks, test-mode allow-list. Bridged on the ops page. |
| Built now: push | `fcm` (HTTP v1, OAuth service-account JWT), `expo`, `apns` (HTTP/2, ES256 token), `fixture`. Dead token is returned as data (`invalidToken`), silent pushes refused, closed data allow-list reused from the existing sender. 4 tests. Note: the reused senders keep their own 3-attempt retry inside the runtime's retries. |
| Config | `channels.push`: `fcm` (`serviceAccountJson` ref, `projectId`), `expo` (`accessToken` ref), `apns` (`keyP8` ref, `keyId`, `teamId`, `bundleId`). Flag `PROVIDERS_PUSH_ENABLED`. |
| Still needed | Firebase project and service account, Apple Developer push key and bundle id, Expo access token; WhatsApp business verification, approved templates, SES production access and DNS, SMS sender-id registration (all in the existing go-live checklists). |

### Maps and geocoding

| | |
|---|---|
| Built | `amazon_location` (Places v2 `/v2/geocode`), `google_geocoding`, `nominatim` (self-hosted friendly), `fixture`. Result outside Egypt's bounding box is NOT FOUND. 6 tests. |
| Config | `channels.maps`: `amazon_location` (`baseUrl`, `apiKey` ref), `google_geocoding` (`apiKey` ref, `baseUrl?`), `nominatim` (`baseUrl`, `userAgent`). Flag `PROVIDERS_MAPS_ENABLED`. |
| Still needed | An API key (Amazon Location or Google with billing) or a self-hosted Nominatim with an Egypt extract. Not AWS-specific: Google and Nominatim work on Huawei. Note: the key travels in the query string for Amazon and Google (their documented style); URLs are never logged or audited. |

### E-signature and document signing (E16 support)

| | |
|---|---|
| Built | `docusign` (eSignature v2.1 envelopes, status, Connect webhook with base64 HMAC), `csc` (Cloud Signature Consortium API v2: `credentials/authorize` then `signatures/signHash`, `info` for health), `fixture`. **Every result says `legalValidity: 'NOT_ASSESSED'`**; the layer never claims a signature is legally valid. 4 tests. |
| Config | `channels.esign`: `docusign` (`baseUrl`, `accountId`, `accessToken` ref, `connectHmacKey` ref), `csc` (`baseUrl`, `credentialId`, `accessToken` ref). Flag `PROVIDERS_ESIGN_ENABLED`. |
| Still needed | A DocuSign integration key and consent (or a contract with a licensed trust service provider exposing the CSC API); **counsel's decision on which signature type is acceptable for which document class**; the eRx stays OFF regardless. No Egyptian TSP publishes API documentation that was available to build against; the CSC adapter is the standard they would expose if they follow it. |

### Identity (E01, E10): national ID and OTP

| | |
|---|---|
| Built: NID | `parseEgyptianNid` (14 digits, century, real birth date, governorate code, gender; the check digit algorithm is not public so it is **not** verified), `nid_partner` (Kiorex's neutral partner contract: signed POST `/v1/verifications`, signed webhook with timestamp), `fixture`. Malformed numbers never leave Kiorex; the number is never written to audit. |
| Built: OTP | `twilio_verify` (Verify v2 send and check, 404 = expired, 60202 = max attempts), `sms_otp` (Kiorex-generated: CSPRNG 6 digits, peppered hash bound to the phone, 5 minutes, 5 attempts then locked, single use, delivery through the existing SMS channel supplied with `provideCollaborators({sendSms})`), `fixture`. 8 tests. |
| Config | `channels.identity_nid`: `nid_partner` (`baseUrl`, `apiKey` ref, `signingSecret` ref). `channels.identity_otp`: `twilio_verify` (`credentials` ref `<sid>:<token>`, `serviceSid`), `sms_otp` (`otpPepper` ref, 32+ chars). Flags `PROVIDERS_IDENTITY_NID_ENABLED`, `PROVIDERS_IDENTITY_OTP_ENABLED`. |
| Why the NID adapter is contract-defined | There is no public Egyptian national-ID lookup API. The adapter implements Kiorex's own neutral contract; the real partner's request mapping is added when a contract and a sandbox exist. |
| Still needed | NID partner contract, sandbox, IP allow-list, webhook URL, counsel sign-off on lawful basis; Twilio Verify service with Egypt enabled, or the SMS channel live for `sms_otp`. `sms_otp` ledger rows are keyed under a fixed scope with an unguessable reference (the adapter does not see the tenant); the phone binding prevents cross-use. |

### KYC and provider licence verification (E09)

| | |
|---|---|
| Built | `kyc_identity`: `onfido` (applicants, checks, result, hex-HMAC webhook), `fixture`. `kyc_licence`: `licence_registry` (neutral contract: POST `/v1/licences/verify` with an API key), `fixture`. Results are **recommendations** (`CLEAR | REVIEW | REJECT`) with `decisionRequired: true`: nothing approves a provider; ops decides. 4 tests. |
| Config | `channels.kyc_identity`: `onfido` (`baseUrl`, `apiToken` ref, `webhookToken` ref). `channels.kyc_licence`: `licence_registry` (`baseUrl`, `apiKey` ref). Flags `PROVIDERS_KYC_IDENTITY_ENABLED`, `PROVIDERS_KYC_LICENCE_ENABLED`. |
| Why the licence adapter is contract-defined | No public medical-syndicate registry API is documented. Neutral contract only. |
| Still needed | KYC vendor account, sandbox token and data-residency decision; a written agreement with the syndicate registry or its data partner. |

### Insurance and claims (E34)

| | |
|---|---|
| Built | `fhir_r4` (OAuth2 client credentials; `CoverageEligibilityRequest` / `Response`, `Claim` / `ClaimResponse`, status poll, `metadata` health), `fixture`. Integer minor units, FHIR decimals converted with integer arithmetic; a claim is never reported approved unless the payer said so. 5 tests. |
| Config | `channels.insurance`: `fhir_r4` (`baseUrl`, `tokenUrl`, `clientId`, `clientSecret` ref). Flag `PROVIDERS_INSURANCE_ENABLED`. |
| Still needed | Each insurer's specification and contract, sandbox, IP allow-list. Egyptian insurers publish no open API: each insurer mapping is added on top of this FHIR R4 contract when the insurer supplies theirs. |

### PACS / DICOMweb and lab analysers (E45)

| | |
|---|---|
| Built: PACS | `dicomweb` (QIDO-RS search with study-level facts only, STOW-RS multipart/related store, validated viewer links), `orthanc` (`/tools/find`, `/instances`, `/system`), `fixture`. Binary DICOM goes out as bytes (the transport carries `bodyBytes`). 5 tests. |
| Built: analysers | `hl7_mllp` (ORU^R01 parser, ORM^O01 builder, ACK, MLLP framing, order sent over the injected byte stream), `astm` (E1394 record parser, E1381 framing with checksum), `fixture`. PID demographics are never read; unparseable messages are rejected, not guessed. 5 tests. |
| Config | `channels.pacs`: `dicomweb` (`baseUrl`, `bearerToken` ref, `viewerUrl?`), `orthanc` (`baseUrl`, `username`, `password` ref, `viewerUrl?`). `channels.lab_analyser`: `hl7_mllp` (`host`, `port`, `sendingApplication?`, `sendingFacility?`), `astm` (`host`, `port`). Flags `PROVIDERS_PACS_ENABLED`, `PROVIDERS_LAB_ANALYSER_ENABLED`. |
| Still needed | A real PACS reachable over a private link (VPN or allow-list) with a service account; each analyser vendor's interface specification and a captured sample; an MLLP/ASTM listener process on the hospital network (the parsers and ACK builders are here, the socket server that receives analyser pushes is deployment infrastructure and is not built). |

### Upload malware scanning (E47)

| | |
|---|---|
| Built | `clamd` (INSTREAM framing, PING health, FOUND parsing), `virustotal_hash` (hash lookup only, file contents never leave; unknown hash = `UNKNOWN`), `fixture` (EICAR detection). **Fail closed**: only `CLEAN` may be stored (`isSafeToStore`). 4 tests. |
| Config | `channels.malware_scan`: `clamd` (`host`, `port?`), `virustotal_hash` (`apiKey` ref, `baseUrl?`). Flag `PROVIDERS_MALWARE_SCAN_ENABLED`. |
| Still needed | A clamd service (sidecar or private service) with fresh signatures, or a VirusTotal key; wiring the upload path to call the port (not done: no engine calls the port yet). |

### Bank statement feeds (E32)

| | |
|---|---|
| Built | `berlin_group` (NextGenPSD2 XS2A account information, pagination with a same-origin check), `camt053_sftp` (ISO 20022 camt.053 and MT940 parsers; the file source is injected), `fixture`. Booked entries only; integer minor units; counterparty names and IBANs are not returned. 6 tests. |
| Config | `channels.bank_feed`: `berlin_group` (`baseUrl`, `accessToken` ref, `consentId`), `camt053_sftp` (`host`, `user`, `privateKey` ref, `directory`). Flag `PROVIDERS_BANK_FEED_ENABLED`. |
| Still needed | The bank's file delivery or AIS onboarding, the registered key and source address, a sample statement; an SFTP client wired through `provideCollaborators({bankFiles})` (the SFTP client itself is not built); the funds-flow counsel gate for settlement (E32 extensions stay behind it). |

## What is not done

- **No engine calls these ports yet.** The layer, config, ops page and adapters exist; wiring each engine (Clinic, Pharmacy, Lab, Radiology) to its port, and each one's flag, is the next step and needs the owning session.
- No adapter was run against a real provider; the label `FIXTURE_TESTED` is on the code metadata, the catalogue notes, the ops page and this file.
- Vendor mappings that cannot be built without an outside document (NID partner, licence registry, Egyptian insurers, Egyptian trust service providers, bank APIs) are built to a neutral or open-standard contract only; the reason is written in each section above.
- Not built: the MLLP/ASTM socket **server**, the SFTP client, a UI beyond the JSON ops API (the existing ops screen can consume `/admin/provider-adapters`).
- Payments and the five legacy messaging channels do not use the new runtime (bridged entries only).
