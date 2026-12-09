#!/bin/bash
# Secrets (gitleaks, full history of origin refs), dependency advisories (npm audit, prod and all) and supply-chain checks
# on the origin/main tip of every repo. Read-only on the repos: sources are exported with git archive. No secrets printed.
# usage: scan.sh <workspace root> <work dir>
ROOT=$1; W=$2; mkdir -p "$W/src" "$W/out"
GL=zricethezav/gitleaks:v8.24.3
for r in . clinics-management kiorex-platform kiorex-account kiorex-contracts kiorex-patient-identity kiorex-pay-contract kiorex-erx-core kiorly-pharmacy kiorly-lab kiorly-radiology kiorly-dental kiorly; do
  n=$([ "$r" = . ] && echo workspace || echo "$r"); d="$W/src/$n"; rm -rf "$d"; mkdir -p "$d"
  sha=$(git -C "$ROOT/$r" rev-parse --short origin/main)
  git -C "$ROOT/$r" archive origin/main | tar -x -C "$d"
  docker run --rm --network none -v "$(cd "$ROOT/$r" && pwd)":/repo:ro -v "$W/out":/out $GL git /repo --log-opts="origin/main" --redact --no-banner --report-format json --report-path /out/$n.gitleaks.json >"$W/out/$n.gitleaks.log" 2>&1
  echo "$n $sha gitleaksExit=$?" >> "$W/out/shas.txt"
  (cd "$d" && find . -name package-lock.json -not -path '*/node_modules/*' | while read -r l; do
     s=$(dirname "$l" | tr './' '__'); (cd "$(dirname "$l")" && npm audit --package-lock-only --json > "$W/out/$n.$s.audit.json" 2>/dev/null; npm audit --package-lock-only --omit=dev --json > "$W/out/$n.$s.auditprod.json" 2>/dev/null); done)
done
