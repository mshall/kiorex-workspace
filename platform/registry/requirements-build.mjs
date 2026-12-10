// Builds the one consolidated requirement registry (_docs/final-closure-2026-12-09/CONSOLIDATED_REQUIREMENT_REGISTRY.json).
// V4.3 rows are listed here; earlier programme registries are imported unchanged in meaning. An imported "verified" status is lowered to
// IMPLEMENTED_UNVERIFIED because its evidence predates the current product heads. Run: node platform/registry/requirements-build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { A, CODES, HEADS, IMPORTED } from "./assessments.mjs";

const docs = join(import.meta.dirname, "..", "..", "_docs");
const read = (p) => JSON.parse(readFileSync(join(docs, p), "utf8"));
const FIELDS = ["id", "sourceProgramme", "title", "product", "priority", "acceptanceCriteria", "baselineStatus", "currentStatus", "statusBasis", "owner",
  "repository", "sourcePath", "exactSha", "databaseInvariant", "api", "event", "uiRoute", "authorization", "testPath", "testCommand", "actualResult",
  "ciEvidence", "runtimeEvidence", "featureFlag", "externalDependency", "residualRisk", "releaseDecision"];
const row = (o) => Object.fromEntries(FIELDS.map((f) => [f, o[f] ?? null]));

// [V4.3 section, title, product, priority]. Titles are short summaries, not the programme text.
const V43 = `
5|Canonical execution evidence kept current|all|P0
6|CI and deployment pipelines green at current heads|all|P0
7|Mandatory repository access for the architecture gate|workspace|P0
8|Full E2E regression on the release candidate|all|P0
9|Shared package compatibility|all|P0
10|Radiology feature-gate governance|radiology|P0
11|Clinic branch governance|clinic|P0
12|Patient identity transactional qualification|identity|P0
13|Identity merge approval qualification|identity|P0
14|Identity evidence lifecycle|identity|P0
15|Provider-facing identity APIs|identity|P0
16|Universal Health ID|identity|P0
17|Identity Resolution Center|identity|P1
18|Existing patient mapping migration|identity|P1
19|Identity resilience and scale|identity|P1
20|Registration policy framework|all|P1
21|Canonical registration fields|all|P1
22|Product-specific registration|all|P1
23|Unified registration UX|all|P1
24|Registration acceptance|all|P1
25|Financial Intelligence progress preserved|all|P1
26|Financial reporting qualification: currency|all|P0
27|Financial reporting qualification: business timezone|all|P0
28|Financial reporting scale and completeness|all|P1
29|Financial metric standard|all|P1
30|Cost completeness and profitability|all|P1
31|Revenue-cycle controls preserved|clinic|P0
32|Canonical accounting model|all|P0
33|Claim-to-ledger reconciliation|clinic|P0
34|Cross-vertical insurance qualification|all|P1
35|Financial integrity regression|all|P0
36|Business actions reach real outcomes|all|P1
37|Vertical action execution|all|P1
38|Outcome verification|all|P1
39|Detection quality and recurrence|all|P2
40|Business briefings|all|P2
41|Business Digital Twin depth|all|P2
42|Simulation qualification|all|P2
43|Shared command center architecture|all|P1
44|Dashboard customisation|all|P2
45|Clinic clinical command center|clinic|P1
46|Unified consultation workspace|clinic|P1
47|Specialty and longitudinal care|clinic|P2
48|Clinic executive command center|clinic|P1
49|Pharmacy operational command center|pharmacy|P1
50|Pharmacy inventory and procurement|pharmacy|P1
51|Demand forecasting|pharmacy|P2
52|Pharmacy financials|pharmacy|P1
53|Laboratory operational command center|lab|P1
54|Analyzer and laboratory workflow|lab|P1
55|Laboratory quality management|lab|P1
56|Laboratory financials|lab|P1
57|Dental clinical command center preserved|dental|P1
58|Treatment plan financial qualification|dental|P0
59|Dental specialty depth|dental|P2
60|Sterilisation and recall qualification|dental|P1
61|Dental scale and UX|dental|P2
62|Radiology operational command center|radiology|P1
63|RIS and imaging interoperability|radiology|P1
64|Radiology financials and resources|radiology|P1
65|Nursing operations command center|nurse|P1
66|Nursing workforce optimisation|nurse|P2
67|Field mobile qualification|nurse|P1
68|Nursing financial qualification|nurse|P1
69|Patient healthcare operating system|kiorex|P1
70|Healthcare discovery|kiorex|P1
71|Connected Care qualification|kiorex|P1
72|Administrative AI navigator|kiorex|P2
73|Surgical Care remediation preserved|kiorex|P0
74|Surgical Care step-up authentication qualification|kiorex|P0
75|Authoritative surgical readiness|kiorex|P0
76|Surgical finance and reservations|kiorex|P1
77|Surgical product experience|kiorex|P2
78|Provider self-service onboarding|all|P1
79|Patient acquisition|all|P1
80|Migration and switching|all|P1
81|Customer Resolution Center|all|P2
82|Design system qualification|all|P2
83|Role-based UX|all|P2
84|Usability targets|all|P2
85|Accessibility and real devices|all|P1
86|Kiorly Pay|pay|P0
87|Pricing and subscriptions|all|P1
88|Enterprise readiness|all|P2
89|Integration Control Center|all|P2
90|Device compatibility registry|all|P2
91|Security qualification|all|P0
92|Clinical safety|all|P0
93|AI governance and cost|all|P1
94|Distributed system integrity|all|P0
95|Standalone business continuity|all|P1
96|Disaster recovery (Gate F)|all|P0
97|Configurable market policy (country packs)|all|P2
98|Synthetic businesses|all|P2
99|Longitudinal business simulation|all|P2
100|Injected business problem qualification|all|P2
101|Measured capacity|all|P1
102|Competitive benchmarking|all|P3
103|Product maturity scoring|all|P2
104|Maturity targets|all|P2
105|Integrated E2E coverage|all|P0
106|Negative testing|all|P0
107|Immutable release candidate|all|P0
108|Deployment prerequisites|all|P0
109|Safe migrations|all|P0
110|Coordinated deployment sequence|all|P0
111|Test environment deployment|all|P0
112|Restricted pilot and production deployment|all|P1
113|Post-deployment verification|all|P0
114|Synthetic provider rehearsal|all|P2
115|Commercial value measurement|all|P3
116|External dependencies tracked|all|P1
119|Persistent execution checkpoint|workspace|P0
120|Consolidated requirement registry|workspace|P0`.trim().split("\n").map((l) => l.split("|"));

