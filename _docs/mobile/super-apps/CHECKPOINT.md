# Kiorly mobile super apps: execution checkpoint

Programme V1.0 (11 Dec 2026, text kept outside the repos). Labels: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED.

## The two apps

| | Kiorly (patients) | Kiorly for Business |
|---|---|---|
| Repo | `kiorly-marketplace`, `apps/mobile` | `kiorly-business-mobile` |
| Production id (iOS and Android) | `com.kiorly.app` (was `com.kiorex.app`) | `com.kiorly.business` (was `com.kiorly.app`) |
| Variants | `.dev`, `.test`, `.pilot` | `.dev`, `.test`, `.pilot` |
| URL scheme (unchanged) | `kiorex://` | `kiorly://` |
| Passport client (unchanged) | `kiorex-mobile` | `kiorly` |
| Store records, signing | none | none |

Checked 11 Dec before changing: Apple's public lookup returned no app and Google Play returned 404 for all three identifiers; no signing identity or release keystore on the build machine; both repos' docs call the old ids placeholders. No installed store build has to stay update-compatible.

Shared rules: `kiorly-business-mobile/packages/mobile-foundation` (identifiers, variants, environment isolation, minimum version), vendored into both apps. No new repository and no 51st engine.

## Wave 0: what existed

| Capability | Patient | Business | Class |
|---|---|---|---|
| Passport sign-in (PKCE, system browser) | yes | yes | IMPLEMENTED_UNVERIFIED |
| Arabic and English, RTL, light and dark, Twinlit Paper | yes | yes | IMPLEMENTED_UNVERIFIED |
| Push and deep links | yes | yes | PARTIAL (no real APNs/FCM, no Apple team id) |
| Offline queue (notes, vitals, signing) | n/a | yes, encrypted | IMPLEMENTED_UNVERIFIED; read cache unencrypted |
| Biometric lock | no | yes | PARTIAL |
| Booking, records, family, pharmacy, lab, imaging, dental, home care, telemedicine, pay, surgical travel | screens exist | n/a | IMPLEMENTED_UNVERIFIED / PARTIAL per vertical |
| Clinic, nurse field, pharmacy, lab, radiology, dental workspaces | n/a | screens exist | IMPLEMENTED_UNVERIFIED |
| Professional Home, one practitioner calendar, workspace switching across organisations | no | no | MISSING (platform identity and professional PRs first) |
| Agency, hospital, surgeon, driver workspaces | no | no | MISSING |
| Financial Intelligence, Action Center, Digital Twin, AI advisor, patient AI navigator | no | no | WEB_ONLY or MISSING |
| Minimum-version gate | built in Wave 1 | no server field in the product bootstraps | PARTIAL |

The Staff App is the same codebase as Kiorly for Business, so consolidation is a rename in place: its features are kept and nothing is retired.

## Wave 1: done in this pass

Identifiers, names, variants and environment isolation; environment ribbon icons; Kiorly waveform icons and splash (business accent amber, patient violet); programme tab structure; app-switcher privacy cover (iOS); patient update-required screen; app-link files and the URL registry carry the new ids.

## Build evidence (11 Dec, TEST variant, Release)

FIXTURE_TESTED on iOS simulator and Android emulator: `com.kiorly.app.test` ("Kiorly Test" / "كيورلي Test") and `com.kiorly.business.test` ("Kiorly for Business Test" / "كيورلي للأعمال Test") built, installed and opened their sign-in screen. Unit tests: business 713 passed, patient 431 passed. Not tested: signing in, physical devices, signed store builds.

## Open after Wave 1

- Brand: icons, splash, colours and in-app lockups use the brand kit's waveform set; "by Kiorex" on the business splash/About (ADR-037) and the "Kiorex Passport" name remain.
- Patient app: the first Arabic launch on Android lays out left-to-right until relaunch (the business app reloads itself; the patient app does not).
- URL schemes, domains and Passport client ids still carry old names: needs a coordinated Passport and backend change.
- Android recents snapshot is not covered; RN modals draw above the iOS cover.
- Business app has no minimum-version gate and no biometric requirement change.
- Test web hosts must set `PATIENT_APP_ID_SUFFIX=.test` (API) and `KX_STAFF_APP_ID_SUFFIX=.test` (Kiorly Home).
- Founder actions: Apple and Google organisation accounts, register both ids, Firebase apps for each variant, team id and signing fingerprints.

## Waves 2-9: ownership

