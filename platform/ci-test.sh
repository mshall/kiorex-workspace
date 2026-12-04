#!/usr/bin/env bash
# Workspace governance tests for CI (architecture.yml). Runs `npm test` when every product repository could be cloned. When some could not
# (for example private repositories the read token cannot reach), it runs every test file that does not depend on them and lists the ones it
# skipped, with the reason, in the job summary, so the job shows what was really checked instead of failing on a missing checkout.
# Usage (from platform/): bash ci-test.sh <file listing the repositories that could not be cloned>
set -uo pipefail
missing_file="${1:-}"
if [ -z "$missing_file" ] || [ ! -s "$missing_file" ]; then exec npm test; fi
missing=$(paste -sd'|' "$missing_file")
# a test file depends on a missing repository when it imports from it statically, or loads the vertical registry (which imports the
# Radiology and Dental manifests) or the KPI baseline; files that only NAME a product repository skip that product themselves when absent
dep_re="from [\"'](\.\./)+(${missing})/|registry/index|kpi/baseline"
run=(); skip=()
for f in test/*.test.ts test/providers/*.test.ts; do
  [ -e "$f" ] || continue
  if grep -qE "$dep_re" "$f"; then skip+=("$f"); else run+=("$f"); fi
done
{
  echo "### Governance tests: partial run"
  echo ""
  echo "Not cloned (token cannot read them): \`${missing//|/\`, \`}\`. Skipped test files that depend on them:"
  for f in "${skip[@]}"; do echo "- \`$f\`"; done
  echo ""
  echo "Ran ${#run[@]} of $(( ${#run[@]} + ${#skip[@]} )) test files. Grant WORKSPACE_READ_TOKEN read access to the missing repositories to run all of them."
} >> "${GITHUB_STEP_SUMMARY:-/dev/stderr}"
for m in ${missing//|/ }; do echo "::warning::$m not cloned: dependent governance tests skipped (see the job summary)"; done
node --test "${run[@]}"
