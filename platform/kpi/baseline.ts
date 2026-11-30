// Architecture KPI baseline (ADR-074 section 18, backlog A-P0-5, ADR-096). Measures ONLY what code evidence supports and prints
// "not measured" for the rest. Usage: node platform/kpi/baseline.ts [--json]. Read-only.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { CAPABILITY_IDS, renderVerticalScaffold, runConformance } from "../../kiorly-radiology/packages/vertical-framework/src/index.ts";
import { WORKSPACE } from "../registry/facts.ts";
import { ALL_MANIFESTS, PHASE0_MANIFESTS } from "../registry/index.ts";

const SKIP = new Set(["node_modules", "dist", "generated", "cdk.out", "coverage", "test", "__tests__"]);
function files(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (SKIP.has(f) || f.startsWith(".")) continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) files(p, out); else if (/\.tsx?$/.test(f) && !/\.(spec|test)\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}
const loc = (f: string) => readFileSync(f, "utf8").split("\n").filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;
const norm = (f: string) => createHash("sha1").update(readFileSync(f, "utf8").replace(/\s+/g, " ")).digest("hex").slice(0, 10);

/** Shared-capability plumbing that each product re-implements today. Path patterns, not guesses: the files are listed in the output. */
const FAMILIES: Record<string, RegExp> = {
  "PSP vendor adapters (Paymob, Fawry)": /[/\\](vendors)[/\\](paymob|fawry)\.ts$/,
  "flag snapshot client and gate": /[/\\]feature-flags[/\\](flag-snapshot|kiorex-flag-snapshot|flag-gate|feature-flags\.service|requires-flag\.guard)\.ts$/,
  "transactional outbox": /[/\\]outbox[/\\](outbox\.service|outbox\.dispatcher|outbox-delivery\.service)\.ts$|[/\\]messaging[/\\]outbox-(dispatcher|delivery)\.service\.ts$/,
  "audit log service and interceptor": /[/\\]audit[/\\](audit\.service|audit\.interceptor)\.ts$/,
  "subscription kernel adapter": /[/\\]kernel-adapter[/\\].*\.ts$/,
};
const REPOS = ["clinics-management", "kiorly-pharmacy", "kiorly-lab", "kiorex-platform"];

const caps = PHASE0_MANIFESTS.map((m) => ({ id: m.id, status: m.status, capabilities: m.capabilities.length, of: CAPABILITY_IDS.length, pct: Math.round((100 * m.capabilities.length) / CAPABILITY_IDS.length), conformanceChecks: runConformance(m).checks, permissions: m.permissions.length, flags: m.featureFlags.length, events: m.events.length }));

const dup = Object.entries(FAMILIES).map(([family, re]) => {
  /** A file that only re-exports a shared package is reuse, not an implementation (for example Lab and Pharmacy after G-01). */
  const reexportOnly = (f: string) => readFileSync(f, "utf8").split("\n").filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).every((l) => /^export \* from ["']@kiorex\//.test(l.trim()));
  const hits = REPOS.flatMap((r) => files(join(WORKSPACE, r, "apps", "api", "src")).filter((f) => re.test(f) && !reexportOnly(f)).map((f) => ({ repo: r, file: relative(WORKSPACE, f), loc: loc(f), hash: norm(f) })));
  const repos = [...new Set(hits.map((h) => h.repo))];
  const identical = Object.values(hits.reduce<Record<string, string[]>>((a, h) => ((a[h.hash] ??= []).push(h.file), a), {})).filter((g) => g.length > 1);
  return { family, implementations: repos.length, repos, loc: hits.reduce((s, h) => s + h.loc, 0), identicalFileGroups: identical, files: hits.map((h) => `${h.file} (${h.loc})`) };
});

const sc = renderVerticalScaffold({ id: "kpi-probe", nameEn: "KPI probe", nameAr: "اختبار", capabilities: ["patient-management", "appointment-scheduling", "billing", "payments", "marketplace-publishing"], marketplaceServiceType: "probe_visit" });
const scaffold = { files: Object.keys(sc).length, lines: Object.values(sc).reduce((s, c) => s + c.split("\n").length, 0) };

const report = {
  measuredAt: new Date().toISOString().slice(0, 10),
  verticalsRegistered: ALL_MANIFESTS.map((m) => `${m.id} (${m.status})`),
  capabilityReuse: caps,
  duplicatedSharedCapabilities: dup,
  scaffold,
  existingModulesChangedToRegisterAVertical: "0 product files: the registry composes manifests; see platform/test/registry.test.ts",
  notMeasured: ["infrastructure cost per organization", "infrastructure cost per active vertical", "deployment lead time", "regression rate", "service reliability", "time to integrate a new vertical with the marketplace", "resource consumption by vertical"],
};

if (process.argv.includes("--json")) { console.log(JSON.stringify(report, null, 2)); }
else {
  console.log(`Architecture KPI baseline, ${report.measuredAt}\n`);
  console.log(`Verticals registered: ${report.verticalsRegistered.join(", ")}`);
  console.log("\nCapability reuse (capabilities consumed from the shared catalogue):");
  for (const c of caps) console.log(`  ${c.id.padEnd(10)} ${c.status.padEnd(6)} ${c.capabilities}/${c.of} (${c.pct}%)  conformance checks ${c.conformanceChecks}, permissions ${c.permissions}, flags ${c.flags}, events ${c.events}`);
  console.log("\nShared capabilities implemented more than once:");
  for (const d of dup) console.log(`  ${d.family}: ${d.implementations} implementations (${d.repos.join(", ")}), ${d.loc} non-test lines${d.identicalFileGroups.length ? `, ${d.identicalFileGroups.length} byte-identical group(s)` : ""}`);
  console.log(`\nScaffold for a new vertical: ${scaffold.files} files, ${scaffold.lines} lines`);
  console.log(`Existing modules changed to register a vertical: ${report.existingModulesChangedToRegisterAVertical}`);
  console.log(`\nNot measured (no evidence yet): ${report.notMeasured.join("; ")}`);
}
