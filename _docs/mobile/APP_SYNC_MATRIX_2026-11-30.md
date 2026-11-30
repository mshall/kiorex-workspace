# Kiorly staff app and Kiorex patient app: sync matrix (30 Nov 2026)

Audit of both Expo apps against the latest backend (contracts 1.21.0, Clinic main `07005486`, Kiorex platform `main`). Rules held: no deploy, no store submission, no paid resource, Dr Ahmed's live data untouched, mock providers.

| App | Repo | Path | Bundle |
|---|---|---|---|
| Kiorly (staff: Clinic, Nurse, Pharmacy, Lab, Dental) | `kiorly` | `kiorex-v2/kiorly` | `com.kiorly.app` |
| Kiorex (patients) | `kiorex-platform` | `kiorex-v2/kiorex-platform/apps/mobile` | `com.kiorex.app` |

## How the apps meet the backend

```mermaid
flowchart LR
  subgraph Staff["Kiorly staff app"]
    S1[Prescriptions: sign, eRx versions, cancel]
    S2[Lab orders]
    S3[Radiology referrals]
    S4[Registration inbox]
    S5[Pharmacy Rx: needs-review]
  end
  subgraph Clinic["Clinic API"]
    C1["/encounters/:id/prescription/state|cancel"]
    C2["/clinical/lab-orders"]
    C3["/clinical/radiology-referrals"]
    C4["/registration/submissions"]
  end
  subgraph Kiorex["Kiorex platform API"]
    K1["/me/vault, /me/prescriptions/:id/pharmacy"]
    K2["/me/lab-orders, /me/wallet"]
    K3["/me/imaging/referrals, /imaging/*"]
  end
  subgraph Patient["Kiorex patient app"]
    P1[Record detail: eRx state, validity, pharmacy choice]
    P2[Lab orders, compare, wallet]
    P3[Imaging: referrals, centres, booking]
  end
  S1 --> C1 -->|PrescriptionIssued / Cancelled| K1 --> P1
  S2 --> C2 -->|LabOrderIssued| K2 --> P2
  S3 --> C3 -->|RadiologyReferralIssued / Cancelled / Superseded| K3 --> P3
  S4 --> C4
  K1 -->|patient's pharmacy choice| S5
```

## Patient pharmacy choice (what the patient sees)

```mermaid
sequenceDiagram
  participant P as Patient app
  participant K as Kiorex API
  participant Ph as Chosen pharmacy
  P->>K: GET /me/prescriptions/:id/pharmacy
  K-->>P: eligible pharmacies, chosen, canChange, dataShared
  P->>P: sheet "Confirm what is shared" (4 items)
  P->>K: PUT .../pharmacy {partnerId, pharmacyId, acknowledgedShare:true}
  K->>Ph: PrescriptionIssued (relay)
  K-->>P: handoff WAITING, then DELIVERED
  Note over P,K: change allowed only while nothing was dispensed (RX_ALREADY_DISPENSED blocks)
```

## Sync matrix

Legend: **Done** = implemented and unit tested in this change or already present. **Gap** = backend exists, app work remains. **Backend** = needs a backend decision or build first. n/a = not an app surface.

