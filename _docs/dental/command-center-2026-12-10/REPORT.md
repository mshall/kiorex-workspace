# Kiorly Dental: Clinical Command Center (10 December 2026)

Evidence labels: BUILT, FIXTURE_TESTED (automated tests on synthetic data), DEPLOYED, UNVERIFIED. Nothing here is a clinical, regulatory or device certification.
Product notes (parts, rules, rollback): `kiorly-dental/docs/clinical-command-center.md`.

## 0. Gates (master prompt section 15)

Delivered as `kiorly-dental` commit `33db213`: CI passed and Deploy to kx-test succeeded (DEPLOYED to the test site; not opened by hand there, so behaviour on the test site is UNVERIFIED).

| Gate | Result | Evidence | Open |
|---|---|---|---|
| 0 Baseline and fidelity | partial | audit below, reference build screenshot, licence check | reference interaction and film frames not captured; no baseline load time of the old screen |
| 1 Shared UI and dashboard | passed with limits | browser test, screenshots | no saved layouts; no real devices; reduced motion only in CSS |
| 2 Resource scheduling | done in the second pass | downtime, time zone, day, week and month, 14 chairs in 2 branches, drag and form move, existing concurrency tests | none known |
| 3 Chart and workspace | done, review pending | selection test, existing chart tests, generic 3D teeth | clinical review |
| 4 Sterilization | done except a real device | load, results, unload, optional unload gate, read-only device port with no adapter | the practice's SOP; device approval |
| 5 Plans, recall, messaging | partial | `dashboard.e2e.test.ts` | no approved follow-up template; quiet hours UNVERIFIED; no recall reuse fixture |
| 6 Integration and release | partial | CI, stack test, tenant and route sweeps | screen reader, Safari, Firefox, load, 2560 wide |

## 1. Capability and gap matrix

Status: **present** (existed, checked), **improved**, **new**, **partial**, **blocked**, **out of scope**. All new and improved rows are FIXTURE_TESTED unless noted.

| Capability | Before | After | Status | Priority of rest / owner |
|---|---|---|---|---|
| Home screen | counters and a visit table | command center: schedule, patient, plans, sterilization, recall, by role | new | none |
| Chair timeline | schedule columns, calendar page | per-chair timeline, day/week/month, search, type and branch filters, list view, drag or form move, maintenance, delay and chair-time figures | new | none |
| Booking on a chair under maintenance | accepted | refused and not offered as a free slot | improved | none |
| Clinic time zone | "today" and day limits partly UTC or browser time | clinic zone on server, schedule, calendar, home, command center, reports and patient overview | improved | none known |
| Selected patient card | none | alerts, chart, steps, next visit, visit actions; stale answers discarded | new | none |
| Odontogram | present (surfaces, mixed dentition, keyboard, sign and amend, 3 numbering systems) | plus visit teeth marked, patient right/left, table equivalent, deep link, "No findings recorded" | improved | clinical review of wording; dental lead |
| 3D tooth view | none | 28 generic permanent teeth (BodyParts3D, CC BY 4.0) in a small WebGL viewer, linked to the chart | new | not patient anatomy; no third molars or primary teeth; the private anatomy engine's code is not used |
| Treatment steps | plan state machine | shown from real item states | present | none |
| Plan pipeline and follow-up | plans list | accepted value (money only with a money or planning permission), status bar, waiting list, follow-up with opt-in and cooldown, sent through the hub's recall template | new | that template speaks of a check-up; own wording would be a founder and legal decision |
| Sterilization | cycles, packs, policy release, failed-indicator recall | running loads, results, named unload, optional unload gate, device status port | improved | no device adapter; facility owner |
| Recall | opt-in reminders | overdue queue, preview and confirm for bulk, cooldown, cancelled when booked or closed, held outside opening hours (simulated sender), unlinked patients said up front when the hub sends | improved | delivery status comes from the sender |
| Recall reuse outside dental | dental domain | unchanged | partial | no second consumer fixture for recall; minor, engineering |
| Widget layout saved per person | none | hide and reorder cards, saved per person on the server | new | none |
| Standalone, connected, surgical boundaries | present | unchanged | present | none |
| Many chairs, several branches | not tested | 14 chairs in 2 branches, natural chair order, branch filter; timeline in about 0.4 s on the test server | tested | no production-size load test |
| Screen reader, real phones and tablets | not tested | accessibility tree read and axe pass; iPhone Safari in the iOS Simulator | partial | VoiceOver by a person, physical devices, iPad, Android, Firefox: UNVERIFIED |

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

Not covered: physical devices, VoiceOver or other screen reader by a person, iPad, Android, Firefox, desktop Safari, live messaging or payments (none was sent), load testing.

### Second pass (10 December 2026)
- Added: month view, drag and form move, saved cards, branch filter, sterilizer load and unload, 3D teeth, hub follow-up, optional chart-read restriction.
- Fixed on the way: the General settings form was rejected by the server (opening hours, time zone, recall intervals and reminders were not in its allowed list); the Arabic logo was cut off on narrow phones; chairs sorted "10" before "2"; reports and command center used UTC days.
- iPhone Safari (simulator, iOS 27.2): home in English and Arabic, chart, 3D rotation and tooth pick by touch. Finger drag of a visit was not tried there (the phone shows the list view).
- Screenshots: `cc-month.png`, `cc-14-chairs.png`, `cc-2560.png`, `t3d-front.png`, `t3d-upper.png`.

## 6. Release and rollback
Push to `kiorly-dental` main: GitHub Actions `ci`, then Deploy to kx-test (both succeeded for `33db213`). No production deploy. Rollback: revert the commit (no migration in either pass). Smoke test on the test site: open Today in both languages, select a visit, try to book a chair under maintenance (refused), open the recall preview and cancel.

## 7. Needs a person
1. Dental lead: review chart wording and the sterilization card against the practice SOP.
2. Founder and legal: whether plan follow-up needs wording of its own; rights to the Ivory source if anyone wants to reuse it.
3. A person: VoiceOver pass and a pass on a physical phone and tablet.
