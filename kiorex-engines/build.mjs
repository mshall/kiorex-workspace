// Compiles ../platform/engines/*.ts (the single source, tested by ../platform/test) and ../platform/testkit/*.ts to CommonJS + .d.ts so Nest products can require them.
// Output: dist/<engine>.js, dist/testkit/*.js (import "@kiorex/engines/testkit" through the testkit/ stub), dist/fingerprints.json (D1 duplicate detector, ADR-100).
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
rmSync("dist", { recursive: true, force: true });
const common = ["--module", "commonjs", "--target", "ES2022", "--declaration", "--strict", "--esModuleInterop", "--skipLibCheck", "--rewriteRelativeImportExtensions", "--types", "node", "--typeRoots", resolve("../node_modules/@types")];
const tsc = (dir, out) => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const r = spawnSync("npx", ["--yes", "-p", "typescript@5", "tsc", ...files.map((f) => `${dir}/${f}`), "--outDir", out, "--rootDir", dir, ...common], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
  return files.map((f) => f.replace(/\.ts$/, ""));
};
// declarations keep the ".ts" specifiers the sources use under type stripping; consumers without allowImportingTsExtensions need them extensionless
const fixDts = (dir) => { for (const f of readdirSync(dir).filter((x) => x.endsWith(".d.ts"))) { const t = readFileSync(join(dir, f), "utf8"); writeFileSync(join(dir, f), t.replace(/(from\s+"\.\/[^"]+)\.ts"/g, '$1"')); } };
const camel = (n) => n.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const names = tsc("../platform/engines", "dist"); fixDts("dist");
writeFileSync("dist/index.js", names.map((n) => `exports.${camel(n)} = require("./${n}");`).join("\n") + "\n");
writeFileSync("dist/index.d.ts", names.map((n) => `export * as ${camel(n)} from "./${n}";`).join("\n") + "\n");
const kit = tsc("../platform/testkit", "dist/testkit"); fixDts("dist/testkit");
writeFileSync("dist/testkit/index.js", kit.filter((n) => n !== "index").map((n) => `exports.${camel(n)} = require("./${n}");`).join("\n") + "\n");
writeFileSync("dist/testkit/index.d.ts", kit.filter((n) => n !== "index").map((n) => `export * as ${camel(n)} from "./${n}";`).join("\n") + "\n");
// Where typescript lives (the npx cache), so the fingerprint generator can load it.
const w = spawnSync("npx", ["--yes", "-p", "typescript@5", "-c", "command -v tsc"], { encoding: "utf8" });
const tsBase = dirname(dirname(w.stdout.trim()));
const { writeFingerprints } = createRequire(import.meta.url)("./dist/testkit/arch-fitness.js");
writeFingerprints("../platform/engines", "dist/fingerprints.json", [join(tsBase, "x")]);
mkdirSync("testkit", { recursive: true });
writeFileSync("testkit/package.json", JSON.stringify({ name: "@kiorex/engines-testkit", private: true, main: "../dist/testkit/index.js", types: "../dist/testkit/index.d.ts" }, null, 1) + "\n");
console.log("built", names.join(", "), "| testkit", kit.join(", "));
