// node shots.mjs [outDir] : screenshots of preview.html (synthetic data) in EN/AR, light/dark, desktop and phone. Needs playwright (workspace node_modules).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve, extname } from "node:path";
import { chromium } from "playwright";
const brandDir = resolve(import.meta.dirname, ".."), out = resolve(process.argv[2] ?? join(brandDir, "../_docs/design/screens"));
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = join(brandDir, decodeURIComponent(new URL(req.url, "http://x").pathname));
  try { if (!path.startsWith(brandDir)) throw 0; const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/cards/preview.html`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
for (const theme of ["light", "dark"]) for (const lang of ["en", "ar"]) for (const [size, viewport] of [["desktop", { width: 1200, height: 800 }], ["phone", { width: 390, height: 800 }]]) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${base}?theme=${theme}&lang=${lang}`);
  await page.waitForTimeout(2500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) errors.push(`${theme} ${lang} ${size}: horizontal overflow ${overflow}px`);
  await page.screenshot({ path: join(out, `cards-${theme}-${lang}-${size}.png`), fullPage: true });
  await page.close();
}
await browser.close(); server.close();
console.log(errors.length ? errors.join("\n") : "ok: no console errors, no horizontal overflow");
