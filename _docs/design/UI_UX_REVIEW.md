# UI/UX review findings (28 Nov 2026)

Findings from the 28 Nov 2026 reviews of the Kiorex, Passport, landing and CDO surfaces. Check the current build before acting on any item: several were fixed afterwards.

> Consolidated 1 Dec 2026 from 6 documents (see `_docs/DOC_MAP.md`). Status labels in each part are unchanged; the earlier files stay in git history.

## Contents of this document

1. UI review (Q9, 20 Nov 2026)
2. UI/UX, accessibility, RTL and responsive review, all Kiorex and Kiorly web surfaces (28 Nov 2026)
3. Chief Design Officer review: Kiorex and Kiorly, all surfaces (28 Nov 2026)
4. UI/UX review: Kiorex landing, entry and onboarding (28 Nov 2026)
5. UI/UX review: Kiorly landing page (test.kiorly.com), 28 Nov 2026
6. Passport sign-in, create account and Go back: design review (28 Nov 2026)

---

## UI review (Q9, 20 Nov 2026)

_Former file: `_docs/UI_REVIEW.md`_

Method: built-in browser against the live local stack, real logins from `TEST_DATA.md` (the browser profile was already signed in as the e2e patient `+201000000001`).
Honest limits: the browser pane was not displayed for most of the session, so screenshots timed out after the first one; screens were reviewed through page text /
accessibility tree (which still catches empty, untranslated and broken states) plus one visual check (patient home, Arabic RTL, dark). The Kiorly Clinic/Nurse web
(`:5174`) navigation was refused by the browser tool, so it was NOT walked by hand: it is covered by its Playwright specs
(`clinics-management/apps/web/e2e/*`, incl. the nurse solo/agency/safety/MAR/lab specs, RTL + axe). Ops console (`:5181`) showed "No access" for the signed-in patient
(correct role guard); the ops pages are covered by `kiorex-platform/apps/ops` unit tests + the ops e2e specs. Role-by-role manual walk with screenshots is still open.

| Area | Screen | Finding | Severity | Status |
|---|---|---|---|---|
| Patient web | Home (AR, dark, RTL) | Renders correctly, nav mirrored, hero + specialty chips | - | OK |
| Patient web | Search, doctor cards | Home-visit coverage showed raw district slugs ("mansoura", "nasr-city") in Arabic | medium (untranslated) | FIXED `apps/web/src/lib/districts.ts` used in DoctorCard + DoctorProfile |
| Patient web | Search (home nursing) | Same slugs in the HOME district filter options and care-plan list | medium | FIXED (ResultsPage, CarePlansPage) |
| Patient web | Records (vault) | System-created records were titled in English ("Lab report", "Visit summary", "Prescription") under an Arabic UI | medium | FIXED: localized kind label (`recordTitle`) |
| Patient web | Records | Dozens of identical "Lab report" rows | low | Data artefact of repeated e2e runs (every lab golden path releases a report for the e2e patient); not a UI defect |
| Patient web | Pharmacy / Lab / Services | "Awaiting approval" cards after the e2e run revoked the dev gate evidence; copy is clear, existing data untouched | - | Expected (re-run `scripts/seed-all.sh` restores the dev gate rows) |
| Patient web | /login | 404 page ("page not found" + home link) | low | Not a route (sign-in is the Passport redirect); the 404 is well formed |
| Patient web | My bookings / Account / Waitlist / Care plans | Loaded, AR copy complete, account has Addresses / Care plans / Family / Consents / Devices tabs; empty states present | - | OK |
| Mobile (Expo web) | Sign-in | Loads; English copy, emergency number shown | - | OK (home flows covered by 111 jest tests) |
| Pharmacy | Dashboard | KPIs render (EN) | - | OK |
| Lab | Dashboard | KPIs render (AR, RTL) | - | OK |
| Passport | /account | Sign-in landing in Arabic | - | OK |
| Ops | `/` | "No access" for a patient token | - | OK (role guard) |
| Kiorly Clinic / Nurse | all | Not walked (see limits) | - | OPEN: needs a displayed pane |
| All | Dark mode / RTL on key pages | Verified on patient home (visual) and by `rtl.spec.ts` (Playwright) | - | OK |

Larger items to schedule (not done here): mobile app push registration UI (API exists: `POST /me/devices`); Passport UI list of sent invitations with a revoke
button (API exists: `GET /api/orgs/:id/invitations`); a per-visit cash screen for home visits.

### Q11 UI/UX pass: Kiorex patient web + Ops console (20 Nov 2026)

Screenshots (before/after, AR+EN, light+dark; 1280x860 / ops 1360x860, plus 390 px mobile home): `_docs/ui-review/kiorex-web/` and `_docs/ui-review/kiorex-ops/`
(`before-*` = pre-Q11, `after-*` = final). Regenerate with `TAG=after npx playwright test e2e/ui-review/shots` in each app (not an assertion suite).
Key pairs: web home, search, doctor profile, records, services, account, landing (signed out), not-found, mobile home; ops flags, orders, providers, finance, safety, held deposits.

| Area | Change | Status |
|---|---|---|
| Brand | Old indigo-X logo replaced by the founder artwork (lockup / mark / wordmark, colour + inverse for dark) via the vendored `_brand` kit; favicon, apple-touch, PWA icons, OG tags | DONE |
| Tokens | CSS vars, shadcn HSL bridge and Tailwind preset generated from `_brand/tokens.json`; designed dark theme (not inverted); Arabic line-height 1.7, no tracking on Arabic headings | DONE |
| Primitives | `PageHeader`, `StatCard`, `StatusChip`, `FormField`, `Stepper`, `StateArt` (chevron+pulse illustration) in `src/components/kit.tsx`; 13 web pages migrated to `PageHeader`; ops `PageHeader`/`StatTile`/`DataTable` rebuilt on them | DONE |
| States | Empty / error states use brand illustration (no stock art); success variant used on booking confirmation | DONE |
| Booking flow | Stepper on checkout (Choose time > Confirm > Done), confident confirmation moment on the appointment page after a booking (`booking-confirmed`) | DONE |
| Motion | route enter (`kx-page`), button press feedback, card hover lift, eased 150-250 ms, pulse draw-in; all reduced-motion safe | DONE |
| Forms | native `select` restyled (chevron, RTL-mirrored), inputs rounded/hover states, market select no longer clips | DONE |
| Ops tables | sticky header, calm hairline rows, vertical-centre cells, sticky action column in flags (actions were off-screen), compact `sm` buttons (36 px) for dense consoles, dates no longer wrap or show a stray leading comma in Arabic, scroll regions keyboard-focusable | DONE |
| Badges | `secondary`/`destructive` are now soft tints (calmer status columns); coral still never used for errors | DONE |
| A11y | axe (wcag2a/aa, 21aa) on 8 web + 7 ops screens in AR+EN x light+dark: 0 serious/critical. Fixed `/account` dl and `/pharmacy` radiogroup list structure, dark nav-active contrast, scrollable-region focus | DONE |
| Not done | Doctor-profile/booking-slot visual redesign beyond tokens, bottom-sheet slot picker on mobile web, illustrated per-specialty icons | OPEN (P2) |

Test status: web vitest 112/112, ops vitest 32/32, tsc + eslint clean in both. Playwright (real stack): ops console/flag-toggle/pages-smoke pass; `console.spec.ts:46` (gate evidence form) and `home/home.spec.ts` safety console were already failing before this work (data-dependent: launch-gate rows revoked by earlier e2e runs; the `home/` and `verticals/` specs also need their own :4001 / isolated stacks); web `new-screens.spec.ts:27` expects locked services which the current data does not have. Re-run `scripts/seed-all.sh` / the isolated configs to exercise them.

### Q11 mobile (Expo) and Passport (agent b)
Screenshots: `_docs/ui-review/kiorex-mobile/` (before-* from the live 8081 app with Hoda `+201000001001`; after-* from the Expo web build in offline-mock mode on :8082, 390x844, light/EN and dark/AR) and `_docs/ui-review/passport/` (before-*/after-* on :4400 with demo personas; `idp-*` are the server-rendered sign-in pages from a fresh build).

| Area | Change | Status |
|---|---|---|
| Brand | `_brand` theme/logo/icons vendored in `apps/mobile/src/brand`; old X logo + hex palette replaced; Passport shows the PASSPORT lockup (light/inverse by theme); self-hosted Jost/Plex fonts | DONE |
| Expo UX | Large titles that collapse to a hairline bar, spring bottom sheet with grabber/drag-to-dismiss, press-scale + haptics, toasts, pulse-line loader, brand empty/error illustrations, animated pulse splash (reduced-motion aware), dark-mode logo | DONE |
| Push (Q9 follow-up) | Account > Notifications switch registers/removes this device via `/me/devices` (native token; web = opaque install id + browser permission); refresh on sign-in | DONE |
| Passport | Calm hero sign-in, sticky blurred top bar, new tokens, designed dark mode, coral focus ring, IdP pages restyled | DONE |
| Passport (Q9 follow-up) | Sent organisation invitations list in Manage members (status chip, masked phone, expiry) with confirmed revoke | DONE |
| Tests | mobile jest 115/115 + tsc; passport vitest 185/185, tsc, Playwright 19/19 (axe AR/EN, light/dark) | GREEN |
| Note | Brand `tokens.css` now needs `data-theme="auto"` on `<html>` for OS dark mode | applied in Passport |

### Q11 (agent c): Kiorly Clinic / Nurse, Pharmacy, Lab, docs portal
Walked with real demo logins via Playwright screenshots (`apps/web/scripts/ui-shots.mjs before|after`, EN light/dark + AR light) into `_docs/ui-review/{kiorly-clinic,kiorly-nurse,pharmacy,lab}/`. This closes the Q9 "Kiorly Clinic / Nurse not walked" item.
| App | Finding | Status |
|---|---|---|
| Lab | Sidebar/navigation invisible on desktop in Arabic (RTL `translate-x-full` beat `lg:translate-x-0`) | FIXED (`max-lg:` variants) |
| Pharmacy | axe: success chip contrast, decorative SVG role=img without name | FIXED (darker success/warning tokens, `Pulse` is aria-hidden); axe EN+AR green |
| Clinic/Nurse | axe: unlabelled front-desk clinic select, icon-only header buttons on phones, scrollable table not focusable, rose text 3.7:1 in dark | FIXED; `scripts/axe-check.mjs` CLEAN on 9 pages, EN/AR, light/dark |
| Clinic | Appointment statuses used saturated orange/blue/violet fills | FIXED: soft semantic chips (coral never means error) |
| Clinic | Legal banner took ~100 px on phones | FIXED: documents collapse on mobile |
| All | Old blue/teal Inter palette + old X logos | Replaced by Kiorly by Kiorex tokens, lockup, Jost / IBM Plex Sans Arabic (self-hosted) |
Known: pre-existing e2e failures unrelated to UI (clinic `theme.spec`/`fs02` fail identically on the base commit; pharmacy `golden-flow` needs the dev Kiorex client key, HMAC "unknown client key").

#### Q11 P2: patient web signature screens (20 Nov 2026)

Before/after in `_docs/ui-review/kiorex-web/` (`p2-before-*`, `p2-after-*`; desktop 1280 and 390 px, AR+EN, light+dark; regenerate with `TAG=p2-after FLOW=1 npx playwright test e2e/ui-review/p2-shots.spec.ts`).

