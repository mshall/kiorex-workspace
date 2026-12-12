// V5.1 runtime evidence generator. Runs the real test files, parses their TAP output and writes result JSON under _docs/v51/ (nothing is typed in by hand),
// builds the domain action registry from the V5.0 playbook registry, and measures in-memory runtime throughput. Usage (from platform/): node qualification/v51-runtime-evidence.mjs
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateAction, RISK_TIER_OF, authorityCap, DomainActionRegistry } from "../engines/automation-policy.ts";
import { WorkflowRuntime, MemoryExecutionStore } from "../engines/workflow-runtime.ts";
import { LOGICAL_AGENT_ROLES } from "../engines/digital-workforce.ts";

const out = new URL("../../_docs/v51/", import.meta.url).pathname; mkdirSync(out, { recursive: true });
const sha = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
const asOf = process.env.V51_AS_OF ?? new Date().toISOString();
const write = (name, obj) => writeFileSync(out + name, JSON.stringify(obj, null, 2) + "\n");

// ---- 1. real test run, parsed ----------------------------------------------------------------------------------------------------------------------------
const files = ["test/v51-workflow-runtime.test.ts", "test/v51-automation-governance.test.ts", "test/autopilot.test.ts"];
const run = spawnSync("node", ["--test", "--test-reporter=tap", ...files], { encoding: "utf8" });
const results = [];
for (const line of run.stdout.split("\n")) { const m = /^(not ok|ok) (\d+) - (.*?)( # SKIP.*)?$/.exec(line); if (m) results.push({ name: m[3], result: m[4] ? "SKIPPED" : m[1] === "ok" ? "PASSED" : "FAILED" }); }
const sum = { passed: results.filter((r) => r.result === "PASSED").length, failed: results.filter((r) => r.result === "FAILED").length, skipped: results.filter((r) => r.result === "SKIPPED").length };
const pick = (re) => results.filter((r) => re.test(r.name));
const meta = { asOf, sourceSha: sha, command: `node --test ${files.join(" ")}`, scope: "in-memory fixtures; no database, network or real provider", limitations: ["zero observed failures in testing does not prove future failures are impossible", "no production traffic, no pilot telemetry"] };

write("DURABLE_EXECUTION_AND_RECOVERY_RESULTS.json", { ...meta, summary: sum, scenarios: pick(/^(\d+) /).map((r) => ({ ...r, scenario: Number(r.name.split(" ")[0]) })), recovery: pick(/crash recovery|unknown external|safe retry|compensation|cancellation|kill switch/) });
write("AI_AGENT_TOOL_AUTHORIZATION_RESULTS.json", { ...meta, summary: { cases: pick(/agent|approval for a consequential tool|prompt injection|registration rules|multi-agent/).length }, results: pick(/agent|approval for a consequential tool|prompt injection|registration rules|multi-agent/) });
write("MULTI_AGENT_SECURITY_EVALUATION.json", { ...meta, controls: ["delegation only narrows tools, risk and authority", "delegation depth cap", "per-run call cap", "per-agent budget", "write refused when driven by untrusted content", "no tax tool can be registered or called"], results: pick(/multi-agent|prompt injection|registration rules/) });
write("SELF_HEALING_OPERATIONS_RESULTS.json", { ...meta, results: pick(/self-healing|unknown external|safe retry/), note: "recovery plans and verification rules are tested; no real integration was disconnected or restarted" });
write("AUTOMATION_SECURITY_AND_PRIVACY_RESULTS.json", { ...meta, results: pick(/tenant isolation|product isolation|stale authorization|tax boundary|prompt injection|process mining accepts|platform centre|organisation centre|visible|de-duplication/), notes: ["platform centre exposes aggregates only (asserted)", "process-mining events carrying screenshots, keystrokes or employee ids are rejected (asserted)"] });
write("AUTOMATION_FAILURE_INJECTION_RESULTS.json", { ...meta, injected: ["duplicate trigger", "worker crash after a committed effect", "handler failure", "handler timeout (unknown outcome)", "revoked authorization mid-run", "budget exhaustion", "expired approval", "changed approval parameters", "prohibited tax action in a definition", "concurrent reservations against one cap", "automation outage buffering"], results: pick(/^(7|8|9|10|11|12|13|14|18|19|20|23|30) |tax boundary|cost ledger/), notSimulated: ["database interruption", "AI provider outage", "queue overload", "out-of-order delivery across brokers"] });

// ---- 2. domain action registry derived from the V5.0 playbook registry ---------------------------------------------------------------------------------------
const pb = JSON.parse(readFileSync(new URL("../../_docs/v5/DOMAIN_ACTION_PLAYBOOK_REGISTRY.json", import.meta.url), "utf8"));
const actions = pb.playbooks.map((p) => {
  const risk = RISK_TIER_OF[p.riskClass], a = {
    id: p.id, domain: p.domain, product: p.domain.toLowerCase(), title: p.id, input: {}, output: {}, requiredPermission: "fi.action.execute", risk, maxAuthority: p.targetLevel, requiresApproval: risk !== "R1", clinical: p.riskClass === "CLINICAL",
    tenantScope: "ORG", idempotency: "KEY", sideEffect: "INTERNAL_WRITE", externalDependency: null, compensation: { actionId: `${p.id}.compensate` },
  };
  const issues = validateAction(a);
  return { ...a, planned: true, handler: p.executionAdapter === "NOT_BUILT" ? "NOT_BUILT" : p.executionAdapter, status: p.status, validationIssues: issues, authorityCap: authorityCap(risk, a.clinical) };
});
write("DOMAIN_ACTION_REGISTRY.json", { ...meta, source: "_docs/v5/DOMAIN_ACTION_PLAYBOOK_REGISTRY.json (66 planned playbooks)", counts: { planned: actions.length, withHandler: actions.filter((x) => x.handler !== "NOT_BUILT").length, schemaIssues: actions.filter((x) => x.validationIssues.length).length },
  honesty: "Entries are planned actions with their governing tier and cap. An action is executable only when a product handler is registered; withHandler counts those. Input/output schemas are completed per product when the handler is built.", actions });

// ---- 3. agent registry: the logical roles of Part 100 ------------------------------------------------------------------------------------------------------
write("DIGITAL_WORKFORCE_AGENT_REGISTRY.json", { ...meta, rule: "logical responsibilities, not separately deployed agents; ACTIVE needs a passing evaluation", agents: LOGICAL_AGENT_ROLES.map((r) => ({ id: r, status: "DRAFT", activeTools: [], evaluation: null, maxAuthorityUntilEvaluated: "A1", note: "registered when its product pack provides typed tools and an evaluation set" })) });

// ---- 4. template catalogue ----------------------------------------------------------------------------------------------------------------------------------
write("AUTOMATION_TEMPLATE_CATALOGUE.json", { ...meta, counts: { candidates: pb.playbooks.length, executableTemplates: 1, fixtureTested: 1, qualifiedForLive: 0, active: 0 },
  honesty: "Only the exemplar template exercised in tests (pharmacy.restock, FIXTURE_TESTED) is counted as a template. The 66 V5.0 playbooks are candidates until a product handler exists; they are not counted as templates.",
  longTermAmbitionNote: "400+ is an ambition, not a count",
  templates: [{ id: "pharmacy.restock", version: 1, product: "pharmacy", qualification: "FIXTURE_TESTED", lifecycle: "DRAFT", requiredIntegrations: [{ id: "supplier-api", minState: "SANDBOX_QUALIFIED" }], activationBlockedBy: "supplier-api integration is not SANDBOX_QUALIFIED" }],
  candidates: pb.playbooks.map((p) => ({ id: p.id, domain: p.domain, targetLevel: p.targetLevel, riskClass: p.riskClass, status: "CANDIDATE" })) });

// ---- 5. measured throughput (in-memory, single process) ----------------------------------------------------------------------------------------------------
{
  const reg = new DomainActionRegistry();
  reg.register({ id: "perf.task.create", domain: "X", product: "x", title: "t", input: {}, output: {}, requiredPermission: "p", risk: "R1", maxAuthority: "A3", requiresApproval: false, tenantScope: "ORG", idempotency: "KEY", sideEffect: "INTERNAL_WRITE", externalDependency: null, compensation: { actionId: "u" } });
  const handlers = new Map([["perf.task.create", { async execute(c) { return { effectRef: c.idempotencyKey.slice(0, 12) }; } }]]);
  const rt = new WorkflowRuntime({ actions: reg, handlers, store: new MemoryExecutionStore(), authorize: () => true, audit: () => {}, now: () => "2026-12-12T08:00:00Z", maxConcurrentPerTenant: 1e9 });
  rt.register({ id: "perf.wf", version: 1, domain: "X", product: "x", title: "perf", trigger: { eventType: "e" }, riskTier: "R1", level: "A3", start: "a", steps: { a: { id: "a", kind: "action", actionId: "perf.task.create", params: {}, next: "e" }, e: { id: "e", kind: "end" } }, maxSteps: 10, maxDurationMs: 1e9, maxCausationDepth: 3, cooldownMs: 0, lifecycle: "ACTIVE" });
  const N = 2000, lat = []; const t0 = performance.now();
  for (let i = 0; i < N; i++) { const s0 = performance.now(); const s = rt.start("perf.wf", { eventId: `e${i}`, tenant: `t${i % 20}`, actorId: "m" }); await rt.advance(s.exec.id, `t${i % 20}`); lat.push(performance.now() - s0); }
  const total = performance.now() - t0; lat.sort((a, b) => a - b);
  write("AUTOMATION_PERFORMANCE_RESULTS.json", { ...meta, kind: "in-memory micro-benchmark, one process, JSON-serialising store, no network or database", executions: N, tenants: 20, totalMs: Math.round(total), executionsPerSecond: Math.round(N / (total / 1000)), latencyMs: { p50: +lat[Math.floor(N * 0.5)].toFixed(3), p95: +lat[Math.floor(N * 0.95)].toFixed(3), p99: +lat[Math.floor(N * 0.99)].toFixed(3) }, caveat: "Not a production capacity figure. A persistent store, real handlers and network latency will dominate. Re-measure on AWS test with the database-backed store." });
}
console.log(JSON.stringify({ sum, files: files.length, sha: createHash("sha1").update(sha).digest("hex").slice(0, 7) }));
if (sum.failed) process.exit(1);
