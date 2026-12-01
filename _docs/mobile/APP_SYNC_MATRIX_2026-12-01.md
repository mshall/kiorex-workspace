# Kiorly staff app and Kiorex patient app: sync with final Radiology and Dental (1 Dec 2026)

Scope: bring both Expo apps level with the final Radiology and Dental products, run their jest suites, and run both apps on the iOS Simulator with screenshots. **Nothing was deployed, no store build was made, no live data was touched** (local throwaway databases `kx_sim_radiology` and `kx_sim_dental` on a local Postgres, synthetic demo seed only).

## Evidence labels used in this page

| Label | Meaning |
|---|---|
| **JEST** | Jest and React Native Testing Library only. No device. |
| **SIM-LIVE** | iOS Simulator (iPhone 17e, iOS 27.2, Expo dev build, Metro) talking to the real local Radiology and Dental APIs with the demo seed. |
| **SIM-FIXTURE** | iOS Simulator with the app's built-in fixture mode (`EXPO_PUBLIC_MOCK=1`): the app is real, the backend answers are canned. |
| **NOT RUN** | Not exercised in this pass. |

## Results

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

## Defects found by running the apps, and what was done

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

## What the patient app now covers (Radiology)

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

## Still open for the apps

Real-device runs (Android, physical iPhone), store submission, the production sign-in (Kiorex Passport client, E-5), real adapters behind the patient proxy, English and dark-mode simulator passes, the large-title check on the remaining screens.
