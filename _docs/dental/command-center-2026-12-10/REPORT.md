# Kiorly Dental: Clinical Command Center (10 December 2026)

Evidence labels: BUILT, FIXTURE_TESTED (automated tests on synthetic data), DEPLOYED, UNVERIFIED. Nothing here is a clinical, regulatory or device certification.
Product notes (parts, rules, rollback): `kiorly-dental/docs/clinical-command-center.md`.

## 0. Gates (master prompt section 15)

Delivered as `kiorly-dental` commit `33db213`: CI passed and Deploy to kx-test succeeded (DEPLOYED to the test site; not opened by hand there, so behaviour on the test site is UNVERIFIED).

| Gate | Result | Evidence | Open |
|---|---|---|---|
| 0 Baseline and fidelity | partial | audit below, reference build screenshot, licence check | reference interaction and film frames not captured; no baseline load time of the old screen |
| 1 Shared UI and dashboard | passed with limits | browser test, screenshots | no saved layouts; no real devices; reduced motion only in CSS |
| 2 Resource scheduling | partial | downtime, time zone, day and week, existing concurrency tests | month view, more than 4 chairs, several branches, drag on the timeline (moving a visit stays on the calendar page) |
| 3 Chart and workspace | partial | selection test, existing chart tests | 3D view blocked; clinical review |
| 4 Sterilization | partial | existing release and recall tests, record-only card | unload and device steps need SOP and device approval |
| 5 Plans, recall, messaging | partial | `dashboard.e2e.test.ts` | no approved follow-up template; quiet hours UNVERIFIED; no recall reuse fixture |
| 6 Integration and release | partial | CI, stack test, tenant and route sweeps | screen reader, Safari, Firefox, load, 2560 wide |

## 1. Capability and gap matrix

Status: **present** (existed, checked), **improved**, **new**, **partial**, **blocked**, **out of scope**. All new and improved rows are FIXTURE_TESTED unless noted.

| Capability | Before | After | Status | Priority of rest / owner |
|---|---|---|---|---|
| Home screen | counters and a visit table | command center: schedule, patient, plans, sterilization, recall, by role | new | none |
| Chair timeline | schedule columns, calendar page | per-chair timeline, day/week, search, type filter, list view, maintenance, delay and chair-time figures | new | month view not built; minor, product |
| Booking on a chair under maintenance | accepted | refused and not offered as a free slot | improved | none |
| Clinic time zone | "today" and day limits partly UTC or browser time | clinic zone on server and schedule, calendar, home | improved | other pages not audited; minor, engineering |
| Selected patient card | none | alerts, chart, steps, next visit, visit actions; stale answers discarded | new | none |
| Odontogram | present (surfaces, mixed dentition, keyboard, sign and amend, 3 numbering systems) | plus visit teeth marked, patient right/left, table equivalent, deep link, "No findings recorded" | improved | clinical review of wording; dental lead |
| 3D tooth view | none | stated as unavailable | blocked | the anatomy engine is private and owned elsewhere; founder |
| Treatment steps | plan state machine | shown from real item states | present | none |
| Plan pipeline and follow-up | plans list | accepted value (money only with a money or planning permission), status bar, waiting list, follow-up with opt-in and cooldown | new | hub-primary mode has no approved template, so follow-up is refused there; major, founder and legal |
| Sterilization | cycles, packs, policy release, failed-indicator recall | readiness card from records only | present + new view | running cycle, unload step and device link need an approved SOP and device; major, facility owner |
| Recall | opt-in reminders | overdue queue, preview and confirm for bulk, cooldown, cancelled when booked or closed (repeats were unlimited before) | improved | quiet hours: UNVERIFIED; delivery status comes from the sender |
| Recall reuse outside dental | dental domain | unchanged | partial | no second consumer fixture for recall; minor, engineering |
| Widget layout saved per person | none | role presets only | partial | the shared dashboard engine is React and this app has no build step; product |
| Standalone, connected, surgical boundaries | present | unchanged | present | none |
| Many chairs (more than 4), several branches | not tested | not tested | UNVERIFIED | engineering |
| Screen reader, real phones and tablets | not tested | not tested | UNVERIFIED | before pilot use; engineering |

Release eligibility: the change is eligible for the test site. Production and per-practice `dental.enabled` stay under their existing gates.

## 2. Source-to-target inventory (Ivory Dental reference)

The purchased archive has no licence file (its README credits the author; fonts are Geist under OFL, icons Tabler under MIT). Rights to publish its source in a public repository are not confirmed, so **no vendor source, asset, font, icon, photo or CSS was copied**. Only layout ideas were re-implemented.