| Screen | Change | Status |
|---|---|---|
| Landing / Home | Hero with instant search (query, specialty, area, date), brand-mark art with proof chips, proof band, how-it-works with a pulse line drawing between steps; signed-in home gets greeting hero, appointment ticket, quick access, recent doctors | DONE |
| Search | Rich doctor cards (seal, rating, fee, deposit/home chips, next slots as tappable chips labelled Today/Tomorrow), sticky toolbar (count, list/map toggle, sort, filters), shimmer skeletons shaped like the cards; map view is an honest "coming soon" placeholder with per-area counts | DONE |
| Doctor profile | Editorial header, credentials/verification, clinic info, review summary with distribution bars, policy (derived from the policy numbers when the clinic text is empty) before booking; slot picker redesigned (next available, week strip, time-of-day groups, timezone line); phones get a bottom bar + bottom sheet | DONE |
| Checkout | Stepper, hold countdown ring, patient card, payment summary with deposit transparency (fee at clinic, deposit after confirming, due now), consent rows, sticky confirm on phones | DONE |
| Confirmation | Animated check + pulse draw, add-to-calendar, directions, call, what-to-bring (generic list). Fixed a race that dropped the `justBooked` state, so the moment now shows reliably | DONE |
| Appointment / lists | Date block, connected timeline with the current step pulsing and upcoming steps outlined; vault grouped by month with kind-tinted tiles; services/pharmacy/lab cards share the interactive-card finish | DONE |
| Fixes | Header overflowed at 390 px (language label now icon-only on phones); route changes scroll to top | DONE |
| Not done | Interactive map; per-specialty illustrations; deeper redesign of pharmacy cart / lab booking forms and the home-visit tracker beyond shared card finish; copy for consents/policy/what-to-bring remains draft pending legal/CMO | OPEN |

### Q11 Lab console: remaining pages + visual review of the collector/QC/critical work (20 Nov 2026)
Before/after in `_docs/ui-review/lab/` (`q11e-before-*` / `q11e-after-*`, plus `q11e-a1..a4` iteration shots; desktop 1440 and 390 px, EN/AR, light/dark; regenerate with `node apps/web/scripts/ui-shots.mjs <tag>`, `SHOTS_ROLE=phleb ... "/phleb@2026-11-22"` for collector stops).

| Screen | Change | Status |
|---|---|---|
| Worklist | Queue filters with counts (needs action / to enter / to confirm / to validate / all), STAT-first ordering with STAT chip + accent, per-specimen progress, dense analyte rows, Enter-to-submit and focus moves to the next empty value, `/` focuses search, select-ready + bulk technical validation bar | DONE |
| Orders list | Search, status queue chips, source filter, server paging (25), STAT chip/row accent, test chips (+n), relative age, mobile cards, skeletons | DONE |
| Order detail | Progress timeline (ordered to released), patient meta, results table with abnormal count, report cards with in-page PDF preview, invoice VAT line, two-column layout | DONE |
| Accessioning | Scan-first hero, status queue chips with counts, search, STAT ordering, specimen dialog with real label preview (Code 128) + reprint count + keyboard Enter action | DONE |
| Release | Sign-off confirmation dialog (results summary, abnormal/critical counts, signatory), release dialog with side-by-side PDF preview + consent-gated channels | DONE (golden-flow spec updated for the new confirm step) |
| Reports PDF | Arabic patient/lab/test names render (IBM Plex Sans Arabic embedded, shaped, RTL word order); unit test; NH-LB-026 now partly done | DONE (full Arabic template still NEEDS_HUMAN) |
| Billing | Outstanding / paid / VAT stat cards, status chips + search, VAT line per invoice and in the payment dialog, mobile cards | DONE |
| Settings | RBAC matrix (grouped, sticky headers, check marks with sr text), staff avatars | DONE |
| Login / onboarding / patient link | Brand panel + role picker cards; onboarding sections with inline validation; patient result link with step indicator, OTP field, resend timer | DONE |
| Review: collector PWA | Arabic bidi bugs (phone number, address and time range rendered reversed) fixed with `bdi`; 40 px tap targets for address/phone; header link no longer wraps | FIXED |
| Review: QC chart | RTL axis labels collided with the series (SVG text-anchor flips under rtl) and the chart was unreadable at 390 px: now forced ltr geometry + horizontally scrollable region | FIXED |
| Review: critical page | Table clipped at 390 px: stacked alert cards with a 48 px acknowledge button | FIXED |
| Shell / dialogs | Modal focus trap + restore, body scroll lock, motion; logout is an icon on phones; destructive button contrast in dark | DONE |
axe (`node scripts/axe-check.mjs`): every console page + dialogs + signed-out pages, AR/EN x light/dark at 1280 and 390 px: CLEAN. Lab golden-flow Playwright (ports 3290/5291) green; web typecheck/lint/unit green.

### Q11e: Kiorly Pharmacy completion pass (20 Nov 2026)
Shots: `_docs/ui-review/pharmacy/q11e-<view>-<en|ar>-<light|dark>-<desktop|phone>.png` (1440 px and 390 px; regenerate with `node apps/web/scripts/ui-shots.mjs q11e [viewFilter]`). "Before" = the earlier `after-*` / `before-*` pairs in the same folder. Reviewed with the built-in browser (console, DOM metrics, 390 px overflow probe that found the receiving grid blow-out) plus high-resolution Playwright captures for visual checks.

| Screen | Change | Status |
|---|---|---|
| Catalogue | Rich rows (name, strength/form/pack, ingredient, flag chips with icons), search + segmented filter, select-page/selection bar, "showing x-y of n", price drawer = price hero + trend + price book + substitution group (best value, stock, delta %, expiry chip), phone layout collapses columns | DONE |
| Receiving | Two-column layout, scan field with icon, product search popover, per-line expiry chips and cold-chain badges, running totals + invoice variance, completeness chip, 390 px grid overflow fixed | DONE |
| Purchasing | Suppliers with credit-usage meter and over-limit state, PO status track + received progress, reorder bulk action, recall empty/danger states, tab icons + arrow-key navigation | DONE |
| Kiorex orders | KPI strip + view filter (New / In progress / Closed, in the URL), order card with state timeline, draining SLA bar, accept dialog with per-line quantities (partial flow), reject dialog with quick reasons, show-more | DONE |
| Reports | KPI tiles + hand-drawn SVG/CSS charts in brand ramps (daily sales columns, top sellers, stock retail vs cost, expiry stack, supplier balance vs credit limit), formatted/right-aligned tables, skeletons | DONE |
| Settings | Tab icons, avatar staff table, new Roles and access matrix (read-only mirror of the API role map), switches for marketplace opt-in, unsaved-changes bar | DONE |
| Login / Onboarding | Split brand panel (indigo-950 + pulse) and form; onboarding as a stepper with per-step state | DONE |
| Previous pages | Dashboard quick actions + calmer attention banners; POS pay dialog (due tile, amount/quick-cash layout, focus lands on the amount); Rx detail totals and numeric alignment; inventory numeric columns; dialogs become bottom sheets on phones; nowrap money/dates | DONE |
| A11y | axe (wcag2a/aa, 21aa) clean on all 10 routes + inventory tabs, EN/AR x light/dark (`e2e/a11y-rtl.spec.ts` 5/5). Fixed: login contrast flagged mid page-enter animation (animation now scoped to `#main`) | DONE |
Not done: bulk price import UI (API exists), per-line receiving PO matching, chart tooltips beyond native titles.

#### Q11 P3: service flows, states and specialty icons (patient web, 20 Nov 2026)

Before/after in `_docs/ui-review/kiorex-web/` (`p3-before-*`, `p3-after-*`; AR+EN, light+dark, 1280 and 390 px; regenerate with `TAG=p3-after npx playwright test e2e/ui-review/p3-shots.spec.ts`; signs in as Hoda and applies the DEV fixtures in `e2e/fixtures.ts` so every order / lab / video state is visible). The `p3-before-*` set was captured from the live stack before the edits (the EN runs of that batch overlapped the first edits, treat the AR set as the reference).
Reviewed in the built-in browser (landing how-it-works pulse, 390 px, AR dark) and through Playwright screenshots for the full matrix.

| Area | Change | Status |
|---|---|---|
| Primitives | `StatusBanner`, `SegmentedControl`, `Row` (receipt rows), `IconTile`, `Timeline` (live status) in `kit.tsx`; `OrderTracker` (`ProgressSteps`): horizontal / vertical, pulsing current step, terminal failure step | DONE |
| Pharmacy | 1-2-3 flow, pharmacy cards with pickup / delivery fee / prep chips, medicine cards with rx + stock + in-cart chips, pickup/delivery segmented control, receipt rows; phones get a bottom cart bar + bottom sheet | DONE |
| Orders | Order list rows, hero header, tracker, banners for rejected (auto-refund note), cancelled/refunded, partial review, ready; pay panel | DONE |
| Lab | Test cards (selectable, price, sample, prep), "show more" paging, collection segmented control, day strip + time chips, mobile summary bar + sheet; booking detail with result-ready banner / rejected / tracker | DONE |
| Video | Session cards with date block, waiting-room countdown + prep tips, designed mock room (brand mark, pulse, self-view tile, round controls, live timer), provider cards with specialty tiles | DONE |
| Home visit | Timeline tracker, assignee card, ETA banner, safety card with emergency action, family-share rows, address cards, public family link page | DONE |
| Waitlist / care plans / account | Live offer highlighted, expired offers collapsed, care-plan progress bars, account profile card, shortcut cards, localized relationships (son/daughter/...), consent rows with on/off chips, device icons | DONE |
| States | 404 with brand art + actions, offline banner + offline state (no more generic error when the browser is offline), error boundary framed, empty states use a tinted icon tile | DONE |
| Motion | How-it-works pulse line draws itself on scroll into view (desktop horizontal, phone vertical, mirrored in RTL), reduced-motion safe | DONE |
| Icons | `SpecialtyIcon` set (21 specialties, 24 px grid, 1.75 stroke, indigo body + ocean detail + one coral accent) in chips and doctor / video-provider cards | DONE |
| A11y | `e2e/ui-review/axe.spec.ts` now covers 15 pages (incl. 404) AR+EN x light+dark, order / lab / video / home-visit states, checkout, confirmation, the mobile cart / lab / booking sheets and the offline banner: 0 serious/critical | DONE |
| Tests | vitest 112/112, tsc + eslint (src, e2e) clean; Playwright new-screens fixed (awaiting-gate asserted through a DEV fixture instead of seed state) | GREEN |
Not done: interactive map, saved-address quick pick inside pharmacy/lab delivery forms, copy for consents/what-to-bring (draft pending legal/CMO). Known flaky, unrelated: `vault.spec.ts` follow-up reminder races on the list count (passes alone).


### Q11d: Kiorly Clinic + Nurse web, page-by-page redesign (round 2, 20 Nov 2026)
Screenshots: `_docs/ui-review/kiorly-clinic/` and `/kiorly-nurse/` (`r2-before-*` = start of round 2 (EN light, clinic); `after-*` from Q11c is the previous state for the others; `r2-after-*` = final, EN light/dark + AR light/dark). Regenerate with `TAG=r2-after node apps/web/scripts/ui-shots.mjs` (filters `ONLY`, `MODES`, `ROUTE`).
| Area | Change | Status |
|---|---|---|
| Shell | Quiet icon-only toolbar (help, density, theme, language, sign out) with titles, user chip with initial + role, slim one-line legal banner (documents collapse), compact one-row reporting period bar, single-row mobile header with 44 px targets | DONE |
| Power-user | `?` shortcut sheet, `g` + `d/p/a/b/e/r/k` navigation, `Shift+D` compact density (persisted), `N` quick-book on Appointments, patient search Enter opens first hit, keycaps on the front-desk board | DONE |
| Dashboard | PageHeader + quick actions, live "Today" strip (status-toned StatCards + flow bar), period KPIs and money cards with skeletons, onboarding card trimmed to the next 4 steps | DONE |
| Appointments | Status chips with dots, patient name over MRN, date over time, skeleton rows, brand soft event chips; Calendar gains Week and Day time-grids (overlap packing, now-line, sticky day header, click an empty half-hour to quick-book) | DONE |
| Front-desk board | PageHeader, tool pills, stat strip (waiting / in exam / free rooms / longest wait), ticket tiles, optimistic "Call", wait-time warning colour, room tiles | DONE |
| Patient 360 | Allergies as danger chips, vitals tiles, balance emphasis, formatted upcoming visits, skeleton; header card slimmer (avatar, age) | DONE |
| Encounter | Vitals grid with unit suffixes and proper labels instead of floating icons | DONE |
| Reports / Kiorex | Charts in brand ramps (`--kx-chart-*`, dark set), hairline grid, calm tooltips, tabular numerals, reduced-motion safe | DONE |
| Tables | Compact filter row (translated placeholder + accessible names), hover/sticky, density-aware rows | DONE |
| Nurse Today | Field-first cards: big time, status chip, next-up highlight, full-width primary action (On my way / Arrived / Finished), Navigate + Call tiles, progress, optimistic state change with rollback | DONE |
| RTL | Radix Tabs were hard-coded `dir="ltr"` (Arabic tab lists and panels did not mirror; the calendar rendered LTR in AR) - fixed in `ui/tabs.tsx`; calendar/sign-out chevrons mirror; date/number cells stay LTR | DONE |
| A11y | `lib/a11y-autofix.ts` wires legacy Labels, decorative chart shapes hidden; nested-interactive expense rows, unnamed selects/inputs/progressbars, listbox structure, 3 contrast failures fixed; `scripts/axe-check.mjs` now covers 20+ pages (incl. detail pages and calendar views) x EN/AR x light/dark | DONE |
| Not done | Bespoke redesign of: prescriptions/orders dialogs, invoices/payment dialogs, admin consoles, HR, platform tabs, family/lab nurse pages (they inherit the new tokens, cards, tables, chips) | OPEN |

