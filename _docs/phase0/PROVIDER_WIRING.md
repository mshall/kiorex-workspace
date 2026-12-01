# Provider-port wiring in the platform (2 Dec 2026)

Repo `kiorex-platform`, pushed to `main` (ad2a8091). Callers use only `ProvidersService.port(family, ctx)` from `providers-public`; nothing under `src/providers/**` was changed. **Everything is FIXTURE_TESTED against the deterministic fixture adapters, every flag is OFF by default, and no real provider has been called.** Each wiring needs two switches: the caller flag `KX_WIRE_*` (this table) and the family flag `PROVIDERS_<FAMILY>_ENABLED` of the adapter layer. With the caller flag off, the old code path runs unchanged (tested). With the caller flag on and the family flag off, the provider layer answers `FLAG_OFF` and the caller fails closed or continues advisory, as listed.

| Engine | Caller flag | Where | Behaviour when on | Tests (`test/wire-*.int.spec.ts`) |
|---|---|---|---|---|
| Maps (E26/booking address) | `KX_WIRE_MAPS` | `address/address.service.ts` create | geocode through the `maps` port; not found or off = address saved without a pin | 3: off unchanged, on+family off no pin and no call, on+family on pinned SIMULATED, audit without street |
| E09 KYC licence | `KX_WIRE_KYC_LICENCE` | new `POST /admin/onboarding/partners/:id/licence-advice` | recommendation only (`decisionRequired: true`), request status and the human `verify_licence` step untouched | 4: off refuses and verify_licence unchanged, family off, on returns advice and changes nothing, role gate |
| E47 upload scanning | `KX_WIRE_MALWARE` | `records/records.service.ts` upload | only `CLEAN` is stored; infected = 422, unknown/error/scanner off/unreachable = 503, nothing stored | 3: off stores even EICAR (old path), family off fails closed, on CLEAN/INFECTED/UNKNOWN |
| E32 bank feed | `KX_WIRE_BANK_FEED` | new `POST /admin/payments/settlement/bank-feed` | CREDIT lines become one JSON settlement file of PAYOUT lines through the existing `importFile` (hash dedupe, reconciliation unchanged); partial feed refused | 3: off refuses and file import unchanged, family off, on imports then duplicate |
| E10 national ID | `KX_WIRE_NID` | `patient/patient.service.ts` profile update | advisory check, outcome code in the audit log (never the number); registration never blocked | 3 |
| E38/E39 push | `KX_WIRE_PUSH` | `messaging/messaging.hub.ts` send, PUSH only | transport via the `push` port, message id = idempotency key; a refusal or failure is a FAILED send, never simulated success; consent, quiet hours, suppression and MessageLog unchanged | 3 |
| E16 e-signature in the rx relay | none | **NOT WIRED** | The relay forwards the Clinic's already signed events; there is no step in it where Kiorex signs. Signing a hash or an envelope there would invent a product behaviour and risk implying legal validity. Needs a product decision (what is signed, by whom, for which document class) and counsel. | none |

Not wired for lack of a caller: SMS/WhatsApp/email keep their existing senders (the layer bridges them only for display); OTP identity; insurance, PACS and lab analyser belong to the verticals.

## Still needed from outside (no real provider was called)
FCM/APNs/Expo credentials; a maps key or self-hosted Nominatim; a licensed NID verification partner; EMS/EDA/MOH verification access or a KYC vendor; a scanner (clamd) deployment; a bank AIS/camt.053 agreement and consent; counsel and a trust service provider for any e-signature use.

## Tests run
Unit 2255 passed, 1 failed (`public-site/url-policy`, failing before this work). Full integration project before the rebase onto @kiorex/engines 0.5.0: 1744 passed, 2 failed (`public-site` sitemap shard and `growth-cohorts` language cut, both documented as failing before this work), 1 skipped. After the rebase: the 12 suites touching the wirings, provider adapters, OpenAPI, role matrix, records, pay and partner intake all pass (68 tests). Not re-run after the rebase: the full integration project.
