# Dental sterilization qualification (V5 Part 8)

Dated 12 Dec 2026. Repository `mshall/kiorly-dental`.

| Capability | State | Evidence |
|---|---|---|
| Cycle record with measured values, chemical and biological indicator | BUILT, existing | `dental-domain/src/sterilization.ts` |
| Release decision under the practice's signed policy | BUILT, existing | `decideCycle`; no release by time, no countdown |
| Packs, use, recall after BI failure | BUILT, existing | `packPack`, `usePack`, `recallAfterBiFailure` |
| Load start, abort, unload by a named person | BUILT, existing | `sterilizer-ops.ts` |
| Device telemetry | NOT PRESENT | `deps.sterilizerDevice` absent in every deployment; no device approved |
| Evidence review (weekly BI, recent chemical indicator) | BUILT, FIXTURE_TESTED, DEPLOYED to kx-test | `GET /v1/sterilization-evidence`, PR 22, 5 tests; read-only, findings are never proof of compliance |

The two evidence rules are a starting set; the practice's infection-control lead must confirm intervals and severities before they are relied on. Manual entries are labelled as manual, not device telemetry. Not called with real data.