Tests: web typecheck, eslint (0 errors), unit 43/43. Playwright: nurse-open 5/5 and nurse-gated 2/2 (throw-away stacks on `kiorly_test`), clinics golden flow 3 passed / 1 skipped, theme.spec 11/11 and fs02 4/4 (both were failing before: `theme.spec` because the `login` helper wiped the per-tab theme and the material-light session theme is deliberately reset on reload; `fs02` because the API helper defaulted to :3000 while the web proxies to :3010 - helper now follows `PLAYWRIGHT_BASE_URL`). Other chromium specs failing on the `kiorly_test` stack (ff05, hr-create-employee, on07/on08, flows-integrity, patient-manage-rbac, ux04, encounter-create/delete) fail identically on the commit before this work (missing fixtures in that DB), not caused by it.

### Q11f: Kiorly Clinic + Nurse web, round 3 (surfaces that only inherited tokens; 20 Nov 2026)
Screenshots: `_docs/ui-review/kiorly-clinic/` and `/kiorly-nurse/` (`r3-before-*` = start of round 3, EN light; `r3-after-*` = final, EN light/dark + AR light/dark, desktop 1440 for the clinic, 390 px for Nurse). Regenerate with `TAG=r3-after MODES=en-light,en-dark,ar-light,ar-dark VIEWS=desk node apps/web/scripts/ui-shots-r3.mjs` (filters `ONLY=admin,soap,...`).
| Area | Change | Status |
|---|---|---|
| Dialogs (all ~230) | One `DialogContent`: bottom sheet below `sm` (drag handle, safe-area padding), calm open/close motion (reduced-motion safe), larger close target; `DialogFooter` is sticky and flush with the bottom edge; migrated the create-encounter, register/edit-patient, generate-invoice and assign-nurse dialogs to it | DONE |
| Forms | One native `<select>` look (chevron, mirrors in RTL), 18 px brand-accent checkboxes/radios, dark `color-scheme` for native pickers | DONE |
| Pick lists in dialogs | **Real bug fixed**: `SearchablePickList` options are portalled to `<body>`, which a modal Radix dialog makes `pointer-events:none`, so options were unclickable in every dialog (create encounter, HR, ...); also the deferred mobile focus no longer re-seeds/clears what was just typed | DONE |
| Admin / HR | `SectionNav` underline tabs (scrolls on phones, `aria-current`) replace pill buttons; `PageHeader` titles; duplicate "Show Tree" removed | DONE |
| Platform admin | Header, KPI `StatCard`s with skeletons and a `NavLink` section nav for all 11 tabs (previously only reachable from the sidebar) | DONE |
| Invoices / cash close | Invoice dialog: patient chip, line cards, live total, sticky footer; Cash drawer: `PageHeader` + status chip, 56 px count inputs, `StatCard` close result with variance tone | DONE |
| Encounter / SOAP | Vitals in one 7-up grid (BP labels no longer truncated), 44 px inputs; create dialog has a sticky Create/Cancel footer | DONE |
| Onboarding / signup | Signup: lockup, 5-segment progress, proper label rhythm; onboarding checklist: state icons (done/skipped/todo), 48 px rows | DONE |
| Kiorex tab | Empty month shows the brand empty state instead of a blank chart grid | DONE |
| Nurse safety | 123 / 122 tiles (64 px), check-in timer phases as callouts (before / grace / prompt / alert) with 56 px "I'm safe", SOS and Leave-unsafe actions, success/danger callouts for SOS, abort and missing safety contact | DONE |
| Nurse MAR | Allergy block is a danger/ok callout (unknown allergy state is danger), per-line 48 px "Administer", refusals as `kx-callout` blocks, given-list timeline | DONE |
| Nurse visit record | 56 px checklist rows, big vitals inputs, flagged values as chips, sticky action bar (Save / Sign), critical-value banner with a 56 px "Call 123" | DONE |
| Nurse lab / care plans / dispatch | Sample progress stepper (collected, handed over, received, result), refusals as callouts, care-plan progress bars, dispatch rows with assignment chip + 48 px assign, roster avatars | DONE |
| Nurse chrome | Mark-only logo on phones (the lockup was truncated to "KIORI"), 2-line legal banner, patient picker rows with avatars | DONE |
| A11y | `axe-check.mjs` now also covers HR, admin org tab, patient/encounter/employee dialogs, 10 platform tabs, signup/login/forgot, all Nurse pages incl. detail pages (EN+AR, light+dark); fixed dark `bg-destructive` contrast (3.78 to 5.6), the unlabeled referral link input | DONE |
| Not done | Bespoke redesign of the prescription/order composer (it inherits the new sheet/field system), payroll and the 40-odd remaining admin panels internals (they inherit SectionNav, selects, dialogs) | OPEN |

Playwright triage of the 15 specs that failed identically before this work on `kiorly_test` (none was deleted or skipped; throw-away stack: API 3011 / web 5185 with `connection_limit=2`):
| Spec | Cause | Fix |
|---|---|---|
| ff05 (x3) | stale: org flags moved under Admin > "Organization & settings"; `platform@kiorly.com` does not exist (seed has `superadmin@kiorly.com`) | test |
| flows-integrity (x2) | stale: 3 buttons match /organization/; create-employee moved to HR (group admin) / staff onboarding (clinic admin); clinic picker is no longer the first combobox (role select was added) | test |
| hr-create-employee (x2) | stale: role `<select>` is the first combobox; HR officer is clinic-scoped by grant (6th October clinic), not "Capital" | test |
| on07, on08 (x3) | stale: Kiorex Passport button added a second "Sign in" button (strict-mode) | test |
| patient-manage-rbac | race: list still mounted a beat after the URL changed | test |
| ux04 | stale: print-settings card is under Organization & settings (the thermal printer itself needs hardware, see below) | test |
| encounter-create | **app bug**: pick-list options unclickable inside modal dialogs (`pointer-events:none`) | app |
| encounter-delete-rbac (x2) | stale: token lives in `localStorage["cms-auth"]` not cookies; CALL_CENTER role ceiling has no Encounters tab (403 is correct) | test |
| fs04, signup-ar | fixed external reference collided on rerun (unique tenant/source/ref; the API answers 500 instead of 409, flagged for the API owner); signup now requires the legal checkboxes | test |
| qa01 (AR) and others in a full run | login rate limit (20/min per email) | helpers honour `Retry-After` |
Blocked on hardware/humans: `ux04-thermal-print` only asserts the settings card; actual ESC/POS output on a receipt printer, the Z-report thermal print and real WhatsApp/OTP delivery cannot be verified in CI.

### Q11g: prescription composer + payroll surfaces (20 Nov 2026)
| Area | Change | Status |
|---|---|---|
| Prescription composer (encounter + draft panel) | Rainbow tab colours replaced by one segmented mode switch in brand tokens; medication lines as cards (icon, drug, dosage/frequency chips, unverified chip, 44 px remove with accessible name); brand dashed upload target; file rows; generate bar + preview card (download/print); add-medication form on a quiet band; `kx-callout` hints; signed-Rx share actions as a success callout. Shared kit: `clinics-management/apps/web/src/features/prescriptions/composer-kit.tsx` | DONE |
| Payroll / compensation | HR summary KPIs as `StatCard`s with skeletons (headcount, monthly payroll per currency in LTR numerals, pending leave tone); employee detail: one grouped "HR & payroll" fieldset (contract, salary, currency) + prominent `CompensationSummary`; admin user edit + create-employee use the same fieldset; profile salary fact emphasised. Kit: `features/hr/compensation-kit.tsx` | DONE |
| Verification | tsc, eslint (0 errors), web unit 43/43; `scripts/axe-check.mjs` gained the employee detail route | see FINAL report |
| Not done | Screenshots for these two surfaces (not regenerated this round); the 40-odd other admin panels still only inherit tokens | OPEN |

---

## UI/UX, accessibility, RTL and responsive review, all Kiorex and Kiorly web surfaces (28 Nov 2026)

_Former file: `_docs/UI_UX_REVIEW_ALL_2026-11-28.md`_

Reviewer role: senior UI/UX designer. Hosts: the live kx-test hosts. Method: real Chrome through Playwright (`e2e/kx-test/ui-review/audit.mjs`), the kx-test e2e personas (no published demo credentials), axe-core 4 on every page at 360 and 1440, an overflow probe (page-level horizontal scroll, with the offending element), a touch-target probe (interactive elements under 24 px), an unnamed-control probe, a 14-stop keyboard Tab pass (visible focus), page title, favicon, `lang`/`dir`, console and network errors. Screenshots (before and after) are under `_private/ui-review/<surface>/{before,after}/` (git-ignored; raw results `_private/ui-review/results_*.json`).

### What was and was not covered

| Covered | Not covered or only partly |
|---|---|
| English and Arabic, light and dark, on every page below | Widget `book.test.kiorex.com` and Nurse `nurse.test.kiorly.com` are not hosted on kx-test (no DNS answer), so not reviewed |
| Public pages at 360/390/768/1024/1440/1920 (Kiorex web, Kiorly Home, Clinic/Pharmacy/Lab public pages); signed-in pages at 360/768/1440 (and 360/1440 for the after runs) | Signed-in screens at 390/1024/1920 were not run (time and a shared host that returned 502/504 when six browsers ran at once) |
| Signed in as: patient (Hoda Mahmoud), ops, Kiorly super admin, Pharmacy cashier, Lab technologist, Clinic throwaway owner "[TEST] KX E2E Clinic (removable)" | Passport sign-in, MFA and step-up screens were only looked at as screenshots: the login pages and the unified login component are being edited by another agent (not touched). Passport ops screens (`/account/ops/*`) need a step-up (TOTP) session; the audit session answered 403 and showed the step-up page, so their real content was not reviewed |
| 12 to 13 pages per signed-in product, 6 to 7 per Passport persona | Real offline/slow network, loading skeletons, validation messages of forms, modals, toasts, print and PDF screens, pagination interactions: not exercised (no state was changed on kx-test); only what a plain page load shows |
| Keyboard: first 14 Tab stops per page | No screen-reader run, no real device, no zoom 200 percent run |

Clinic has the live real organisation (Dr Ahmed Shall): only the throwaway test organisation was signed in; nothing was written.

### Cross-cutting findings (all surfaces)

