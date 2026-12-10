# Specialist workspaces (master prompt section 11): source review, 10 Dec 2026

Method: text search of each product's `origin/main`. **A match shows that code mentions the capability, not that the screen meets the requirement.** No signed-in test screen was opened. Only the Dental command center was run in a browser (local synthetic fixtures).

| Product | Found in source | Not found, or only partly | Owner of the gap |
| --- | --- | --- | --- |
| Kiorex patient (web) | next appointment, family and dependants, health timeline, video visit, messaging mentions | A single "Personal Health Cockpit" home as the prompt describes was not verified; patient mobile not reviewed | platform; cards for visual adoption |
| Clinic | waiting queue, allergy information, branch filter, encounter sign-off | Split pane and command palette: no match (the shared shell kit `54a189c` now provides a palette; not adopted in Clinic) | cards (Clinic is PR only) |
| Dental | timeline, chart, 3D teeth linked to the chart both ways, plans, sterilization records, recall | Screen reader, real tablets, follow-up message template, clinical review | dental lead; founder for wording |
| Pharmacy | expiry and batch, low stock, pickup, prescription verification, barcode, marketplace source | Kanban or state queue layout and mobile action queue not verified | pharmacy |
| Lab | turnaround, specimen rejection, critical results, release step, result trends, barcode | TAT definition on screen, aging queues, unit and reference-range trend checks not verified | lab |
| Radiology | worklist, viewer, report sign-off, utilisation text | **Equipment downtime and maintenance: the API has the register, due states and downtime (`apps/api/src/equipment.ts`); the staff web screens never mention it.** Resource timeline not verified | radiology (P1) |
| Nursing / staff app | home visit, check-in, offline and sync, vitals | Real devices, one-handed use, location consent flow not verified | staff app |
| Ops, finance, growth | priority or age queues, onboarding funnel, reconciliation, failed delivery and outbox mentions | Per-role default dashboards beyond the Ops overview not verified | cards (dashboard engine adoption) |
| Cross-product journeys | the workspace cross-product harness covers six flows (222/222 on 4 Dec, LOCAL_E2E_TESTED) | Not re-run after the current changes | ops |

Authenticated parts of other sections:
- **Surgical care:** flags `kiorex.surgical_care` and `kiorex.surgical_travel` stay launch-locked OFF; nothing was enabled. Gating, referral permissions and quote-versus-booking tests were not re-run here.
- **Health Twin cockpit and clinician view:** owned by the health-twin sessions (open work: Clinic pull request 106, workspace pull request 2). Record overlay, patient-switch clearing and provenance are not verified by this programme.
- **Dental 2D/3D linkage:** the browser suite checks that selection mirrors both ways and missing teeth are stated (passed locally, 10 Dec). Laterality and primary teeth need a dental reviewer.
