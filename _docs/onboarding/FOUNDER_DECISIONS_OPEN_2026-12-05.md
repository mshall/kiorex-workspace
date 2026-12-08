# Founder decisions still open (5 Dec 2026)

**7 Dec 2026 update.** The canvas sidecar was synced into [`../founder-approvals/DECISIONS.json`](../founder-approvals/DECISIONS.json) (88 approve, 21 still undecided). Launch-locked flags, live Pay, live WhatsApp, marketplace invites, and acquisition were **not** turned on. CM11 pre-arrival check-in was built in Clinic behind `clinic.prearrival_checkin` (OFF). Counsel, residency, Pay Gate D, and the infra rows below are still undecided and were left alone.

Code for Claude’s unfinished onboarding branches is on `kiorex-platform` `main` through `38324ec7`, **flags OFF**. This list is only what **you** must decide, approve, buy, or configure. Agents must not turn these on without an explicit gate record.

## A. Repository / CI (blocks “merge is safe”)

| ID | Decision | Why it matters | Suggested action |
|---|---|---|---|
| ~~**D-2 / OB-20**~~ | ~~Require GitHub branch protection on `kiorex-platform` `main`~~ | **CLOSED 5 Dec 2026** — protection applied; **SUPERSEDED 8 Dec 2026** — founder removed `main` protection so agents can push directly (CI still runs on push; not a merge gate). | Superseded (unprotected) |
| Clinic `[skip ci]` | Keep forever vs selective CI | A push to Clinic `main` deploys the live pilot | Leave `[skip ci]` unless you explicitly want CI before pilot deploys |

## B. Feature flags — turn ON only after review

All of these are **LAUNCH_LOCKED** or gated. Recording a gate is an explicit production decision.

| Flag / area | Built? | What you must approve before ON |
|---|---|---|
| `kiorex.provider_applicant_portal` (OB-14) | Yes | Arabic + a11y pass, upload/malware path review, “providers may use self-service” |
| `kiorex.onboarding_ai_consultant` (OB-35) | Yes (checklist works OFF) | Counsel + founder: non-clinical AI only, approved model, PHI guard, budgets |
| `kiorex.provider_ops_center` (OB-15) | Yes | Ops trained on queues/SLA/maker-checker; agents/skills recorded |
| `kiorex.provider_provisioning` (OB-21) | Yes (mock ports) | Each product exposes a **signed** provisioning endpoint (replace mock); compensation tested |
| `kiorex.enterprise_onboarding` (OB-21 Mode D) | Yes | Counsel on evidence-reuse policy (`reuse-1`, marked NEEDS_COUNSEL_REVIEW) |
| `kiorex.onboarding_kpis` (OB-19) | Yes | **Audience decided 8 Dec:** ops + founder + product. Flag stays OFF until env gate. Alarms default off until explicit yes |
| `kiorex.provider_success` / `_nudges` (OB-36) | Yes / nudges locked | **GPS1:** AR/EN reminder wording, hub templates (MARKETING, two-person), consent copy, caps (1/7d signal, 3/30d org, 10% holdout); hub live |
| `kiorex.onboarding_whatsapp` (OB-12) | Code closed | Meta-approved templates + opt-in wording; sends only to Kiorex-recorded opt-in |
| `kiorex.onboarding_document_intelligence` | Fixture only | Real OCR vendor (OB-39) **or** explicit “show FIXTURE in test env only” |
| Clinic/Lab/Pharmacy `*.credential_events` / onboarding flags | Product side built | Per-org gates when you want marketplace credential sync live |
| Clinic CM01–CM41 | Proposed only | Approve/reject each row in `_docs/verticals/clinic-modifications.json` (do not batch-enable) |

## C. Counsel / legal (cannot be coded away)

| ID | Topic | Ask |
|---|---|---|
| **N-5** | Egypt syndicate / regulator mapping in policy packs | Sign off nurses, physio, dentists, pharmacists, lab director, independent radiologist rows (all marked NEEDS_COUNSEL_REVIEW) |
| Passport share | Provider Passport cross-org share | Legal basis before OB-17 productisation |
| Evidence reuse (Mode D) | Enterprise unit reuses parent evidence | Sign reuse-1 policy |
| Patient reliability / valued badge / deposit rule | Already built, flags OFF | GREL1/GREL2 if you still want those live |
| Data residency (Egypt) | Launch gate | PDPC / cross-border approval before EG production PHI on Path A (Frankfurt) — or Path B with in-country approval. Do not bypass without an explicit one-time phrase |

## D. External vendors and accounts (purchase / apply)

| ID | What | Blocks |
|---|---|---|
| **OB-38** | Live MoHP / syndicates / EDA / Commercial Registry APIs (credentials, contracts) | Real KYC/KYB instead of mocks |
| **OB-39** | KYC identity, OCR/document-intel, e-signature vendors | Leaving fixture/mock forever |
| Meta WhatsApp | Business templates for onboarding updates | OB-12 live channel |
| **G-XP-01** | **Recorded 7 Dec:** 2a-A reuse Radiology signed booking API; 2b-A Passport client-credentials; 2c-A facility↔partner ops map | Live HTTP still needs D15 + client registration; mock default until then |
| Pay sandboxes | Paymob / Fawry / Kashier (and Gulf later) | Pay production readiness (separate checklist in `_docs/payments/FOUNDER_CHECKLIST.md`) |

## E. Product / programme choices (not urgent for ON flags)

| Topic | Question |
|---|---|
| **OB-17** | Scope of staff onboarding via Passport + Provider Passport design — build now or after counsel? |
| **OB-33 / OB-34** | Prioritise joint Playwright Modes A–D and load scenarios next, or flag turn-ons first? |
| ~~**OB-37**~~ | ~~Who owns the maturity / cost report?~~ **Decided 8 Dec:** Founder + ops jointly |
| **OB-18 remainder** | When to turn product `credential_events` ON and run joint consume proof |
| Stashed WIP | Local `kiorex-platform` stash `wip(2026-12-05): partner-onboarding + diagnostics/wallet` — keep, revive on a branch, or drop? |
| Deploy credits / import-undo | Any AWS/pilot “deploy credits” or org-import undo behaviour you still want as a standing policy |

## F. Explicit non-decisions (safe defaults — leave alone unless you say otherwise)

- Fixtures and test gates **never** count as production approval.
- Post-deploy seed stays **incremental**; no wipe of Dr Ahmed Shall / S3 uploads.
- Do not enable Cairo cell / flip EG production residency without the residency gate.
- Do not force-push or disable CI with `[skip ci]` on `kiorex-platform` `main`.

---

*Generated with the 5 Dec Claude-leftover land. Evidence labels: BUILT / FIXTURE_TESTED on platform; ENABLED nowhere without your gate.*