| # | Finding | Severity | Status |
|---|---|---|---|
| X1 | The UI font on every surface was Jost (Latin) with IBM Plex Sans Arabic, not Plus Jakarta Sans. | Decision | **Fixed (founder decision 28 Nov).** Kiorex surfaces (patient web and its public SSR pages, Kiorex ops console, Passport) use Plus Jakarta Sans 400/500/600/700 (Latin) with IBM Plex Sans Arabic as the Arabic companion, self-hosted woff2, `font-display: swap`, no Google Fonts request. Kiorly keeps Jost (README); the Ops console switches to Jost for the Kiorly edition through `html[data-edition="kiorly"]`. See `_brand/README.md` (Type and numerals). Live: patient web, ops (both hosts), Passport. Public SSR pages of the patient site (served by the API image) carry it from platform `6949c9a6` on. |
| X2 | Arabic numerals were inconsistent across products (Passport and the Kiorly admin Arabic-Indic, Lab and Pharmacy Western, Clinic toggle). | Moderate | **Fixed (founder decision 28 Nov): Western digits 0-9 by default everywhere.** One vendored Intl wrapper (`_brand/numerals/western-digits.ts`) adds `-u-nu-latn` to Arabic locales in Passport, ops/Kiorly admin, patient web (client and SSR), Pharmacy, Lab and Clinic; digits inside Arabic UI strings were converted; the staff app and Kiorex mobile use `ar-EG-u-nu-latn` in their format helpers. The Clinic numerals toggle (`data-numerals="arab"`) stays a user choice, default Western. |
| X3 | The browser tab title was one fixed string on Kiorex ops, Kiorly admin, Clinic, Pharmacy, Lab and the signed-in patient web (WCAG 2.4.2). | Moderate | **Fixed.** Shared hook `usePageTitle` (`_brand/pagetitle/use-page-title.ts`, vendored): the title is `<screen h1> - <product>` (fallback: active nav entry), in Ops (both editions), patient web, Pharmacy, Lab and Clinic (not the Nurse edition). Kiorly Home names its current step; Passport sets a title per section (live now). Live check: `Feature flags - Kiorex Ops`, `Provider directory - Kiorly Admin`, `Reports - Kiorly Clinic by Kiorex`, Arabic equivalents. Public Clinic pages (login, sign-up, pricing) keep the product title. |
| X4 | The Kiorex platform apps spelled the brand `كيوركس` in Arabic (33 files incl. API SEO data and snapshots). | Moderate | **Fixed (founder decision 28 Nov): `كيوريكس` everywhere.** Platform 34 files, Pharmacy 5, Lab 5, staff app 2, Clinic web 7, video briefs 2. Left on purpose: the Clinic API strings (statements, legal pack, push and message templates; 11 files) because the Clinic `main` deploy is web-only; they follow with the next Clinic API release. |
| X5 | Card titles render as `h3` directly under the page `h1` on most Clinic and patient pages (axe heading-order, moderate). A shared `CardTitle` level prop is the fix. | Moderate | Recommendation |
| X6 | When six browsers loaded kx-test at once the host answered some `/api/*` calls with 502/504 (Pharmacy `auth/me`, Lab `specimens`, Ops `leads/summary`). Pages showed their error states correctly, but the host is small: a capacity note for the test box. | Info | Not a UI defect |
| X7 | `lang="ar-EG"` on Clinic, `lang="ar"` everywhere else. | Minor | Not fixed |
| X8 | RTL: every Arabic page sets `dir="rtl"` and `lang`; no mirrored layout break, no icon direction fault and no overflow was found at 360 in Arabic apart from the two Ops items below (fixed). Numbers, phone numbers (`+201****369`), codes and Latin names keep LTR runs correctly. | Pass | |
| X9 | Page-level `noindex`: every host answers `X-Robots-Tag: noindex, nofollow` (checked on 8 hosts); favicon link present on every page; skip link present on every app shell. | Pass | |

### Findings per surface (issue, severity, fixed or not, commit)

Severity uses axe impact where it applies (critical, serious, moderate, minor), otherwise major/minor.

#### 1. Kiorex patient web, test.kiorex.com (public and signed in)
Found 7, fixed 3 (live).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Logo link `aria-label="Home"` did not contain the visible "KIOREX" (label-in-name, all pages) | serious | Yes, now `KIOREX, Home` / Arabic equivalent | kiorex-platform `be26b5f` |
| Language toggle `aria-label="Switch language"` did not contain the visible language name | serious | Yes (name is "Switch language: English / العربية") | `be26b5f` |
| Notification preferences: a `<p>` directly inside the `<ul>` (axe list) | serious | Yes (paragraph moved out) | `be26b5f` |
| Heading order (`h3` after `h1`) on search, appointments, account, records, loyalty, care plans | moderate | No (X5) | |
| Fixed browser title on signed-in pages; English title carries the old Arabic spelling | moderate | Yes (X3, X4) | Platform `274a409`, `b0b6448` |
| Footer link `clinics.test.kiorly.com` 131x20 px | minor | No | |
| Console noise: 403 on loyalty for the demo patient (feature gate), 504 on records under load | info | No | |
| Keyboard: search field has no outline of its own, but its wrapper shows the focus ring (checked with `:focus-within`, a pass) | pass | | |

#### 2. Kiorex ops console, admin.test.kiorex.com
Found 7, fixed 3 (live; the fixes were verified on the same bundle at admin.test.kiorly.com).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Data tables had blank header cells for the action column (flags, orders, moderation, outbox: axe empty-table-header) | minor | Yes (screen-reader text from the existing "Actions" string, new key `common.actions` EN/AR) | `be26b5f` |
| Booking timeline: search field and button overflowed the page at 360 px (button clipped) | major | Yes (`flex-wrap`, `max-w-full`) | `be26b5f` |
| Market policy (Arabic, 360): the partial-fulfilment select was wider than its card and pushed the page left | major | Yes (`max-w-full`) | `be26b5f` |
| Fixed title "Kiorex Ops" on every page | moderate | Yes (X3, per-screen titles) | Platform `b0b6448` |
| Growth overview: two `section`s share the landmark name (landmark-unique) | moderate | No | |
| Growth overview: 29 link targets 20 px high; policy checkboxes 13 px | minor | No | |
| 504s on `leads/summary`, `markets`, `liquidity` while other browsers ran | info | No (X6) | |
| Dark mode, Arabic mirroring, tab strip scroll at 360: pass | pass | | |

#### 3. Kiorly admin edition, admin.test.kiorly.com
Found 2, fixed 0 of its own (it shares the Ops bundle, so the three Ops fixes apply here too and were re-verified here).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Fixed title "Kiorly Admin" | moderate | Yes (X3: `Provider directory - Kiorly Admin`) | Platform `b0b6448` |
| Join requests and partner leads: 16 px checkboxes (17 on partner leads) | minor | No | |
| Kiorly logo (chevron mark and Arabic wordmark) used correctly; no axe violation on leads, markets, plans, partner leads, partner onboarding, providers | pass | | |

#### 4. Passport, passport.test.kiorex.com (account screens; sign-in not touched)
Found 3, fixed 1 (in code only).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Title is "Kiorex Passport" on every screen (WCAG 2.4.2) | moderate | Yes, and deployed with the Passport image `f4e8693` (28 Nov second pass) | kiorex-account `3cc2567` |
| Privacy page checkbox 22x22 px | minor | No | |
| Ops screens answered 403 to a session without step-up; the console logs the 403 even though the step-up page is shown | info | No | |
| RTL (nav tab strip starts at the right, language and theme controls mirror), dark mode, no axe violation on 10 screens: pass | pass | | |

#### 5. Kiorly Home, app.test.kiorly.com
Found 1, fixed 1 (second pass: the tab title now names the current step, `Sign in - Kiorly`, commit `abec596`; deployed). Original: title "Kiorly: sign in", `lang`/`dir` correct, no axe violation, mirrored product tiles. Inline links "Create a Kiorly ... workspace" are 20 px high (minor, not fixed). Login surface: not edited (another agent).

#### 6. Clinic web, clinics.test.kiorly.com
Public pages (login, signup, forgot password, pricing): found 4, fixed 0 (all four belong to the login and Plans work of other agents). Signed-in: found 11, fixed 4. Live on kx-test and the live organisation host (web-only deploy from `main`).

