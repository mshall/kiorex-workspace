// V5.1 Part 16 / acceptance gate (Part 232): the provider tax boundary is enforced by architecture checks, not only by unit tests. Static, read-only.
// Scans workspace-owned registries, workflows, engines and marketing copy, plus every sibling product repo that is present.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { WORKSPACE } from "../registry/facts.ts";
import { findViolations, misleadingFiscalClaim } from "../engines/tax-boundary.ts";

const SKIP = new Set(["node_modules", "dist", ".e2e-dist", ".api-dist", "build", "generated", "cdk.out", "coverage", ".git", "_wt", "_legacy", "_private", "test-results", "playwright-report"]);
function walk(dir: string, re: RegExp, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (SKIP.has(f)) continue; const p = join(dir, f); const st = statSync(p);
    if (st.isDirectory()) walk(p, re, out); else if (re.test(f)) out.push(p);
  }
  return out;
}
const TAX_HOST = /(invoicing\.eta\.gov\.eg|id\.eta\.gov\.eg|eta\.gov\.eg\/api|zatca\.gov\.sa|fatoora|tax\.gov\.ae|eservices\.tax\.gov\.ae)/i;
const SIBLINGS = ["clinics-management", "kiorly-pharmacy", "kiorly-lab", "kiorly-radiology", "kiorly-dental", "kiorex-platform", "kiorex-account", "kiorly", "kiorly-clinics-management"];

test("no workflow, schedule or deploy file reaches a tax-authority host or runs a tax job", () => {
  const files = [join(WORKSPACE, ".github", "workflows"), ...SIBLINGS.map((s) => join(WORKSPACE, s, ".github", "workflows"))].flatMap((d) => walk(d, /\.ya?ml$/));
  const bad: string[] = [];
  for (const f of files) {
    const t = readFileSync(f, "utf8");
    if (TAX_HOST.test(t)) bad.push(`${relative(WORKSPACE, f)}: tax host`);
    for (const m of t.matchAll(/^\s*(?:name|run|id)\s*:\s*(.+)$/gm)) { const v = findViolations(m[1]!.replace(/["']/g, ""), "SCHEDULED_JOB"); if (v.length) bad.push(`${relative(WORKSPACE, f)}: ${m[1]!.trim()} → ${v[0]!.capability}`); }
  }
  assert.deepEqual(bad, []);
});

test("no registry or catalogue JSON declares a prohibited action, adapter, tool, flag or category", () => {
  const roots = [join(WORKSPACE, "_docs", "v5"), join(WORKSPACE, "_docs", "v51"), join(WORKSPACE, "platform", "registry"), join(WORKSPACE, "platform", "traceability")];
  const bad: string[] = [];
  for (const f of roots.flatMap((r) => walk(r, /\.json$/)).filter((x) => !/_RESULTS\.json$/.test(x))) { // result logs name tests, not registered capabilities
    const j = JSON.parse(readFileSync(f, "utf8")) as unknown;
    const visit = (n: unknown, path: string): void => {
      if (Array.isArray(n)) n.forEach((x, i) => visit(x, `${path}[${i}]`));
      else if (n && typeof n === "object") for (const [k, v] of Object.entries(n)) {
        if (typeof v === "string" && /^(id|key|flag|tool|tools|adapterId|executionAdapterId|action|actionId|category|protocol|vendor|name)$/i.test(k) && !/^(note|why|reason|see|description)$/i.test(k)) {
          const hit = findViolations(v, "ACTION_ID").filter((x) => x.capability !== "TAX_AUTHORITY_COMMUNICATION" || !/prohibit|retired|blocked/i.test(JSON.stringify(n)));
          if (hit.length && !(n as Record<string, unknown>)["state" as never]?.toString().match(/PROHIBITED_BY_FOUNDER_POLICY/)) bad.push(`${relative(WORKSPACE, f)} ${path}.${k}=${v} → ${hit[0]!.capability}`);
        } else visit(v, `${path}.${k}`);
      }
    };
    visit(j, "$");
  }
  assert.deepEqual(bad, []);
});

test("engine sources never name a tax-authority endpoint (the boundary module is the only file allowed to list them)", () => {
  const bad: string[] = [];
  for (const f of walk(join(WORKSPACE, "platform", "engines"), /\.ts$/)) {
    if (f.endsWith("tax-boundary.ts")) continue;
    if (TAX_HOST.test(readFileSync(f, "utf8"))) bad.push(relative(WORKSPACE, f));
  }
  assert.deepEqual(bad, []);
});

test("sibling products have no tax-authority host in runtime source (ADR-011), whatever the flag", () => {
  const bad: string[] = [];
  for (const s of SIBLINGS) for (const g of ["apps", "packages", "src"]) for (const f of walk(join(WORKSPACE, s, g), /\.(ts|tsx|js|mjs)$/)) {
    if (/\.(test|spec)\.|\.node\.test\.|\.gen\.|\/test\//.test(f)) continue;
    if (TAX_HOST.test(readFileSync(f, "utf8"))) bad.push(relative(WORKSPACE, f));
  }
  assert.deepEqual(bad, []);
});

test("public and product copy never claims government acceptance, validation or fiscal registration", () => {
  const roots = ["_marketing", join("_docs", "v5", "LANDING_CLAIM_HONESTY_AUDIT.md")].map((r) => join(WORKSPACE, r));
  const bad: string[] = [];
  for (const f of roots.flatMap((r) => (r.endsWith(".md") ? [r].filter(existsSync) : walk(r, /\.(html|md|mjs|ts|tsx|json)$/)))) {
    const t = readFileSync(f, "utf8");
    for (const line of t.split("\n")) if (misleadingFiscalClaim(line) && !/\b(never|not|no|without|prohibit|does not|doesn't|لا|ليس)\b/i.test(line)) bad.push(`${relative(WORKSPACE, f)}: ${line.trim().slice(0, 100)}`);
  }
  assert.deepEqual(bad, []);
});

test("an adapter in the Integration Hub registry cannot be advanced if it targets a tax authority", async () => {
  const { advance } = await import("../engines/integration-hub.ts");
  const r = advance({ id: "eg-eta-einvoice", category: "tax e-invoicing", vendor: "ETA", protocol: "ETA SDK", version: "1", state: "DISCOVERED", evidence: {} }, "DOCUMENTED", { kind: "VENDOR_DOCUMENT", ref: "x" });
  assert.deepEqual(r, { ok: false, code: "PROHIBITED_BY_FOUNDER_POLICY" });
});
