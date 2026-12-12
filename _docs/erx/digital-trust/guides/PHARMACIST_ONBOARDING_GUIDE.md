# Pharmacist onboarding guide

Date 12 Dec 2026. Spec section 53. Audience: pharmacists and pharmacy managers using Kiorly Pharmacy. Status: intake, validation and dispensing exist today; the verification verdicts and the cross-pharmacy entitlement check are PLANNED (WP4, WP5). Nothing here says the pharmacy is approved by any authority.

## Today
1. **Receive.** An e-prescription arrives after the patient consented to share it with your pharmacy, or you enter a paper or transferred prescription. Duplicate deliveries are ignored.
2. **Check trust.** Where signature verification is switched on, Kiorly checks the signature against a trusted key set and shows the trust level. A prescription that cannot be verified is shown as unverified, not as valid. Controlled medicines do not pass the digital path.
3. **Validate.** Review in the verification queue. Safety checks (allergy, interaction, duplicate, recall, class) show alerts. An alert that says UNKNOWN means the data was missing: it is not "no problem". Substitution follows your rules and the prescription's permission.
4. **Dispense.** Pharmacist sign-off is enforced. Lots are picked first-expiry-first-out. Partial fills are tracked per line. Refills and transfers have their own steps.

## Coming (PLANNED)
- A single entitlement check so another pharmacy cannot dispense the same quantity: reserve before dispensing, commit after, release if you stop. Reservations expire.
- Eight verification verdicts with a professional view; revoked, expired and replaced prescriptions are refused.
- Fulfilment states for pickup and delivery (delivery only where policy allows; never controlled medicines by default).

## Your responsibilities
Do not dispense on a failing or unknown verdict. Do not substitute outside the rules. Record the reason when you decline. Report a suspicious prescription through the incident path. You remain professionally responsible; Kiorly assists.
