# Mobile apps: status, app sync, risks, store policy and test guides

Design: `MOBILE_APP_DESIGN.md`. Tiers: `FEATURE_TIER_MATRIX.md`. Decision: `ADR-033_One_Kiorly_App_Tiered_Mobile.md`.

> Consolidated 1 Dec 2026 from 6 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. Kiorly mobile app: design pack (20 Nov 2026)
2. Kiorly staff app and Kiorex patient app: sync with final Radiology and Dental (1 Dec 2026)
   - Radiology, Dental and Nurse verticals in both apps (3 Dec 2026)
3. Kiorly app: risks, open questions, legal sign-offs
4. Kiorly Mobile: App Store / Google Play Policy Note
5. Mobile testing guide: Kiorex (patient) and Kiorly (staff) against kx-test
6. Kiorly staff app: coverage matrix (module x role x capability)

---

## Kiorly mobile app: design pack (20 Nov 2026)

_Former file: `_docs/mobile/README.md`_

> **Name (final, 23 Nov 2026, ADR-037):** the staff app is plain **Kiorly** (store title `Kiorly: Clinic, Pharmacy & Lab`, bundle id `com.kiorly.app`, scheme `kiorly`, header `X-Kiorly-Client: kiorly/<version>`, Arabic كيورلي; repo `kiorly`). Earlier names Kiorly Work and Kiorly Team, and the `kiorly-app` proposal, are retired; some dated reports below use the name of their day.

Design only. No feature code, no pushes, no deploys. One Expo app named **Kiorly** with **Clinic** (incl. Nurse edition), **Pharmacy** and **Lab** modules, tiered per organization, safety never paywalled.

| Doc | What it answers |
|---|---|
| [MOBILE_APP_DESIGN.md](./MOBILE_APP_DESIGN.md) | Architecture, org switching, entitlement model and API contract, safety-never-paywalled enforcement and test, flag vs entitlement, offline conflict table, security, locked-feature UX, split-build triggers, plan mapping, shared packages, CI/EAS, migration from `kiorly`. Section 0 lists conflicts found. |
| [ADR-033_One_Kiorly_App_Tiered_Mobile.md](./ADR-033_One_Kiorly_App_Tiered_Mobile.md) | The decision record: amends ADR-018's consequence, extends ADR-025 (safety never paywalled). Proposed until the founder signs. |
| [FEATURE_TIER_MATRIX.md](./FEATURE_TIER_MATRIX.md) | Every capability x product x tier, with audited backend status, effort and file/route evidence; gaps listed, not invented. |
| [MOBILE_STATUS_AND_TESTING.md](./RISKS_AND_OPEN_QUESTIONS.md) | Risks with mitigations, 20 numbered founder questions, NH-* legal sign-offs that apply to mobile. |
| [DEVICE_TEST_REPORT_2026-11-20.md](./DEVICE_TEST_REPORT_2026-11-20.md) | Both Expo apps on Android and iOS simulators (light/dark, ar/en), dev builds, push fixtures, navigation bars, sign-out, splash and the Kiorly rename (22 Nov): bugs found and fixed, open findings, how to reproduce. Patient and staff apps also run on an iPhone simulator. |
| [STAFF_ROLES_E2E_REPORT_2026-11-21.md](./STAFF_ROLES_E2E_REPORT_2026-11-21.md) | Every Clinic/Pharmacy/Lab role end to end (app routes vs web, Expo web), Lite slice, bugs fixed, open findings. |
| [MOBILE_STATUS_AND_TESTING.md](./STORE_POLICY_NOTE.md) | Apple/Google policy note (written separately). |

Read order: design section 0 -> ADR-033 -> matrix -> questions.

### Patient app parity update (22 Nov 2026)

The patient Expo app (`kiorex-platform/apps/mobile`) now has the Services screen (with the WhatsApp booking card), the public family visit-status screen (`kiorex://visit-status/:token`) and push-tap routing (payload under the `body` key, `e2e-push/send.sh`). Details: `kiorex-platform/apps/mobile/MOBILE_STATUS_AND_TESTING.md`, section "Services, family link and push taps". Device verification is still open.

---

## Kiorly staff app and Kiorex patient app: sync with final Radiology and Dental (1 Dec 2026)

_Former file: `_docs/mobile/APP_SYNC_MATRIX_2026-12-01.md`_

Scope: bring both Expo apps level with the final Radiology and Dental products, run their jest suites, and run both apps on the iOS Simulator with screenshots. **Nothing was deployed, no store build was made, no live data was touched** (local throwaway databases `kx_sim_radiology` and `kx_sim_dental` on a local Postgres, synthetic demo seed only).

### Evidence labels used in this page

| Label | Meaning |
|---|---|
| **JEST** | Jest and React Native Testing Library only. No device. |
| **SIM-LIVE** | iOS Simulator (iPhone 17e, iOS 27.2, Expo dev build, Metro) talking to the real local Radiology and Dental APIs with the demo seed. |
| **SIM-FIXTURE** | iOS Simulator with the app's built-in fixture mode (`EXPO_PUBLIC_MOCK=1`): the app is real, the backend answers are canned. |
| **NOT RUN** | Not exercised in this pass. |

### Results

| App | Jest | Simulator |
|---|---|---|
| Kiorly staff app (`com.kiorly.app`, `kiorly` main `7b7b63e`) | **599 pass, 70 suites, 0 fail** (JEST), `tsc` clean | Radiology: sign-in, home tiles, day schedule per machine, worklist, report editor with save to the API, critical results with a worded refusal (SIM-LIVE). Dental: sign-in as a second product, home tiles, chair schedule, patient chart with the odontogram (SIM-LIVE). Arabic RTL only; English, dark mode and Android NOT RUN |
| Kiorex patient app (`kiorex-platform/apps/mobile`, main `d8bc4bd`) | **382 pass, 44 suites, 0 fail** (JEST), `tsc` clean | Imaging, My results list, report view, share sheet (SIM-FIXTURE, Arabic). The Dental patient screens (`dental/index`, flag `dental.patient_app`, launch-locked) were NOT RUN on the simulator: JEST only |

Screenshots: `screenshots-2026-12-01/` (all Arabic RTL, iPhone 17e).

| File | Shows |
|---|---|
| `staff-radiology-home-ar.png` | Radiology product home (bootstrap-driven tiles) |
| `staff-radiology-schedule-ar.png` | Day schedule per machine, states in Arabic |
| `staff-radiology-reports-ar.png` | Radiologist worklist (draft, signed) |
| `staff-radiology-report-editor-ar.png` | Report editor |
| `staff-radiology-critical-ar.png` | Critical results, acknowledge refused for a non-responsible user with a worded Arabic message |
| `staff-home-radiology-and-dental-ar.png` | One app, two products signed in |
| `staff-dental-schedule-ar.png` | Dental schedule by chair, Arabic AM/PM |
| `staff-dental-odontogram-full-ar.png` | All 32 teeth after the layout fix |
| `patient-imaging-home-with-results-ar.png` | Imaging with the new My results button |
| `patient-imaging-results-list-ar.png` | Results list (final and corrected) |
| `patient-imaging-report-ar.png` | Report with verification code, viewer button |
| `patient-imaging-share-ar.png` | Share sheet (audience, expiry) |

### Defects found by running the apps, and what was done

| # | Finding | Found by | Action |
|---|---|---|---|
| 1 | **Staff app: every Radiology and Dental sign-in failed** and the screen said "wrong e-mail or password". After login the app registered a device at `/mobile/devices`, a route those APIs do not have (404), and the sign-in screen maps 404 to "invalid credentials". Jest mocked the route away | SIM-LIVE | **Fixed** (`kiorly` `7b7b63e`): Radiology and Dental sessions skip device registration; 3 new tests. A 404 at sign-in now says the organisation or service was not found (JEST only) |
| 2 | Staff app: the Dental odontogram showed only 14 of 32 teeth, in two horizontal scroll rows with no scroll indicator | SIM-LIVE | **Fixed**: a wrapped grid, all four quadrants visible |
| 3 | Radiology demo seed assigned reports to `demo-radiologist` while the dev sign-in is `dev-radiologist`, so the phone worklist was empty | SIM-LIVE | **Fixed** in the seed (`kiorly-radiology` `769a5b2`) |
| 4 | Patient app: on iOS 27 the large header title covered the first ~270 pt of the Imaging screen (hint, referral-only banner, the new My results button). The 30 Nov screenshot shows the same | SIM-FIXTURE | **Fixed** for all 18 large-title screens of the (more) stack (plain titles); SIM-FIXTURE check on Imaging and Services (`patient-services-plain-title-ar.png`), the others JEST-only |
| 5 | Staff app Radiology home shows Clinic quick actions ("search patients, medicines and orders") that have no Radiology backend | SIM-LIVE | **Fixed** (1 Dec, later): Clinic search and scan buttons are hidden on a Radiology- or Dental-only home. JEST only |
| 6 | Dev sign-in label mixes English role names into an Arabic sentence (bidi order garbled). Dev build only | SIM-LIVE | **Fixed**: Latin role names isolated in the Arabic labels (JEST only) |
| 7 | In an Arabic UI an English report body is right-aligned (the text component overrides the alignment) | SIM-FIXTURE | **Fixed**: documents use automatic text alignment (JEST only) |

Simulator driving notes: two taps sent back to back drop the second one, and typing before a field has focus triggers the dev menu shortcuts. Screenshots taken straight after an action can show the previous frame.

### What the patient app now covers (Radiology)