| Reference | Taken as an idea | Kiorly implementation | Not taken, and why |
|---|---|---|---|
| Chair timeline with a now marker and legend | yes | `widgets/timeline*.js`, `schedule-card.js` | clinician photos (no such data), fixed 4 chairs |
| "In chair" patient card with tooth row and step pills | yes | `patient-card.js` with the existing odontogram | photo, "minutes left" (no real source), preset procedure steps |
| Accepted-value plan card with nudge list | yes | `plans-card.js` | month trend percentage (no agreed definition) |
| Dark autoclave panel with countdown, pressure, phases | no | `steril-card.js` shows records | all live telemetry: no device is connected and time must never release a load |
| Recall list with month ticks and bulk send | yes | `recall-card.js` | one-click bulk send without preview |
| Cream frame, black buttons, Geist, entry motion | no | Kiorly tokens (accent `#3730A3`), Tajawal/Jost, shared paper cards, light and dark, RTL | vendor visual identity |

A side-by-side image against the vendor build was produced for the founder and is deliberately not committed (public repository).

## 3. Architecture

- No new service, engine, table, migration, event or flag. The static staff app calls the Dental API; row-level tenant security is unchanged.
- New read routes: `GET /v1/dashboard/plans`; `GET /v1/calendar` now takes `days` and returns figures, teeth and waitlist counts. New writes: `POST /v1/plans/:id/follow-up`, `POST /v1/recall-reminders` (at most 100). Both pass the existing route-policy and tenant-isolation sweeps.
- New server modules: `clinic-time.ts`, `day-figures.ts` (pure), `plan-pipeline.ts`. New config `followUpCooldownDays` (default 7).
- Permissions are the existing ones; follow-up and reminders need front desk, plan, assist or admin.
- Reuse: the timeline layout and view carry no dental words and are tested with a meeting-room fixture (`test/timeline-layout.test.ts`). The widget shell is generic. The recall and sterilization cards are dental-specific.

## 4. Visual evidence
`screenshots/`: English and Arabic, light and dark, 1440, 1280, 1024 and 375 wide, plus the bulk reminder preview. All data is synthetic. No video was made.

## 5. Test report

Local, macOS, Node 24.15.0, PostgreSQL on a private local port, Playwright Chromium, axe-core. Machine heavily loaded, so timings are indicative.

| Command | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run test:unit` | domain 54/54; architecture 27 pass, 1 skipped, 1 fail: the contracts pin check compares with a newer local `kiorex-contracts` checkout (1.82.0 against a pin of 1.73.0). CI has no checkout and skips it. Not caused by this change |
| `KX_REQUIRE_BROWSER=1 npm run test:integration` | 262 pass, 0 fail, 1 skipped |
| `E2E_ADMIN_URL=... npm run e2e:stack` | 5/5 |
| `npm run compat:pay` | pass |

New tests: `test/dashboard.e2e.test.ts` (downtime, clinic-day figures, plan pipeline permissions and tenant isolation, follow-up and recall guards), `test/timeline-layout.test.ts`, one browser test in `web.e2e.test.ts` (selection without cross-patient leakage under a delayed answer, week and list views, check-in and seat, bulk preview, axe WCAG 2.2 A/AA, strict CSP, no page overflow at 1920, 1440, 1280, 1024, 768, 375 and 320 in the language and theme mix of the test; the browser test was rerun after the last sizes were added).

Metrics: 9 API requests and about 0.4 s to the first timeline on the local test server (the old home screen made 2 requests; its load time was not measured). New page scripts and styles are about 15 KB gzipped. Bundle, memory and rendering were not otherwise measured.

Not covered: real devices, screen readers, Safari and Firefox, 2560 wide, live messaging or payments (none was sent), load testing, more than 4 chairs, month view.

## 6. Release and rollback
Push to `kiorly-dental` main: GitHub Actions `ci`, then Deploy to kx-test (both succeeded for `33db213`). No production deploy. Rollback: revert the commit (no migration). Smoke test on the test site: open Today in both languages, select a visit, try to book a chair under maintenance (refused), open the recall preview and cancel.

## 7. Needs a person
1. Dental lead: review chart wording and the sterilization card against the practice SOP.
2. Founder and legal: an approved plan follow-up message template for the messaging hub; rights to the Ivory source if anyone wants to reuse it.
3. Founder: decide whether the 3D tooth view is wanted from the private anatomy engine.
