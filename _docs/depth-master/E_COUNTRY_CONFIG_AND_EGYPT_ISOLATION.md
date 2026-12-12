# Slice E, section 13: versioned country configuration and Egypt isolation (12 Dec 2026)

## What was found

`@kiorex/patient-identity` `src/countries.ts`: Egypt (`EG`) is `status: "complete"` (National ID structure, real calendar date, governorate code, passport shape; `checkDigitVerified` is always false because no official check-digit algorithm is published; format validation is not government verification). Saudi Arabia and the UAE are `status: "scaffold"`: a length check on the document number and a generic mobile shape, nothing else. `registerCountryAdapter` can replace any adapter at runtime, including setting `status: "complete"`, with no review.

## What was built (kiorly-patient-identity PR #2, 0.4.0, additive)

`src/country-config.ts`, exported from the package index:
- `COUNTRY_CONFIG_VERSION` (date.sequence). Any edit to a country entry bumps it; a decision stored under a configuration should store the version.
- `COUNTRY_CONFIG`, frozen, one entry per country with `identityVerification` (`none` or `format-only`; the type has no government-verified value, because this package never calls a government service), `activation` (`pilot-market` for EG, `inactive-scaffold` for SA and AE), per-dimension state for the 18 dimensions of the prompt (ids, phones, locales, time zones, currencies, address formats, taxes, invoice rules, insurers, PSPs, messaging, verification, licenses, privacy, retention, residency, hosting, pricing) as `implemented`, `scaffold` or `not-configured`, and `requiresHumanValidation` (legal, operational, technical) for SA and AE.
- `identityClaim(cc)`: what a UI or API may say: `format-checked` (EG), `length-checked-only` (SA, AE), `unsupported` (anything else). Never "verified".
- `activationBlockers(cc)`: dimensions that still block activation; for SA and AE all 18, for an unknown country all 18.
- `configMatchesAdapters()`: a test (and a possible startup self-check) fails when an adapter status is changed without the configuration, so a scaffold cannot be upgraded by editing the adapter alone.
- Egypt isolation inside the package: separate frozen entry and a separate frozen dimension object per country (the test caught SA and AE sharing one object during development; fixed).

Verification: `npm run lint` clean, 319 tests pass (5 new), build and benchmark run, `pack:local` not run locally (CI runs it). LOCAL_VERIFIED.

## What this does not do

- The package states only what it owns. Taxes, invoice rules, insurers, PSPs, messaging, licenses, privacy, retention, residency, hosting and pricing are `not-configured` for every country here, including Egypt, because their implementations live in the products and the platform. A full cross-repository country pack (locales, time zones, currencies, tax and invoice rules, residency and hosting) is a larger design and needs the market-specific legal and operational input. It is not started. The workspace already has a synthetic deny-by-default country-pack test (`platform/test/country-pack-conformance.node.test.ts`, FIXTURE_TESTED, not re-run in this slice) which states that cross-border PHI is denied unless both packs allow it.
- Consumers still vendor 0.3.2. Adopting 0.4.0 is a normal upgrade proposal (E_COMPATIBILITY_AND_PROVENANCE section 6).
- No market other than Egypt was activated and no flag was touched. Activation of SA or AE needs recorded legal, operational and technical validation by people; nothing in code can satisfy it.
- `registerCountryAdapter` is unchanged (changing it could break consumers); the guard is the consistency test and `configMatchesAdapters`.
