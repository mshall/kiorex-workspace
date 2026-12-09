# ADR-112: Paper tokens, primary colour and one dashboard engine in the brand kit

**Status: Proposed (10 Dec 2026).** The founder's Twinlit Paper brief is the input. The founder confirmed on 10 Dec 2026 that `#3730A3` is the primary "Purple" to keep (answer relayed by the coordinator session).

## Context

The brief asks for a Twinlit Paper look with the existing primary purple kept, light by default, dark mandatory, Tajawal for Arabic, and one product-agnostic dashboard engine. No repository had a dashboard registry, layout model or layout preference store. `_brand/cards` already holds the card kit that five products and the staff app use.

## Decision

1. **Primary colour is not changed.** Light stays `--kx-primary` `#3730A3` (called Indigo in the brand files; it is the only primary in every product). The template's `#2B36FF` is not used. Dark uses the derivative `#A5A0F5` inside the card kit; `tokens.css` keeps `#8B85F0` for existing screens. Product accents stay decorative (dot, bars); primary buttons, switches, focus and selection use the primary.
2. **The kit is the single owner** of Paper tokens, cards and the dashboard engine: `_brand/cards`, vendored by copy (`_brand/scripts/vendor-cards.cjs react|dashboard|static`). No second library.
3. **Engine and view are split.** `dashboard-engine.ts` is pure (registry, templates, resolve, move, resize, add, remove, store contract). `Dashboard.tsx` is the React view. Data adapters stay in each product: a widget renders its own data and states.
4. **Layouts are order plus size**, with optional per-breakpoint overrides, not x/y coordinates. DOM order is reading order, so keyboard and screen-reader order match what is seen.
5. **A layout can only hold** instance ids, widget type ids, sizes and option values from the definition's allow-list. No free text, no record data.
6. **Mandatory widgets** (from the definition or the template) cannot be removed, hidden by a saved layout or lost by a template change.
7. **Persistence is a contract** (`LayoutStore` with revision check). Each product implements it on its authenticated API; the person and tenant come from the server session. Nothing is kept in local storage.
8. **Anatomy** (agreed with the Health Twin session, 10 Dec 2026; ADR-111) keeps its own renderer and colours.
   - A dashboard widget is a static card (text or our own icon) with a link. No engine screenshot, render or asset goes into a public product repository: the template is proprietary and the engine private.
   - The link shows only where the flag (`VITE_HEALTH_TWIN=1`) and the route both exist. The routes (`/patients/:id/health-twin` in Clinic, `/records/health-twin` for patients) are on local `health-twin` branches, not on `main`, so nothing links there yet.
   - The viewer is never rendered inside a `.kc-card`: some kit rules apply to all of a card's descendants and must not reach the `.ht` / `.ht-brain` containers.

## Alternatives

- A grid library with free x/y placement: more dependencies, visual order can differ from reading order.
- An engine package in each product: duplicates, which the brief forbids.
- Recolouring to a different purple: not done without the founder's word.

## Consequences

- Each product needs an additive preference table and endpoint before a person's layout survives a reload. Until then it must not claim saved layouts.
- Server-side capability checks remain the security boundary; the engine's filtering is presentation.
- Static Radiology and Dental pages cannot use the React view; they need a small vanilla view over the same engine (not built).