// Rows assessed in this pass. Everything else is NOT_ASSESSED (currentStatus null): the owning session classifies it.
const ADR = "_docs/adr/ADR-113-canonical-accounting-model.md";
const dir = "_docs/final-closure-2026-12-09/";
const KNOWN = {
  5: { currentStatus: "PARTIAL", sourcePath: dir, residualRisk: "Several qualification documents predate current product heads" },
  6: { currentStatus: "IMPLEMENTED_UNVERIFIED", ciEvidence: "10 Dec: Platform 83ebf62f, Clinic f9d61ddb, Dental 33db2134, Radiology 4a103d46, Lab d4d678bb, Pharmacy abe0df06, contracts ca33cfb, identity d30fcc4 green; workspace architecture green since FA-01, run 48571420659 (104ff5c)" },
  7: { currentStatus: "IMPLEMENTED_UNVERIFIED", testPath: "platform/test/", testCommand: "cd platform && npm test", actualResult: "CI, every repository cloned: 412 pass, 0 fail, 4 skipped (416)", ciEvidence: "run 48571420659 (104ff5c)", residualRisk: "To repeat on the release candidate commits; the read token expires" },
  8: { currentStatus: "PARTIAL", sourcePath: dir + "E2E_SKIP_CLASSIFICATION.md", ciEvidence: "run 48454925771 (56a94a1f): 547 passed, 68 skipped; run 48554939785 (8ccb99d): five own-stack jobs passed", residualRisk: "No full run (main step and own stacks together) on a release candidate; test/xp has no CI step" },
  9: { currentStatus: "PARTIAL", sourcePath: dir + "SHARED_PACKAGE_COMPATIBILITY_MATRIX.json", testCommand: "node platform/compat/package-matrix.mjs <checkouts> <out.json>", actualResult: "lockfile integrity matches and runtime imports present; consumer integration tests per version not run" },
  10: { currentStatus: "PARTIAL", residualRisk: "Catalogue lacks some declared flags; the drift guard covers Radiology only; runtime values unverified", sourcePath: dir + "FEATURE_GATE_GOVERNANCE_REPORT.md", testPath: "platform/test/feature-gates.test.ts" },
  11: { currentStatus: "PARTIAL", externalDependency: "FA-03", residualRisk: "main and kiorex differ; v42/acquisition-binding is in neither" },
  32: { currentStatus: "PARTIAL", sourcePath: ADR, residualRisk: "Model approved 10 Dec 2026; posting maps not recorded as implemented; amount limits and cut-over date open" },
  33: { currentStatus: "PARTIAL", sourcePath: dir + "INSURANCE_RCM_FINAL_QUALIFICATION.md" },
  119: { currentStatus: "IMPLEMENTED_UNVERIFIED", sourcePath: dir + "FINAL_CLOSURE_EXECUTION_CHECKPOINT.md" },
  120: { currentStatus: "IMPLEMENTED_UNVERIFIED", sourcePath: dir + "CONSOLIDATED_REQUIREMENT_REGISTRY.json", testPath: "platform/test/requirement-registry.test.ts" },
};

const staticRow = (n) => {
  const a = A[n];
  if (!a) return null;
  const [code, repos, sourcePath, testPath, residualRisk] = a;
  const keys = [...repos].filter((c) => HEADS[c]);
  return { currentStatus: CODES[code], repository: keys.map((c) => HEADS[c].split("@")[0]).join(", "), exactSha: keys.map((c) => HEADS[c]).join(", "),
    sourcePath, testPath, residualRisk, actualResult: testPath ? "tests located, not run individually" : null, statusBasis: "STATIC_REVIEW_2026_12_10" };
};
const rows = V43.map(([n, title, product, priority]) => {
  const k = KNOWN[n] ?? staticRow(n);
  return row({ id: `V43-S${String(n).padStart(3, "0")}`, sourceProgramme: `V4.3 §${n}`, title, product, priority,
    acceptanceCriteria: `As V4.3 §${n} (founder copy); evidence recorded in these fields`, statusBasis: KNOWN[n] ? "ASSESSED_2026_12_10" : "NOT_ASSESSED", ...k });
});