```mermaid
flowchart LR
  subgraph APP["Kiorex patient app"]
    I["Imaging: referrals, centres, booking"]
    R["My results: list"]
    V["Report view: text, verification code"]
    S["Share sheet"]
    W["Viewer link (review only)"]
  end
  subgraph KX["Kiorex API"]
    PRX["Read-through proxy, nothing stored"]
    BK["Bookings and referrals"]
  end
  subgraph RM["Radiology API of the centre"]
    ME["/v1/me/reports*"]
  end
  I --> BK
  R --> PRX --> ME
  V --> PRX
  S --> PRX
  W --> PRX
  PRX -. "MOCK port today" .- ME
```

### Still open for the apps

Real-device runs (Android, physical iPhone), store submission, the production sign-in (Kiorex Passport client, E-5), real adapters behind the patient proxy, English and dark-mode simulator passes, the large-title check on the remaining screens.

---

## Radiology, Dental and Nurse verticals in both apps (3 Dec 2026)

Pass made after the founder request of 3 Dec 2026. All repos were fetched and rebased first. Much of the Radiology and Dental work had already landed (1 Dec). This pass closed the remaining gaps. Every feature flag stays OFF by default; nothing was deployed or submitted.

```mermaid
flowchart LR
  subgraph Staff["Kiorly staff app"]
    R1[Radiology worklist] -->|POST /v1/exams/:id/viewer-launch| RV[Image viewer, 5-min token]
    D1[Dental patient] --> DB[Billing tab: GET /v1/invoices?patientRef]
    N1[Home visit round] --> NM[Medications: /nurse/mar orders, doses]
  end
  subgraph Patient["Kiorex patient app"]
    P1[Imaging results] -->|POST me/imaging/reports/.../images| PV[Signed https viewer link]
    P2[My dental care] --> P2a[Plan, next visit, ask for a visit]
    P3[Home visit] --> P3a[Tracking: nurse, ETA, steps]
    P4[Diagnostic Wallet] --> P4a[Corrected vs superseded results]
  end
  RV -. audit .-> A[(VIEWER_LAUNCHED, IMAGE_VIEWED)]
```

### Sync matrix (vertical x app)

Legend: **Built** = in the app with unit or screen tests; **E2E** = also covered by the hermetic Playwright flow with EN and AR screenshots; **Gap** = not in the app; **Backend** = needs backend work first.

| Vertical | Capability | Kiorly staff | Kiorex patient |
|---|---|---|---|
| Radiology | Day schedule, technician and reporting worklists, study states | Built (1 Dec) + E2E (worklist) | n/a |
| Radiology | Report editor, peer review, sign, release | Built (1 Dec) | n/a |
| Radiology | Critical findings, acknowledgement | Built (1 Dec) | n/a |
| Radiology | Referral inbox, technician pre-exam actions | Built (other sessions, 3 Dec) | n/a |
| Radiology | Image viewer launch with the short-lived token, https only, audited on the server | **Built 3 Dec + E2E** | n/a |
| Radiology | Push | **Built 3 Dec** (real Expo token sent to `/v1/push/devices`; delivery depends on the Radiology API push/hub configuration) | Backend (no patient push event for imaging yet) |
| Radiology | Book a scan (referral required) through the partner API | n/a | Built (30 Nov); `IMAGING_UNAVAILABLE` worded 3 Dec |
| Radiology | Released reports, verification code, images through a signed link, share | n/a | Built (other session) + **E2E 3 Dec** |
| Dental | Schedule by chair, patients, odontogram, gum chart, plans, notes, work orders, sterilisation, recalls | Built (1 Dec) | n/a |
| Dental | Billing summary per patient (read only) | **Built 3 Dec + E2E** | n/a |
| Dental | Push | Backend (the Dental API has no push route) | Backend |
| Dental | Linked clinic: plan, next visit, recalls, ask for a visit | n/a | Built (other session) + **E2E 3 Dec** |
| Nurse | Home-visit rounds, depart/arrive/finish, SOS, visit note, lab samples and custody | Built (earlier) | n/a |
| Nurse | Vitals and trend | Built (earlier) | n/a |
| Nurse | Doctor's orders and medication administration (controlled needs a witness, server safety refusals worded) | **Built 3 Dec + E2E** (flag `nurse.mar`) | n/a |
| Nurse | Shifts check-in/out, handover | Gap | n/a |
| Nurse | Home-visit booking and tracking | n/a | Built (earlier) + **E2E 3 Dec** (tracking) |
| Lab | Corrected results: the newer version is current, the superseded one is history and cannot be shared | n/a | **Built 3 Dec + E2E** |
| All | EN/AR, RTL, Western digits | Built | Built |
| All | Offline | Reads cached; clinical writes never queued | Reads online |

### Commits (3 Dec 2026)

| Repo | Commit | What |
|---|---|---|
| kiorly | `dd607a6` | Radiology viewer launch and push registration, Dental billing tab, Nurse medications screen, EN/AR, 10 screen tests |
| kiorly | `3a05da1` | Hermetic Playwright flows (Radiology, Dental, Nurse) EN and AR, screenshots in `kiorly/Docs/screenshots/verticals/` |
| kiorex-platform | `fd87624f` | Corrected lab results in the wallet, `IMAGING_UNAVAILABLE` in booking, tests |
| kiorex-platform | `196d67c6` | Hermetic Playwright flows (imaging, dental, home visit, lab correction) EN and AR, screenshots in `apps/mobile/docs-screenshots/verticals/` |

### Tests

- Staff app: `tsc` clean, Jest 73 suites / 618 tests; Playwright `e2e-web/verticals.config.ts`: 6 of 6 (3 flows x EN, AR).
- Patient app: `tsc` clean, Jest 45 suites / 386 tests (last full run, before the screenshot fixtures); Playwright `e2e-web/verticals.config.ts`: 8 of 8 (4 flows x EN, AR).
- How the hermetic flows work: the web export is built against fake hosts (`*.mock.test`), and Playwright routes answer every API call. Radiology, Dental and the patient app start from a seeded session. A release build refuses the development sign-in, so a real Passport sign-in is not exercised there. The Nurse flow signs in through the real password screen. The commands are in each `verticals.config.ts`.

### Not done in this pass

Detox or Maestro on a device (the web Playwright flows stand in). Simulator screenshots of the new staff screens: the staff screens need the Clinic, Radiology and Dental APIs, and the founder's Clinic stack must not be touched. Nurse shifts and handover in the staff app. Dental push (no route in the Dental API).

---

## Kiorly app: risks, open questions, legal sign-offs

_Former file: `_docs/mobile/RISKS_AND_OPEN_QUESTIONS.md`_

> Companion to [MOBILE_APP_DESIGN.md](./MOBILE_APP_DESIGN.md), [FEATURE_TIER_MATRIX.md](./FEATURE_TIER_MATRIX.md), [ADR-033](./ADR-033_One_Kiorly_App_Tiered_Mobile.md). Store-policy specifics: [MOBILE_STATUS_AND_TESTING.md](./STORE_POLICY_NOTE.md). Date 20 Nov 2026.

### 1. Risks and mitigations

Likelihood / impact: L low, M medium, H high.

