#!/usr/bin/env python3
"""Assembles the evidence JSON files from runner outputs. usage: evidence.py <scratch-dir>
Nothing here is typed by hand except labels: counts and measurements are read from the reports."""
import json, os, pathlib, shutil, subprocess, sys, re
S = pathlib.Path(sys.argv[1]); root = pathlib.Path(__file__).resolve().parents[2]
SM, UI, Q = root/"_docs/surgical-medical-tourism-v2", root/"_docs/universal-identity-v1", root/"_docs/qualification-2026-12-11"
load = lambda p: json.loads(p.read_text())
dump = lambda p, d: p.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n")
shutil.copy(S/"map/COMPLETE_SURGICAL_V2_E2E_RESULTS.json", SM)
shutil.copy(S/"map/COMPLETE_UNIVERSAL_IDENTITY_E2E_RESULTS.json", UI)
shutil.copy(S/"out/revenue-simulation.json", SM/"REVENUE_ASSURANCE_SIMULATION_RESULTS.json")
perf = load(S/"out/performance.json")
after = load(S/"out35/performance.json") if (S/"out35/performance.json").exists() else None
if after:
    perf["afterResolverFix"] = {"note": "same harness on the fix branch of D-QUAL-12 (head 082997b0); not merged when measured",
        **{k: after["measurements"][k] for k in ("practitionerResolution", "organizationResolution")}}
perf["backupRestoreDrill"] = load(S/"out/dr-restore.json")["drill"]
dump(Q/"PERFORMANCE_AND_CONCURRENCY_RESULTS.json", perf)
e = {n: load(S/f"out/empi-{n}.json") for n in (10000, 1000000)}
dump(Q/"IDENTITY_MATCHING_EVALUATION.json", {"scope": "patient matching library on synthetic names; no practitioner or organisation name matching was measured", "runs": [e[10000], e[1000000]]})
counts = {}
for label, f in [("existingPlatformSuites", "baseline.json"), ("newScenarioSuites", "qual.json"), ("revenueSimulation", "sim.json"), ("accountWorkspaceSuites", "acct.json")]:
    d = load(S/f)
    counts[label] = {k: d[k] for k in ("numTotalTests", "numPassedTests", "numFailedTests", "numPendingTests")}
dump(Q/"TEST_RUN_COUNTS.json", {"qualifiedCommit": "kiorly-marketplace b00f57a8 (performance measured on b11d344d), kiorly-account 51ef2d97", "where": "one developer laptop, local PostgreSQL 17 in a container", "runs": counts})
print(json.dumps(counts))
