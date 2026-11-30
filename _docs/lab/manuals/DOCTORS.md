# Manual: doctors (Kiorly Clinic electronic lab orders)

Source: `clinics-management/Docs/LAB_ORDERS_CLINIC.md` and the web feature `features/lab-orders`. Pre-release; synthetic data only. The staff mobile app has **no** lab-orders screen yet.

## Before you can order
Your identity and licence must be **verified** by the clinic (the setting defaults to ENFORCE). Unverified doctors are blocked from issuing (`PRACTITIONER_NOT_VERIFIED`).

## Issue an order
1. Open the encounter orders panel and the lab order composer (feature flag `clinic.lab_order_handoff`).
2. Search the catalogue. Mapped tests are listed first. A free-text test is allowed but flagged **unmapped**; it cannot be synced to telemedicine.
3. Set priority (routine, urgent, STAT), clinical information, fasting, preferred lab (only labs verified by Kiorex are offered; left empty the patient chooses).
4. Issue. Checks run in order: your verification, restricted-test policy (e.g. HIV, drug screens, paternity and genetic tests are blocked unless the organisation authorises them), the patient's lab-results consent, duplicate check (confirm to proceed).
5. The order becomes an immutable, versioned snapshot with a hash and a validity period (default 30 days; STAT 2; urgent 7). The label is **platform-attested, not a legal signature**.

## Change an order
- **Amend**: creates version N+1; the old version is superseded and its check page stops being valid. Not allowed once results exist.
- **Cancel** with a reason code: the check page stops. Not allowed once results exist.
- **Repeat**: a new draft with the same tests, re-checked.
Anyone can verify an order on the public page `/lab-order/<token>` (valid, expired, cancelled or superseded).

## Results (`/lab-orders`)
Detail shows versions, lab progress and results. Values arrive only while the patient's lab-results consent is active. **Trend** compares only the same analyte, unit and method; other series show separately with a notice. A **withdrawn** notice means the lab revoked a report: values remain visible but marked withdrawn, and are excluded from trends. The **Critical** tab lists critical results: acknowledge them (first acknowledgement wins). The acknowledgement reaches the lab only when the clinic and order match; otherwise the lab keeps escalating. Link a follow-up appointment from the result.

## For a patient with a Kiorex account
A Clinic order is stored in Kiorex only for a patient who has linked the account and when `kiorex.lab_orders` is on. The patient books the lab; there is no lab-direct hand-over from the Clinic. A patient without a linked account uses the paper or link flow.

## External doctors (no Clinic)
Submit orders through the Kiorex intake API with partner keys (`POST /lab-orders/intake`, signed requests; flag `kiorex.lab_order_intake`). No partner is onboarded yet; the shape follows a FHIR ServiceRequest mapping that has not been conformance-tested.

## Limits to know
Not built: staff-app screen, order PDF, admin screen for the gate and restricted-test rules, LOINC data, legal signature, reflex testing from the Clinic side.
