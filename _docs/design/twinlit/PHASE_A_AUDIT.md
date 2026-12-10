# Twinlit Paper modernisation: Phase A audit (10 Dec 2026)

Brief: `Kiorex_Kiorly_Twinlit_Paper_UI_UX_Unified_Master_Prompt.md` (founder). It supersedes `_docs/design/PAPER_CARD_SPEC.md` where they differ. Decisions: `_docs/adr/ADR-112-paper-tokens-and-dashboard-engine.md`. Pages: `PAGE_INVENTORY.md`.

## Primary colour: what the code says

| Where | Light | Dark |
|---|---|---|
| `_brand/tokens.json` (`--kx-primary`) | `#3730A3` | `#8B85F0` |
| Brand design system and logo spec | `#3730A3` | `#6366F1` |
| Platform, Clinic, Lab, Pharmacy web (`--primary` HSL 244 55% 41% / 243 78% 73%) | `#3730A3` | about `#8B85F0` |
| Radiology, Dental (`--accent`) | `#3730A3` | `#818CF8` |
| Passport (`--brand`) | `#3730A3` | `#4F46E5` |
| Staff app | `#3730A3` | lift `#6366F1` |
| Card kit, new `--kc-primary` | `#3730A3` | `#A5A0F5` |

The light value is the same everywhere. Brand files call it **Indigo**, not Purple. Nurse screens use a rose primary (`347 77% 50%`) and Lab has a violet **product accent** (`#7C3AED`, graphics only). Recommendation: `#3730A3` is "the primary purple"; nothing is recoloured. **Confirmed by the founder on 10 Dec 2026: keep `#3730A3`** (relayed by the coordinator session).

Contrast is checked by `_brand/cards/cards.node.test.cjs` in both themes (button label 4.5:1, control and focus ring 3:1).

## Reference licence

- Checked: all 47 files in `twinlit-paper.zip`. **There is no licence or purchase terms file for the template itself.** The README names the author and site only. Fonts are SIL OFL 1.1, Lucide is ISC, React/motion/Lenis are MIT.
- No template source, CSS or asset has been copied into any repository. The kit is our own code following the brief's written description.
- **Founder to confirm** (from the purchase page or receipt): commercial use, use in several products, use by coding agents, whether source may sit in private repositories, any attribution. Until then template source stays outside the repositories.
- The template is a demo: fixture data, a virtual clock that patches timers and `Date`, and a scripted tour. None of it may ship.

## Source to kit mapping

| Template | Kit | State |
|---|---|---|
| `base.css` paper tokens | `cards/tokens.cjs` | BUILT |
| `widgets.css` tile, grid sizes, breakpoints | `cards/base.css` (`.kc-card`, `.kc-grid`) | BUILT; rows grow with text instead of a fixed 188px |
| `kit.tsx` widget shell, odometer | `Cards.tsx` (`Card`, `CountUp`) | BUILT |
| `App.tsx` edit, reorder, remove | `dashboard-engine.ts`, `Dashboard.tsx` | BUILT |
| Rings, Gauge | `Progress`, `Dial` | BUILT in part |
| KpiArea, Sleep, Feed, Insight, RangePill | none | PLANNED; need real series and services |
| Fonts | Tajawal added (Arabic); Geist, Geist Mono not adopted | existing Latin brand fonts kept |
| Lenis, tour, clock, pointer glow, orbs | none | not adopted |

## What exists today

| Area | State |
|---|---|
| Paper cards in platform web and Ops, Lab, Pharmacy, Radiology, Dental, Passport, staff app | on `main` (earlier card work) |
| Clinic web cards | merged to `main` and `kiorex` (founder approved the live deploy, 10 Dec) |
| Dashboard engine and editor | BUILT, FIXTURE_TESTED; first use: Ops admin overview, merged in kiorex-platform pull request 19 |
| Layout preference storage | platform pull request 19 adds `DashboardLayout` for the Ops console; missing in every other product |
| Tables, forms, dialogs, navigation, marketing pages in Paper | not started |
| Route-level coverage matrix, roles, data adapters, performance and accessibility baselines, before screenshots, reference run | **not done** |
| Patient mobile app, Kiorly Home, Kiorly site, booking widget | not adopted |

## Risks

- Many sessions edit the product repositories: adopt through separate worktrees, one page set at a time, after asking the owner.
- Copy-vendoring drifts; `vendor-cards.cjs --check` detects it but no CI runs it yet.
- Dark values differ between products today; unifying them changes existing screens and belongs to Phase D with before/after screenshots.

## Next

1. Founder: confirm the template terms.
2. Next dashboard-engine consumer (pull request 19 is merged).
3. Route matrix and baselines per product, then Phase D in the brief's order.

## Final step of the redesign: the top bar (founder, 10 Dec 2026)

Relayed by the coordinator session; the founder's words: "After the redesign session, is done, Keep in the top navigation bar: - the search text field - Organization name & Package - Theme - Language".

- Applies to every product shell, as the **last** step: search field, organisation name and plan/package, theme switch, language switch, in EN and AR, light and dark, desktop and mobile.
- Real organisation name and package from existing data; existing search behaviour. A product with no search backend is reported, not given a dead field.
- Nothing else in the bar (notifications, account menu, sign-out, site or role switchers, urgent alerts) is deleted. First list per product what is there today and where it would go, and **ask the founder before moving or removing any of it**.
- Founder, 10 Dec: Theme and Language stay visible in the bar on all screen sizes (not behind a menu or drawer).
- Status: Pharmacy, Lab and Clinic done and pushed; platform web and Ops already show theme and language. Still missing, by design not faked: no search field in platform web, Ops, Radiology, Dental; no plan/package in Radiology and Dental bars; patients have no organisation or package.
