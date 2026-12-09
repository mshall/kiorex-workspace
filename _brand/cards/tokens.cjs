// Card-kit colour tokens. Source of cards.css (build: node build.cjs). Brand rules stay in _brand/README.md.
// Light is warm paper (founder card reference, 9 Dec 2026); dark is derived from the brand's neutral greys (#2A2A2A / #404040), not near-black.
const themes = {
  light: {
    page: "#e7e5e0", tile: "#f8f7f4", ink: "#141416", muted: "#5c5951",
    wash: "rgba(20,20,22,0.05)", track: "rgba(20,20,22,0.07)", hairline: "rgba(20,20,22,0.12)", dotted: "rgba(20,20,22,0.16)",
    edge: "rgba(20,20,22,0.56)", glow: "0%",
    shadow: "0 0 0 1px rgba(20,20,22,.05), inset 0 1px 0 #fff, 0 28px 46px -30px rgba(40,34,20,.35), 0 2px 4px rgba(40,34,20,.04)",
    primary: "#3730a3", "on-primary": "#ffffff",
    danger: "#b91c1c", warning: "#92400e", success: "#166534",
  },
  dark: {
    page: "#2a2a2a", tile: "#404040", ink: "#f4f3f0", muted: "#d0cfcb",
    wash: "rgba(255,255,255,0.10)", track: "rgba(255,255,255,0.13)", hairline: "rgba(255,255,255,0.14)", dotted: "rgba(255,255,255,0.28)",
    edge: "rgba(244,243,240,0.62)", glow: "10%",
    shadow: "0 0 0 1px rgba(255,255,255,.07), inset 0 1px 0 rgba(255,255,255,.07), 0 28px 46px -30px rgba(0,0,0,.8), 0 2px 4px rgba(0,0,0,.25)",
    primary: "#a5a0f5", "on-primary": "#141416",
    danger: "#ffd9d9", warning: "#fde68a", success: "#bbf7d0",
  },
};
/** accent = graphic (dot, bars, fills; >= 3:1 on the tile), text = accent as small text, chip/on = filled chip and its label. */
const brand = (accent, text, dAccent, dText) => ({
  light: { accent, "accent-text": text, chip: text, "on-chip": "#ffffff" },
  dark: { accent: dAccent, "accent-text": dText, chip: dText, "on-chip": "#141416" },
});
const brands = {
  kiorex: brand("#3730a3", "#3730a3", "#a5a0f5", "#c7d2fe"),
  clinic: brand("#0d9488", "#0f766e", "#2dd4bf", "#5eead4"),
  nurse: brand("#e11d48", "#be123c", "#fda4af", "#fecdd3"),
  pharmacy: brand("#15803d", "#15803d", "#4ade80", "#86efac"),
  lab: brand("#7c3aed", "#6d28d9", "#c4b5fd", "#ddd6fe"),
  radiology: brand("#475569", "#475569", "#cbd5e1", "#e2e8f0"),
  dental: brand("#0e7490", "#0e7490", "#22d3ee", "#a5f3fc"),
  staff: brand("#6366f1", "#4338ca", "#a5b4fc", "#c7d2fe"),
};
module.exports = { themes, brands };
