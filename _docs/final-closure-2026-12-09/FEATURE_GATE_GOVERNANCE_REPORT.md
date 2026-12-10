# Feature-gate governance report (10 Dec 2026)

Static read of the product manifests and the contracts flag catalogue (`kiorex-contracts` 1.82.0) at the current heads. **No flag was changed.**
A manifest or catalogue default is not runtime activation and not a founder approval. Runtime values per organisation, market and environment were not read: UNVERIFIED.

## Manifest against catalogue

| Product | Flags declared | Default ON | Default ON and not launch-locked | Missing from contracts catalogue | Launch-lock mismatch |
|---|---|---|---|---|---|
| clinic | 62 | 41 | 41 | 0 | 0 |
| pharmacy | 23 | 0 | 0 | 0 | 0 |
| lab | 11 | 0 | 0 | 0 | 0 |
| radiology | 44 | 23 | 23 | 18 | 0 |
| dental | 36 | 20 | 20 | 6 | 0 |
| reference-physio | 2 | 0 | 0 | 2 | 0 |

## Radiology (FA-02)

Guarded by `platform/registry/feature-gates.json` and `platform/test/feature-gates.test.ts` (passes). The founder confirmed on 10 Dec 2026, as they
stand: `radiology.enabled`, `radiology.queue`, `radiology.pacs.dicomweb` (default ON, unlocked) and `radiology.safety.rule_approval` (OFF, unlocked).
No flag value changed. `radiology.financial_intelligence` is OFF and launch-locked.

## Drift found

1. The contracts catalogue lacks flags that products declare, so a control-plane snapshot cannot carry them. Lock settings agree wherever a flag is in both.
   - radiology: `radiology.enabled`, `radiology.marketplace`, `radiology.marketplace_acquisition`, `radiology.pacs.managed`, `radiology.safety.rule_approval`, `radiology.queue`, `radiology.provider_pacs`, `radiology.upload_scan`, `radiology.provider_insurance`, `radiology.provider_push`, `radiology.inbound_inbox`, `radiology.pacs.dicomweb`, `radiology.drive_sync`, `radiology.ai`, `radiology.portable_home`, `radiology.enterprise_imaging`, `radiology.credential_events`, `radiology.financial_intelligence`
   - dental: `dental.marketplace_acquisition`, `dental.financial_intelligence`, `dental.upload_scan`, `dental.provider_insurance`, `dental.queue`, `dental.credential_events`
   - reference-physio: `reference-physio.enabled`, `reference-physio.marketplace`
2. The drift guard covers Radiology only. Clinic and Dental also have default-ON, unlocked flags with no approval entry in the guard file (list below).

## Next

- Contracts owner: add the missing keys with the same default and lock as the manifest, in one release; check the catalogue rule (ON unless launch-locked) for any OFF-by-default unlocked flag first.
- Extend the guard to every product after the founder confirms the baseline. Until then these defaults are recorded, not approved.

## Default-ON, unlocked flags outside Radiology

**clinic:** `clinic.kiorex_listing`, `clinic.commission_settlement`, `clinic.kiorly_pay_deposits`, `clinic.whatsapp_inbound`, `clinic.waitlist_autofill`, `clinic.record_share_patient_app`, `clinic.eprescription_handoff`, `clinic.lab_order_handoff`, `clinic.payers_tpa`, `clinic.referral_rewards`, `clinic.field_rep_onboarding`, `clinic.profession.physiotherapy`, `clinic.home_route_view`, `clinic.home_dispatch`, `clinic.provider_credit_v2`, `clinic.usage_bundles`, `clinic.sponsored_promotions`, `clinic.physio_online_booking`, `clinic.physio_waitlist`, `clinic.physio_digital_forms`, `clinic.digital_forms`, `clinic.physio_instalments`, `clinic.physio_insurance`, `clinic.insurance_claims`, `clinic.physio_followup_reminders`, `clinic.physio_feedback`, `clinic.feedback`, `clinic.physio_analytics`, `clinic.physio_inventory`, `clinic.physio_equipment`, `clinic.physio_credential_alerts`, `clinic.credential_alerts`, `clinic.field_offline`, `clinic.physio_telehealth`, `clinic.physio_data_requests`, `clinic.data_requests`, `clinic.physio_referrer_portal`, `clinic.physio_self_checkin`, `clinic.physio_outcomes`, `clinic.physio_hep_app`, `clinic.group_sessions`

**dental:** `dental.lab_work_orders`, `dental.staff_app`, `dental.queue`, `dental.online_booking`, `dental.waitlist`, `dental.digital_forms`, `dental.instalments`, `dental.insurance_claims`, `dental.followup_reminders`, `dental.feedback`, `dental.analytics`, `dental.inventory`, `dental.equipment`, `dental.credential_alerts`, `dental.telehealth`, `dental.data_requests`, `dental.referrer_portal`, `dental.self_checkin`, `dental.provider_splits`, `dental.rx_templates`
