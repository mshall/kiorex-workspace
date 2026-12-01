// Compiles ../platform/engines/*.ts (the single source, tested by ../platform/test) to CommonJS + .d.ts so Nest products can require it.
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
const files = readdirSync("../platform/engines").filter((f) => f.endsWith(".ts"));
const r = spawnSync("npx", ["--yes", "-p", "typescript@5", "tsc", ...files.map((f) => `../platform/engines/${f}`), "--outDir", "dist", "--module", "commonjs", "--target", "ES2022", "--declaration", "--strict", "--skipLibCheck", "--rootDir", "../platform/engines"], { stdio: "inherit" });
if (r.status !== 0) process.exit(r.status ?? 1);
const names = files.map((f) => f.replace(/\.ts$/, ""));
writeFileSync("dist/index.js", names.map((n) => `exports.${n.replace(/-([a-z])/g, (_, c) => c.toUpperCase())} = require("./${n}");`).join("\n") + "\n");
writeFileSync("dist/index.d.ts", names.map((n) => `export * as ${n.replace(/-([a-z])/g, (_, c) => c.toUpperCase())} from "./${n}";`).join("\n") + "\n");
console.log("built", names.join(", "));
