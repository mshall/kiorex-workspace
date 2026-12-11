# Kiorly brand kit (`_brand/`)

One master brand, one approved logo geometry, one design system, dynamic product accents (Unified Brand Identity V1.0, founder-approved 11 Dec 2026). **Never redraw the logo.** Geometry lives only in `kiorly-brand/source/*.svg` (the founder's three files, locked by sha256 in `kiorly-brand/kiorly-brand.node.test.cjs`).

## What owns what
| Path | Role |
|---|---|
| `kiorly-brand/source/` | the three immutable founder SVGs: `kiorly-logo.svg`, `kiorly-logo-dark.svg`, `kiorly-icon.svg` |
| `kiorly-brand/registry.json` | master colours + the product accent registry (core, business, clinic, pharmacy, laboratory, radiology, dental, nurse, surgical, medical-travel) |
| `kiorly-brand/scripts/generate.cjs` | deterministic generator: structurally recolours ONLY the accent bars and the "ly" wordmark, writes `kiorly-brand/dist/svg/*` (40 files), `registry.resolved.json`, `kiorly-logo/generated.ts`, checksums. `--check` fails if anything is stale |
| `kiorly-logo/` | `KiorlyLogo` for React/Next (`.web.tsx`), React Native (`.native.tsx`), Preact widget (`.preact.tsx`) + framework-free `model.ts` |
| `tokens.json` -> `scripts/build-tokens.cjs` | tokens: `tokens.css` (`--kiorly-*` canonical, `--kx-*` kept as compatibility), Tailwind preset, RN theme, shadcn bridge |
| `scripts/vendor-kiorly.cjs` | copies the kit into one app (never symlink) |
| `cards/`, `components/web/KxControls.tsx`, `KxBrandBackdrop.tsx`, `icons/`, `fonts/`, `numerals/`, `pagetitle/` | shared UI kit parts, now on the Kiorly tokens |

Rebuild: `node kiorly-brand/scripts/generate.cjs && node scripts/build-tokens.cjs`; verify: `npm test` and `node kiorly-brand/scripts/generate.cjs --check`.

## Colours
Light: Indigo `#3730A3`, Ocean `#0369A1`, Coral `#E8735E`, wordmark `#3730A3`. Dark: Indigo `#6366F1`, Ocean `#38BDF8`, Coral `#E8735E`, wordmark `#F8FAFC`. `#362FA2` is retired.
Surfaces: light bg `#F8FAFC` / surface `#FFFFFF` / secondary `#F1F4F9` / text `#111827` / muted `#64748B` / border `#E2E8F0`; dark (navy, not grey) bg `#101322` / surface `#191D30` / secondary `#22273D` / text `#F1F5F9` / muted `#A8B3CF` / border `#30364D`.
Raw brand colours are not automatically text or button colours. Coral is graphic-only (text variant `--kx-brand-coral-text`); the dark primary **button** is `#4F46E5` with white text (`--kiorly-primary-action`), the brand indigo `#6366F1` stays `--kx-primary-brand`. Product accents also ship AA text-safe and soft variants (`--kiorly-product-accent[-text|-soft]`). A product accent identifies the product only: never severity, status, payment or authorisation.

## Using the logo
```tsx
<KiorlyLogo product="clinic" theme="auto" variant="full" />      // full | icon | badge | monochrome
<KiorlyLogo product="laboratory" theme="dark" showProductLabel />
<KiorlyLogo product="nurse" variant="icon" size="sm" />
```
Below 28 px the full lockup renders the icon (the wordmark would be unreadable); never mirror it in RTL; descriptors (Clinic, Pharmacy, ...) are separate text beside the artwork, never added to the paths. `theme="auto"` reads CSS variables from `tokens.css`, so server rendering never flashes the wrong variant.
Workspace theming: set `data-kiorly-product="clinic"` on the workspace root; it changes appearance only and grants no access.

## Vendoring
`node _brand/scripts/vendor-kiorly.cjs <appDir> --kind web|native|widget|static --product <id>`. Re-vendor when `_brand` changes and record the revision in the app's PR.

## History
The Kiorex waveform logo, the Kiorly chevron marks and the `#362FA2` indigo were retired on 12 Dec 2026 (the old kit remains in git history). Type and numeral decisions of 28 Nov 2026 (`numerals/`, `pagetitle/`, fonts) are unchanged; the Arabic face is Tajawal per the unified programme (see `cards/tajawal.css`).
