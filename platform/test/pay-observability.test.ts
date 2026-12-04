// Kiorly Pay WS4 (mandate 38): payment observability definitions are complete, consistent, privacy-safe, and the generated artefacts are current.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALERTS, CLOUDWATCH_ALARMS, CLOUDWATCH_METRICS, DASHBOARDS, FORBIDDEN_LABELS, LABELS, METRICS, REQUIRED_ALERT_CLASSES } from "../observability/payments/definitions.ts";
import { artefacts } from "../observability/payments/generate.ts";

const DIR = join(import.meta.dirname, "..", "observability", "payments");
const WORKSPACE = join(import.meta.dirname, "..", "..");
const byName = new Map(METRICS.map((m) => [m.name, m]));
const base = (n: string) => n.replace(/_(bucket|sum|count)$/, "");
const exprs = [...ALERTS.map((a) => a.expr), ...DASHBOARDS.flatMap((d) => d.panels.flatMap((p) => p.exprs.map((e) => e.expr)))];

test("metric names are unique, prefixed, and use only declared, privacy-safe labels", () => {
  assert.equal(byName.size, METRICS.length);
  for (const m of METRICS) {
    assert.match(m.name, /^kiorly_pay_[a-z0-9_]+$/);
    if (m.type === "counter") assert.match(m.name, /_total$/, m.name);
    for (const l of m.labels) { assert.ok(l in LABELS, `${m.name}: label ${l} has no declared vocabulary`); assert.ok(!FORBIDDEN_LABELS.includes(l), `${m.name}: forbidden label ${l}`); }
  }
});