| # | Risk | L | I | Mitigation | Owner |
|---|---|---|---|---|---|
| R1 | **KX-19 says "PWA remains primary at launch"** for the Kiorly app and lists no pharmacy/lab audience; the brief makes the native app the vehicle for all three modules. Plans, store copy and support runbooks could contradict each other. | H | M | Founder ruling (Q1); update KX-19 §04 after ADR-033 sign-off; ship native beside PWA, with `mobile.*` flags able to switch modules off per market | Founder |
| R2 | **Device toolchain**: **Update 22 Nov 2026: Xcode 27.2 is now installed and local development builds run on the iOS simulator and the Android emulator (`expo run:ios` / `expo run:android`, CocoaPods user-level).** Still open: `eas-cli` login, no store accounts. iOS physical-device dev builds need an Apple Developer Program account. | H | H | EAS cloud builds (no Xcode), Android device first (no account needed), Apple org account request as first human task (Q3); device-build gate before feature work (design §13) | Founder / build agent |
| R3 | **Store review** (health app, AI scribe, location, controlled-drug content, B2B login with no public sign-up, no payment on iOS). One rejection blocks every module because it is one binary. | M | H | Neutral locked UX, no prices, demo accounts per module/tier, "documentation assistance a clinician reviews" wording, health declaration, staged TestFlight/Play internal first; split option when review risk trigger fires (design §11) | Founder + build agent |
| R4 | **Offline conflicts** corrupt stock counts, custody chains or notes. | M | H | Explicit per-action policy (design §8.2): server-side count reconcile, append-only custody, notes to the user, sign-offs never queued; idempotency key + client time + device + user on every action; visible sync state and retry; chaos tests (duplicate, reorder, expired session, downgrade) | Build agent |
| R5 | **PHI on the device** (cache, queue, screenshots, push, logs, backups). | M | H | Minimal encrypted org-namespaced cache, wipe on sign-out/org removal/remote wipe, screen capture block + blurred switcher, generic push bodies, no analytics SDK, exclude app data from iCloud/Android backup, no PHI in logs (CI scan) | Build agent |
| R6 | **Entitlement staleness**: user keeps a feature after downgrade, or loses one wrongly; offline grace is abused. | M | M | Server authoritative on every call (403); refresh on login/switch/push/foreground/403; `validUntil` + `offlineGraceHours`; queued actions re-checked at replay (`409 ENTITLEMENT_CHANGED`) and retained | Build agent |
| R7 | **A safety capability gets paywalled by accident** (new alert kind added under a paid key, plan matrix edit, override). | L | H | Registry + failing CI test in 3 repos + contract parity (design §6.3); forced `mobile.safety=true` in `resolve()`; ADR-033 change rule | Build agent / CMO |
| R8 | **Safety notification not delivered** (iOS silent/standard push is best effort; user disabled notifications; device offline). A missed SOS or critical value is a patient-safety event. | M | H | In-app polling + foreground fetch, persistent Home banner, existing server escalation chains and SMS/dispatcher fallback (`SafetyAlertDispatcher`, PG-13), Apple Critical Alerts / Android max-priority channel request (store note), explicit "notifications off" warning in the app; never claim the app is the only channel | CMO / build agent |
| R9 | **Multi-org is blocked by Clinic's identity model** (C5: one subject links to one Clinic user; Users are per tenant). | H | H | Schema change (unique `(issuer, subject, userId)`), org discovery endpoint, tests for cross-org isolation; until done, ship single-org per Clinic login | Build agent |
| R10 | **Clinic does not yet accept Passport tokens from a public client**; a native Passport login would not reach Clinic. | H | M | `POST /auth/kiorex/exchange` with device binding and MFA step-up; interim: product login behind a review/dev flag | Build agent |
| R11 | **Cross-product contract drift**: three backends implement the same `/mobile/*` contract by hand (Pharmacy/Lab docs already disagree on refresh and auth). | M | M | Contract in `kiorex-contracts` (OpenAPI + JSON schemas + fixtures), contract tests in each repo, generated client (needs Clinic OpenAPI export, C9) | Build agent |
| R12 | **Support load**: org switching confusion, "why is X locked", lost devices, queue conflicts, Arabic copy. | M | M | Neutral locked text that names who to ask (owner), in-app diagnostics screen (versions, org, entitlements `etag`, queue), support can see entitlement checks and devices, runbook | Support |
| R13 | **Naming**: KX-19 names "Kiorly Lab Collect" and "Kiorly Pharmacy Rider" as later field apps; brief says product names singular (Kiorly Pharmacy, Kiorly Lab). Split builds could collide with, or be confused for, those field apps. | M | L | Reserve "Kiorly Clinic / Pharmacy / Lab" for split builds; keep "Lab Collect"/"Pharmacy Rider" for genuinely different courier/phlebotomy-only apps; update KX-19 (Q5) | Founder / brand |
| R14 | **Blast radius of one binary**: a bad release hits all modules; a regulated module cannot ship on its own cadence. | M | H | Staged rollout, per-module flags `mobile.clinic|pharmacy|lab`, remote kill by flag without a release, min-app-version policy, split triggers (design §11) | Build agent |
| R15 | **Legal gates not met** (home visits launch-locked GHV1/GHV2; physio GPR; nurse GKN1/2; critical-value list unsigned NH-LB-006). Mobile exposes these features to more people. | H | H | Mobile reuses the same launch-locked flags (`available = flag effective AND entitled`); code never records a gate; mock providers until go-live pass | Founder / counsel / CMO |
| R16 | **Sequencing vs ADR-017**: Pharmacy pilot M13, Lab pilot M19. A native app with those modules before their pilots invites premature exposure. | M | M | Launch with `mobile.pharmacy` / `mobile.lab` OFF globally (ON in staging and pilot orgs by org-scope flag) (Q6) | Founder |
| R17 | **Mock providers everywhere** (push, maps, AI, messaging). Real push and maps change behaviour (delivery, rate limits, payload size). | H | M | Staging go-live pass early for push; keep adapter `MODE=mock|real`; NEEDS_HUMAN list (PG-04, PG-10, PG-11, PG-13) | Build agent |
| R18 | **Fresh stack** (Expo SDK 58, RN 0.88, React 19, new architecture, Reanimated 4) in the existing app; native module compatibility (secure store, local-auth, notifications, screen-capture, camera, audio, SQLCipher). | M | M | Prove each native module in the P0 device build before feature work; pin versions; EAS preview build per PR | Build agent |
| R19 | **Conversion analytics vs privacy**: logging which locked features staff tap is profiling of identifiable staff. | L | M | Org-level aggregation, role only, no names/patients/free text, disclosed in privacy policy; internal use only until counsel confirms (Q12) | DPO |
| R20 | **Remote wipe vs unsynced clinical work** (security wipe can destroy queued notes/scans). | M | M | Heartbeat queue length so admins are warned; user sign-out blocked while queue non-empty; policy decision Q14 | Founder / DPO |
| R21 | **Demo/review accounts contain data**: seeded patients must be synthetic; accounts could leak into production. | L | M | Synthetic seeds only (`demo:reset`), accounts exist only on a review tenant, expiry, no PHI | Build agent |
| R22 | **Lite pharmacy limits** (`maxUsers: 2`, `maxBranches: 1`) make mobile core useful but small; a Lite lab or pharmacy may see little value and churn. | L | L | Core tier is chosen to deliver lookup + alerts value; track locked-feature taps (R19) | Product |

### 2. Open questions for the founder (numbered, in rough priority)

