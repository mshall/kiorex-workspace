# Shared marketing motion kit (Kiorex and Kiorly)

Framework-free TypeScript scenes for the public landing pages. Source of truth is this folder; products hold copies.

```bash
node _marketing/scripts/vendor.cjs <product>/src/marketing          # copy
node _marketing/scripts/vendor.cjs <product>/src/marketing --check  # fail when a copy differs
node --test _marketing/test/marketing.node.test.mjs
```

Consumers today: `kiorex-platform/apps/web` (React), `kiorex-account/apps/kiorly-site` (static HTML). Versioning is the vendored copy in each product's git history.

## Contract
- `mountScene(host, name, options)` returns `{ set, setPaused, dispose, mode }`. Names: `molecule`, `orb`, `light`, `beam`, `orbit`, `iris`, `grain`.
- `data-kxm` on the host: `pending`, `live`, `still` (reduced motion or data saver), `fallback` (no canvas or WebGL: the CSS poster or the plain HTML stays).
- Lifecycle (`runtime.ts`): lazy mount near the viewport, one animation loop, one heavy scene animating at a time, pause when offscreen or hidden, dispose.
- Palette: CSS variables `--kxm-a`, `-b`, `-c`, `-ink`, `-paper`, `-line` (hex or rgb only). `marketing.css` holds layout and fallbacks.
- DOM helpers (`ui.ts`): `tilt`, `assistantDemo`, `demoBoard`. All words come from the page.
- No network, no storage, no health data. Strict CSP safe (`style-src 'self'; script-src 'self'`).

## Adding things
- Scene: add `src/scenes/<name>.ts` exporting a `SceneFactory`, register it in `SCENES` in `index.ts`, add its size rule to `marketing.css`, re-vendor.
- Product: run `vendor.cjs` into it, set the `--kxm-*` variables, put `data` hosts in its markup. No core file is copied by hand or edited.
- Ecosystem node or vertical: it is the product's own markup and config (`[data-kxm-node]`, `careConfig.ts`); the scene takes any number.

## Provenance
All code here was written for Kiorex. It re-creates the *kind* of effect seen in the purchased reference templates; it contains none of their source or assets,
because their archive carries no licence text and these repositories are public.
