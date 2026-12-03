#!/usr/bin/env node
// Turns ONE real harness run (vitest JSON report + the source manifest + the stack configuration) into platform/traceability/xp-run-results.json and merges it into
// e2e-coverage-matrix.json and engine-readiness-matrix.json. Never invents a result: every row comes from the vitest report; a skipped test is reported as skipped.
//   node e2e/xp/report.mjs <vitest-json> [<manifest-json>]
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { flowsOf, qualifier, mergeXpRun } from "../../platform/traceability/lib/xp-results.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)); const WS = join(HERE, "../.."); const TR = join(WS, "platform/traceability");
const [vjson, man = join(WS, ".e2e/xp-src/manifest.json")] = process.argv.slice(2);
if (!vjson) { console.error("usage: report.mjs <vitest-json> [manifest]"); process.exit(2); }
const parts = vjson.split(",").map((f) => JSON.parse(readFileSync(f, "utf8"))); // the dev-mode run, then (optionally) the production-mode 30-security run
const v = { startTime: parts[0].startTime, testResults: parts.flatMap((x) => x.testResults) }; const manifest = JSON.parse(readFileSync(man, "utf8"));
const key = (p) => p.replace(/^.*\//, "").replace(/\.(e2e|xp)\.ts$/, "");
const tests = []; const files = [];
for (const f of v.testResults) {
  const k = key(f.name); const c = { key: k, file: f.name.replace(/^.*\/e2e\//, "e2e/"), passed: 0, failed: 0, skipped: 0 };
  for (const a of f.assertionResults) {
    const status = a.status === "passed" ? "passed" : a.status === "failed" ? "failed" : "skipped";
    c[status]++;
    tests.push({ file: k, title: a.title, status, durationMs: Math.round(a.duration ?? 0), flows: flowsOf(k, a.title), qualifier: qualifier(a.title), failure: status === "failed" ? String(a.failureMessages?.[0] ?? "").split("\n")[0].slice(0, 300) : undefined });
  }
  // a failed file with no failed test: the file did not run, or a beforeAll/afterAll hook failed (vitest then reports its tests as skipped). Counted as ONE failure, never hidden among the skips.
  if (f.status === "failed" && !f.assertionResults.some((a) => a.status === "failed")) { c.failed++; tests.push({ file: k, title: `(${f.assertionResults.length ? "suite setup failed" : "file failed to run"}) ${String(f.message ?? "").split("\n")[0].slice(0, 200)}`, status: "failed", flows: flowsOf(k, ""), qualifier: null, failure: String(f.message ?? "").split("\n")[0].slice(0, 300) }); }
  files.push(c);
}
const sh = (c) => { try { return execSync(c, { cwd: WS, encoding: "utf8" }).trim(); } catch { return null; } };
const run = {
  runId: `xp-${new Date(v.startTime).toISOString().replace(/[:.]/g, "-")}`,
  startedAt: new Date(v.startTime).toISOString(), finishedAt: new Date().toISOString(),
  workspaceCommit: sh("git rev-parse --short HEAD"), workspaceDirty: !!sh("git status --porcelain -- e2e platform/traceability"),
  environment: "private local cross-product stack (e2e/scripts/xp-stack.sh): own Postgres cluster :5499, FRESH databases migrated and seeded with the products' synthetic demo seeds, services on :4950-:4956 built from throw-away clones of each repository's origin tip. Not kx-test, not the live Clinic, no Dr Ahmed data, no real provider, no real money.",
  sources: manifest.repos.map((r) => ({ repo: r.repo, ref: r.ref, sha: r.sha.slice(0, 10) })),
  config: [
    "PSP_MODE=sandbox-fake (no PSP, no money)", "MESSAGING_MODE=log (no SMS / WhatsApp / email / push sent)", "Kiorex messaging quiet window emptied (start = end) on the private database so results never depend on the time of day; quiet-hours scheduling is unit-tested in the platform", "AI_PROVIDER=fake", "30-security runs on a SECOND fresh stack booted with NODE_ENV=production (XP_PROD=1, synthetic production secrets as sec-stack.sh)", "Radiology RM_MODE=simulated: in-process SimulatedPacs only (no real PACS); PSP and notifier not wired; signed outbound dispatcher to the private Kiorex on",
    "Clinic KIOREX_PASSPORT_MODE=real (Health Passport redeemed through the real signed Kiorex partner route)", "Clinic PATIENT_IDENTITY_EVENTS_OUTBOX=on (live default is off: identity events then stay inside the Clinic)",
    "Launch-locked flags used by the suites carry DEV-ONLY-NOT-A-REAL-GATE evidence on the private databases only", "Pharmacy and Lab KIOREX_MODE=real against the private Kiorex", "Synthetic market deny-list word for the E16 test only (real Egypt list is a founder/regulator action)",
  ],
  totals: { files: files.length, tests: tests.length, passed: tests.filter((t) => t.status === "passed").length, failed: tests.filter((t) => t.status === "failed").length, skipped: tests.filter((t) => t.status === "skipped").length },
  files, tests,
  gapsConfirmedAtRuntime: tests.filter((t) => /G-P0-0\d|FINDING|BLOCKED/.test(t.title)).map((t) => ({ test: `${t.file}: ${t.title}`, status: t.status })),
};
writeFileSync(join(TR, "xp-run-results.json"), JSON.stringify(run, null, 1) + "\n");
const j = (n) => JSON.parse(readFileSync(join(TR, n), "utf8"));
const e2e = j("e2e-coverage-matrix.json"), ready = j("engine-readiness-matrix.json"), flows = j("user-flow-registry.json");
mergeXpRun(e2e, ready, flows, run);
writeFileSync(join(TR, "e2e-coverage-matrix.json"), JSON.stringify(e2e, null, 1) + "\n");
writeFileSync(join(TR, "engine-readiness-matrix.json"), JSON.stringify(ready, null, 1) + "\n");
console.log(JSON.stringify({ runId: run.runId, totals: run.totals, flows: Object.fromEntries(Object.entries(e2e.xpRun.flows).map(([k, x]) => [k, `${x.label} (${x.passed}/${x.tests} passed, ${x.failed} failed, ${x.skipped} skipped)`])) }, null, 1));
