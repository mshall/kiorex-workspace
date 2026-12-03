// Runtime results of the cross-product harness (e2e/scripts/xp-run.sh) -> the committed registries.
// One source: platform/traceability/xp-run-results.json (written by e2e/xp/report.mjs from a real vitest JSON report). build.mjs and report.mjs both merge it
// into e2e-coverage-matrix.json (xpRun + per-scenario runtime rows) and engine-readiness-matrix.json (dimension crossProductE2E). No result is ever inferred:
// a flow is LOCAL_E2E_TESTED only when every test mapped to it PASSED in that run, none was skipped, and none is a BLOCKED / FINDING / HARNESS_BRIDGED test.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const FLOWS = ["F1-registration", "F2-appointment-booking", "F3-erx", "F4-lab", "F5-radiology", "F6-payment"];
/** default flows per file; a title rule below may move one test */
export const FILE_FLOWS = {
  "xp-00-bootstrap": ["BOOTSTRAP"], "xp-01-registration": ["F1-registration"], "xp-03-erx": ["F3-erx"], "xp-04-lab-correction": ["F4-lab"], "xp-04b-lab-correction-direct": ["F4-lab"], "xp-05-radiology": ["F5-radiology"],
  "xp-06-payment": ["F6-payment"], "xp-07-failure-injection": ["F2-appointment-booking"], "xp-08-comms": ["COMMS-ADR-101"], "xp-09-supplier-links": ["PROCUREMENT"], "xp-10-lab-device-gateway": ["F4-lab"], "xp-11-radiology-pacs": ["F5-radiology"], "xp-99-invariants": ["F6-payment"],
  // Kiorly Pay programme, final proof (mandate sections 36-37): every product on the real platform product payment API; the marketplace suite also proves F6 (deposit, accounting kept)
  "xp-20-pay-setup": ["KIORLY-PAY"], "xp-21-pay-clinic": ["KIORLY-PAY"], "xp-22-pay-pharmacy": ["KIORLY-PAY"], "xp-23-pay-lab": ["KIORLY-PAY"], "xp-24-pay-radiology-dental": ["KIORLY-PAY"],
  "xp-25-pay-marketplace": ["KIORLY-PAY", "F6-payment"], "xp-26-pay-outage": ["KIORLY-PAY"], "xp-27-pay-drain": ["KIORLY-PAY"], "xp-28-pay-ledger": ["KIORLY-PAY", "F6-payment"],
  "01-passport": ["F1-registration"], "03-booking-golden": ["F2-appointment-booking"], "07-cancellation-refund": ["F2-appointment-booking", "F6-payment"], "40-edge-money": ["F6-payment"],
  "41-lab-orders-cross-product": ["F4-lab"], "58-erx-relay": ["F3-erx"], "11-nurse-lab": ["F4-lab"], "30-security": ["SECURITY"],
};
const TITLE_RULES = [[/consent|G-P0-02|prescription/i, ["F3-erx"]], [/Radiology|imaging centre/i, ["F5-radiology"]], [/cross-tenant \(Clinic\)/i, ["F1-registration"]], [/Gate D|invariant/i, ["F6-payment"]]];
export const flowsOf = (fileKey, title) => {
  if (fileKey === "xp-07-failure-injection" || fileKey === "xp-99-invariants") for (const [re, f] of TITLE_RULES) if (re.test(title)) return f;
  return FILE_FLOWS[fileKey] ?? ["UNMAPPED"];
};
export const qualifier = (title) => (/^BLOCKED\b/.test(title) ? "BLOCKED" : /^FINDING\b|\bFINDING:/.test(title) ? "FINDING" : /HARNESS_BRIDGED|CONTRACT_FIXTURE/.test(title) ? "BRIDGED" : null);

export function loadXpResults(dir) {
  const p = join(dir, "xp-run-results.json");
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
}

/** per-flow verdict from the run's test rows */
export function flowVerdicts(run) {
  const out = {};
  for (const f of FLOWS) {
    const rows = run.tests.filter((t) => t.flows.includes(f));
    const c = { passed: 0, failed: 0, skipped: 0, blocked: 0, findings: 0, bridged: 0 };
    for (const t of rows) { c[t.status === "passed" ? "passed" : t.status === "failed" ? "failed" : "skipped"]++; if (t.qualifier === "BLOCKED") c.blocked++; if (t.qualifier === "FINDING") c.findings++; if (t.qualifier === "BRIDGED") c.bridged++; }
    const label = !rows.length ? "UNVERIFIED" : c.blocked ? "BLOCKED" : c.failed || c.skipped || c.findings || c.bridged ? "UNVERIFIED" : "LOCAL_E2E_TESTED";
    out[f] = { label, tests: rows.length, ...c, failedTests: rows.filter((t) => t.status === "failed").map((t) => t.title), skippedTests: rows.filter((t) => t.status !== "passed" && t.status !== "failed").map((t) => t.title), findings: rows.filter((t) => t.qualifier).map((t) => `${t.qualifier}: ${t.title}`) };
  }
  return out;
}

/** merges a run into the two matrix objects in place (both may be fresh from build.mjs or read from disk) */
export function mergeXpRun(e2e, readiness, flowsRegistry, run) {
  if (!run) return;
  const verdicts = flowVerdicts(run);
  e2e.xpRun = {
    note: "RUNTIME evidence from the cross-product harness (e2e/scripts/xp-run.sh) on a PRIVATE local stack. Not deployed, not signed in on any environment, no real provider: these labels never exceed LOCAL_E2E_TESTED.",
    runId: run.runId, startedAt: run.startedAt, finishedAt: run.finishedAt, workspaceCommit: run.workspaceCommit, environment: run.environment, sources: run.sources, config: run.config,
    totals: run.totals, flows: verdicts, files: run.files, gapsConfirmedAtRuntime: run.gapsConfirmedAtRuntime ?? [],
  };
  for (const s of e2e.scenarios ?? []) {
    const files = (s.testPath ?? []).map((p) => p.replace(/^.*\//, "").replace(/\.e2e\.ts$/, ""));
    const hit = run.files.filter((f) => files.includes(f.key));
    if (hit.length) { s.runtime = { runId: run.runId, passed: hit.reduce((a, f) => a + f.passed, 0), failed: hit.reduce((a, f) => a + f.failed, 0), skipped: hit.reduce((a, f) => a + f.skipped, 0), environment: "xp private stack" }; s.result = s.runtime.failed ? "FAILED" : s.runtime.skipped ? "PARTIAL (skipped tests are not passes)" : "PASSED"; s.evidenceLabel = !s.runtime.failed && !s.runtime.skipped ? "LOCAL_E2E_TESTED" : "UNVERIFIED"; s.runTimestamp = run.finishedAt; }
  }
  const engFlows = {}; for (const f of flowsRegistry.flows) for (const e of f.engines) (engFlows[e] ??= []).push(f.flowId);
  for (const e of readiness.engines ?? []) {
    const fl = engFlows[e.engineId] ?? [];
    const passed = fl.filter((f) => verdicts[f]?.label === "LOCAL_E2E_TESTED"), other = fl.filter((f) => verdicts[f]?.label !== "LOCAL_E2E_TESTED");
    e.dimensions.crossProductE2E = { label: !fl.length ? "NOT_APPLICABLE" : other.length ? (other.some((f) => verdicts[f]?.label === "BLOCKED") ? "BLOCKED" : "UNVERIFIED") : "LOCAL_E2E_TESTED", flowsPassed: passed, flowsNotPassed: other.map((f) => `${f}:${verdicts[f]?.label}`), runId: run.runId };
  }
}