| Feature (backend) | Kiorly staff | Kiorex patient | Notes |
|---|---|---|---|
| Sign in with Kiorex Passport (OIDC + PKCE) | Done | Done | already present; RP-initiated logout on both |
| eRx: sign, QR, verify | Done | Done | |
| eRx cancel by prescriber | **Done** (signed tab, closed reason codes, offline refuses) | **Done** (red banner, QR hidden) | `clinic.erx.*`, `rx.*` |
| eRx supersede (replaced by newer) | **Done** (versions list, "amended, sign again") | **Done** (banner "replaced by a newer prescription") | |
| eRx configurable validity | n/a (server decides) | **Done** (valid-until badge, days-left under 7, expired state) | validity itself is a Clinic setting |
| eRx amend by prescriber | Gap: re-sign exists, no amend editor on phone | n/a | amending stays on the web; the phone shows "sign again" |
| Pharmacy choice by patient | n/a | **Done** (list, share confirmation, change, hand-off state, closed error set) | flag `kiorex.pharmacy_orders` |
| Pharmacy "needs review" after cancel/replace | Done | n/a | `57ee97f` |
| Pharmacist confirms unstated quantity (P1) | Done | n/a | `0b796f0` |
| Lab orders (issue, amend, cancel, repeat, critical ack) | Done | n/a | `4efddc7` |
| Lab orders for the patient (list, compare labs) | n/a | Done | working-tree edits by another session left untouched |
| Lab results, wallet, shares, trends | n/a | Done | |
| Radiology referrals (draft, issue, amend, cancel) | **Done** | n/a | `/clinical/radiology-referrals`, verified prescriber and consent gates |
| Radiology referrals for the patient | n/a | **Done** (list, states, priority, expiry) | |
| Imaging marketplace (centres, services, slots, book, cancel) | n/a | **Done** (referral required, no price, no payment) | flag `kiorex.radiology_bookings`, launch-locked |
| Imaging report release | n/a | **Done** (badge "report ready"); report opens from the record vault | |
| Patient identity: QR self-registration inbox | **Done** (match, link, create, reject) | n/a | web page `/register/:token` is the patient surface |
| Patient identity: register-wizard match panel, NID decode | Gap: staff phone has no create-patient wizard | n/a | web only |
| Patient identity: voice, ID and insurance-card drafts | Gap | n/a | needs the document-text provider live (mocked today) |
| Health Passport (dynamic QR, grants) | n/a | Done (`settings/passport`) | |
| Dental care type in marketplace | n/a | **Done** (`DENTAL`, icon, EN/AR) | shown only while `dental.marketplace` is ON |
| Dental module in staff app | Done (flag `dental.staff_app`, default off) | n/a | `0a05f50` |
| Contracts / API types | Clinic client has no generated contracts | **Done**: patient app API types regenerated from the current spec | staff app calls are hand-typed per module |
| EN/AR, RTL, Western digits | Done | Done | parity tests added for every new string block |
| Light and dark | Done | Done | |
| Push for new events (radiology, pharmacy hand-off) | Gap | Gap | needs backend push keys per event; payload shape not published |
| Offline | Reads cached; clinical writes refuse | Reads online | by design |

## Contract and client versions

- `@kiorex/contracts` is 1.21.0 (1.19.0 added the radiology referral events). Neither app imports the package: they speak HTTP. The patient app's `openapi/kiorex-api.v1.openapi.json` and `src/api/schema.d.ts` are regenerated from `kiorex-platform/apps/api/openapi` (it had drifted: no `rxState`, no `DENTAL`, a required continuity header).
- The staff app has no generated client; each module owns its types and error classification (`labOrders.ts`, `radiologyReferrals.ts`, `erx.ts`, `registrations.ts`).
- App versions stay `0.1.0` (pre-store; the store build number is set at release).

## Verification

- Patient app: `tsc` clean, Jest 42 suites, plus `imaging-erx.test.tsx`.
- Staff app: `tsc` clean, Jest 65 suites (552 tests), plus `clinic-radiology-erx-registrations.test.ts`.
- iOS Simulator (iPhone 17e, Debug dev client of the patient app, offline fixtures `EXPO_PUBLIC_MOCK=1`, Arabic RTL): sign-in with Passport (mock session), Services > Imaging card, imaging referrals (ready, booked urgent, replaced), booking flow centre > scan > time > confirm (referral flips to "booked", appointment confirmed), prescription with validity and QR, pharmacy choice > "confirm what is shared" sheet > sent (hand-off "on its way"), cancelled prescription (red banner, no QR, list badge). Screenshots: `_docs/mobile/screenshots-2026-11-30/`.
- Not run: the staff app on the simulator (every staff screen needs a live Clinic API, and the Clinic stack on this machine is the founder's, which this task must not touch). Its three new screens are covered by 11 screen tests (render, EN and AR, real request bodies, offline refusal, error classification) in `clinic-radiology-erx-registrations-screens.test.tsx`. English and in-app dark mode were not captured on the simulator (the app's theme is a user preference, default light; the theme and RTL suites cover both).
- Not run: the Playwright suites (`e2e-web` of both apps) need the full local stack with seeded Passport and Clinic data, which belongs to other running sessions.
- Fixed on the way: dates and numbers showed Arabic-Indic digits on the simulator (Hermes ignores `-u-nu-latn` for dates), against the Western-digits decision; both apps now normalise in `lib/format.ts` (`westernDigits`).

## Backend gaps this audit found (not app work)

1. `GET /me/prescriptions/:id/pharmacy` is excluded from the shared OpenAPI file, so the patient client types it by hand. Publish it.
2. The imaging endpoints answer `additionalProperties: true` in OpenAPI; real shapes are in code only.
3. No patient-facing push for "referral cancelled/replaced" or "pharmacy received it".
4. A closed reason code for "patient chose another pharmacy" is still open (see handoff section on eRx P2-5).
