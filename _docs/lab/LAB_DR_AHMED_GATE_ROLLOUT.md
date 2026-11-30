# Dr Ahmed Shall live Clinic: lab-order prescriber gate rollout (runbook)

Setting: `lab_orders.require_verified_prescriber` (`Tenant.labOrderRequireVerifiedPrescriber`), values OFF, WARN, ENFORCE. Code default for any tenant is ENFORCE (fail-closed). Changed by the platform admin only (the lab policy screen shows `changedBy: PLATFORM`); the change is audited.

Why not an agent step: it needs a platform-super-admin sign-in with a password on the live organisation. Agents do not enter passwords or write live data, so the founder (or the platform admin) performs each step below.

## Sequence
1. **OFF (before the Clinic version with lab orders is in use on the live organisation).** No check. Orders still record the doctor's verification status in the immutable snapshot. Use only until step 2; never as an end state.
2. **WARN (when lab orders are first used).** Orders go through; an unverified doctor gets a warning, audit event `LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN`, and the order PDF shows an unverified notice. Run for a short, fixed period (suggest 14 days).
3. **ENFORCE.** Move when every active prescriber is verified and the WARN event count for the last 7 days is zero. Unverified doctors are refused with `PRACTITIONER_NOT_VERIFIED`.

## Checks between steps
- Audit log: count of `LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN` per prescriber in the period.
- Clinician verification status of every doctor who orders (verified, profession matches).
- Rollback is the same setting set back; no data changes.

## Data
Issued orders are immutable snapshots recording the verification string at issue time; they are not altered or invalidated when the mode changes. Audit events and verification records are kept. The setting change itself is audited (actor, from, to).
