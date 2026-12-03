# Kiorex patient web: phone LCP and imaging, dental and nurse booking (3 Dec 2026)

This closes the two open items from `../kiorex-web-ux-2026-12-03/README.md`. kiorex-platform commits:

- `b3a0deb4`: LCP.
- `af6977ca`: imaging and dental screens.
- `49cfca44`: route table fix.

Pushed to `main` with `[skip ci]`. Nothing deployed and no tofu apply.

## 1. Phone LCP of the app pages

| Route | Before (origin/main) | Split only | Split + prerender |
|---|---|---|---|
| `/en/signin` | 4.57 s, perf 84 | 3.67 s, perf 90 | **1.05 s**, perf 100 |
| `/ar/signin` | 4.57 s, perf 84 | 4.56 s, perf 84 | **1.05 s**, perf 100 |
| `/en/welcome`, `/ar/welcome` (signed out) | 4.57 s, perf 84 | see note | **1.05 s**, perf 100 |

How it was measured:

- Lighthouse CLI, mobile, simulated throttling.
- Production build served by `vite preview`, which serves the same files the CDN would.
- Medians. After the change: 5 runs per route, 20 of 20 at 1.05 s, CLS 0, TBT 0.
- "Before" is the UX-pass measurement on unprefixed paths, which redirect to `/ar`.
- Note on "split only" for /welcome: the signed-out page first paints a loading spinner, which Lighthouse took as the largest paint. That number is not comparable.
- Raw numbers: `lighthouse-summary.json`.

What changed:

- **Smaller first load.** Every page is its own chunk. The toaster and the consent banner load after the first paint. Tooltips carry their own provider, so there is no app-wide one. JS and CSS on the first screen went from 326 KB to 253 KB (gzip).
- **Prerendered first screens.** `apps/web/scripts/prerender.mjs` runs after the build. It renders the signed-out `/{en,ar}/{signin,welcome}` in headless Chromium and saves each as `dist/prerender/<lang>/<page>.html`.
  - The snapshot is shown once its fonts are in, so it never paints in a fallback font.
  - The live app replaces it only after the app has rendered and the browser has recorded the snapshot's paint.
  - A signed-in visitor never sees it.
- **CDN, code only.** The `cdn-edge` function maps exactly those four paths to the files, and a unit test keeps that list in step with the script's. `sync-static-site.sh` uploads the files as no-cache. `deploy.yml` installs Chromium for the build. Without Chromium, the build still produces the plain SPA.

Open:

- Unprefixed `/signin` and `/welcome` still serve the plain SPA, because the language is only known after the app starts.
- A signed-in `/welcome` is the onboarding flow. It is not prerendered and was not measured.

## 2. Web booking screens: imaging, dental, nurse home visits

- **Imaging** (`/imaging`, `/imaging/book/:referralId`):
  - Referrals, then centre, scan, time and confirm, then your appointments with cancel.
  - Reuses the doctor booking's Stepper and SlotPicker.
  - Behind `kiorex.radiology_bookings`. The API uses the G-XP-01 partner adapter when `KX_IMAGING_HTTP_ENABLED` is on, else its mock.
  - Verified centres only, no payment.
- **My dental care** (`/dental`):
  - Link a clinic with its code, see the plan, ask for a visit, unlink.
  - Behind `dental.patient_app`.
- **Nurse home visits:** these were already bookable on the web (search, home-visit picker, checkout). The UX-pass note saying otherwise was wrong. A journey test now covers them.
- EN/AR text is shared with the mobile app.

Journeys: `apps/web/e2e/ui-review/verticals.journeys.spec.ts`.

- Runs on the private stack.
- Imaging uses the API's mock centre, verified by two ops users. Dental uses the mock clinic. Nurse uses the fake Clinic's nurse.
- EN/AR × desktop/phone: **12 of 12 pass.**
- Each test fails on a serious or critical axe finding (WCAG 2.0/2.1/2.2 A/AA), any page error, or horizontal overflow.
- In the same run, the UI audit (30 routes × 4) and the doctor booking journey also pass with the axe gate on.

Screenshots: `screens/`.

Found and fixed along the way: warning chip text was 4.22:1 on its soft background. Lightening `--warning` from 37% to 33% fixed it (about 5.5:1). Axe found it on the consent banner's "Draft wording" chip. The banner wording stays with legal.

Not changed: the mobile app strips dashes from the dental link code, so the mock code `DENTAL-OK` cannot be linked from the app. The web keeps dashes, which the API accepts.
