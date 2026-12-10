# Card kit ("paper cards"): Kiorex and Kiorly

Reference: `_docs/design/PAPER_CARD_SPEC.md`. Screenshots (synthetic data): `_docs/design/screens/cards-*.png`. Preview: `preview.html?theme=&lang=&brand=` (serve `_brand/`, or `node cards/shots.mjs`).

## Take it into an app (copy, never edit the copy)
```bash
node _brand/scripts/vendor-cards.cjs react  <app>/src/brand/cards     # cards.css + Cards.tsx
node _brand/scripts/vendor-cards.cjs static <app>/public              # kiorly-cards.css + kiorly-cards.js (no build step)
```
Add `--check` to fail when a copy differs from the source.

- Tailwind v4: `@import '../brand/cards/cards.css' layer(components);` after tailwindcss, so utilities can still adjust a card.
- Static pages: link the CSS, then `import { enhanceCards } from "/kiorly-cards.js"; enhanceCards();` after each render (module script, CSP-safe).
- Brand accent: `data-kc-brand="clinic|nurse|pharmacy|lab|radiology|dental|staff"` on `<html>` or any ancestor; default is Kiorex indigo.
- Theme: follows `.dark` or `data-theme="light|dark|auto"`. Font: inherited from the product.

## Pieces
Board (`.kc-board`, `.kc-paper`, `.kc-span2`), Card (`--hero`, default, `--dense`), CardLabel, Stat (count-up), Progress, Bars, Dial, CardList + ListRow, Chip, Switch, CardState (loading, empty, error, stale).

## Rules
- Real data only. `value={null}` shows a dash and the unknown label, never 0.
- `critical` / `.kc-static` for clinical alerts, allergies, critical results, medication and money awaiting confirmation: no motion, no delay.
- Every word comes from the caller (EN and AR in the product's locale files). Western digits by default (pass `format` where a product offers a numerals choice).
- Colours live in `tokens.cjs`; layout and motion in `base.css`. After a change: `node cards/build.cjs && node --test cards/cards.node.test.cjs`, then re-vendor.

## Dashboard engine

`node _brand/scripts/vendor-cards.cjs dashboard <dir>` adds `dashboard-engine.ts`, `Dashboard.tsx` and the Tajawal files (import `cards.css` and `tajawal.css` once).

1. `createRegistry([...])`: one definition per widget (id, version, sizes, contexts, capabilities, `mandatory`, allow-listed `options`).
2. A template per product, role or page lists the default widgets in order. Bump `version` when you add one.
3. Render `<Dashboard registry template who store storeKey labels title category renderWidget />`. `renderWidget` returns a `Card` that loads its own data and shows its own states.
4. Implement `LayoutStore` on the product's authenticated API (additive table: person, tenant, product, dashboard, context, layout JSON, revision). The server takes person and tenant from the session and re-checks ids. `createMemoryStore` is for tests and previews only: do not offer saving without a real store.

A new product registers its own widgets and template; the engine does not change (`dashboard.node.test.mjs` does exactly that with a fixture). Rationale: ADR-112.

## Paper surfaces (paper.css)

Import after `tokens.css` and `shadcn-bridge.css` in the same layer: `@import "../brand/cards/paper.css" layer(base);`. It overrides surface, text, border and shadow variables only, so every screen built on the shared primitives takes the paper look in light and dark. Vendored with the `react` and `dashboard` sets.

## Shell pieces (ShellKit.tsx, shell.css)

`node _brand/scripts/vendor-cards.cjs shell <dir>` copies the collapsible rail (`useRail`, `RailToggle`), `CommandPalette` and `useDensity`.

- Rail: collapsed by default from 1024px, explicit choice remembered. Put `data-kx-rail={rail.state}` on the sidebar, `data-kx-hide` on labels (they stay readable to screen readers), `data-kx-count` on badges, and a `title` on each link when collapsed.
- Palette: feed it the sidebar's already permission-filtered items. Ctrl/Cmd+K, or `shift` for Ctrl/Cmd+Shift+K where K already opens domain search (that handler must ignore Shift).
- Density: compact tightens table rows and cards only.

## Drift check

Every non-static vendor run writes `kit.<kind>.lock.json` and `verify-kit.cjs` beside the copies. Add `node <dir>/verify-kit.cjs` to the consumer's CI; it fails on hand edits.

## Shell for plain-HTML apps

`node _brand/scripts/vendor-cards.cjs static-shell <public dir>` copies `kiorly-shell.js` and `kiorly-shell.css`. Link the CSS after `kiorly-paper.css` and the script with `defer`. It wires itself to `.shell > nav.side`: collapsible sidebar (961px and up), screen search on Ctrl/Cmd+K over the navigation the app is showing, and compact rows.
