# Doctor onboarding guide

Date 12 Dec 2026. Spec section 53. Audience: doctors and dentists who prescribe in Kiorly Clinic. **Status: PLANNED for real use.** Digital signing is OFF, uses a mock provider, and no real certificate can be issued today. This guide describes the flow so clinics know what to expect, and marks which steps exist. Screens for signing, enrolment and revocation are not built yet (services exist behind flags). It does not say a Kiorly signature is legally valid anywhere.

## What you do today (live pilot, unchanged)
Prescribe in the visit, review the safety alerts, finalise the visit. The prescription is stored as a fixed snapshot with a hash, printed with a QR code, or shared with the patient. Safety alerts are decision support: **you decide**. Kiorly's AI never signs, prescribes, changes a dose, substitutes or sends to a pharmacy.

## What changes when digital signing is enabled for your clinic (PLANNED)
1. **Licence check.** Your licence and prescribing authority are verified by the clinic administrator and Kiorly staff (manual document review today).
2. **Certificate enrolment.** The trust provider chosen for your country verifies your identity and issues you a personal certificate. Kiorly does not issue certificates and does not hold your private key. Which provider and which steps are not known yet (register X-01, X-02, X-20).
3. **Link.** Kiorly links the certificate to your account only after the provider confirms that you own it.
4. **Signing.** On a finished prescription you start a signing session. Kiorly asks you to re-confirm your identity (step-up). The provider asks you to approve the signature on your own device. The session is tied to this exact content; if you change anything after authorising, the session fails and you start again.
5. **Result.** The prescription shows as signed only when the provider's evidence has been checked. If the provider is slow or the answer is lost the prescription stays pending, then fails or reconciles; it never shows as signed on a guess.
6. **After issue.** The signed content cannot be edited. To change it you issue a replacement; the old one is marked replaced. If you made a mistake or there is a risk to the patient, you can revoke with a reason; dispensing history stays.

## Your responsibilities
Never share your credentials or approve a signature you did not start. Report a lost device at once so the certificate can be revoked. Review override justifications honestly: overrides are recorded with your name, reason and time. Controlled medicines follow the local rules and are blocked from digital flows until policy says otherwise.

## Who to contact
Clinic administrator first; Kiorly support contacts are filled in per pilot (NEEDS_HUMAN).