One writer per path. B = business repo, P = patient `apps/mobile`.

| Session | Waves | Owns |
|---|---|---|
| M-identity | 2 | B and P: `src/auth`, sign-in and auth routes, onboarding routes and modules, new `src/workspace`; P: `claim.tsx`, `(more)/settings` |
| M-patient-care | 3 | P: tabs `index`, `explore`, `appointments`, `records`; `(more)/{doctor,appointment,waitlist,care,care-plans,care-follow-up,telemedicine,family-share,records}`; `src/modules/{care,care-hub,continuity}` |
| M-patient-orders | 3 | P: `(more)/{pharmacy,lab,imaging,dental,pay,wallet,loyalty,results}`, `checkout`; `src/modules/{diagnostics,imaging,dental,erx,pay}` |
| M-surgical | 4, 5 (partners) | P: `(more)/medical-travel*`, new surgical routes, `src/modules/medical-travel`; B: new `(more)/{surgery,agency}` and modules |
| M-biz-clinical | 5 | B: `(more)/{clinic,dental}`, `src/modules/{clinic,field,dental}` |
| M-biz-diagnostics | 5 | B: `(more)/{pharmacy,lab,radiology}`, matching modules |
| M-biz-intelligence | 6 | B: tabs `calendar`, `index`; new `src/modules/{calendar,finance,actions,ai,workforce}` |
| M-experience | 7 | `src/components`, `src/theme`, `src/offline`: starts after the feature sessions merge |
| M-qualify-release | 8, 9 | `e2e-*`, `.github`, `eas.json`, store assets and docs: starts last |

Shared files, changed only by the mobile lead on request: `app.json`, `app.config.ts`, `package.json` and lockfile, `vendor/`, `packages/mobile-foundation`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `src/i18n/locales/*.json`. New strings go in `src/i18n/modules/<area>.ts` (one line in the index). B `src/modules/registry.ts`: append your own tiles only.

Suggested order on the shared build machine: M-identity, M-patient-care and M-biz-clinical first; then orders, diagnostics and surgical; intelligence after the platform professional and revenue PRs merge.

## Waves 2-9: done in this pass (11 Dec)

The split above was replaced by two feature packages (patient app, business app) and one qualification package.

**Patient app** (`kiorly-marketplace` #48, #49): notifications, insurance cards, urgent care, surgery and medical travel, care follow-ups on home, Arabic first-launch reload, private Android recents. BUILT and FIXTURE_TESTED; the signed-in screens have only been seen with synthetic data in the web preview.
No backend yet, so not built: caregiver access by phone or name; the patient's own payments, receipts and refunds list; an in-app AI assistant; insurance eligibility, authorisation and claims; one search across providers.

**Business app** (`kiorly-business-mobile` #3 to #7): professional, surgeon, organisation, hospital, travel company and driver workspaces, switching and one practitioner calendar (see `Docs/WORKSPACES.md` there for each workspace and its missing backends), offline read copy protection, private Android recents, minimum-version block.

**Both:** visible text says Kiorly; "by Kiorex" removed; store listing drafts (`Docs/STORE_LISTING.md`, `apps/mobile/STORE_LISTING.md`).

### Qualification evidence (11 Dec, TEST variant, Release)

FIXTURE_TESTED. Both apps built for iOS simulator and Android emulator, installed, and opened their sign-in screen right-to-left on first run. Android 15: the patient app's recent-apps card is blank after leaving it. Unit tests: patient 440 passed; business 738 passed, 2 skipped.

UNVERIFIED: signing in on a device, any signed-in screen on a device, dark mode on a device, accessibility with a screen reader, physical devices, push delivery, universal links, signed store builds.

### Go / no-go

| Use | Verdict | Why |
|---|---|---|
| Internal demo with synthetic data | GO | Both apps build, open and pass unit tests |
| TEST users on the test environment | NO-GO until sign-in is shown to work on a device | Not exercised in this pass |
| Pilot with real patients or staff | NO-GO | Above, plus no push credentials and no pilot address for the new workspaces |
| App Store or Google Play submission | NO-GO | No organisation accounts, signing, device testing, screenshots or approved listing |

Founder actions: Apple and Google organisation accounts, register both app ids, Firebase apps per variant, team id and signing fingerprints, native Arabic review of the listing, approve any submission.
Engineering follow-ups: signed-in device pass with TEST accounts, server `minAppVersion` for the product bootstraps, rename URL schemes, domains and Passport client ids with the platform.
