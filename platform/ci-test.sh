#!/usr/bin/env bash
# Workspace governance tests for CI (architecture.yml). Runs `npm test` when every product repository could be cloned. Every repository in the
# workflow's checkout list is mandatory: when one cannot be cloned (for example the read token cannot reach it) this gate FAILS. It still runs
# every test file that does not depend on the missing checkout, so the job also shows what could be checked, and lists the rest in the summary.
# Usage (from platform/): bash ci-test.sh <file listing the repositories that could not be cloned>
set -uo pipefail
missing_file="${1:-}"
if [ -z "$missing_file" ] || [ ! -s "$missing_file" ]; then exec npm test; fi
missing=$(paste -sd'|' "$missing_file")
# a test file depends on a missing repository when it imports from it statically, or loads the vertical registry (which imports the
# Radiology and Dental manifests) or the KPI baseline; files that only NAME a product repository skip that product themselves when absent
dep_re="from [\"'](\.\./)+(${missing})/"
# the vertical registry and the KPI baseline load the Radiology and Dental manifests, so they depend on those two checkouts only
if grep -qE "kiorly-radiology|kiorly-dental" "$missing_file"; then dep_re="${dep_re}|registry/index|kpi/baseline"; fi
run=(); skip=()
for f in test/*.test.ts test/providers/*.test.ts; do
  [ -e "$f" ] || continue
  if grep -qE "$dep_re" "$f"; then skip+=("$f"); else run+=("$f"); fi
done
{
  echo "### Governance tests: FAILED, mandatory repository not reachable"
  echo ""
  echo "Not cloned (token cannot read them): \`${missing//|/\`, \`}\`. Skipped test files that depend on them:"
  for f in ${skip[@]+"${skip[@]}"}; do echo "- \`$f\`"; done
  echo ""
  echo "Ran ${#run[@]} of $(( ${#run[@]} + ${#skip[@]} )) test files. Founder action: set the WORKSPACE_READ_TOKEN secret to a token that can read the missing repositories (_docs/final-closure-2026-12-09/FOUNDER_ACTIONS_REQUIRED.md)."
} >> "${GITHUB_STEP_SUMMARY:-/dev/stderr}"
node --test "${run[@]}" || echo "::error::governance tests failed in the partial run"
for m in ${missing//|/ }; do echo "::error::mandatory repository $m could not be cloned: the governance gate fails"; done
exit 1