test("every expression references defined metrics and only labels those metrics carry", () => {
  for (const e of exprs) {
    const used = [...e.matchAll(/kiorly_pay_[a-z0-9_]+/g)].map((m) => base(m[0]));
    assert.ok(used.length > 0, e);
    for (const u of used) assert.ok(byName.has(u), `undefined metric ${u} in: ${e}`);
    const allowed = new Set([...used.flatMap((u) => byName.get(u)!.labels), "le"]);
    const labels = [...e.matchAll(/\b([a-z_]+)\s*(=~|!~|!=|=)\s*"/g)].map((m) => m[1]).concat([...e.matchAll(/by \(([^)]*)\)/g)].flatMap((m) => m[1].split(",").map((s) => s.trim())));
    for (const l of labels) assert.ok(allowed.has(l), `label ${l} not on ${used.join(",")}: ${e}`);
    for (const f of FORBIDDEN_LABELS) assert.ok(!labels.includes(f), `forbidden label ${f}`);
  }
});

test("every mandate-38 alert class is covered; every alert has severity, owner, runbook and a unique name", () => {
  for (const c of REQUIRED_ALERT_CLASSES) assert.ok(ALERTS.some((a) => a.covers === c), `no alert covers ${c}`);
  assert.equal(new Set(ALERTS.map((a) => a.name)).size, ALERTS.length);
  for (const a of ALERTS) { assert.ok(a.owner && a.summary && /^\d+[mh]$/.test(a.for)); assert.match(a.runbook, /^_docs\/payments\/PAY_[A-Z_]+\.md#[a-z0-9-]+$/); }
});

test("every runbook anchor an alert points to exists as a heading in the runbook", () => {
  for (const a of ALERTS) {
    const [file, anchor] = a.runbook.split("#");
    const p = join(WORKSPACE, file);
    assert.ok(existsSync(p), `missing runbook ${file}`);
    const slugs = readFileSync(p, "utf8").split("\n").filter((l) => /^#{2,4} /.test(l)).map((l) => l.replace(/^#+ /, "").toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replace(/ +/g, "-"));
    assert.ok(slugs.includes(anchor), `${file} has no heading for #${anchor}`);
  }
});

test("dashboards: unique uids, each panel has a query, the four views exist", () => {
  assert.deepEqual(DASHBOARDS.map((d) => d.uid).sort(), ["kiorly-pay-executive", "kiorly-pay-financial", "kiorly-pay-providers", "kiorly-pay-security"]);
  for (const d of DASHBOARDS) for (const p of d.panels) assert.ok(p.exprs.length > 0, `${d.uid}/${p.title}`);
});

test("generated artefacts are current (run node platform/observability/payments/generate.ts)", () => {
  for (const [f, body] of Object.entries(artefacts())) {
    const p = join(DIR, "generated", f);
    assert.ok(existsSync(p), `missing generated/${f}`);
    assert.equal(readFileSync(p, "utf8"), body, `generated/${f} is stale`);
  }
  for (const d of DASHBOARDS) JSON.parse(readFileSync(join(DIR, "generated", "grafana", `${d.uid}.json`), "utf8"));
});

test("kx-test CloudWatch bridge: alarms read published metrics, metrics come from emitted names, alarms mirror rules, within the free metric allowance", () => {
  const cw = new Map(CLOUDWATCH_METRICS.map((m) => [m.name, m]));
  assert.equal(cw.size, CLOUDWATCH_METRICS.length);
  assert.ok(CLOUDWATCH_METRICS.length <= 9, "9 custom metrics max: the account already publishes Kiorex/test BackupOk and the free tier is 10");
  for (const m of CLOUDWATCH_METRICS) if (m.reduce !== "heartbeat") assert.equal(byName.get(m.from)?.emitted, true, `${m.name} reads ${m.from}, which the platform does not emit`);
  assert.equal(new Set(CLOUDWATCH_ALARMS.map((a) => a.name)).size, CLOUDWATCH_ALARMS.length);
  for (const a of CLOUDWATCH_ALARMS) {
    assert.ok(cw.has(a.metric), `${a.name}: metric ${a.metric} is not published`);
    assert.match(a.name, /^pay-[a-z-]+$/);
    if (a.alert !== "KiorlyPayMetricsFeedMissing") assert.ok(ALERTS.some((r) => r.name === a.alert), `${a.name} mirrors unknown rule ${a.alert}`);
    const anchor = /PAY_INCIDENT_RUNBOOK\.md#([a-z0-9-]+)/.exec(a.description)?.[1];
    assert.ok(anchor, `${a.name}: description must link a runbook section`);
    const slugs = readFileSync(join(WORKSPACE, "_docs/payments/PAY_INCIDENT_RUNBOOK.md"), "utf8").split("\n").filter((l) => /^#{2,4} /.test(l)).map((l) => l.replace(/^#+ /, "").toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().replace(/ +/g, "-"));
    assert.ok(slugs.includes(anchor!), `runbook has no #${anchor}`);
  }
  assert.ok(CLOUDWATCH_ALARMS.some((a) => a.metric === "kiorly_pay_metrics_scrape_ok" && a.missing === "breaching"), "a dead publisher must alarm");
});

test("metrics marked emitted are exactly the names kiorex-platform PayMetricsService exposes (when the sibling checkout is present)", (t) => {
  const src = join(WORKSPACE, "kiorex-platform", "apps", "api", "src", "pay", "pay-metrics.service.ts");
  if (!existsSync(src)) { t.skip("kiorex-platform checkout not present"); return; }
  const emittedInPlatform = new Set([...readFileSync(src, "utf8").matchAll(/g\('(kiorly_pay_[a-z0-9_]+)'/g)].map((m) => m[1]));
  const markedEmitted = new Set(METRICS.filter((m) => m.emitted).map((m) => m.name));
  assert.deepEqual([...markedEmitted].sort(), [...emittedInPlatform].sort());
});

test("the kx-test host publisher publishes exactly CLOUDWATCH_METRICS, with the same sources and reductions, and never prints the token", () => {
  const sh = readFileSync(join(WORKSPACE, "infra/tofu/deploy/pay-metrics/kx-pay-metrics.sh"), "utf8");
  const rows = [...sh.matchAll(/^(?:M=")?(kiorly_pay_[a-z0-9_]+)\|(kiorly_pay_[a-z0-9_]+)\|([a-z_]+)"?$/gm)].map((m) => `${m[1]}|${m[2]}|${m[3]}`).sort();
  const want = CLOUDWATCH_METRICS.filter((m) => m.reduce !== "heartbeat").map((m) => `${m.name}|${m.from}|${m.reduce}`).sort();
  assert.deepEqual(rows, want);
  assert.match(sh, /add kiorly_pay_metrics_scrape_ok 1/); assert.match(sh, /add kiorly_pay_metrics_scrape_ok 0/);
  assert.match(sh, /-H @-/, "token goes to curl on stdin");
  for (const l of sh.split("\n").filter((x) => /\$token|\$\{token/.test(x))) assert.ok(/^if token=|\| curl .*-H @-|^unset token/.test(l.trim()), `token used outside curl stdin: ${l}`);
  for (const l of sh.split("\n").filter((x) => /kx_log/.test(x))) assert.doesNotMatch(l, /token/i, l);
});
