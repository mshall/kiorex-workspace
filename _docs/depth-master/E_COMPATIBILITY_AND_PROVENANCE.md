# Slice E, section 13: contract compatibility, provenance, release manifest (12 Dec 2026)

Evidence: static read of git-tracked files and vendored tarballs at the default-branch tip of each repository on 12 Dec 2026 (clinic: branch `kiorex`), BUILT and LOCAL_VERIFIED. Deployed builds were not inspected (UNVERIFIED). Regenerate: `node platform/compat/release-manifest.mjs <dir with checkouts> <out.json>`; the committed result is `_docs/depth-master/E_RELEASE_MANIFEST.json`.

## 1. Consumer compatibility matrix (re-read from package.json and lockfiles today)

Source versions: contracts 1.86.0, engines 0.25.0, pay-contract 1.3.0, erx-core 0.5.0, patient-identity 0.3.2 (0.4.0 pending in kiorly-patient-identity#2).

| Consumer | contracts | engines | pay-contract | erx-core | patient-identity |
|---|---|---|---|---|---|
| Marketplace | 1.83.0 | 0.23.0 | 1.2.0 | 0.4.0 | 0.3.2 |
| Clinic (includes the Nurse app code) | 1.85.0 | 0.25.0 | 1.3.0 | 0.5.0 | 0.3.2 |
| Pharmacy | 1.84.0 | 0.25.0 | 1.2.0 | 0.4.0 | 0.3.2 |
| Lab | 1.84.0 | 0.25.0 | 1.3.0 | none | 0.3.2 |
| Radiology | 1.84.0 | 0.25.0 | 1.3.0 | none | 0.3.2 |
| Dental | 1.84.0 | 0.25.0 | 1.3.0 | 0.4.0 | 0.3.2 |
| Account (dev IdP) | none | 0.10.1, OUT_BEHIND | none | none | none |
| Business mobile (kiorly) | none | none | none | none | none |

The table in the prompt is still accurate for contracts, engines and pay-contract of the five listed consumers. New facts: Dental is a consumer (contracts 1.84.0, engines 0.25.0, pay-contract 1.3.0, erx-core 0.4.0); Pharmacy and Marketplace are on pay-contract 1.2.0; the account dev IdP is on engines 0.10.1 (15 minors behind, outside the 4-minor window); the business mobile app (`@kiorly/app`) has no pinned `@kiorex/*` package: it reaches the server over HTTP and vendors `@kiorly/field-visit` and `@kiorly/mobile-foundation` only, so its contract coupling is by API version, UNVERIFIED here. Nursing is not a separate repository: its code is in the Clinic, so it inherits the Clinic row. Other shared packages: `@kiorly/vertical-framework` (Clinic 1.10.0, Pharmacy 1.4.0, Dental 1.14.6, source 1.14.6) and `@kiorly/commerce-kernel` (0.1.0 to 0.1.3 across Pharmacy, Lab, Radiology) lag their source; see the JSON.

Different versions alone do not prove failure. What was checked:
- Lockfile integrity: every pinned tarball matches its lockfile `integrity` (0 problems). LOCAL_VERIFIED.
- Packed identity: every tarball's own `package.json` name and version equals the pinned filename (0 mismatches). LOCAL_VERIFIED.
- Every pinned `@kiorex/contracts` tarball (1.83.0, 1.84.0, 1.85.0) was extracted and diffed against the current source (1.86.0) with the breaking-change rules (removed path, method, operationId, schema, property or enum value; changed type; newly required property; removed event). Result: no breaking change for any pinned version. A consumer built on 1.83.0 to 1.85.0 still speaks to a 1.86.0 server as far as OpenAPI and event schemas show. LOCAL_VERIFIED. Limit: schema rules only; runtime behaviour and consumer integration tests are not covered.
- Imports: every pinned package has runtime imports in its consumer (no dead pins).

## 2. Semantic change policy (machine-readable in `release-manifest.mjs` POLICY)

Breaking = major (removed or renamed export, path, event, enum value; changed type or meaning; narrower accepted input; property newly required). Additive = minor. Fix = patch. A breaking diff needs a major bump, a dual-support period (the contracts changelog states 90 days) and a recorded decision; it is never allow-listed. Supported window for a consumer: same major as the source, and at most 6 minors behind for contracts, 4 for engines, 2 for pay-contract, erx-core and patient-identity. Lag inside the window is reported; outside it fails (major) or is reported (minors; the one current case is the account dev IdP on engines 0.10.1).

## 3. Contract tests for current and previous supported versions

`platform/test/consumer-compat.test.ts` (4 tests, LOCAL_VERIFIED, all pass with checkouts present, the manifest test skips visibly without them):
- unit: chunk-name normalisation; the diff detects a removed path, a removed event, a newly required property and an enum removal and does not flag an added path;
- manifest: lockfile match, packed identity, no contract breaks for any pinned version (current and previous supported versions together), no major split, same-version tarballs equivalent.
The existing gate `platform/test/contracts-compat.test.ts` compares source HEAD with the highest release tag below it. Only tags up to v1.28.0 exist in the contracts repository, so that gate compares 1.86.0 with 1.28.0; the pinned-tarball comparison above is the useful one for 1.83 to 1.86 and should replace tags as the baseline (tagging each release would also fix it: a contracts-repo action).

## 4. Checksums and provenance of vendored tarballs

Per tarball: sha256, npm sha512 integrity, size, file count, packed name and version, and a normalised digest that ignores bundler content-hash chunk names. All in `E_RELEASE_MANIFEST.json`.

Finding (real): `@kiorex/pay-contract@1.3.0` exists as **three different byte sequences** across consumers: Clinic and Lab `b037f4b6...`, Radiology and Dental `23900d28...`, and (as 1.2.0) Marketplace and Pharmacy `0f46f5fb...`. For 1.3.0 the Radiology and Dental file differs from the Clinic file only in the names of generated declaration chunks (`ports-BJGSYAyM.d.ts` against `ports-BM5UuL05.d.ts`) and the lines importing them; all JavaScript is identical. The normalised digest is identical across all four consumers (`d905fc06...`), so they are semantically one build. This is not a defect in behaviour; it shows the build is not byte-stable across machines, so a checksum alone cannot prove provenance.

## 5. Reproducible verification

Procedure: check out the source repository at the recorded commit, install from the lockfile, `npm run build`, `npm pack`, compare sha256 with the consumer's tarball. Done for pay-contract at its default-branch tip (commit `2fe9244`): the rebuilt tarball is `b037f4b6ca6b91ac...`, **byte-identical** to the Clinic and Lab vendored 1.3.0 (LOCAL_VERIFIED, one machine, one run). The Radiology and Dental file was built elsewhere and is equivalent by normalised digest, not byte-identical. Not done: rebuilds of contracts, engines, erx-core and patient-identity (UNVERIFIED), signed provenance attestations (BLOCKED: no signing identity or registry exists). Until each package publishes through CI with a provenance attestation, a tarball is trusted by lockfile integrity plus this manifest, which is weaker than provenance.

## 6. Private registry and upgrade automation (plan, not built)

- Registry: adopt a private registry (GitHub Packages or a self-hosted equivalent; the contracts changelog already says publish is deferred) so a consumer pins `^major.minor` with a lockfile instead of copying tarballs. Gate: the founder decision on hosting and cost; the Egypt-hosted option must not put package traffic through an unapproved region. Until then vendored tarballs stay, and the manifest is the control.
- Automated upgrade proposals: a scheduled workflow runs `release-manifest.mjs`, and for each consumer behind its source and inside the window opens a PR that swaps the tarball and lockfile, runs the consumer's CI, and refuses to open if the contract diff reports a break. A break stays a human decision. Not built (needs a token that can open PRs in six repositories).
- Stale files: consumer `vendor/` directories keep older tarballs that no manifest references (for example 11 old engines tarballs in the Clinic). They add size and confusion; removing them is a per-repository cleanup PR, not done.

## 7. Open items

| Item | Status |
|---|---|
| Account dev IdP engines 0.10.1 (15 minors behind) | reported, outside window, no consumer test run |
| Marketplace and Pharmacy on pay-contract 1.2.0 | in window, reported |
| contracts release tags stop at v1.28.0 | contracts-repo action |
| Deployed build versions | UNVERIFIED |
| Mobile coupling to API version | UNVERIFIED |
