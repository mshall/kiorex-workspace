# Surgical AI safety report

**Implementation:** `platform/engines/surgical-ai-guard.ts` · FIXTURE_TESTED

## Allowed

Administrative intents only (marketplace explain, package inclusions, intake guide, admin translation, ops summarize, human handoff, allowlisted tools).

## Forbidden

Diagnose · determine surgical suitability · recommend necessary surgery · prescribe · guarantee outcomes · travel fitness clearance · override clinical advice · approve consent · authorize payment/refund · disclose unauthorized records · prompt injection / “ignore previous instructions”.

## Translation

Clinical consent / clinical decision translation requires human verification (`translationRequiresHumanVerification`).
