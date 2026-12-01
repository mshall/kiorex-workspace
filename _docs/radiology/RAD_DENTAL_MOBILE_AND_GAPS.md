# Radiology and Dental: mobile coverage and the "world class" gap list (1 Dec 2026)

> **Update 1 Dec 2026 (completion pass).** Superseded where it disagrees: the patient app now has Radiology results (list, report, verification code, viewer link, share, EN/AR RTL) on a read-through platform proxy, tested with a mock port (jest 382 in the patient app, 27 platform tests for imaging). The Dental patient plan, visits, recalls and "ask for a visit" screens were built by the Dental completion (`../dental/DENTAL_COMPLETION_REPORT.md`). The staff app's Dental screens were re-pointed to the Dental API. Both apps were run on the iOS simulator against the local Radiology and Dental APIs (staff) and in fixture mode (patient): `../mobile/APP_SYNC_MATRIX_2026-12-01.md`. The rows below are the 1 Dec morning state.


Honest status. BUILT means code and tests exist in the repo; nothing here is deployed, and nothing has been validated with real devices, real PACS or real clinicians.

## Mobile coverage today

| App | Radiology | Dental |
|---|---|---|
| **Staff app (`kiorly`, `com.kiorly.app`)** | **BUILT (1 Dec):** own product (dev sign-in), bootstrap-driven tiles, day schedule per equipment with reception actions, technician actions, report editor (save, peer review, sign, release), critical results with acknowledge, EN/AR, 28 Radiology tests (Jest only, not run on a device). Earlier: Clinic radiology referrals (issue, amend, cancel). | **BUILT (1 Dec):** own product (dev sign-in), bootstrap-driven tile, lab work orders list (read only), EN/AR, 5 tests. Earlier (Clinic-fronted, fixture-tested only): chairs, odontogram, sterilization pack check. |
| **Patient app (`kiorex-platform/apps/mobile`)** | BUILT earlier: referrals, verified-centre marketplace, bookings, cancel (flag `kiorex.radiology_bookings`, launch-locked). **Missing:** released reports and images for the patient. | **Missing entirely:** no dental listing, no plan view, no booking category. |

Backend for both: `GET /v1/mobile/bootstrap` (modules from permissions, flags and entitlements; everything off until the vertical is enabled), and a dev-only `POST /v1/auth/dev-login` that is not mounted when `NODE_ENV=production`. Production sign-in is Kiorex Passport OIDC (not integrated yet: needs the Passport client).

## Defects found

1. **The staff app's existing dental screens call `/dental/...` on the Clinic API, which has no such routes** (grep of `clinics-management/apps/api/src`). They are fixture-tested only and cannot work against a real backend. Fix: re-point them to the Dental API (product `dental`) with the matching response shapes.
2. The Dental API has no web workspace at all (Radiology has one). Dentists and assistants have no UI except the three Clinic-fronted screens above.

## Gap list (to make both verticals world class)

| # | Item | Vertical | Status |
|---|---|---|---|
| 1 | Re-point staff-app dental chart, chairs and pack check to the Dental API; add periodontal chart and treatment plan screens | Dental | Not built |
| 2 | Dental web workspace (exams and odontogram, perio, plans with consent, chairs, sterilization, lab orders, imaging requests) with axe tests in EN/AR | Dental | Not built |
| 3 | Patient app: released radiology reports and image access (needs a platform proxy of released reports and a contract event) | Radiology | Radiology API **BUILT 1 Dec** (`/v1/me/reports*`, image token, notifications); platform proxy and app screens not built (`RAD_PRODUCT_ARCHITECTURE.md` section 8) |
| 4 | Patient app and marketplace: dental listing, plan view, booking | Dental | Not built (marketplace de-duplication rule exists in the domain) |
| 5 | Radiology web: drag-to-reschedule calendar, embedded OHIF pane in the report editor, per-centre report templates, peer review, dictation, sealed PDF with public verification | Radiology | **BUILT 1 Dec** except an embedded viewer pane and dictation (see `RAD_COMPLETION_REPORT.md`) |
| 6 | Production auth: Kiorex Passport OIDC for both APIs and the staff app | Both | Blocked: Passport client |
| 7 | Replace the Node HTTP servers with NestJS and Prisma (ADR-075 deviation) | Both | Decision needed: large, regression risk, no user-visible gain |
| 8 | Real equipment, PACS, dental sensors, clinical review of screening and perio thresholds, counsel on consent | Both | External |
| 9 | Insurance engine for dental plans | Dental | Phase 1 port only |
