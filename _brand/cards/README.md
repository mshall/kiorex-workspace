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
