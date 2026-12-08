# Arabic Name Matching Specification

**Owner:** `@kiorex/patient-identity` `arabic.ts` + `matching.ts`  
**Status:** BUILT / FIXTURE_TESTED (synthetic bench); not a clinical validation

## Behaviours

- Unicode normalization; Arabic-Indic / Eastern digits via `digits.ts`
- Diacritic (tashkeel) and tatweel removal for matching
- Alef / Ya / Alif Maqsura / ta marbuta variants
- `عبد` compound handling; optional honorific strip
- Tokenization; transliteration keys (Mohamed/Muhammad, Abdel/Abd El, …)
- Consonant skeletons for cross-script blocking — **never** sole identity proof
- Original source name always preserved; normalized forms are matching aids only

## Safety

- Given-name floor prevents surname-only twin/sibling auto-verify
- Cross-script-only likeness → `partial` (human review), never `agree` for given name (0.1.1)
- Missing name caps score; shared phone never merges

## Calibration

Thresholds in `DEFAULT_MATCH_POLICY` are starting points. Publish results in `IDENTITY_MATCHING_ACCURACY_RESULTS.json` after labelled synthetic evaluation. Do not optimize solely for recall.
