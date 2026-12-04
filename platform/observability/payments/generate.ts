// Renders definitions.ts into portable artefacts under generated/ (Prometheus alerting rules, Grafana dashboards, metrics catalogue). Never deploys anything.
// Usage: node platform/observability/payments/generate.ts   (the test fails when generated/ is stale)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ALERTS, CLOUDWATCH_ALARMS, CLOUDWATCH_METRICS, DASHBOARDS, LABELS, METRICS, type Dashboard } from "./definitions.ts";

const q = (s: string) => JSON.stringify(s); // a JSON string is a valid YAML double-quoted scalar

export function rulesYaml(): string {
  const lines = [
    "# GENERATED from platform/observability/payments/definitions.ts by generate.ts. Do not edit. Not deployed.",
    "# Prometheus alerting rules (Amazon Managed Service for Prometheus; Huawei AOM Prometheus-compatible instance: confirm rule import format before use).",
    "groups:",
    "  - name: kiorly-pay",
    "    rules:",
  ];
  for (const a of ALERTS) {
    lines.push(`      - alert: ${a.name}`, `        expr: ${q(a.expr)}`, `        for: ${a.for}`, "        labels:", `          severity: ${a.severity}`, `          team: ${q(a.owner)}`, `          covers: ${q(a.covers)}`,
      "        annotations:", `          summary: ${q(a.summary)}`, `          runbook: ${q(a.runbook)}`);
  }
  return lines.join("\n") + "\n";
}

export function grafana(d: Dashboard): unknown {
  let y = 0;
  return {
    uid: d.uid, title: d.title, description: d.description, tags: ["kiorly-pay", "generated"], schemaVersion: 39, editable: false, time: { from: "now-24h", to: "now" }, refresh: "1m",
    templating: { list: [{ name: "datasource", type: "datasource", query: "prometheus" }, ...d.variables.map((v) => ({ name: v, type: "query", datasource: { uid: "${datasource}" }, query: `label_values(kiorly_pay_payments_total, ${v})`, includeAll: true, multi: true, allValue: ".*", current: { text: "All", value: "$__all" } }))] },
    panels: d.panels.map((p, i) => {
      const w = p.kind === "stat" ? 8 : 12; const gridPos = { x: (i % 2) * 12, y, w, h: 8 }; if (i % 2 === 1) y += 8;
      return { id: i + 1, type: p.kind, title: p.title, datasource: { uid: "${datasource}" }, gridPos, fieldConfig: { defaults: { ...(p.unit ? { unit: p.unit } : {}) }, overrides: [] },
        targets: p.exprs.map((e, j) => ({ refId: String.fromCharCode(65 + j), expr: e.expr, ...(e.legend ? { legendFormat: e.legend } : {}) })) };
    }),
  };
}

export function catalogueMd(): string {
  const out = ["# Kiorly Pay metrics catalogue (GENERATED from definitions.ts; do not edit)", "", "Emitters wire these; WS4 defines them. Status `emitted` = kiorex-platform PayMetricsService exposes it today under this name; `planned` = specified, not yet emitted (rules on it cannot fire yet). Labels are bounded vocabularies or opaque ids only; no patient, card, amount, reference or free text.", "",
    "| Metric | Type | Labels | Emitter | Status | Meaning |", "|---|---|---|---|---|---|"];
  for (const m of METRICS) out.push(`| \`${m.name}\` | ${m.type} | ${m.labels.map((l) => `\`${l}\``).join(", ") || "none"} | ${m.emitter} | ${m.emitted ? "emitted" : "planned"} | ${m.help} |`);
  out.push("", "## Label vocabularies", "", "| Label | Values |", "|---|---|", ...Object.entries(LABELS).map(([k, v]) => `| \`${k}\` | ${v} |`));
  out.push("", "## Alerts", "", "| Alert | Severity | Covers (mandate 38) | Owner | For | Runbook |", "|---|---|---|---|---|---|", ...ALERTS.map((a) => `| ${a.name} | ${a.severity} | ${a.covers} | ${a.owner} | ${a.for} | \`${a.runbook}\` |`));
  return out.join("\n") + "\n";
}

export function artefacts(): Record<string, string> {
  const files: Record<string, string> = { "prometheus-rules.yaml": rulesYaml(), "METRICS.md": catalogueMd() };
  for (const d of DASHBOARDS) files[`grafana/${d.uid}.json`] = JSON.stringify(grafana(d), null, 2) + "\n";
  files["cloudwatch-alarms.json"] = JSON.stringify({ _generated: "from platform/observability/payments/definitions.ts by generate.ts; read by infra/tofu/modules/payment_alarms", metrics: CLOUDWATCH_METRICS, alarms: CLOUDWATCH_ALARMS }, null, 2) + "\n";
  return files;
}

if (import.meta.main) {
  const dir = join(import.meta.dirname, "generated");
  for (const [f, body] of Object.entries(artefacts())) { mkdirSync(join(dir, f, ".."), { recursive: true }); writeFileSync(join(dir, f), body); }
  console.log("generated", Object.keys(artefacts()).join(", "));
}
