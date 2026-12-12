# Physiotherapy and the nursing edition (Depth Master 08, slice D)

Status: resolved as a mapping of what already exists. No new product, no new menu. Evidence label: BUILT (code) and FIXTURE_TESTED (see matrix D.md rows 08.NU.*).

## Question
Does physiotherapy need its own product, or does it belong to the nursing edition, or is it only a patient-facing service? The business menu must not carry two products for the same work, and the patient menu must not contradict it.

## Resolution
There are three different things with one name. Keep them apart:

| Layer | What physiotherapy is | Owner |
|---|---|---|
| Staff product (Kiorly for Business) | A profession handled by the **Nursing edition** of Kiorly Clinic ("nurses and allied professionals such as physiotherapy": scope of practice per profession, home visits, route, arrival check-in). Physiotherapists are listed under "who it is for" on the Nursing page. There is no seventh product page and no "Physiotherapy" menu item. | `clinics-management` (edition NURSE, `pack_physio` entitlement, `clinical/physio*.ts`); site copy in `kiorex-account/apps/kiorly-site/src/pages/products.ts` (nursing page) |
| Clinic-based physiotherapy | An **add-on pack** (`pack_physio`) on a Clinic or Nurse organisation: functional measures, exercise programmes, discharge letter. Enabled per organisation, never a separate tenant type. | `clinics-management` `entitlements/plans-matrix.ts` |
| Patient-facing | A **care type** ("physiotherapy" beside "home-nursing") in the marketplace: search, district pages (`/physiotherapy/{city}/{district}`), visit plans. Supply comes from organisations with the pack or the Nursing edition and a verified physiotherapist credential. | `kiorex-platform` public routes (`care` segment `home-nursing|physiotherapy`) |

## Rules that follow
1. One staff product list of six (Clinic, Dental, Pharmacy, Laboratory, Radiology, Nursing). A physiotherapist signs up through the Nursing path or as a Clinic with the pack; the join form's provider type stays `NURSE` or `CLINIC`.
2. The patient-facing "physiotherapy" label never implies a separate product, plan or price list. It filters supply that already exists.
3. Credentials: a physiotherapist's licence is verified like any other professional credential (accountable human approval), not inferred from the edition.
4. Separate documents for physiotherapy outcome questionnaires remain gated by licences (open item C-06 in `_docs/verification/OPEN_ITEMS_SWEEP_2026-12-09.md`).

## Not decided here
A standalone physiotherapy product, if the founder later wants one, is a new decision with its own pricing and credential policy. Nothing in the code prevents it, and nothing in the current menus promises it.
