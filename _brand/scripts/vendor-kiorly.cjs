// Vendors the KIORLY brand kit into one app (copy, never symlink).
//   node _brand/scripts/vendor-kiorly.cjs <appDir> --kind web|native|widget|static [--product clinic] [--public public] [--all-products]
// web: kiorly-logo/{model,generated,index,KiorlyLogo.web}; native: model,generated,KiorlyLogo.native; widget: model,generated,KiorlyLogo.preact.
// Also refreshes (only when they already exist in the app): src/brand/tokens.css, tailwind-preset.cjs, shadcn-bridge.css, theme.ts, components/web/{KxBrandBackdrop,KxControls}.tsx.
// Static assets: the product's 4 SVGs (logo, logo-dark, icon, icon-dark) into <public>/brand/ and favicon.svg from the product icon. Never touches app code, locales or app components.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), args = process.argv.slice(2);
const app = path.resolve(args[0] || ""), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; };
if (!args[0] || !fs.existsSync(app)) { console.error("usage: vendor-kiorly.cjs <appDir> --kind web|native|widget|static [--product id] [--public dir]"); process.exit(64); }
const kind = opt("kind", "web"), product = opt("product", "core"), pub = opt("public", "public");
const REG = JSON.parse(fs.readFileSync(path.join(root, "kiorly-brand/registry.resolved.json"), "utf8"));
if (!REG.products[product] && !REG.aliases[product]) { console.error("unknown product", product); process.exit(64); }
const id = REG.aliases[product] || product, pre = id === "core" ? "kiorly" : "kiorly-" + id;
const cp = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); };
const brand = path.join(app, "src/brand");
const FILES = { web: ["model.ts", "generated.ts", "KiorlyLogo.web.tsx", "index.ts"], native: ["model.ts", "generated.ts", "KiorlyLogo.native.tsx"], widget: ["model.ts", "generated.ts", "KiorlyLogo.preact.tsx"], static: [] }[kind];
if (!FILES) { console.error("bad --kind"); process.exit(64); }
for (const f of FILES) cp(path.join(root, "kiorly-logo", f), path.join(brand, "kiorly-logo", f));
for (const [src, dst] of [["tokens.css", "tokens.css"], ["tailwind-preset.cjs", "tailwind-preset.cjs"], ["shadcn-bridge.css", "shadcn-bridge.css"], ["theme.ts", "theme.ts"], ["components/web/KxBrandBackdrop.tsx", "components/web/KxBrandBackdrop.tsx"], ["components/web/KxControls.tsx", "components/web/KxControls.tsx"]]) {
  if (fs.existsSync(path.join(brand, dst))) cp(path.join(root, src), path.join(brand, dst));
}
if (fs.existsSync(path.join(app, pub)) || kind === "static") {
  const prods = args.includes("--all-products") ? Object.keys(REG.products) : [id];
  for (const p of prods) { const q = p === "core" ? "kiorly" : "kiorly-" + p; for (const s of ["logo", "logo-dark", "icon", "icon-dark"]) cp(path.join(root, "kiorly-brand/dist/svg", `${q}-${s}.svg`), path.join(app, pub, "brand", `${q}-${s}.svg`)); }
  cp(path.join(root, "kiorly-brand/dist/svg", `${pre}-icon.svg`), path.join(app, pub, "favicon.svg"));
}
console.log("vendored kiorly brand into", app, `(${kind}, ${id})`);
