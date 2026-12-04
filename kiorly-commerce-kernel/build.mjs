// Compiles src/*.ts (the single source, tested by test/*.test.ts with Node type stripping) to CommonJS + .d.ts so Nest products can require it,
// exactly as kiorex-engines/build.mjs does. Strict TypeScript: a type error fails the build.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
rmSync("dist", { recursive: true, force: true });
const files = readdirSync("src").filter((f) => f.endsWith(".ts")).map((f) => `src/${f}`);
const r = spawnSync("npx", ["--yes", "-p", "typescript@5", "tsc", ...files, "--outDir", "dist", "--rootDir", "src", "--module", "commonjs", "--target", "ES2022", "--declaration", "--strict", "--esModuleInterop", "--skipLibCheck", "--rewriteRelativeImportExtensions", "--lib", "ES2022,DOM"], { stdio: "inherit" });
if (r.status !== 0) process.exit(r.status ?? 1);
// declarations keep the ".ts" specifiers the sources use; consumers without allowImportingTsExtensions need them extensionless
for (const f of readdirSync("dist").filter((x) => x.endsWith(".d.ts"))) { const p = join("dist", f); writeFileSync(p, readFileSync(p, "utf8").replace(/(from\s+"\.\/[^"]+)\.ts"/g, '$1"')); }
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const idx = readFileSync("src/index.ts", "utf8").match(/COMMERCE_KERNEL_VERSION = "([^"]+)"/)?.[1];
if (idx !== pkg.version) { console.error(`COMMERCE_KERNEL_VERSION ${idx} != package.json ${pkg.version}`); process.exit(1); }
console.log(`built @kiorly/commerce-kernel ${pkg.version}: ${files.length} modules`);