| # | Question | Why it matters | Default if unanswered |
|---|---|---|---|
| Q1 | KX-19 says the PWA stays primary at launch. Does the native Kiorly app ship **beside** the PWA at launch, replace it for staff, or wait? And is the audience extended to pharmacy and lab staff? | Store submission, support, KX-19 text | Native app ships beside the PWA; audience extended |
| Q2 | **Closed 23 Nov 2026 (founder), final name Kiorly (ADR-037).** The staff app is named plain **Kiorly**; bundle id `com.kiorly.app`, scheme `kiorly://`, header `X-Kiorly-Client: kiorly/<v>` (legacy `kiorly-team/*`, `kiorly-work/*` accepted), Arabic كيورلي; repo `mshall/kiorly-work` became `mshall/kiorly-team` and is being renamed to `kiorly`. Store accounts and the Passport client registration must use the new ids (NEEDS_HUMAN); old simulator installs of `com.kiorly.work` and `com.kiorly.app` should be uninstalled | Names are hard to change after store registration | Decided (ids remain placeholders until the store accounts exist) |
| Q3 | Apple Developer Program organization account (needs DUNS) and Google Play organization account: who creates them and when? iOS physical-device dev builds cannot start without the Apple account. | Blocks the "dev builds on physical devices first" gate for iOS | Android-first until Apple account exists |
| Q4 | Which legal entity is the seller name on the stores (KX-19: "ideally 'Kiorex ...'")? | Apple 5.1.1(ix) | Same entity as the company account |
| Q5 | KX-19 reserves "Kiorly Lab Collect" and "Kiorly Pharmacy Rider" as possible later field apps. Keep them for courier/phlebotomy-only apps and use "Kiorly Clinic / Pharmacy / Lab" for any future split builds? | Naming collision (R13) | Yes |
| Q6 | Should the Pharmacy and Lab **modules** ship OFF (flag `mobile.pharmacy|lab`) until their pilots (ADR-017: Pharmacy M13, Lab M19), or ON for early customers? | Premature exposure of unfinished products | OFF globally, ON per org in staging/pilot |
| Q7 | Rev 2.3 P5 says home-visit booking, **execution** and safety are in every tier. The brief puts "home visits" in Clinic Pro. Confirm: safety actions (SOS, I'm OK, leave-unsafe) always Safety tier; are **depart / arrive / finish** Core (recommended, matches P5) or Pro? | Lite nurse on the road without a way to mark arrival | Core for depart/arrive/finish; Pro for route view, note, samples |
| Q8 | "Sign docs" under Clinic Pro: which documents (referral letter, medical certificate, sick note, lab/radiology order, discharge summary)? Today only encounter finalize and uploads exist. | Scope of new backend work (P4) | Only encounter finalize + results approval in v1 |
| Q9 | Pharmacy: `transfers` is Chain/Enterprise-only on web but the brief lists branch transfers under Pharmacy Pro. Keep Chain/Ent-only on mobile, or change the web plan? Also: keep the read-only cash **shift summary** (not POS) on mobile? | C6; plan integrity | Chain/Ent only; keep shift summary read-only |
| Q10 | Mapping choices: `NURSE_AGENCY` = Pro-level (not Enterprise)? Lab `CHAIN` gets Enterprise controls by override only (Lab has no Enterprise)? Is `mobile.enterprise` an added key (the brief lists none)? Pharmacy/Lab `CHAIN` treated as Pro-equivalent + multi-branch? | Defaults ship with the migration | As in design §5.2 |
| Q11 | Where are per-market plan-to-mobile policies and per-org overrides edited: extend the **Kiorex control-plane snapshot** (one super admin, same signed channel) or keep them **per product** (each owns its plans)? | Cost L vs M; single place for ops | Control-plane `entitlementPolicy`, product-local overrides for support |
| Q12 | May locked-feature tap counts feed sales/CRM (org-level), or stay in internal analytics only? Needed in the privacy policy. | R19 | Internal ops report only |
| Q13 | AI scribe on phone: recording consent wording, audio retention (delete after draft approved?), and whether audio may leave the device before the clinician consents. | Legal and store privacy labels | No retention beyond the session; consent step before recording |
| Q14 | Remote wipe vs unsynced work: admin warning then wipe (recommended), or hold the encrypted queue for N days after wipe? | R20 | Wipe wins; warn admin first |
| Q15 | App lock: biometric with device-passcode fallback only (recommended), or also a custom app PIN? Default idle timeout 5 min, Enterprise min/max. | Security UX, support load | Biometric + device passcode, 5 min |
| Q16 | In-app **account deletion** for staff: Apple requires initiating deletion in the app. Confirm "deletion request" (identity deactivated, org records retained per retention law) and approve the wording (counsel/DPO). | Store requirement; legal | Request flow, counsel wording TODO |
| Q17 | OTA (EAS Update) policy: JS-only OTA allowed for non-safety fixes; any change to safety flows requires a store build? | Safety change control | Yes |
| Q18 | Which markets and languages at launch (AR default, EN; Gulf later)? Does the Egyptian-Arabic review (NH-022) cover the app? | RTL QA, copy | Egypt, AR default |
| Q19 | Safety-capability list sign-off: confirm the initial registry in design §6.1 (notably: allergy banner on the patient summary, controlled-drug countersign, QC_FAILURE and routine-vs-critical TAT split) with the CMO/pharmacist/pathologist advisors before it is frozen. | The list can only grow without a new ADR | As in design §6.1 |
| Q20 | Real push providers and keys (Expo/APNs/FCM) and the go-live pass in staging: when? | R8, R17 | Staging pass before pilot |

### 3. Legal and clinical sign-offs that apply to mobile

IDs are from each repo's NEEDS_HUMAN file (read 20 Nov 2026). **None is recorded as satisfied here; code names gates only** (CLAUDE.md). Status "open" unless the file says otherwise.

#### Clinic (`clinics-management/Docs/KIORLY_NEEDS_HUMAN.md`)
| ID | Subject | Why it bites mobile |
|---|---|---|
| NH-033 (GHV1 / GHV2) | Counsel memo on home visits and platform liability; CMO-signed home-visit safety protocol incl. safety drill | Home visits, geostamp, SOS on phones; `clinic.home_visits` stays launch-locked |
| NH-038 (HVSAF01 / GHV2) | Safety on-call rota, alarm destinations, safety-contact consent copy, staging safety drill with a real channel | Safety alert delivery to phones and organisation safety contact |
| NH-034 (GKN1 / KNMAR / KNESC) | CMO + nursing advisor sign-off: nurse visit record, **vitals thresholds**, MAR design | Nurse vitals, critical-vitals alerts, visit notes on mobile |
| NH-039 (KNFAM01 / KNED03) | Family-contact consent wording, nurse templates, solo-nurse certificate | Nurse edition on the app |
| NH-KNLAB01 | Counsel/DPO: patient data in `LabOrderPlaced` sent under LAB_RESULTS consent; consent verification mocked | Nurse-collected samples on phones |
| NH-010 / NH-028 | CMO sign-off of specialty templates / physio template (GPR2) | Visit-note templates on mobile |
| NH-017 | External penetration test before public launch | Mobile app and `/mobile/*` must be in scope |
| NH-021 | Web push VAPID keys and installability | Superseded for native by APNs/FCM/Expo keys: new human task |
| NH-022 | Native Egyptian Arabic review, RTL QA on launch screens | App strings and RTL |
| NH-024 | Privacy notice still mentions tax-authority sharing (contradicts ADR-011) | Mobile privacy policy and store privacy labels must not inherit it |
| NH-026 | Pharmacy/Lab consumers of `PrescriptionIssued` / `LabOrderPlaced` and consent token | Prescription/lab hand-off visible on mobile |
| PG-04, PG-10, PG-11, PG-13 | Real push, maps, OpenAI (scribe), safety-alert dispatcher | Provider go-live items the mobile features depend on |

#### Pharmacy (`kiorly-pharmacy/Docs/NEEDS_HUMAN.md`)
| ID | Subject | Why it bites mobile |
|---|---|---|
| NH-PH-004 | Counsel memo: pharmacy software, **controlled-medicine logging (EDA)**, e-Rx acceptance, online ordering | Controlled discrepancy alerts, countersign, Rx verification on phones |
| NH-PH-005 | Clinical pharmacist sign-off of dispensing and substitution hazard log (STOP) | Rx verification queue |
| NH-PH-009 | Interaction/allergy/duplicate dataset licence and rule sign-off | Warnings shown to pharmacists on mobile |
| NH-PH-011 | Cold-chain thresholds and excursion handling | `COLD_CHAIN_EXCURSION` alerts |
| NH-PH-012 | Alert templates (expiry, shift variance, PO) | Push wording for expiry/low-stock |
| NH-PH-008, NH-PH-013 | Substitution consent wording; consent-token format (STOP) | Rx flows |
| NH-PH-027 | Controlled-schedule seed placeholders; national-ID capture format | Mobile must not capture or display national ID until resolved |
| NH-PH-020 | Store/PWA publishing and AWS stack are production items | No store publication without founder go |

#### Lab (`kiorly-lab/Docs/NEEDS_HUMAN.md`)
| ID | Subject | Why it bites mobile |
|---|---|---|
| NH-LB-006 | Critical-value list per test, acknowledgement window, escalation chain (STOP) | Critical-value alerts and acknowledge on phones |
| NH-LB-005 | Westgard / QC block-clear sign-off (STOP) | `QC_FAILURE` alerts, QC status view |
| NH-LB-011 | Home-collection policy: **phlebotomist app, label-photo privacy handling**, routing | Phlebotomy round and label photos |
| NH-LB-021 | Phlebotomist app distribution (no deploys until founder says so) | Distribution path for the Lab module |
| NH-LB-032 | Specimen label content (PHI minimisation) | What the scanner/label screen may show |
| NH-LB-007, NH-LB-043 | Result-sharing consent wording; delivery templates | Result release and sharing from mobile |
| NH-LB-034 | Nurse-sample consent verification (mocked) | Nurse-collected samples |
| NH-LB-042 | Retention defaults | Specimen/photo retention on device and server |

#### Cross-cutting (CLAUDE.md "stop and ask")
Prices and plan composition (NH-PH-006 / NH-LB-004 / Nurse prices Q13), store accounts and production credentials, counsel/CMO sign-offs, launch gates GHV1/2, GPR1/2, GKN1/2. This design sets none of them.

---

## Kiorly Mobile: App Store / Google Play Policy Note

_Former file: `_docs/mobile/STORE_POLICY_NOTE.md`_

Status: research note, not legal advice. Prepared 2026-11-20. Apple guidelines page shows "last updated October 16, 2026".
Sources (all accessed 2026-11-20):
- Apple App Store Review Guidelines: https://developer.apple.com/app-store/review/guidelines/ (first ~100k of 114k chars read; section 5.1.1 demo-account wording and 5.1.3 only via summary)
- Google Play Payments policy: https://support.google.com/googleplay/android-developer/answer/10281818
- Google Play health content / Health apps declaration: https://support.google.com/googleplay/android-developer/answer/13996367
- Google US external content links program: https://support.google.com/googleplay/android-developer/answer/15582165
- Epic v. Apple coverage: https://www.macrumors.com/2026/04/29/epic-games-wins-reversal-app-store-fee-battle/ and https://www.macrumors.com/2025/12/11/apple-app-store-fees-external-payment-links/

> ## VERDICT
> 1. **iOS:** Selling plans to organizations on the web/via sales is plausibly covered by 3.1.3(c) (Enterprise Services), but approval depends on App Review accepting that Kiorly is sold to organizations. The conservative design must not rely on that alone: the app shows **no prices, no purchase/upgrade calls to action, no links to pay or to pricing pages**, and neutral locked-state text.
> 2. **Android:** Play Billing scope covers app features/cloud software bought in-app. B2B is **not** a stated exemption. Selling only outside the app with no in-app purchase path or link is the safe posture. Same neutral wording as iOS.
> 3. **Recommended (most conservative) option:** a "consumption-only" app. Plans are purchased and managed on the web/with sales; the app only reflects entitlements. Owner "Plan & billing" screen is informational text, with no link, no price, no button.
> 4. Health/AI: submit under the legal entity (clinic-services company), clinician-review wording for the AI scribe, no diagnostic claims, accurate privacy labels, in-app account deletion, working demo account.

### 1. What is allowed

| Topic | Apple (iOS) | Google Play (Android) |
|---|---|---|
| Buying digital features in-app | Must use IAP (3.1.1) | Must use Play Billing (Payments policy lists app functionality, subscriptions, cloud/business software) |
| Selling outside the app | Allowed, but in-app calls to action are restricted. Outside the US storefront, no buttons/links/CTAs to non-IAP purchase unless entitled (3.1.1(a), 3.1.3 intro). US storefront: link-outs currently permitted without entitlement; commission question is unresolved in Epic v. Apple (Ninth Circuit Dec 2025, district court to set any rate; April 2026 rulings). Do not rely on this: Kiorly ships globally (incl. Arabic markets) | In-app steering to other payment methods generally prohibited unless an exemption/program applies. US external-content-links program (court-ordered, in effect since Oct 2025) and EEA External Offers require enrollment. Administrative links (account, help, privacy) are allowed if they do not lead to payment |
| Selling to organizations | 3.1.3(c): apps sold directly to organizations/employees/students may give access to previously purchased content; consumer, single-user, or family sales must use IAP | No stated B2B exemption (page does not address it; business productivity/cloud software is named as in scope). Treat as not exempt |
| Users accessing what was bought elsewhere (consumption-only) | 3.1.3(b)/(c) allow it; 3.1.3(a) reader-app link entitlement applies only to media readers, not Kiorly | Consumption-only apps (nothing purchasable in app) do not need Play Billing; may mention that options exist, without direct links |
| Locked-feature messaging | Neutral "not available for your organization" is safe. Any "Upgrade", price, or plan-with-price CTA risks 3.1.1 | Same; avoid anything that leads to payment |
| Mention plan names | Low risk if purely informational (name of current plan). Higher risk if shown with price or as a ladder with "buy" intent | Same |
| Link to the web | Link to a generic login/help/docs page is low risk; link to pricing, checkout, or a "manage subscription" billing page is the risk | Administrative links OK if they do not lead to payment |
| Account deletion | Required in-app if account creation exists (5.1.1(v)) | Required: in-app path plus a web deletion URL in Data safety (see Google "account deletion requirements"; not fully read, VERIFY) |
| Health app by legal entity | 5.1.1(ix): healthcare apps must be submitted by the legal entity providing the service, not an individual | Health apps declaration on Play Console App content page; org developer account recommended |

### 2. Does 3.1.3(c) plausibly cover Kiorly?
Plausibly yes. Plans are bought by organization owners (businesses) on the web or through sales; staff are users of an organization account. Limits and caveats:
- Applies only to sales made directly to organizations; any consumer/single-user purchase path (self-serve sign-up of a solo user with a card, family use) must use IAP. A one-person clinic buying a Lite plan on the web is an ambiguity: expect questions.
- Covers access to previously purchased content/services; it does not authorize in-app purchase CTAs or links to pay. Apple's intro to 3.1.3 still bars encouraging other purchase methods in-app outside the US/exceptions.
- Summary text I read had no explicit "multiple-user" or single sign-on clause; older versions of 3.1.3(c) described enterprise sales as multiple-user and SSO-style access. VERIFY the exact current wording with counsel/App Review.
- No equivalent exemption exists for Google; the consumption-only posture is what keeps Android clear.

### 3. Free-tier risk
A free-tier user who sees locked features can be treated by reviewers as in a "free tier with paid unlock", which is exactly what 3.1.1 targets (unlocking features must use IAP). Mitigations: (a) the locked state says the feature is not enabled for the organization and to contact the account owner/administrator; (b) no price, no tier ladder, no "Upgrade" button; (c) explain in App Review Notes that all accounts belong to organizations, plans are sold by contract/web to businesses, no individual signs up or pays in-app; (d) if a self-serve free plan for individuals exists, flag it to counsel (3.1.3(c) would not cover that user).

### 4. Plan & billing entry (recommendation)
- Keep the entry for owners only. It shows: current plan name (optional, can be omitted for maximum conservatism), seat usage, and the text "Plans and billing are managed by your organization on the Kiorly website. Contact your account manager for changes."
- It opens nothing payable: no external browser, no pricing URL, no checkout, no invoice link carrying payment. If a link is wanted later, it may point only to a non-commercial help article, and only after counsel review.
- Do not show the price, renewal cost, or payment method anywhere in the app. Invoices stay on the web.

### 5. AI scribe, medical claims, health data
- 1.4.1: medical apps that could support diagnosis/treatment get extra scrutiny; do not claim accuracy or diagnosis. Describe the scribe as documentation assistance whose output is reviewed and approved by a licensed clinician. Add an in-app reminder. Keep regulatory-status wording accurate; Kiorly makes no clearance claim unless it holds one (VERIFY with regulatory counsel whether AI note drafting triggers device rules in target markets).
- Google: health claims require disclosure of purpose, basis, intended users, risks, and disclaimers; complete the Health apps declaration. Not a research app, so consent/IRB duties do not apply unless it is used for research.
- 5.1.3 (HealthKit etc.): not relevant unless HealthKit/Health Connect is integrated; if not, state so in the declaration. Never use health data for advertising or data mining; no third-party analytics SDK receiving PHI.
- Privacy labels / Data safety: declare health and medical info, name, contact, user content (audio recordings and transcripts if the scribe records), identifiers, diagnostics. State whether linked to the user (yes), used for tracking (no), and sharing with processors (AI/transcription vendor: disclose; Play treats service-provider processing as not "sharing" under conditions, VERIFY). Match the privacy policy and the in-app consent for audio recording.
- Apple 5.1.1(ix): submit from the Kiorly legal entity, not an individual account.

### 6. Account deletion and demo account
- In-app "Delete account" flow reachable from settings (Apple 5.1.1(v)); web deletion URL for Google Data safety. For org-managed accounts: define what happens when the sole owner deletes (organization data retention vs. user deletion; clinical record retention laws). Document this in Review Notes.
- Provide App Review with a working demo account (owner and staff roles) with seeded, fictional data, an active plan with all features, and a second org with locked features if you want to show the neutral state. Explain AI scribe availability, any hardware/region dependencies, and that signup is by organization. Google also requires sign-in details for restricted-access apps.
- 4.2: the app must be more than a web wrapper; native clinical workflows satisfy this.

### 7. Wording examples

| Don't (English) | Do (English) | Don't (Arabic) | Do (Arabic) |
|---|---|---|---|
| "Upgrade to Pro to unlock this" | "This feature isn't enabled for your organization." | "قم بالترقية إلى Pro لفتح الميزة" | "هذه الميزة غير مفعّلة لمؤسستك." |
| "Pro plan, $49/month, Buy now" | (show nothing) | "باقة Pro بسعر 49$ شهرياً، اشترِ الآن" | (لا شيء) |
| "Manage subscription / Pay invoice" button | "Plans are managed by your organization on the Kiorly website." | "إدارة الاشتراك / ادفع الفاتورة" | "تُدار الباقات من خلال مؤسستك على موقع كيورلي." |
| "Visit kiorly.com/pricing to upgrade" | "Contact your account owner or Kiorly support for access." | "زر kiorly.com/pricing للترقية" | "تواصل مع مالك الحساب أو دعم كيورلي للحصول على الوصول." |
| "Free plan" / "Trial" badges | "Your organization's plan" (name only, optional) | "الباقة المجانية / تجربة" | "باقة مؤسستك" |
| "AI diagnoses / detects conditions" | "AI drafts notes for clinician review. The clinician is responsible for the final record." | "الذكاء الاصطناعي يشخّص الحالات" | "يساعد الذكاء الاصطناعي في صياغة الملاحظات لمراجعة الطبيب، والطبيب مسؤول عن السجل النهائي." |

Also avoid on store listings/screenshots: prices, plan comparison tables, "free", "premium", "subscribe".

### 8. Pre-submission checklist
- [ ] No prices, currency, billing periods, "Upgrade/Buy/Subscribe/Trial/Free plan" strings in any locale (grep en + ar bundles, push notifications, emails opened in-app, store screenshots)
- [ ] No in-app link/button/QR to pricing, checkout, or billing; external links audited (help/privacy/terms only)
- [ ] Locked state uses the neutral string; Plan & billing is informational and owner-only
- [ ] Review Notes explain the organization-only B2B model and 3.1.3(c); demo credentials (owner + staff) attached
- [ ] In-app account deletion works; Play web deletion URL set
- [ ] Privacy policy URL live; App Privacy labels and Data safety form match actual SDKs and AI vendor flows
- [ ] Health apps declaration complete (Play); developer account is the legal entity (Apple 5.1.1(ix))
- [ ] AI scribe disclaimer and recording consent present; no diagnosis/accuracy claims
- [ ] Re-read current 3.1.3(c) and Play Payments pages on submission day (policies shift; Epic v. Apple commission rules still moving)

### 9. Open questions for counsel
1. Does 3.1.3(c) as currently worded require multi-user/SSO access, and does an organization with one seat qualify?
2. Is a self-serve web sign-up by a solo practitioner (card payment) a "consumer/single-user" sale needing IAP?
3. Is B2B SaaS exempt on Google Play in any form, or is consumption-only the only safe path?
4. Do any target markets (e.g. EU, GCC, UK, US FDA) classify the AI scribe as a regulated medical device or require specific disclosures?
5. Data protection basis for audio/transcript processing by AI vendors (HIPAA BAA, GDPR, local health-data laws); storage location.
6. Retention versus deletion conflict for clinical records when a user or organization requests account deletion.
7. If the US storefront link-out route is wanted later: current commission status after the district court's remand, and Google US external-links program fees.

### 10. Not verified
Full text of 3.1.3(c) multi-user wording; Apple 5.1.1 demo-account text (page excerpt truncated); Google account deletion page content; commission amounts for US link-outs; exact effective dates of 2026 changes.


### Kiorly store listing: brand colours (24 Nov 2026)
Icon: solid Indigo `#3730A3` tile, white chevrons, coral `#E8735E` pulse line (artwork `_brand/dist/products/kiorly/expo/icon.png`, adaptive background `#3730A3`). In-app and web marks on light surfaces: Indigo `#3730A3` + Periwinkle `#818CF8` chevrons with the coral pulse; on dark/indigo surfaces white + `#A5B4FC`. Screenshots for the listing must show the light-surface header (no gradient banner) and the single language menu. Kiorex (patient app) keeps Indigo + Ocean.

---

## Mobile testing guide: Kiorex (patient) and Kiorly (staff) against kx-test

_Former file: `_docs/guides/MOBILE_TESTING_GUIDE.md`_

Updated 28 Nov 2026 (after the end-to-end pass on kx-test: 311 live tests passed, 0 failed, 11 skipped, 6 not run; mobile web smoke 15 of 15). No secrets in this file. Accounts: the private register `_private/DEMO_ACCOUNTS.md` (git-ignored, never in git); the synthetic phone numbers of the demo seed are listed in `e2e/kx-test/README.md`.

### 0. What you are testing

| App | Repo folder | Bundle / package | Scheme | Passport client |
|---|---|---|---|---|
| Kiorex (patients) | `kiorex-platform/apps/mobile` | `com.kiorex.app` | `kiorex://` | `kiorex-mobile` |
| Kiorly (staff: Clinic, Nurse, Pharmacy, Lab) | `kiorly` | `com.kiorly.app` | `kiorly://` | `kiorly` |

Both builds are the **kx-test profile**: every host comes from `config/env/test.env` of each app, generated from the URL registry (`node _docs/registry/emit-mobile-env.mjs --write-all`; never typed by hand). kx-test hosts follow the pattern `<service>.test.<domain>`: API `api.test.kiorex.com`, Passport `passport.test.kiorex.com`, Clinic `clinics.test.kiorly.com`, Pharmacy `pharmacies.test.kiorly.com`, Lab `labs.test.kiorly.com`, Kiorly Home `app.test.kiorly.com`. The Passport clients already accept both schemes (`kiorex://`, `kiorex-test://`, `kiorly://`, `kiorly-test://`); no change was needed there.

> **Note** Everything external is MOCK on kx-test: push, SMS, WhatsApp, payments, e-mail.

### 1. Signing in: how you get the one-time code

Passport sends a code to the phone number. On kx-test the sender is a mock, so the code is written to the Passport container log. Read it with your own AWS CLI credentials (the kx-test account):

```bash
scripts/kx-test-otp.sh +201000001001          # waits up to 60 s for a NEW code, prints only the digits
scripts/kx-test-otp.sh +201000001001 --last   # newest code of the last 20 minutes
```

Steps: in the app tap **Continue with Kiorex Passport** (patient) or pick the product and tap **Sign in with Kiorex Passport** (staff), type the phone, tap Send code, run the script, type the digits. If Passport offers a passkey or an authenticator, choose "Skip for now".

> **Warning** Limits (security controls, do not reset): 5 codes per phone and 20 per IP and hour. All the phones on one Wi-Fi share one IP bucket, and the automated suites also use it: if the page says "Too many requests from your network", wait an hour or test from mobile data.

> **Note** Why there is no friendlier method: a fixed or bypass code on a host that also holds the real Clinic organisation would be a hole. The deploy guard (`infra/tofu/deploy/compose/kx-guard-otp.sh`) already makes mock code logging impossible in pilot and prod. A hosted-test-only "test code" screen was NOT built (it would need a change in the Passport app code, which another agent owns); proposal in section 8.

### 2. Android phone (side-load, no store account)

Built here (no paid account): `_private/builds/android/kiorex-mobile-test-0.1.0-<sha>.apk` and `kiorly-app-test-0.1.0-<sha>.apk` (git-ignored; release-mode, arm64, signed with the Android **debug** key, so they are for testing only and can never go to the Play Store).

1. Get the file to the phone (AirDrop does not work to Android: use USB, Google Drive, or `adb`).
2. With a USB cable, Developer options and USB debugging on: `adb install -r <file>.apk`. Without a cable: open the APK on the phone, allow "Install unknown apps" for the app you used (Files or Chrome), install. Play Protect may warn about an unknown developer: "Install anyway".
3. Open the app. Passport opens in Chrome Custom Tabs; after the code the browser returns to the app by the `kiorex://` or `kiorly://` scheme.
4. Rebuild: `cd kiorly && npm run build:android:test` (same for the patient app in `kiorex-platform/apps/mobile`). Toolchain used: JDK 17 (`~/.local/jdk17`), Android SDK 35/37 (`~/.local/android/sdk`), Gradle 9, `expo prebuild` in a copy under `~/kx-mobile-build` (the checkout's `ios/`, `android/` and `.env.local` are never touched). Needs about 4 GB of disk and 3 to 5 minutes.

### 3. iPhone: what works now and what needs an Apple account

A real iPhone cannot run an app without Apple signing. Without an Apple Developer account you can do the following today:

* **iOS Simulator on the Mac** (done, works): `_private/builds/ios-simulator/kiorly-app-test.app` and `kiorex-mobile-test.app` (arm64). `xcrun simctl boot <device>`, `xcrun simctl install booted <path>.app`, `xcrun simctl launch booted com.kiorly.app`. Rebuild: `npm run build:ios-sim:test`.
* **Web build in iPhone Safari** (works for everything except native-only parts: secure storage, push, universal links, camera): serve the export (`npm run export:web:test`, then any static host) and open it. Passport redirects back to `<origin>/auth/callback`, which is **not** registered on kx-test (only the native schemes and the real web hosts are). To use it, the founder would register one more redirect URI (see section 8) or host the web build on a registered host. Not recommended as the main route.

For the real iPhone you need (the founder creates these; nothing was created here):
1. **Apple Developer Program** membership. Organisation enrolment needs the registered legal entity and a D-U-N-S number (waiting on that, see handoff); an **individual** account (USD 99 per year, identity check, about a day) is enough to start TestFlight testing and can be replaced later. Use the `apple@` group address.
2. **Expo account + EAS** (free tier is enough for a few builds): `npx eas-cli login`, `eas init` in each app (writes the project id into `app.json`, a commit by you).
3. Register the iPhone (ad hoc) or use TestFlight: `eas build -p ios --profile kx-test` (ad hoc: `eas device:create`, then build) or `eas build ... && eas submit -p ios` for TestFlight, then install TestFlight on the iPhone and accept the invitation.
Until then: do your iPhone-flavoured testing in the Simulator (same code, same hosts), and Android on the phone.

Push needs Firebase files and an APNs key; it stays mock (section 7 says what you can still check).

### 4. What to test: Kiorex (patient)

Account: synthetic patient `+201000001001` (Hoda Mahmoud). Other patient demo phones are in the private register.

| Area | Check | Expected on kx-test today |
|---|---|---|
| Sign-in | Welcome screen, language AR/EN (first launch is Arabic, RTL), Passport phone code, return to the app | works (Android emulator verified up to the Passport page; web build verified end to end) |
| Home | greeting with the name, specialties, services tiles | works; yellow banner "Kiorex is not live in your market yet" |
| Search and booking | search a doctor, open the provider, pick a slot, deposit in mock mode | **blocked**: the Egypt market gate `market.eg.live` is closed until a human records the gate evidence in the Ops console (admin.test.kiorex.com, role with permission). Until then search is empty and the provider page says "awaiting approval". Founder step to unlock booking tests |
| Appointments | upcoming, past, waitlist | "No upcoming appointments" (no booking possible yet); the demo bookings exist for other accounts |
| Pharmacy orders / Lab bookings | list and detail | tiles read "Unavailable / awaiting approval" while the gate is closed |
| Records / vault | list, add a record, share records, follow-ups | empty list for the demo patient; add-record flow can be exercised |
| Notifications | settings, consent text | push is mock: no real push arrives; the screen shows "Registered devices" |
| Account | name, phone, sign-out, devices and sessions, delete account | sign-out ends the Passport session too: the next sign-in asks for the phone again |
| Dark / light | Account > Appearance | |
| AR / RTL | switch language in the header menu | |
| Offline | airplane mode while open | content errors show a retry state, not a blank screen |
| Deep links | `adb shell am start -a android.intent.action.VIEW -d "kiorex://visit-status/demo-token"` (Android), `xcrun simctl openurl booted kiorex://visit-status/demo-token` (Simulator) | opens the family visit-status screen. https universal links for `test.kiorex.com` are compiled in but unverified until the Apple Team ID and Android SHA-256 are published (founder step) |

### 5. What to test: Kiorly (staff)

Pick the product tile, sign in with Passport. Staff accounts are linked to a Passport identity by verified phone.

| Persona (phone, see `e2e/kx-test/README.md`) | Product | Notes |
|---|---|---|
| `+201000002008` Omar Cashier | Pharmacy | not a privileged role: Home, Work, Inbox, Rx queue, expiry, customers, Growth work. **Kiorex orders show "Your role does not include this"** (orders need a privileged role) |
| `+201000002005` Omar Technologist | Lab | orders, worklist, critical values, TAT, QC; Growth says the role lacks it |
| Pharmacy / Lab owner or pharmacist | Pharmacy, Lab | follow the Passport MFA policy, which is **OFF by default**: a phone-code session is enough. Only if Passport ops turn the policy ON for the role does the API answer **403 MFA_REQUIRED** and the app show "Two-step verification needed"; the owner then needs an authenticator enrolled. Nobody turns the policy on for testing (founder rule) |
| Clinic / Nurse | Clinic | Passport sign-in links by phone to a Clinic staff row; the demo organisation has none for the synthetic phones, so use the **Password** method for a Clinic account you own. The real organisation Dr Ahmed Shall is live on this host: do not create, edit or delete anything there; use a throwaway account only |

Also check: commission statement cards (Pharmacy and Lab Growth tab, cash vs cash-transfer split, "not connected" state), AR/RTL and dark mode, offline banner and the sync centre, lock screen (biometric), sign-out per product and "everything", barcode scan (camera permission).

### 6. Two ways to sign in (28 Nov 2026)

The three provider web apps (Clinic, Pharmacy, Lab) share one sign-in card with **Kiorex Passport** and **e-mail and password**. The staff app uses Passport. On kx-test the Pharmacy and Lab hosts show the Passport button (their API runs in `oidc` mode there), the Clinic also keeps its Password tab. Kiorly Home (`app.test.kiorly.com`) is the one entry with a product switcher. Privileged roles never use a password once the MFA policy is on for them.

### 7. Known limits (honest list)

* Push notifications: mock. Local simulation card in Me > Notifications (dev builds only); `e2e-push/send.sh` works on the iOS Simulator only.
* WhatsApp, SMS, e-mail, payments (Paymob, Fawry): mock. Payment screens run in mock mode.
* Booking and the patient pharmacy/lab ordering are gated by `market.eg.live` (human step).
* The `expo-dev-client` plugin is now in DEVELOPMENT builds only (28 Nov 2026, `kiorly/app.config.ts`): the preview, kx-test, pilot and production EAS profiles and the local `build:android:test` APK are prebuilt without it. APKs built BEFORE that change still carry the `exp+kiorly` scheme and SYSTEM_ALERT_WINDOW in the manifest: rebuild them. Metro with `--dev-client` needs a development build, not these APKs. Per-profile check: `EAS_BUILD_PROFILE=<profile> npx expo config --json` (kiorly README, "Dev client only in development profiles").
* Universal links / app links: configured per environment (`test.kiorex.com`, `app.test.kiorly.com`), not verifiable until the `/.well-known/` files carry the Apple Team ID and the signing SHA-256 (founder).
* Debug-key APK: for testing only. Production needs the Play app-signing key and the Firebase files.
* Passport code limits per IP (section 1).
* The MFA policy ON path was proven only on a private stack; it is never switched on on kx-test.
* Staff Clinic sign-in by Passport needs a linked Clinic staff member.

### 8. Founder follow-ups

1. Apple Developer (individual to start) + Expo/EAS account (section 3).
2. Record the `market.eg.live` gate evidence in the Ops console when you want patient booking tests.
3. Publish the Apple Team ID and Android signing SHA-256 for app links (NEEDS_HUMAN D9).
4. Optional, for an iPhone-Safari/PWA run: ask for one extra redirect URI for `kiorex-mobile`/`kiorly` (the web origin); entry goes through `KX_CLIENT_OVERRIDES_JSON` (`client-overrides:emit`). Not applied.
5. Proposal for a friendlier tester sign-in: a hosted-test-only Passport "show my code" page, enabled only when `KIOREX_ENV=test` AND mock messaging, blocked by the same `kx-guard-otp.sh` rule in pilot and prod, limited to the synthetic demo numbers. It touches Passport app code (kiorex-account), so it was handed off rather than built.

### 9. Automated smoke (no phone needed)

`./e2e/kx-test-mobile/scripts/build-web.sh && npx playwright test -c e2e/kx-test-mobile` exports both apps as web builds with the kx-test profile and drives them against the live hosts with Passport tokens obtained exactly like the apps do (code + PKCE, custom-scheme redirect read from the 303). 15 tests (3 added 28 Nov: new-capability bundle check, Lab result-entry route with no write, Pharmacy cashier role states); reuses saved tokens (refresh) so it costs one code per persona per hour.

### 10. Staff app: the full private-stack run (28 Nov 2026)

Role by role coverage of the staff app is in `MOBILE_STATUS_AND_TESTING.md`. What was added: Lab result entry and second entry, Clinic Kiorex commission statement, Clinic no-show, deep link `kiorly://open/specimen:<id>`.

**Private stack (never the shared ports).** `bash e2e/scripts/clinic-clone.sh`, then in `.e2e/clinic-clone` `DATABASE_URL=<any private db url> npm run build -w api`, then `REG_STAFF_WEB_PORT=8867 REG_CORS_ORIGINS=http://localhost:8867,http://127.0.0.1:8867 bash e2e/scripts/stf-stack.sh up` (tag `stf`, Passport 4860, Clinic 4862, Kiorex 4863, Pharmacy 4864, Lab 4865; own databases `stf_*`; the Clinic is built from the throw-away clone and takes its dev placeholders from `.env.example`; `SKIP_BUILD=1` reuses `dist-stf`; `down` removes everything). Passport mock code is `000000`.

**Web (Playwright, `kiorly/e2e-web`).** A DEV Expo server from a COPY of the app without `.env.local` (a dev server reads it even with `EXPO_NO_DOTENV=1`): `EXPO_NO_DOTENV=1 EXPO_PUBLIC_CLINIC_API=http://localhost:4862/api/v1 EXPO_PUBLIC_PHARMACY_API=http://localhost:4864/api/v1 EXPO_PUBLIC_LAB_API=http://localhost:4865/api/v1 EXPO_PUBLIC_PASSPORT_ISSUER=http://localhost:4860 npx expo start --web --port 8867 -c` (port 8867 is the one the private Passport allows; use `-c` after copying new sources, Metro served a stale route chunk otherwise). Then `LAB_API=http://localhost:4865/api/v1 WEB_URL=http://localhost:8867 npx playwright test -c lab.config.ts`, `PHARMACY_API=http://localhost:4864/api/v1 ... -c pharmacy.config.ts`, `API_URL=http://localhost:4862/api/v1 DB_NAME=stf_kiorly PSQL=~/.local/bin/psql ... -c clinic.config.ts`, `... -c edge.config.ts` (401, 403, MFA_REQUIRED, 409, 5xx, slow, offline, 300 rows, long names, double tap) and `PASSPORT_URL=http://localhost:4860 REAL_CLINIC_PORT=4862 REAL_PHARMACY_PORT=4864 REAL_LAB_PORT=4865 ... -c real.config.ts`. Always set `DB_NAME` for the Clinic specs.

**Native on a private emulator.** Own AVD on its own port (`emulator -avd kx_mobile -port 5560 -no-window -read-only`), never the one other people use (5554). Build a profile `stf` (file `config/env/stf.env`, not committed: hosts `http://localhost:<private ports>`): `KX_CLEARTEXT=1 node scripts/build-native.mjs android stf` (the flag only patches the throw-away copy's manifest to allow http, refused for test, pilot and prod), `adb -s emulator-5560 reverse tcp:4860 tcp:4860` (and 4862, 4864, 4865), install, sign in with the Passport page (phone `+201000002005` is the Lab technologist, `+201000002004` the pharmacist, `+201000002001` the Clinic owner; code 000000; "Not now" on the passkey offer). Product choice matters: a phone that is not linked to the chosen product returns to the sign-in screen. `build-native.mjs ios-sim stf` for the Simulator (http to localhost is allowed by the Expo template).

**What the native smoke covered** (Android emulator, private stack): first launch Arabic and RTL, Passport sign-in in Chrome Custom Tab and return by `kiorly://auth/callback`, push explanation sheet ("Not now" path), home for the Lab technologist, dark mode, font scale 1.8, 540x960 at density 240, network cut (API port reverse removed): offline chip and cached home, a deep link to an unknown path opens Home (closed route table by design). iOS Simulator (own device iPhone 17e): launch, Arabic RTL sign-in, content size accessibility XXXL, system dark appearance (the app keeps its light default; Account > Appearance switches it). Not covered natively: iOS input (the simulator control was not granted), real push, universal links.

**Findings fixed.** Lab result entry could not open a specimen beyond the oldest 200 (Lab `GET /worklist?specimenId=`, needs the Lab deploy); the home plan pill ran off the screen at large fonts.

**Test counts (honest, this pass).** Jest 443 (was 382): role matrix 24, result-entry logic 10, result-entry screens 16, Clinic commission and no-show 9, plus changed suites. Playwright on the private stack: Lab 34 (22 existing, 12 new), Pharmacy 21, Clinic 20 (9 growth, 6 roles, 5 new), edge states 11, real Passport 3. Lab API e2e `mobile.e2e.test.ts` 11. kx-test-mobile: written, see the report for the run result.

---

## Kiorly staff app: coverage matrix (module x role x capability)

_Former file: `_docs/guides/STAFF_APP_COVERAGE.md`_

28 Nov 2026 (UTC+4). Repo `kiorly` (plain "Kiorly", `com.kiorly.app`). No secrets, no real data. Read with `_docs/mobile/FEATURE_TIER_MATRIX.md` (tiers and backend status, 20 Nov), `_docs/mobile/ADR-033_One_Kiorly_App_Tiered_Mobile.md` and `_docs/mobile/MOBILE_STATUS_AND_TESTING.md`.

### 0. How to read this

**Cell values**

| Value | Meaning |
|---|---|
| present | The role has the screen or action in the app today and the server lets it through. |
| partial | The role has part of it (what is missing is in the Note). |
| missing | Core daily work, not built, and nothing blocks it. Built in this pass where marked NEW. |
| web | Intentionally web-only (ADR-033: the phone is a companion, not a POS or a back office). |
| n/a | The role does not do this work (scope of practice, role design). |
| NEEDS_HUMAN | A founder or counsel decision is needed first; left out on purpose. |

**Who decides what a role sees.** Never the app. Each product's `GET /mobile/bootstrap` returns `modules[]` (and, for Lab, `permissions[]`) computed from the role; the app only shows tiles the server enabled and treats every 403 as "your role does not include this" (or the two-step verification screen for `MFA_REQUIRED`). The tables below were produced from the servers' own tables: Pharmacy and Lab by `kiorly/scripts/gen-role-matrix.mjs` (evaluates `mobile-plan.ts`, `permissions.ts`, `mobile-modules.ts`, `rbac.ts` of the two repos into `src/__tests__/fixtures/role-modules.generated.json`; the Jest suite `role-matrix.test.ts` asserts every role), Clinic from `mobile-roles.ts` mirrored in `src/__tests__/fixtures/clinic-role-modules.ts` (the Clinic file is Prisma-bound; the live servers are proven by the workspace suites `e2e/test/16..18`).

**Roles asked for** (server role names): Clinic: owner / admin (`GROUP_ADMIN` owner, `CLINIC_ADMIN`, `BRANCH_MANAGER`), doctor (`PHYSICIAN`), nurse (`NURSE`), receptionist (`RECEPTIONIST`, also `CALL_CENTER`), billing (`FINANCE_OFFICER`). Pharmacy: owner (`OWNER`), pharmacist (`PHARMACIST`), cashier (`CASHIER`), branch manager (`BRANCH_MANAGER`). Lab: owner (`OWNER`, `LAB_DIRECTOR`), technologist (`TECHNOLOGIST`), receptionist (`RECEPTION`), results reviewer (`AUTHORIZED_SIGNATORY`; sign-off only with a recorded licence number).

**Plan.** Every cell assumes a PRO or higher organisation. On a Basic organisation every role has safety alerts, the upgrade request and nothing else (entitlement `mobile_staff_app`, `Docs/ENTITLEMENTS.md`).

### 1. Clinic (and Nurse edition)

| Capability | Owner / admin | Doctor | Nurse | Receptionist | Billing | Note |
|---|---|---|---|---|---|---|
| Today's schedule and live queue | present | present | present | present | present (read) | `/clinic/schedule`; 30 s refresh; stats tiles |
| Check in an arrived patient | present | present | present | present | partial | Same server action as the web front desk; billing role has the schedule tile, the server decides |
| Mark no-show | present (NEW) | present (NEW) | present (NEW) | present (NEW) | partial | PATCH `/appointments/:id/status`; only before arrival; confirm sheet; the server decides who may and what follows (deposit policy). 403 and 409 are friendly |
| Book, cancel, reschedule | web | web | web | web | n/a | Booking uses slot rules, deposits and cancellation credit; leave on web. NEEDS_HUMAN CLN-BOOK-1: do you want mobile booking at all |
| Patient lookup and summary (allergies, problems, meds, vitals, balance, upcoming) | present | present | present | present | n/a | `/mobile/search`, `/patients/:id/summary` |
| Register a patient | web | web | web | web | n/a | Identity and consent capture stay on web |
| Quick vitals (with critical alert) | present | present | present | n/a | n/a | Online or queued; idempotent |
| Visit note (SOAP, vitals) and sign | partial (owner/`GROUP_ADMIN` only) | present | n/a | n/a | n/a | Doctor roles only; nurse-profession users never |
| Prescriptions: review and sign | partial (owner/`GROUP_ADMIN` only) | present | n/a | n/a | n/a | Creating or editing medications stays web (the PRD matrix item P1). Online only |
| Lab results: review and approve | partial (owner/`GROUP_ADMIN` only) | present | n/a (scope of practice) | n/a | n/a | Online only |
| Home-visit rounds, arrival, SOS, nursing note | partial (Nurse edition) | partial (Nurse edition) | present | partial (dispatcher, Nurse edition) | n/a | `/clinic/rounds`, safety alerts |
| Revenue snapshot | present | n/a | n/a | n/a | present | `/mobile/revenue/snapshot` |
| Kiorex commission rate and settlement statement | present (NEW) | n/a | n/a | n/a | present (NEW) | `/clinic/commission`, from Revenue. The Clinic API decides (`GET /billing/kiorex-commissions/access`): finance, and admins when the organisation enables it. Read only; payouts are bank transfers only |
| Kiorex fee statement (Growth) | present | n/a | n/a | n/a | n/a | admin level of the Growth tab |
| Growth links, QR, share | present | present (own link) | n/a | n/a | n/a | Receptionist: web |
| Collect a payment, invoices, refunds, cash close | NEEDS_HUMAN | n/a | n/a | NEEDS_HUMAN | NEEDS_HUMAN | CLN-PAY-1: collection depends on market transfer rules, transfer receipts, the CASH_TRANSFER tender treatment (LG-COM-20) and commission netting. Mock mode exists on the server, but whether staff may take money on a phone (ADR-033 says no mobile POS) is a founder decision. The outstanding balance is shown read only on the patient summary |
| Notifications, safety alerts, acknowledge | present | present | present | partial (dispatcher alerts, Nurse edition) | n/a | Inbox, badge, alert acknowledge; push permission sheet; mock push |
| Plan: ask your admin to upgrade, approvers see requests | present | present | present | present | present | Manage the plan on the web (store policy: no in-app purchase) |
| Staff, settings, subscription, reports, expenses, HR | web | n/a | n/a | n/a | web | |

### 2. Pharmacy

| Capability | Owner | Pharmacist | Cashier | Branch manager | Note |
|---|---|---|---|---|---|
| Rx verification queue and detail | present | present | partial (read only) | present | `/pharmacy/rx` |
| Validate, reject an Rx | present | present | n/a | present (validate screen) | Server permission `rx.validate` |
| Run safety checks, override with reason, pharmacist sign-off, dispense (FEFO) | present | present | n/a | partial (no sign-off or override) | Sign-off is licence-bound and never overridable per tenant |
| Kiorex orders: accept, reject, ready, out for delivery | present | present | n/a | present | Integrated organisations only; SLA countdown; online only |
| Barcode, price and stock lookup | present | present | present | present | GS1 parse, lots |
| Receiving against a purchase order | present | present | n/a | present | Partial receipts; offline queue is out of scope (R-OFF-1) |
| Stock count | present | present | n/a | present | Variance approval stays web |
| Expiry, low stock, recalled lots | present | present | present | present | |
| Controlled-drug balances and witness countersign | present | present | n/a | present | Same-user rule enforced by the server |
| Shift cash summary | present | present | present | present | Read only |
| Customer lookup | present | present | present | present | |
| Commission rate and settlement statement | present | n/a | n/a | present | Roles `OWNER`, `BRANCH_MANAGER`, `CHAIN_OPS`; read only; "not connected" state |
| Growth links, QR, share | present | partial (read) | partial (read) | present | Create and pause: owner and manager |
| Notifications, safety alerts | present | present | present | present | |
| Sell at the counter (POS), refunds, discounts, cash drawer | web | web | web | web | ADR-033: no mobile POS |
| Purchase orders, suppliers, catalogue, prices, staff, reports, finance, loyalty | web | web | n/a | web | |
| Branch transfers (Chain and Enterprise) | NEEDS_HUMAN | NEEDS_HUMAN | n/a | NEEDS_HUMAN | PH-XFER-1: tier (matrix Q9) |

### 3. Lab

| Capability | Owner | Technologist | Receptionist | Results reviewer | Note |
|---|---|---|---|---|---|
| Today's orders and bookings (list, search, status) | present | present | present | present | `/lab/orders`; Kiorex bookings arrive as orders |
| Create or edit an order or booking | web | n/a | web | n/a | Identity check, consent and price rules; NEEDS_HUMAN LAB-BOOK-1 if mobile booking is wanted |
| Sample collection (scan, collect, custody, home round) | present | n/a | present | n/a | Offline queue out of scope |
| Sample receipt and processing (accession, labels) | present | present | partial (labels, collect) | n/a | |
| Result entry (numeric, choice, text) | present (NEW) | present (NEW) | n/a | n/a | `/lab/results/<specimen>` from the work list; permission `results.enter`; instrument chooser; the server owns ranges, flags, critical limits, delta checks and QC cover |
| Second entry (dual control) | present (NEW) | present (NEW) | n/a | n/a | Blind re-key by a different person; same person refused with a plain message |
| Technical validation (with delta acknowledgement) | present | present | n/a | n/a | |
| Medical validation and report sign-off | partial (never the owner: no signatory role) | n/a | n/a | present (needs licence) | |
| Release a signed report to the patient | web | n/a | web | web | Ready-to-sign and signed-not-released lists are shown. Releasing needs a delivery channel the patient consented to. NEEDS_HUMAN LAB-REL-1: which channels staff may choose on a phone |
| Critical values: list, read-back acknowledgement | present | present | n/a | present | |
| QC status, blocks, Levey-Jennings (read) | present | present | n/a | present | Configuration stays web |
| TAT board, reagents low stock and expiry | present | present | partial (TAT only) | partial (TAT only) | |
| Commission rate and settlement statement | present | n/a | n/a | n/a | Roles `OWNER`, `LAB_DIRECTOR`, `BRANCH_MANAGER`, `FINANCE`; read only |
| Growth links, QR, share | present | n/a | partial (read) | partial (read) | |
| Notifications, safety alerts | present | present | present | present | |
| Instruments, analyzers, catalogue, pricing, staff, billing, exports, microbiology, histopathology | web | web | web | web | |

### 4. Cross-cutting (all three modules)

| Capability | State |
|---|---|
| Sign-in with Kiorex Passport (phone OTP), password for Clinic and Pharmacy, dev sign-in never in a shipped build | present |
| Friendly `MFA_REQUIRED` (two-step verification needed) and 403 role states, 401 session expiry, 409 conflict, 5xx and network error states with retry | present (every screen goes through `ErrorState` or a product error mapper; Jest and Playwright cover them) |
| "Not connected to Kiorex" states (commission cards, statements) | present |
| EN and AR with RTL, dark mode, 44 px targets, accessibility labels | present |
| No localhost hosts in a shipped build (hosts come from the URL registry profile) | present (guarded by `env-profiles.test.ts`, the kx-test bundle test and `check-no-dev-test-users.mjs`) |
| Push permission sheet and mock token registration | present |
| Deep links (`kiorly://`, `kiorly-test://`) and push-tap routing | present |
| Offline reads (24 h cache) | present; writes online only except vitals, notes, collect, count lines (R-OFF-1 covers the full outage and sync work and is OUT of scope here) |
| Real push delivery, store builds, universal link verification | NEEDS_HUMAN (credentials, Apple and Google accounts) |

### 5. What this pass built (NEW rows above)

1. **Lab result entry and second entry** (`app/(tabs)/(more)/lab/results/[specimenId].tsx`, `src/modules/lab/entry.ts`). Needs a Lab API that understands `GET /worklist?specimenId=` (additive, `kiorly-lab` commit `5548b72`): the plain list is capped at the oldest 200 processing specimens, so a busy bench could not open a recent one. An older API ignores the parameter and the screen still works for specimens inside the first 200.
2. **Clinic Kiorex commission** (rate and settlement statement) reusing the Pharmacy and Lab cards, link from Revenue.
3. **Clinic no-show** from the schedule.
4. **Role matrix tests** for every role of the three products.

### 6. Decisions needed (nothing was invented)

| Id | Question |
|---|---|
| CLN-PAY-1 | May staff collect payments on the phone (invoices, visit balance, cash close)? If yes: which methods, receipts for transfers, tender kinds for commission (LG-COM-20), who approves refunds. |
| CLN-BOOK-1 | Mobile booking, cancel and reschedule: yes or no (deposit and credit consequences). |
| LAB-REL-1 | Which release channels may the receptionist or reviewer choose on a phone, and does the app show the consent state first. |
| LAB-BOOK-1 | Create a lab order or booking from the phone? |
| PH-XFER-1 | Branch transfers on the phone for Chain and Enterprise (matrix Q9). |
| API-MOBILE-1 | Ask the Clinic API owner to publish `clinic.billing` and `clinic.commission` in `/mobile/bootstrap` so those tiles are server-driven like the others (today the commission screen is reached from Revenue and asks the Clinic's own access probe). |