| Issue | Severity | Fixed | Commit (kiorex / main) |
|---|---|---|---|
| Active tab trigger of Revenue and Reports: white on sky-600 4.02:1 (dark mode worse); emerald and amber had the same weakness | serious | Yes (700 shades, AA) | `7d110775` / `390868de` |
| Blank table headers (10 tables: doctor statements, cash drawer, claims, instalments, invoices, statements, charges, outbox, payment channels, Kiorex booking settings) | minor | Yes (sr-only "Actions") | `7d110775` / `390868de` |
| Arabic numerals toggle ("123") accessible name did not contain its visible digits | serious | Yes | `7d110775` / `390868de` |
| Report error line `text-red-700/70` 4.13:1 | serious | Yes | `524711ae` / `42e71c36` |
| Reports: amber status text on the muted table row measures 4.49:1 in light mode (found after the red line was fixed) | serious (borderline) | Yes (amber 800 in `reports-page.tsx` and the column-head tone in `patient-acquisition-icons.tsx`) | `c6d80f39` + `29fe51ad` / main `b83e530e` + follow-up |
| Heading order (card titles are `h3`) | moderate | No (X5) | |
| Sidebar section labels outside a landmark (axe region) | moderate | No | |
| "Documents (7)" banner link 85x16 px; 18 px checkboxes on Team and Kiorex | minor | No | |
| Branch select (`#kiorex-clinic`) label does not contain the selected value (axe label-content-name-mismatch, a field-label pattern) | serious by axe, low in practice | No | |
| Fixed title "Kiorly Clinic by Kiorex"; `lang="ar-EG"` | moderate / minor | Title yes (X3, `c3793f58` / main `37b7194a`); `lang` not changed (X7) | |
| Test-data only: avatar initial shows "[" for the name "[TEST] KX E2E Owner" | cosmetic | No | |
| **Pricing page, dark mode: the header "Sign in" link measures 1.09:1** (#0f1024 on #171936), i.e. unreadable | critical | Yes (the page is a light design: its header and hero outline buttons now keep light colours in dark mode). The live re-check found the same defect on the "See pricing" button and the patients input: fixed too | `c6d80f39`, `29fe51ad` |
| **Pricing page: one `input` and one `select` without a label** (axe label, select-name) | critical | Yes (`htmlFor`/`id`; axe label violations gone live) | `c6d80f39` |
| Login: no `h1`; signup and forgot-password: no `main` landmark and no `h1` | moderate | Yes (also reset password and invitation pages; `CardTitle` got an `as` level prop, which also answers X5 where used) | `c6d80f39` |

#### 7. Pharmacy web, pharmacies.test.kiorly.com
Found 4, fixed 1 (live).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Blank table header cells (catalogue, prescriptions) | minor | Yes (sr-only "Actions", new key `common.actions` EN/AR) | kiorly-pharmacy `08b4e99` |
| Notification bell: name "Notifications (5)" does not contain the visible badge text | serious | No | |
| Fixed title "Kiorly Pharmacy by Kiorex" | moderate | Yes (X3 hook in the layout) | kiorly-pharmacy `cf37068` |
| Hidden 1x1 inputs on customers/catalogue and 13 px checkboxes; 403 on `growth/commission-rate` logged for the cashier (feature gate) | minor / info | No | |

#### 8. Lab web, labs.test.kiorly.com
Found 3, fixed 1 (live).

| Issue | Severity | Fixed | Commit |
|---|---|---|---|
| Blank table header cells (catalogue, accessioning) | minor | Yes | kiorly-lab `69e9a36` (my files were committed inside another agent's commit; same change) |
| Worklist checkboxes 13-16 px; patient links and "Order" links 18-21 px high | minor | No | |
| Fixed title (X3 hook in the app shell, kiorly-lab `1d56250`); setup-progress line "7 of 10 . 70%" has the percent sign on the wrong side in Arabic (bidi) | moderate / minor | No | |

### Counts

| Surface | Found | Fixed (code) | Live on kx-test |
|---|---|---|---|
| Kiorex patient web | 7 | 3 | 3 |
| Kiorex ops console | 7 | 3 | 3 |
| Kiorly admin edition | 2 (+ the 3 shared Ops fixes verified) | 0 | shared 3 |
| Passport | 3 | 1 | 0 (code only) |
| Kiorly Home | 1 | 0 | 0 |
| Clinic (public and signed in) | 15 | 4 | 4 (web-only deploy to the shared Clinic host) |
| Pharmacy web | 4 | 1 | 1 |
| Lab web | 3 | 1 | 1 |
| Cross-cutting (X1 to X9) | 7 open, 2 pass | 0 | |

### Verification

* Unit and type tests per touched repo, run before committing: Ops 375/375 and patient web 382/382 (vitest) plus `tsc -b`; Clinic web `tsc -b` clean and 219/219 unit tests (eslint shows 2 errors in another agent's `unified-sign-in.parity.node.test.ts`, none in the files changed here); Lab 73/73 and Pharmacy 73/73 node tests.
* After deployment the audit was re-run live (EN and AR, light and dark, 360 and 1440): Ops (bookings, policy, flags, orders, moderation) and patient web (home, notifications, account): zero axe violations apart from the known items above and no horizontal overflow; Clinic (revenue, reports, kiorex, patients, cash drawer): contrast, blank header and numerals-toggle violations gone. Pharmacy and Lab were checked in the live JavaScript bundle (`common.actions`, the sr-only header) because their saved sessions were removed by a concurrent e2e sign-out and a new sign-in would have used another Passport code (3 were used, as allowed).
* Before and after screenshots: `_private/ui-review/<surface>/before/` and `/after/`.

### Deployment (kx-test, nothing outside it)

* Ops console and patient web: built from kiorex-platform `be26b5f` with the registry-generated `ops.build.env` / `web.build.env`, synced to `kx-test-site-kiorex-admin-990597228737`, `kx-test-site-kiorly-admin-990597228737` and `kx-test-site-kiorex-marketplace-990597228737` (assets immutable, `index.html` no-cache), CloudFront `E3QZ8P1W9X4CC`, `EQGFK1VR1MHT5`, `E2LL663XIANQEF` invalidated.
* Pharmacy web: built from kiorly-pharmacy `08b4e99`, synced to the Pharmacy bucket, `E3G9V72X5CEJC2` invalidated. Lab web: already carried the change (deployed by another agent from a tree that included it).
* Clinic: pushed to `kiorex`, then to `main` (run 46080485165, `Detect deploy scope` web-only, CI web green, deploy green in about 2 minutes; no in-flight run at the time; no migration, no port, CI or infra change).
* Passport: code committed, not deployed (see above). No tofu apply, no database change, no Secrets Manager change.

### Second pass, 28 Nov 2026 (founder decisions applied, open accessibility findings closed)

Founder decisions (final): (1) Kiorex surfaces use Plus Jakarta Sans with IBM Plex Sans Arabic; Kiorly keeps Jost; (2) `كيوريكس` everywhere; (3) Western digits by default everywhere, the Clinic numerals toggle stays a user choice. All three are implemented (X1, X2, X4 above) and recorded in `_brand/README.md` ("Type and numerals").

| Item | Result | Commits |
|---|---|---|
| Clinic pricing page, dark mode "Sign in" 1.09:1; "See pricing" button and patients input had the same defect (found by the live re-check) | Fixed: the page is a light design, now scoped `kx-force-light`; axe `color-contrast` and `label` violations 0 on `/pricing` in EN/AR, light/dark, 1440 | kiorex `c6d80f39`, `29fe51ad`, `1fe77f7c`; main `b83e530e`, `b754dc80`, `a116f160` |
| Clinic login, sign-up, forgot, reset, invitation: no `h1` / `main` | Fixed (`CardTitle as="h1"`, `main` landmark); live: one `h1` and `main` on login, signup, forgot-password | kiorex `c6d80f39` / main `b83e530e` |
| Clinic Reports amber text 4.49:1 | Fixed (amber 800 in the page and in the column-head tone helper); axe `color-contrast` 0 live | `c6d80f39`, `29fe51ad` / main `b83e530e`, `b754dc80` |
| Per-screen titles: Ops (both editions), patient web, Pharmacy, Lab, Clinic; Kiorly Home and Passport | Fixed, see X3 | platform `b0b6448`, pharmacy `cf37068`, lab `1d56250`, Clinic `c3793f58` / `37b7194a`, account `abec596`, `3cc2567` |
| Passport Arabic font stack was a circular CSS variable (Times fallback) in the first Passport build | Found by the live audit, fixed and redeployed the same hour | account `f4e8693` |

What changed in numbers: 4 cross-cutting items closed (X1 to X4) plus 6 surface findings (pricing contrast, pricing labels, login/sign-up/forgot landmarks, Reports amber, Passport title, Kiorly Home title) = 10 items. Still open from the first pass: X5 heading order (the `CardTitle` level prop now exists, pages not yet migrated), X6 capacity note, X7 `lang="ar-EG"`, Clinic sidebar region, 18 px checkboxes, Pharmacy bell label-in-name, Lab percent sign in Arabic, small link targets. Live axe after the pass (EN/AR, light/dark, 1440): Clinic pricing 0 violations; Clinic Reports `heading-order` 1 and `region` 5 (known, moderate); patient search `heading-order` 1; Ops, Kiorly admin, Passport sign-in and Kiorly Home 0.

Verification of this pass:
* Unit/type tests before committing: platform ops 375/375 (the 3 new title tests run separately and pass: 3/3), patient web 382/382 (8 SSR snapshots re-recorded: Arabic prices now Western digits, `كيوريكس`), widget 13/13, mobile jest 344/344; Passport (account repo) 487/487 and `tsc -b` clean; Pharmacy 73/73 and Lab 73/73 node tests, `tsc -b` clean; staff app jest 460/460 (digits assertions moved to Western, the `by Kiorex` placement guard needed one sentence reworded); Clinic web `tsc -b` clean and 219/219 unit tests on `kiorex` and on the `main` worktree. Clinic eslint on the touched files: 0 errors.
* Live, kx-test (Playwright, Chrome, EN and AR, light and dark, 390 and 1440): 96 page runs on 12 surfaces plus Passport and Kiorly Home: no horizontal overflow, computed font is Plus Jakarta Sans on patient web, Ops (Kiorex host) and Passport; Jost on Kiorly admin and every Kiorly product; zero Arabic-Indic digits and Western digits present on the Arabic pages of patient web, both Ops hosts, Clinic and Passport (`digits-probe`); tab titles per screen as listed in X3. Screenshots: `_private/ui-review/after28*/`.
* NOT tested: signed-in Pharmacy and Lab pages (their saved sessions had expired; checked in the live bundle that the title hook is present, and in code), the staff app and Kiorex mobile on a device (Hermes `Intl` with `-u-nu-latn` is covered by jest only), the booking widget in a host page, print/PDF/e-mail templates (digits and spelling there live in API code: Clinic API strings still say `كيوركس`), real screen readers, Safari/Firefox.

Deployed on kx-test in this pass (no tofu, no secret, no migration): patient web and Ops (both hosts) static build from platform `b0b6448`; Pharmacy web `cf37068` and Lab web `1d56250` (static, `VITE_KIORLY_HOME_URL` as before); Kiorly Home from `abec596`; Passport image `f4e8693` (the MFA agent's `2ce2134` plus fonts, digits, titles) through `deploy.sh test --tag passport=f4e8693`; platform API: release `6949c9a6` (another agent's, built after my commits) carries the spelling and the public SSR fonts. Clinic `main` run 46092053468 (web-only, success) and 46094918395 (web-only, success), no migration, no port, CI or infra change.

### Founder decisions still needed

1. Clinic API strings (statements, legal pack, push and message templates, 11 files) still spell `كيوركس`: change them with the next Clinic API release (a `main` push that touches the API starts a full deploy), or now?
2. Migrate the remaining card titles (`h3` under `h1`, X5) to the new `CardTitle as="h2"` level prop page by page (about 25 pages), or leave?
3. Pricing page: the plan prices shown there come from the catalogue; the seeded Clinic ANNUAL prices still look inconsistent (see the plans deploy log).

---

## Chief Design Officer review: Kiorex and Kiorly, all surfaces (28 Nov 2026)

_Former file: `_docs/UI_UX_REVIEW_CDO_2026-11-28.md`_

Role: CDO, one design language for both products. Companion: `_docs/design/DESIGN_SYSTEM.md` (tokens, states, motion guidelines, reduced motion). Earlier reviews this builds on: `UI_UX_REVIEW_ALL_`, `_KIOREX_LANDING_`, `_LANDING_`, `_PASSPORT_` (28 Nov).

### Honest scope

| Done in this pass | Not done (be clear) |
|---|---|
| Live probe of 12 public pages at 360 and 1440 (console and CSP errors, HTTP errors, overflow, h1, computed font, small targets): `e2e/kx-test/ui-review/cdo-probe.mjs` | Signed-in screens were NOT re-shot: the saved Passport sessions had expired and re-signing in all personas would exceed the 8-code budget. Signed-in scoring below is from the 28 Nov screenshots (`_private/ui-review/*/after`, ops bookings reviewed again) plus code, not a fresh walk |
| Fresh screenshots EN/AR, light/dark, 390 and 1440 of the landing, entry, Kiorly site, Home, Clinic/Pharmacy/Lab/ops sign-in: `_private/ui-review/cdo/<surface>/` | Mobile apps (Kiorex patient app, Kiorly staff app): no fresh web export was built; scores are from code and earlier jest/e2e-web evidence, marked "not reviewed visually" |
| Design system document, fixes below, deploy to kx-test, live re-probe | Dark-mode and Arabic of every signed-in dense screen; real devices, Safari, screen readers, Lighthouse |
| Platform unit test and TypeScript rootDir fixes | Clinic API strings (not mine, left) |

### Scores (1 to 10; before = start of this pass, after = live now)

Scale: 10 = would not be embarrassed next to Stripe/Linear/Apple Health in first impression, hierarchy, states, motion, RTL, a11y. Scores are my judgement, not a metric.

| Surface | Before | After | Why (one line) |
|---|---|---|---|
| Kiorex patient landing | 8 | 8 | Strong hero, phone mock-up, scroll reveals, FAQ, CTA band, bilingual. Hero lower third is airy and the trust strip sits under the cookie banner on first paint |
| Kiorex entry and onboarding | 8 | 8.5 | Calm segmented Sign in / Join, clear Egypt-not-live notice; the consent sheet used to cover a third of a phone: now smaller with a sheet-up entrance |
| Kiorex search, booking, records, account | 7.5 | 7.5 | Consistent tokens, skeletons, reduced-motion; not re-walked live this pass |
| Passport sign-in / register / MFA | 9 | 9 | Brand panel, drawn mark, six-cell code, shake, countdown (earlier review); Passport root path answers a bare 404 text page (backlog) |
| Passport account and ops screens (`/account/*`) | 6.5 | 6.5 | Older layout than the sign-in; not touched (backlog) |
| Kiorex ops console and role dashboards | 7.5 | 7.7 | Clean, dense and readable, good nav; machine codes (`internal_medicine`) now read as words. Clinic column shows ids in test data; row hover and bulk bars to verify per table |
| Kiorly admin edition | 7.5 | 7.7 | Same bundle as ops; Kiorly marks correct. Sign-in page title says "Kiorex Passport" on the Kiorly admin host (backlog) |
| Kiorly landing (test.kiorly.com) incl. Plans and join | 8 | 8.3 | Strong IA, product tabs, diagram, plan tabs, 5-step join. FIXED a real defect: the CDN CSP (`style-src 'self'`) blocked 13 inline style attributes, so the product accent colours (module tabs and panels) were lost; plan buttons now share a baseline and cards lift on hover |
| Kiorly Home (unified sign-in hub) | 9 | 9 | Excellent: product tiles, Passport/Password switch, brand panel |
| Clinic web (login, pricing; signed-in per earlier shots) | 7.5 | 7.5 | Login good; MFA field always shown with a dark placeholder that reads as a value |
| Pharmacy web | 7.5 | 7.5 | Login good; Arabic lockup sub-line in the brand panel is about 7 px (illegible) |
| Lab web | 7.5 | 7.5 | Same pattern as Pharmacy; worklist tap targets small |
| Unified login card | 8.5 | 8.5 | Consistent across Home, Clinic, Pharmacy, Lab |
| Kiorex patient app, Kiorly staff app | n/r | n/r | Not reviewed visually (no export this pass) |

### Findings and status

| # | Finding | Surface | Severity | Status |
|---|---|---|---|---|
| 1 | CSP `style-src 'self'` blocks 13 inline `style` attributes: product accents on module tabs/panels and the SVG sprite were silently unstyled | Kiorly site | High (visible brand loss, console errors) | Fixed: `data-acc` attribute rules, `.sprite` class, test forbids `style="` in built HTML. Live: zero CSP errors |
| 2 | Consent banner covers about a third of a phone on first paint, appears with no entrance | Kiorex web | Medium | Fixed: compact layout under 640 px (icon hidden, two equal buttons in a row, tighter copy), `kx-sheet-up` entrance delayed 400 ms; equal-weight Accept/Reject unchanged (legal) |
| 3 | `url-policy.unit.spec.ts` failed: `/signin`, `/join`, `/welcome` (new entry routes) were not robots-disallowed | Platform API | Test failure | Fixed in code (they are private SPA flows): PRIVATE_PATH_PREFIXES. 2023/2023 unit tests pass |
| 4 | TypeScript TS6059 for `ops-role-matrix.int.spec.ts` | Platform API | Build hygiene | Fixed: `tsconfig.json` `rootDir` spans `apps` (build config keeps `./src`); another agent also made the import runtime-loaded. `tsc --noEmit` clean |
| 5 | Plan cards of unequal length leave the CTA at different heights | Kiorly site | Low | Fixed (CTA on the bottom edge) |
| 6 | Machine codes (`internal_medicine`, `ent`) in ops tables | Ops | Low | Fixed (`humanizeCode`, 2 tests) |
| 7 | Plans data: Clinic "per clinic / year" equals the monthly price; Pro "per clinician / year" (999) is lower than monthly (1,299) | Kiorly site (data) | Needs founder | NOT changed: prices are the founder's (maker-checker); known inconsistent annual seeds |
| 8 | Kiorly admin sign-in tab title reads "Sign in with Kiorex Passport - Kiorex Passport" | Kiorly admin | Low | Backlog |
| 9 | Pharmacy/Lab Arabic lockup sub-line about 7 px in the sign-in brand panel | Pharmacy, Lab | Low | Backlog (needs logo size decision; logo is never redrawn) |
| 10 | Passport root `/` answers a plain "Not Found" | Passport | Low | Backlog: redirect to the account site or a branded 404 |
| 11 | Pharmacy and Lab default to Arabic regardless of the browser language and ignore the Kiorex language cookie | Pharmacy, Lab | Info | Decision below |
| 12 | Clinic login MFA code field always visible, placeholder looks filled | Clinic | Low | Backlog (Clinic web, both branches) |
| 13 | Small targets: inline links (20 px), 13 to 18 px checkboxes in dense tables | Ops, Clinic, Pharmacy, Lab | Minor | Backlog (known from the earlier review) |
| 14 | Landing hero lower third and trust strip: whitespace, strip hidden under the banner on load | Kiorex landing | Low | Backlog (banner now smaller) |

### What was verified

* Platform: API unit 2023/2023 (176 suites), `tsc --noEmit`; web vitest 391/391 and `tsc -b`; ops vitest 408/408 and `tsc -b`. Kiorly site tests 53/53 (account repo run of `apps/kiorly-site`).
* Release bundles checked with `check-release-bundle.sh` (clean). Live re-probe after deploy (360 and 1440): no CSP error on the Kiorly site, no overflow anywhere, fonts correct (Plus Jakarta Sans on Kiorex, Jost on Kiorly).
* Reduced motion: the new sheet animation inherits the token collapse in `tokens.css`; not separately emulated in a browser.
* Not run: Playwright e2e suites (they use phone codes), axe on every page, real devices.

### Deployed to kx-test (static only, no containers, no tofu, no DB, no secrets)

Built from clean worktrees of committed code (platform `ed296ff`, account `75e56e8`) with the regenerated registry env files. Synced to `kx-test-site-kiorly-marketing`, `kx-test-site-kiorex-marketplace`, `kx-test-site-kiorex-admin`, `kx-test-site-kiorly-admin` (assets immutable, HTML no-cache, site HTML 300 s). CloudFront invalidated: `E15BCBE1TTZP1L` (`I9ZHRK2R1598IHLHZGL2DOF2PM`), `E2LL663XIANQEF` (`I2E9P66AR0EIFPBGTBV6C6IHPH`), `E3QZ8P1W9X4CC` (`I7XLIOYJJAE9DQMR4H96LEMZIS`), `EQGFK1VR1MHT5` (`I84FD4047PP9M3K0GUHTX8IJ8B`). Nothing was rolled back: the trees are `origin/main` plus these commits and no other agent was releasing. No Clinic change, so no Clinic deploy to either branch.

### Prioritised backlog for the founder

1. Decide the plan prices/annual rule (finding 7): the most visible inconsistency on the public Kiorly page.
2. Passport account site (`/account/*`) to the new sign-in look (brand panel, same cards), plus a branded root and 404 (largest design gap between two Passport halves).
3. Dense tables: row hover, sticky header, 24 px checkbox hit area, bulk-action bar, humanised codes everywhere (ops, Clinic, Pharmacy, Lab worklists).
4. Landing: a count-up only on real numbers once real data exists; hero lower third tightened; a short product video or looping mock-up demo (needs founder assets).
5. Pharmacy/Lab sign-in brand panel logo size in Arabic; Kiorly admin tab title; Clinic MFA field optional state.
6. A fresh signed-in walk of every dashboard in EN/AR dark at 360 (needs about 12 phone codes; schedule when the hourly limit is free) and a web export of both apps for visual review.
7. Page transitions and list-reveal in signed-in apps using `kx-page` consistently (Pharmacy, Lab, Clinic do not share it yet).

### Decisions needed

* Pharmacy/Lab default language: follow the browser (and the shared Kiorex cookie) or stay Arabic-first?
* Should the Kiorly admin host use its own Passport sign-in title ("Kiorly Admin")?
* Approve the Passport account site redesign (backlog 2) as the next UI task.


## Second pass (same day): redesign, signed-in walk, mobile exports

Founder decisions applied (final, 28 Nov): Passport account-site redesign approved; Pharmacy and Lab follow the browser language (Arabic fallback, visible AR/EN switch); the Kiorly admin host names itself "Kiorly Admin" at sign-in; plan prices untouched.

### What was done

| Item | Result |
|---|---|
| Passport `/account/*` and ops screens (same SPA) | Redesigned in the language of the sign-in page: signed-out split layout with the animated brand stage (orbs, three trust points that rise in), avatar in the header, pill navigation, 1008 px grid with 2-up cards and hover lift, skeleton loaders instead of the spinner line, dashed empty states, dark-mode-safe gradient buttons (the primary button text was dark on dark), pill theme select, branded 404 inside the SPA. Ops screens (links, MFA, limits, Kiorly roles) inherit the same components. Passport e2e: 37 passed, 2 skipped (screenshots), axe clean in EN/AR light/dark (axe caught a dark-mode contrast fault on the active tab, fixed) and reduced-motion spec (`12-reduced-motion`) passes |
| Passport root and 404 | `/` redirects to `/account`; any unknown browser URL gets a branded page (language from cookie or Accept-Language) with the 404 status; API clients unchanged. 3 tests |
| Kiorly admin title | The Kiorly admin context (client kiorex-ops with a Kiorly redirect host) shows "Kiorly Admin" in the page title: live `Sign in with Kiorex Passport - Kiorly Admin` |
| Pharmacy and Lab language | First language = first Arabic or English entry of the browser list, else Arabic; saved choice wins; live: en-US gives English, ar-EG Arabic, fr-FR Arabic |
| Arabic logo legibility | Larger lockup on the Pharmacy and Lab sign-in brand panel in Arabic (76 and 72 px) |
| Clinic sign-in MFA | The MFA field is hidden until the server asks for it or the person taps "I have an authenticator code"; no fake "123456" placeholder; `autocomplete=one-time-code`. Both branches (kiorex `04d379da`, main `c48dcd2e`), Deploy to AWS run 46103577009 success (web-only) |
| Ops navigation | Sidebar grouped into Operations, Money, Partners and growth, System (EN and AR); it was a flat list of 20+ items |
| Dense tables | Ops DataTable already had sticky header, row hover and tabular numerals; added: scrollers are positioning contexts (fixes a 508 px page overflow at 360 on Kiorly plans), keyboard-focusable scroll regions. Lab worklist dilution field widened, Lab sign-out matches Pharmacy |
| Accessibility | Patient web empty/error/unavailable headings are h2 (heading order on search, appointments, account, records), Pharmacy bell badge decorative (label-in-name), Kiorly admin plans scrollers focusable |
| Search toolbar | Aligned with the content column on desktop |
| Mobile apps (web exports of both apps, private ports 8671 and 8672) | Reviewed sign-in screens EN/AR light/dark at 390 px: Kiorex patient app and Kiorly staff app are consistent with the web (cards, brand, language menu, RTL); see findings M1 and M2 |

### Signed-in walk (real sign-ins, saved sessions, 7 of 8 hourly Passport codes used)

Personas: demo patient, ops admin, finance ops, throwaway Kiorly admin, Pharmacy cashier, Lab technologist, throwaway Clinic owner (password sign-in, no code). 328 page runs (EN and AR, light, 360 and 1440) with axe, overflow, small-target and console probes: `_private/ui-review/cdo-walk/`. Pages: patient (home, search, appointments, records, account, notifications, services), ops (home, providers, bookings, finance, flags, orders, leads, growth), Kiorly admin (home, leads, plans, providers), finance (home, commissions, finance), Pharmacy (POS, prescriptions, orders, catalogue, inventory, customers), Lab (orders, worklist, accessioning, patients, validation), Clinic (dashboard, patients, appointments, billing, cash drawer, revenue, reports, Kiorex). Results: no console or HTTP errors, no horizontal overflow except the Kiorly plans page (fixed), axe: heading order (fixed on the patient web; Clinic card titles remain), label-in-name (Pharmacy bell fixed; Clinic branch select remains), one landmark-unique on Growth. Small targets remain the main open item: inline links and 13 to 18 px checkboxes (Lab patients 114 and 40, Pharmacy catalogue 31).

### Scores, before and after the whole day (1 to 10, my judgement; signed-in scores now come from the live walk)

| Surface | Before | After | Note |
|---|---|---|---|
| Kiorex patient landing | 8 | 8 | unchanged; hero lower third still airy |
| Kiorex entry and onboarding | 8 | 8.5 | consent sheet smaller |
| Kiorex patient signed-in (home, search, appointments, records, account) | 7.5 | 8.7 | live walk: icon empty states with an action, consistent cards, heading order fixed, search toolbar aligned; account has a duplicate Sign out |
| Passport sign-in, register, MFA | 9 | 9 | |
| Passport account and ops screens | 6.5 | 8.5 | redesigned; dev-only footer line and the dense Family/Orgs forms were not reworked |
| Passport root and 404 | 3 | 8 | bare text before |
| Kiorex ops console (dashboards, tables) | 7.5 | 8.5 | grouped sidebar, humanised codes, overflow and focus fixes; per-table bulk bars not added |
| Kiorly admin | 7.5 | 8.3 | own sign-in title, plans page fixed at 360 |
| Kiorly landing | 8 | 8.3 | CSP-safe accents, plan buttons aligned |
| Kiorly Home | 9 | 9 | |
| Clinic web | 7.5 | 8.3 | live walk: dashboard setup guide, density and nav are strong; MFA field fixed; heading order and sidebar region remain |
| Pharmacy web | 7.5 | 8.3 | POS and tables strong; bell fixed; Arabic logo larger; small targets remain |
| Lab web | 7.5 | 8.5 | worklist and orders strong; sign-out and dilution fixed; small targets remain |
| Kiorex patient app (sign-in only) | n/r | 8.5 | polished; typeface is Jost, not Plus Jakarta Sans |
| Kiorly staff app (sign-in only) | n/r | 9 | |

Nothing is rated 9 or above except Passport sign-in, Kiorly Home and the staff app sign-in. What holds the rest below 9: small tap targets in dense tables, bulk-action bars, a hero that does not yet use real product imagery or a demo, and signed-in mobile screens that were not walked.

### New findings

* M1: the Kiorex patient app uses Jost; the type decision (28 Nov) lists patient web, ops, Passport and the widget only. Decision needed: switch the Kiorex app to Plus Jakarta Sans (needs the font package and a release build).
* M2: the Kiorex app web export cannot read the test API from a local origin (CORS), so only the signed-out screens could be shown. Signed-in mobile screens are NOT reviewed.
* Account page (patient web) shows Sign out twice (header and card).
* Passport account avatar shows the first letter; an isolated Arabic "ه" renders as a small ring (cosmetic).
* Passport account site still prints the dev-only footer line on test (it is hidden when hosted as production).

### Deployed in the second pass (kx-test only; no tofu, no secrets, no database)

Static: patient web, ops (both admin hosts, three builds, final from kiorex-platform after `fix(a11y): scrollable plan tables are keyboard focusable`), Pharmacy web, Lab web, Kiorly site. Passport container image `kx-test/passport:65305c1c` (arm64, built from a clean worktree of kiorex-account `65305c1`) released with `deploy.sh test --tag passport=65305c1c` from a clean workspace worktree: SSM applied, `/healthz` ok, live root redirect and branded 404 verified, release.env carried the other tags unchanged (platform `fb98333`, pharmacy-api `c3496f9`, lab-api `a650127`). Clinic web: both branches, web-only, run 46103577009 success. CloudFront invalidated on all affected distributions.

### Still NOT covered

* Signed-in mobile app screens (Kiorex app and Kiorly staff app) and any native device behaviour; push, deep links, camera.
* Dark-mode and Arabic of every signed-in dense screen (the walk used light for the signed-in pages; dark and Arabic were sampled on the Passport account, Lab worklist and Pharmacy).
* Ops role dashboards of the other roles (growth admin, Kiorly ops) and the super admin screens (flags, markets gate); Clinic pages beyond the eight walked; booking, checkout, telehealth room flows and the Nurse edition.
* The Passport e2e suite ran locally (37 pass); the live kx-test Playwright suites were not re-run (they spend phone codes). Real screen readers, Safari, Firefox, Lighthouse, real devices.

### Backlog after the second pass (priority order)

1. Tap targets in dense tables (Lab patients, Pharmacy catalogue, Clinic checkboxes): 24 px hit areas and row-level selection.
2. Bulk-action bars and filter chips on the high-volume lists (orders, worklist, inventory).
3. Decide the Kiorex app typeface (M1) and walk the signed-in mobile screens with a test build.
4. Hero imagery or a short product loop on the Kiorex and Kiorly landings (needs founder assets); real-number count-ups once data exists.
5. Clinic: card-title levels (heading order), sidebar landmark, branch select label.
6. Kiorex patient web: single Sign out on the account page.

---

## UI/UX review: Kiorex landing, entry and onboarding (28 Nov 2026)

_Former file: `_docs/UI_UX_REVIEW_KIOREX_LANDING_2026-11-28.md`_

Reviewer role: senior UI/UX designer. Subject: the patient web `test.kiorex.com` (platform commits `26c8441`, `bbc9827` and the overflow fix `c93f6d4`, live on kx-test). Screenshots: `_private/ui-review/kiorex-landing/before/` (the live page before, 16 files) and `after/` (landing at 360/390/768/1024/1440/1920 x EN/AR x light/dark; entry, the six onboarding steps, done and home at 390 and 1440 x EN/AR x light/dark). The "after" set is produced by `e2e/onboarding/review.spec.ts` against a mock Passport and API (so it is repeatable and costs no phone codes); the live behaviour is proven by `e2e/kx-test/tests/18-patient-onboarding.spec.ts`.

### What was covered, and what was not

| Covered | Not covered |
|---|---|
| Widths 360, 390, 768, 1024, 1440, 1920; English and Arabic (RTL); light and dark | A real phone, Safari, a screen reader (VoiceOver/TalkBack/NVDA), 200 percent zoom |
| axe-core 4 (WCAG 2 A/AA/2.1 AA, colour contrast on) on the landing (4 combinations), the entry page and every onboarding step in EN and AR, desktop and Pixel 7 profile: 40 specs pass | Lighthouse score (CPU/network traces below are Playwright CDP, not Lighthouse) |
| Keyboard: skip link first, tab order, visible focus ring, tabs on the entry page with arrow keys | Dark-mode screenshots of every onboarding step (step 3 and the entry page only) |
| Reduced motion: content visible at once, logo pulse animation duration collapses (asserted) | Real-device motion smoothness |
| Throttled performance on the LIVE page (390 px, DPR 2): fast, fast 4G + CPU x4, slow 3G + CPU x4 | Perf of signed-in screens (unchanged by this work) |
| Onboarding edge cases: save failure keeps the answer and retries, resume at the stored step, skip all, existing member skips, cancelled and expired and required sign-in, hostile `returnTo` | Passport's own pages (another agent owns them; only the hand-off was exercised live) |

### Findings on the OLD page (before) and what was done

| # | Finding | Severity | Status |
|---|---|---|---|
| L1 | Hero art: the KIOREX mark was scaled 2.1x inside an orb, so its bars ran past the orb, the coral pulse was clipped or missing mid-draw and drew outside the disc; the three claim chips were absolutely positioned over the pulse and bars ("Real slots" sat on the pulse tail, "Verified, not just listed" over the bars) | Major (the founder's report) | Fixed: the hero visual is a CSS phone showing the real shape of the booking screen; the claims left the artwork |
| L2 | The three claims existed only inside that artwork and only from 1024 px up: on phones and tablets they were absent from the hero | Major | Fixed: one dedicated row of three equal cards under the hero at every width (stacked below 768), start edge shared with the logo and the headline in LTR and RTL (asserted by a test that measures the logo's INK edge, the h1 and the row) |
| L3 | The hero text sat inside an inset card, ~50 px right of the header logo's edge | Moderate | Fixed: no inset card, logo, headline and claims share the page gutter |
| L4 | Header logo static; hero mark's pulse draw ran under a scale transform | Moderate | Fixed: `animated` on the header lockup and the phone's mark: the pulse draws once on load (geometry from `KiorexLogo`, verbatim from the logo spec, files untouched), then the bars breathe very slightly (4 staggered groups, 4.8 s); `prefers-reduced-motion` removes both |
| L5 | Sign in jumped straight to Passport; no Join us; provider link was a bare text URL at the bottom | Major | Fixed: header Sign in and Join us, hero Find care and Join us, "For providers" in the header nav, in the Kiorly section and in the footer, all to the Kiorly site join form (the form is not duplicated) |
| L6 | Kiorly logo on the page | n/a | Checked: no Kiorly logo or asset exists in the patient web (images, SVG labels, manifest, favicon, og image checked on the live page); the only Kiorly reference was the text link to the Clinic host. The new page shows the word Kiorly in text only, as the brand rule asks |
| L7 | "Book a verified doctor in under two minutes" is an unmeasured promise | Moderate | Replaced by "Find a verified doctor. Book a real slot." |
| L8 | Footer: no legal links | Minor | Preferences link kept; terms of use and privacy policy do not exist yet, so the footer says so plainly instead of linking to nothing (open founder item) |

### Issues found while building and fixed before release

| Issue | Severity | Fix |
|---|---|---|
| Header at 390 and 360 px (Arabic): Join us clipped off the screen edge | Major | Theme toggle moves to the footer below 480 px for signed-out visitors, Sign in becomes a text button; no overflow at 360 (asserted) |
| Warning and success text on the soft tints measured 3.68:1 (axe) | Serious | Notices use the foreground colour with a coloured dot or border |
| "Skip setup" unmounted the flow before the confirmation (the save made the member look onboarded) | Moderate | The flow marks itself started before saving; covered by a test |
| First onboarding draft pre-ticked reminders | Privacy | Nothing is pre-ticked, marketing included; asserted (`prefsPuts` contains no marketing) |
| First release (`26c8441`) scrolled sideways by 8 to 11 px at 360 and 390 px (the phone glow ran past the edge) and the entry page button ("Create account with your phone") did not wrap at 360 px; found by measuring the LIVE page after release, not by the earlier tests (they only checked the desktop width) | Major | Fixed in `c93f6d4` and released: glow clipped, button wraps, signed-out header fits in Arabic at 360 (Sign in becomes an icon with its name for screen readers below 420 px); new tests at 360 and 390 in EN and AR; live check shows scroll overflow 0 |
| Screenshots showed blank sections (scroll reveal) | Tooling only | The matrix scrolls slowly; the page itself reveals correctly (checked: every `.kx-reveal` ends visible) |

### Design decisions worth knowing

* Mockup content is an illustration (skeleton bars, three example slot times, no price, no doctor, no rating, labelled `role="img"` with an illustration name). No counters: no number on the page is a statistic; a test fails the build on a number followed by `+`, `%`, `k`, an EGP amount, "testimonial" or a star.
* Market status is read from `/markets`: while `market.eg.live` is closed the hero shows "Pilot: booking opens when Egypt launches. Browsing is open now."; the entry page and the onboarding country step say "Launching soon". Verified on the live host against the API.
* The three claims keep the founder's wording and are true in the product: bookable = LIVE listing after Kiorex verification (ON-03), slots from the clinic's own schedule (Clinic wired), fee and deposit shown before booking. The old line "passed syndicate-number and licence checks" was softened to what the code guarantees ("completed Kiorex verification").
* Digits are Western in Arabic and English; Plus Jakarta Sans for Latin with IBM Plex Sans Arabic; Arabic spelled كيوريكس; tokens only (no new colours); coral is used for the pulse, divider and the one CTA fill, never for body text.

### Performance (LIVE, 390 px, DPR 2, headless Chromium, 28 Nov 2026)

| Profile | LCP EN | LCP AR | CLS |
|---|---|---|---|
| no throttle | 1.13 s | 1.30 s | 0.000 |
| fast 4G (9 Mbit, 70 ms) + CPU x4 (a mid phone) | 1.56 s | 1.63 s | 0.000 |
| slow 3G (400 kbit, 400 ms) + CPU x4 | 7.8 s | 9.3 s | 0.000 |

Target LCP < 2.5 s on a mid phone is met on 4G. On slow 3G it is not: the page is a client-rendered SPA (about 158 KB gzip entry chunk plus the shared chunks and fonts), so first content waits for JavaScript. The map library (about 300 KB gzip) is not loaded on the landing page. Recommendation: serve the landing page as a prerendered or server-rendered public page (the repo already has the SSR public-site pipeline for `/ar/eg` pages) and keep the SPA for signed-in screens; not done here because it changes hosting and routing of `/` (founder/engineering decision). No image is used on the page (CSS and SVG only), so there is nothing to compress; fonts are the existing self-hosted woff2 with `font-display: swap`.

### Open items (not fixed)

1. Slow-3G LCP (above): needs prerendering of `/`.
2. The cookie banner (existing component) covers the bottom of the first viewport on short screens; the claims row sits just below the fold at 900 px high. Not changed (consent UI belongs to the consent work); the row is reachable by scroll and keyboard.
3. Terms of use and privacy policy pages do not exist: footer states "published at launch, after legal review". Founder/counsel decision; no wording invented.
4. Passport may ignore `intent=register` until `intent` is added to its `extraParams` (see `_docs/integrations/PASSPORT_ENTRY_CONTRACT.md`); the flow does not depend on it.
5. Not run: screen reader, real devices, Safari/Firefox, 200 percent zoom.
6. Draft-wording chip ("not yet approved") on the cookie banner is an existing non-production marker.

---

## UI/UX review: Kiorly landing page (test.kiorly.com), 28 Nov 2026

_Former file: `_docs/UI_UX_REVIEW_LANDING_2026-11-28.md`_

Scope: `kiorex-account/apps/kiorly-site`, both languages, widths 360 to 2560, system Chrome via Playwright, axe, keyboard, reduced motion. The site is light-theme only by design (`color-scheme: light`), so there is no dark mode to review. No cookie or consent banner exists (nothing is stored in the browser except the language choice). Screenshots: `_private/ui-review/landing/` (`before/`, `live-before/`, `live-after/`; git-ignored).

Root cause of the reported bug: `frame()` in `src/art.ts` mirrored the x coordinate of every label for Arabic AND swapped `text-anchor` start/end. SVG start/end are already relative to the text direction under `direction: rtl`, so the swap flipped them back: Arabic Kiorly Clinic, Pharmacy and Lab labels ran across the node icons. Fix: set `direction` explicitly on the svg and mirror x only. This also corrected every other illustration label.

| # | Issue | Severity | Status | Why / note |
|---|---|---|---|---|
| 1 | Arabic connection diagram: product labels on top of node icons (double-flipped text-anchor) | High | Fixed | Root cause above; e2e `diagram.spec.ts` asserts node, icon and arrow boxes mirror within 0.4% at 390/768/1440 and that labels stay inside nodes, clear of icons, unclipped |
| 2 | Connection diagram text about 4px on phones (viewBox 800 wide) in both languages | High | Fixed | Portrait variant (360 wide) shown at 640px and below; wide one hidden; same mirror test covers it |
| 3 | Illustration labels drawn over placeholder bars ("New booking", "Lab result ready", "Pharmacy order", "Rx verified", "Today", "Home visit", "14:30 Visit", "Organisation", "Branch n"), both languages | Medium | Fixed | Bars removed under text; hero "Kiorly Clinic" label moved into the window title bar; staff "View" centred on its button |
| 4 | Menu kept FAQ marked while reading Join us (and the standalone/connected section) | Medium | Fixed | Scroll spy now observes every section; sections without a link clear the mark |
| 5 | Step indicator items had no accessible name on phones (labels `display:none`) | Medium | Fixed | Labels visually hidden instead, still read by screen readers |
| 6 | Product tabs on phones/tablets: six tabs in a horizontal strip with no hint that more exist | Medium | Fixed | Grid of 2 (phone) or 3 (tablet) columns; strip kept on desktop |
| 7 | Touch targets under 44px: header Join us / Sign in (40), logo link (37), footer links (about 30) | Low | Fixed | 44px minimum |
| 8 | Provider type choices: one long column of nine on phones | Low | Fixed | Two columns |
| 9 | Preview strip outside any landmark (axe "region") | Low | Fixed | Now a labelled `aside` (preview builds only) |
| 10 | Heading widows ("ready" alone on a line) | Low | Fixed | `text-wrap: balance` |
| 11 | Hero and product mock-up text is small on phones (6 px and below) | Low | Not fixed | Decorative, illustrative, with a text alternative; enlarging needs a redesign of the art |
| 12 | Dark mode | Info | Not applicable | Light only by design |
| 13 | Plans section | Info | Not touched | Being changed by another agent; checked still present on the live page after deploy |

Checked and fine: RTL layout of header, hero, tabs (arrow keys mirror), journeys connectors, FAQ, form (Back/Next sides, step line direction, select arrow), hero CTA arrow flips, phone and e-mail fields forced LTR, review values `dir=auto`, reference `dir=ltr`, skip link, focus outlines (3px), reduced motion test, no-JavaScript fallback, no horizontal scroll at 360, 390, 768, 1024, 1440, 1920 and 2560 in both languages, axe clean (EN and AR, 390 and 1440) after the animation settles.

Not tested: real iOS Safari and Firefox rendering (only Chrome), screen reader speech, Windows high-contrast mode, language switcher on a real Arabic-locale device.

---

## Passport sign-in, create account and Go back: design review (28 Nov 2026)

_Former file: `_docs/UI_UX_REVIEW_PASSPORT_2026-11-28.md`_

Scope: the server-rendered Passport pages of `kiorex-account/apps/dev-idp` (sign in, create account, one-time code, "you already have an account", "no account yet", second factor, passkey offer, session expired, sign-out). The self-service account site (`/account/*`, React) was NOT redesigned in this change; only its sign-in helper in the e2e suite was adapted.
Pictures: `_private/ui-review/passport/before/signin-*` and `after/signin-*` and `after/register-*` (en and ar, light and dark, widths 360, 390, 768, 1024, 1440, 1920). Contract and behaviour: `kiorex-account/Docs/SIGNIN_REGISTER_BACK.md`.

### What the founder asked for, and what it is now

| Ask | Result |
|---|---|
| Passport is THE identity place: registration, not only sign-in | **Sign in / Create account** tabs on the same page. `intent=register` (Kiorex "Join us" sends it) opens the Create tab; `login` or `signin` or nothing opens Sign in. Create needs the terms and privacy consent (checked on the server too: without it no code is sent). Phone number with a verified code, optional name, language switch. Passport e-mail stays optional and is added later in the account site (not part of the sign-in flow). |
| Duplicate account handling | After the verified code (so nothing is revealed to a stranger): a number that already has an account on the Create tab sees "You already have an account" with a Sign in button; a number without an account on the Sign in tab is offered "Create account" (name, consent) instead of being registered silently. |
| Client types (patients, providers/staff) | Product context chip "Signing in to Kiorex / Kiorly Pharmacy ..." from the client. Staff products show on the Create tab that an account grants no access to an organisation (ADR-061: binding stays with the products; Passport only ever creates the `patient` role). Ops console has no Create tab. |
| Redesign, world class, brand-true | Split layout on desktop: a calm animated brand panel (Indigo to Ocean gradient, three slow blurred orbs, the Kiorex mark from the logo spec drawn on load: bars grow in, the coral pulse is traced; three trust points), the form on the other side. Phones: a slim brand band on top and the card under it. Tabs as a segmented control, pill language and theme switchers, "Secure sign-in with Kiorex Passport", product chip with a living coral dot. |
| Micro-interactions | Mark draw-in, card rise, button press and hover lift, busy spinner on submit, error shake, one-time code drawn as six cells (ONE real input underneath: paste, SMS autofill, screen readers), cell pop on typing, focus moves to Verify when the sixth digit arrives, resend button with a 30 second countdown, animated check on the notice pages, passkey and federation buttons kept. |
| Mobile first, EN/AR RTL, light/dark | Layouts checked at six widths in four combinations. RTL mirrors the stage, the Go back chevron and the tabs; the lockup stays LTR (brand). Plus Jakarta Sans with IBM Plex Sans Arabic. |
| Accessible, fast | axe (WCAG 2.1 A and AA tags) clean on every screen in the four combinations, keyboard order and focus rings tested, reduced motion removes every animation and shows the finished state, 44 px targets. About 39 KB of HTML (10.7 KB gzipped) with inline CSS and the shared fonts, no extra request except the two woff2 files used. |
| Go back on every screen | See below. |
| No dev/demo content in hosted builds | The "Development identity provider" line shows only on non-public builds; live page checked (0 occurrences). |
| e2e selectors | `#phone`, `#code`, `#totp`, `#totp-skip`, `#finish button` and the form actions are unchanged. `e2e/kx-test/lib/passport.ts` and the Passport suite helpers also handle the two new notices (`#create-account`, `#dup-signin`); every spec that signs in a NEW number through Passport was adapted in the same change. |

### Go back

| Where you are | Go back (button, and browser Back where it is a step) |
|---|---|
| First step (phone) | To the app that sent you: `return_to` when its origin is one of the client's registered redirect or post-logout origins (http(s) only, no credentials); otherwise the OAuth answer `error=access_denied` plus `state` at the registered redirect URI for `kiorex-web` (its entry contract: calm "cancelled" message on its own entry page), the booking widget and native apps, and the home of the redirect URI's origin for the other web products. A hostile `return_to` (`https://evil.example`, `//evil.example`, `javascript:`, look-alike hosts, credentials) is never followed (unit test and live spec). |
| Code step | To the phone step. The pending code is abandoned (it can no longer be used), the number is not kept in the form and never appears in the address. |
| Second factor, "already have an account", "no account yet", passkey offer | To the code step: the same still-valid code is entered again (attempt limits and lockouts unchanged), so nothing can be skipped. |
| Session expired, sign-out confirmation | Browser history (or the account site). |

The browser Back button on the step pages posts the same step (a `popstate` hook), so it never breaks the OIDC state and never leaves Passport half-way.

### Findings made while building (all fixed unless noted)

1. **Arabic rendered in Times.** The shared stack `--kx-font` put the metric fallback (a local Arial/Inter, which also has Arabic letters) before the Arabic companion, and the `dir=rtl` rule pointed at a circular custom property. The fonts agent fixed the shared sheet (`f4e8693`); the pages also set the Arabic stack explicitly (IBM Plex Sans Arabic first). The Playwright live spec asserts the computed font.
2. **axe caught two real issues** during the work: the language pill's `aria-label` differed from its visible text (WCAG 2.5.3, label in name; the label was removed, the `lang` attribute stays) and a transient contrast failure while the card was fading in (opacity animation). All entrance animations are now transform only.
3. **A registration was called a duplicate** right after creating the account (the account existed when the next screen was drawn). Fixed with an acknowledgement stored when the registration itself creates the account; covered by a test.
4. **Sign-in with a new number used to register silently.** It now asks (consent). This changes the behaviour for any client that signs in a never-seen number on the Sign in tab; clients that post no tab (the API-level tests and the older e2e framework) keep the former behaviour.
5. The consent tick was lost when a code request failed (rate limit). Fixed.
6. Open: the Passport self-service site (`/account/*`) still has the older look; same tokens and fonts, so it is consistent in colour but not in layout. Open: the legal wording and links (see decisions below).

### Checks run

| Check | Result |
|---|---|
| dev-idp unit tests (`apps/dev-idp`) | 209 passed (12 new in `register-and-back.test.ts`: tabs and intent, consent gate, new account, duplicate after code, create-on-sign-in, Arabic digits, step back, MFA back, return_to and hostile values, access_denied for native and kiorex-web) |
| Passport Playwright (local throwaway IdP, own database) | 01 to 09 unchanged and passing with the adapted helper, new 10 (axe at six widths in en/ar, light/dark for sign-in, code, error, passkey, create notice; keyboard; code paste and Arabic digits; Back flows; reduced motion) |
| Whole `kiorex-account` vitest | 505 passed, 1 flaky under machine load in `apps/passport-ui/test/mfa-policy.test.tsx` (passes alone, not touched by this change) |
| Live (kx-test) | see the deploy log entry "Passport sign-in redesign" for what ran in which hour |

Not covered: real Safari and Chrome on physical phones, a screen reader pass (NVDA, VoiceOver), Arabic proof-reading by a native speaker (all new Arabic strings are drafts), Lighthouse numbers.

### Decisions for the founder

1. Terms of Use and Privacy Notice: the consent line, the version tag `draft-1` and the links are placeholders. Set `KX_TERMS_URL` and `KX_PRIVACY_URL` (https) on Passport when the pages exist; the wording is the founder's and counsel's to approve.
2. Should signing in with a number that has no account still be allowed to create one (it now asks for consent first), or should it stop and send the person to Create account? Today it offers both on the spot.
3. Go back for `kiorex-web` ends in Kiorex's "cancelled" message because that is its documented contract; if you prefer the previous page (for example the Kiorex entry page without a message), Kiorex only needs to send `return_to`.
