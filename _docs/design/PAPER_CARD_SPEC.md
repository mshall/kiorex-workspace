# Paper card style: founder's design reference (9 Dec 2026)

Source: the founder's "Paper Widgets" sample prompt, as "how cards should look in a professional animated way", to be applied across Kiorex and Kiorly, **with dark theme**. It is a style reference, not a product: do not ship the demo widgets, the fictional data, the 1080×1080 scaled stage or the 11-second autoplay loop.

## The look
- Warm paper-white tiles on a paper page; black type; thin large numerals; small mono captions; ONE accent per brand.
- Card radius about 38px at hero size (scale down for dense screens, e.g. 24px dashboard, 16px list).
- Shadow: `0 0 0 1px rgba(20,20,22,.05), inset 0 1px 0 #fff, 0 28px 46px -30px rgba(40,34,20,.35), 0 2px 4px rgba(40,34,20,.04)`.
- Label top-left: 6px accent dot + word, 14px, muted, gap 8px. Padding about 26px.
- Light palette: page #e7e5e0, tile #f8f7f4, ink #141416, muted #8b887f, wash/track/hairline = ink at 5/7/12%, dotted 16%.
- Numerals weight 300, letter-spacing -0.04em, line-height 1, tabular figures (hero 92px, stat 54px); secondary 13px muted; mono captions 10.5-12.5px.
- Visual vocabulary: thin progress tracks (5-8px, pill), rounded day bars (radius 7), 60-tick dial, dotted arc, pill chips (accent fill, white text), icon wells (36px, radius 11, wash), list rows with 3×30px marker bar (accent for the next item), pill switch.

## Dark theme (required; the sample only shows one dark tile, so derive and verify)
- The sample's dark tile: #121215 with a soft accent radial glow at top right; text #f4f3f0, muted = 55% of it, wells white 10%.
- Derive page, tile, hairline, track, wash and shadow tokens for dark; check WCAG 2.2 AA contrast for every text and control pair in both themes (the light muted #8b887f on #f8f7f4 is below 4.5:1 for small text: darken it).
- Theme follows the product's existing theme switch / `prefers-color-scheme`; never a per-card hardcode.

## Motion
- Easings: cubic in-out (default), cubic out, back-out (overshoot 1.5, bars only).
- Card entrance: opacity 0→1, translateY 22px→0, scale 0.955→1, 650ms, 80ms stagger.
- Count-up numbers 1.2-1.4s cubic out; bars spring 600ms back-out, 80ms stagger; progress fills 1s cubic out, 120ms stagger; list rows rise 12px, 100ms stagger; chip fade 300ms; switch knob 300ms; pulse/shimmer only for a genuinely live state (charging, in progress).
- Animate once on first appearance and on real data change. No decorative loops. `prefers-reduced-motion` shows the final state with no movement.
- Never animate or delay safety-critical content (clinical alerts, allergies, critical results, medication, money totals awaiting confirmation): show it immediately and exactly.

## Adaptations to our products
- Keep the Kiorex and Kiorly brand identities and shared tokens: use each brand's accent in place of the sample's ultramarine #2b36ff.
- Keep Tajawal-based typography (Arabic needs it; the sample's Geist/Inter are Latin only). Thin numerals only where legible in both scripts.
- RTL and LTR, responsive (no fixed 1080 stage; fluid CSS grid, wide cards span two columns), keyboard and screen-reader accessible.
- Real data only, with loading, empty, error and stale states. Unknown stays unknown (no zeros as fact).
- No new animation library unless justified; plain CSS plus a small hook is enough.
