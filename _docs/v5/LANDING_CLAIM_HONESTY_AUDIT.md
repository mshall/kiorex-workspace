# Landing page claim honesty audit (V5, Part 226)

12 Dec 2026, read-only scan of the copy files in `mshall/kiorly-account` (`apps/kiorly-site/src/content*.ts`) and the patient landing component in `mshall/kiorly-marketplace` (`apps/web/src/components/landing/Chapters.tsx`). Status labels used by Part 226: Available, Preview, Pilot, Planned, Externally blocked. A text scan is not a visual review.

| Surface | Finding | Verdict |
|---|---|---|
| Business landing, surgical care | Copy states it is a Preview, its public flag is off, and joining as a surgical provider is "planned for the Partner Portal and not available yet" | Honest |
| Business landing, assistant | Marked a scripted demonstration, "not generally available yet" | Honest |
| Business home, product status | Badges Available and Beta (pilot); pilot note says "Price not set yet" | Honest |
| Business home FAQ | "Kiorly Clinic, Pharmacy, Lab, Nurse, Dental and Radiology are all available through onboarding" | Needs a founder wording decision: the badges say Beta (pilot) for some products, so "available" should carry the same pilot wording in the sentence itself. Not edited here because the copy belongs to the web workstream and the founder owns the wording |
| Patient landing | Surgical care shows a preview tag when its live flag is off; Health Twin, glance, assistant and overview chapters carry demo tags and disclaimers | Honest |
| Any V5 capability (Autopilot, Provider ROI, Benchmark Intelligence, forecasting, tax e-invoicing, integrations catalogue) | Not claimed on the pages scanned | Keep it that way: add copy only after the capability has qualified evidence, and then label it Pilot or Preview, never Available |
| Percentages, savings and customer outcomes | None found in the scanned lines | Keep it that way: no customer ROI or testimonial copy without real, consented evidence |

## Rendered check, 12 Dec 2026 (built-in browser, public pages only, no sign-in)

| Page | Result |
|---|---|
| business.test.kiorly.com/en and /ar | `dir=rtl`, `lang=ar` on Arabic; no horizontal overflow; "Preview build: copy under review" banner present in both languages; the example workspace is labelled "Demo data" / "بيانات تجريبية" with "Demo patient A/B/C"; the assistant draft is labelled an example for the user to review |
| test.kiorly.com (patient) | Arabic by default, `dir=rtl`; top banner says Kiorly is not yet available in Egypt and booking is paused until launch; hero carries a pilot-phase note; the body illustration is labelled as an illustration, not anatomy or the user's data |

Not covered: English patient page, mobile widths, screen-reader pass, the surgical preview chapter (flag off), and the FAQ sentence flagged above (not found on the rendered Arabic home page text; wording decision still stands for the source copy). Arabic wording is draft pending native review, as the source files state.
