# Laboratory programme: AI agent roadmap (update)

30 Nov 2026. Replaces the one-line AI row in the gap analysis (L-87) and backlog L-P1-8. Decision default D-L08 stands: **no model, no AI feature enabled**.

## 1. What exists (verified in `kiorly-lab/apps/api/src/modules/ai-assist/`)
| Capability | How it works | Guards |
|---|---|---|
| Test-term mapping suggestions | Deterministic token matching against the lab's own catalogue; returns SUGGESTIONS or NO_RELIABLE_MATCH; near ties never HIGH | label `AI_ASSIST_SUGGESTION`, `requiresHumanReview: true`; catalogue tests only |
| Delta and QC hints | Descriptive rules: large delta, QC shift (8 same-side points), QC trend (6 monotone), implausible value | label `AI_ASSIST_HINT`, `requiresHumanReview`; wording guard forbids diagnosis, treatment, "safe to release" language |
Two switches, both off by default: platform `AI_ASSIST_ENABLED` and the laboratory setting (`PUT /ai-assist/settings`, `settings.manage`). Read-only: the only write is the lab's own switch. Audit stores counts, never terms or values. A synthetic safety eval set (including prompt-injection strings and ambiguous terms) runs as unit tests. **It is not a model, so "AI" here is a label for rule-based assist.** No screen exists for it (it is not in `LAB_STAFF_SCREENS.md`).

Kiorex has an AI gateway; the wallet OCR flag (`kiorex.wallet_ocr`) is off and answers 503 `OCR_NOT_CONFIGURED`. OCR output would never be proof.

## 2. Principles for every future agent
1. Assist, never decide: no agent releases a result, changes an interval or QC rule, signs, cancels, orders a chargeable test, or contacts a patient about a result.
2. Human review flag and visible label on every output; audit counts not content.
3. Off by default at platform and lab level; no PHI to a model without founder approval of provider, region and data-processing terms (D-L08, counsel).
4. A safety eval set (hallucination, refusal, injection, outage, Arabic) must pass before a model-backed version is enabled; the existing set covers rules only.
5. Check device-software classification with a regulatory consultant before any result-interpretation feature.

## 3. Roadmap (none started unless stated)
| Stage | Agent | Depends on | Status |
|---|---|---|---|
| 0 | Mapping suggestions, delta/QC hints (deterministic) | | built, tested, no UI |
| 1 | Screens for stage 0 (suggestion review queue, hint panel on the validation screen) | UI work | not started |
| 2 | Catalogue mapping with LOINC candidates | LOINC licence and data import | not started |
| 3 | Unmatched-analyzer-result suggestion (propose specimen, human assigns) | stage 1 | not started |
| 4 | Plain-language result explanation draft for the clinician only, descriptive wording | D-L08 model decision, eval set, counsel | not started |
| 5 | Wallet OCR of uploaded reports, always UNVERIFIED | provider, eval set, `kiorex.wallet_ocr` | flag exists, no engine |
| 6 | Inventory and workload forecasting, predictive maintenance | data volume (P2) | not started |
| 7 | WhatsApp booking assistant | WhatsApp Business account, templates (D-L11) | not started; inbox is mock |

## 4. Needs
Founder: D-L08 (models, budget, local or cloud). Vendor: model provider. Professional: pathologist review of hint thresholds (the 8/6 point rules and delta limits are engineering placeholders). Counsel: data processing, classification.
