#!/usr/bin/env node
// SEO guard: every authenticated or operational web app must ship <meta name="robots" content="noindex, nofollow"> and a public/robots.txt that disallows everything.
// Indexable surfaces (Kiorly marketing site, marketplace SSR pages) are not listed here: they switch on by environment (see _docs/growth/SEO_PLAYBOOK.md).
//   node scripts/seo/guard-noindex.mjs        (exit 1 on a miss)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const ws = resolve(here, "../..");          // kiorex-v2
const clinic = process.env.CLINIC_REPO ?? resolve(ws, "../kiorly-clinics-management");
const APPS = [
  [ws, "kiorex-account/apps/kiorly-home", "index.html"],
  [ws, "kiorex-platform/apps/web", "index.html"],
  [ws, "kiorex-platform/apps/ops", "index.html"],
  [ws, "kiorly-pharmacy/apps/web", "index.html"],
  [ws, "kiorly-lab/apps/web", "index.html"],
  [ws, "kiorly-radiology/apps/web", "public/index.html"],
  [ws, "kiorly", "public/index.html"],
  [clinic, "apps/web", "index.html"],
];
let bad = 0;
for (const [root, dir, html] of APPS) {
  const base = join(root, dir);
  if (!existsSync(base)) { console.log(`SKIP  ${dir} (not checked out)`); continue; }
  const h = readFileSync(join(base, html), "utf8");
  const meta = /<meta\s+name="robots"\s+content="[^"]*noindex[^"]*"/i.test(h);
  const rp = join(base, "public/robots.txt");
  const robots = existsSync(rp) && /^Disallow:\s*\/\s*$/m.test(readFileSync(rp, "utf8"));
  const ok = meta && robots; if (!ok) bad++;
  console.log(`${ok ? "OK   " : "FAIL "} ${dir}  meta-noindex=${meta} robots-disallow=${robots}`);
}
process.exit(bad ? 1 : 0);