const MAP = { VERIFIED: "IMPLEMENTED_UNVERIFIED", VERIFIED_COMPLETE: "IMPLEMENTED_UNVERIFIED", IMPLEMENTED_UNVERIFIED: "IMPLEMENTED_UNVERIFIED",
  BUILT: "IMPLEMENTED_UNVERIFIED", BUILT_OFF: "IMPLEMENTED_UNVERIFIED", FIXTURE_TESTED: "IMPLEMENTED_UNVERIFIED", EXISTING: "IMPLEMENTED_UNVERIFIED",
  BUILT_ENABLEMENT_NO_GO: "IMPLEMENTED_UNVERIFIED", PARTIAL: "PARTIAL", DOCUMENTED: "PARTIAL", NO_GO: "PARTIAL", INTEGRATION_GAP: "DISCONNECTED",
  SECURITY_GAP: "UNSAFE", MISSING: "MISSING", EXTERNAL_BLOCKED: "EXTERNALLY_BLOCKED", EXTERNALLY_BLOCKED: "EXTERNALLY_BLOCKED",
  IN_REMEDIATION: "PARTIAL", OPEN: "PARTIAL", NOT_APPLICABLE: "NOT_APPLICABLE", DEFERRED_APPROVED: "DEFERRED_WITH_APPROVAL", UNSAFE: "UNSAFE" };
const IMPORTS = [
  ["CC3", "final-closure-2026-12-07/CONSOLIDATED_REQUIREMENT_TRACEABILITY.json"],
  ["FPD", "final-product-depth-2026-12-08/CONSOLIDATED_LAUNCH_REQUIREMENT_REGISTRY.json"],
  ["FPM", "final-product-maturity-2026-12-08/CONSOLIDATED_REQUIREMENT_REGISTRY.json"],
  ["EMPI", "empi-2026-12-08/PATIENT_IDENTITY_REQUIREMENT_TRACEABILITY.json"],
  ["INS", "insurance-2026-12-08/INSURANCE_REQUIREMENT_TRACEABILITY.json"],
  ["SURG", "surgical-care-2026-12-08/SURGICAL_CARE_REQUIREMENT_TRACEABILITY.json"],
];
for (const [prefix, file] of IMPORTS) {
  for (const r of read(file).requirements) {
    const was = r.currentStatus ?? r.classification ?? r.status ?? null;
    if (was && !MAP[was]) throw new Error(`${file} ${r.id}: unmapped status ${was}`);
    rows.push(row({ id: `${prefix}:${r.id}`, sourceProgramme: file, title: r.title ?? r.capability ?? r.text ?? r.workstream ?? r.id, product: r.product, priority: r.priority,
      acceptanceCriteria: r.acceptanceCriteria, baselineStatus: r.baselineStatus, currentStatus: was ? MAP[was] : CODES[IMPORTED[`${prefix}:${r.id}`]] ?? null,
      statusBasis: was ? `CARRIED_FROM_SOURCE (${was})` : IMPORTED[`${prefix}:${r.id}`] ? "STATIC_REVIEW_2026_12_10" : "NOT_ASSESSED", repository: r.repository ?? r.repo, sourcePath: r.sourcePath,
      exactSha: r.commitSha ?? r.exactShaOrDiff, testPath: r.testPath, testCommand: r.testCommand, actualResult: r.testResult,
      ciEvidence: r.ciEvidence, runtimeEvidence: r.runtimeEvidence, featureFlag: r.featureFlags ?? r.flags, externalDependency: r.externalDependency,
      residualRisk: r.residualRisk, releaseDecision: r.releaseDecision }));
  }
}

const counts = {};
for (const r of rows) counts[r.currentStatus ?? "NOT_ASSESSED"] = (counts[r.currentStatus ?? "NOT_ASSESSED"] ?? 0) + 1;
writeFileSync(join(docs, "final-closure-2026-12-09", "CONSOLIDATED_REQUIREMENT_REGISTRY.json"), `${JSON.stringify({
  programme: "V4.3 (continues V4.0 to V4.2)", generatedBy: "platform/registry/requirements-build.mjs", updatedAt: "2026-12-10",
  rules: "Only VERIFIED_COMPLETE is closed. currentStatus null means NOT_ASSESSED, which is open. Edit the generator or a source registry, not this file.",
  otherRegisters: ["_docs/verification/open-items-2026-12-09.json", "INDEPENDENT_AUDIT_REMEDIATION_REGISTER.json", "PHASE_E_REMEDIATION_REGISTER.json"],
  count: rows.length, countsByStatus: counts, requirements: rows }, null, 1)}\n`);
console.log(rows.length, counts);
