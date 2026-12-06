# ADR-110: Consent-based patient marketplace acquisition (Kiorly → Kiorex)

**Status: Accepted (6 Dec 2026).** Pure engine landed in `@kiorex/engines` `patient-marketplace-acquisition`; product wiring and live invitations stay **OFF** until counsel + pilot approval.

## Context

Kiorly registers patients for care. Kiorex is the patient marketplace. The business wants a flywheel where Kiorly providers optionally invite patients to activate or link a Kiorex account — without making Kiorex a dependency of care, without forced registration, and without a second identity monolith.

Existing pieces that must not be confused with this programme:

| Existing | What it is | What it is not |
|---|---|---|
| ADR-109 / E09 `provider-onboarding` | Provider credentialing and marketplace listing | Patient acquisition |
| Clinic `RegistrationInvitesService` | Invite to **clinic self-registration** (`/register/:token`) | Kiorex account activation |
| ADR-097 / `@kiorex/patient-identity` | Matching, NID, health passport tokens | Marketplace invitation workflow |
| ADR-102 / `KiorlyPatientLink` | Link awareness + MARKETPLACE_SHARING consent on relays | Outbound invitation after registration |
| Growth attribution / `PatientAcquisitionRecorded` | Booking-origin attribution | Provider-staff registration → invite funnel |
| Passport | Authn for patients and staff | Automatic account creation from Kiorly rows |

## Decision

1. **Shared pure engine** `@kiorex/engines` → `patientMarketplaceAcquisition`: operating modes A–D, eligibility, workflow transitions, consent purpose codes, attribution classification, PHI-free invitation payload assert. No I/O, no auto-merge, no account creation.
2. **Compose, do not duplicate:** identity matching stays in `@kiorex/patient-identity`; consent ledger semantics stay in engines `consent` + product consent rows; messaging stays MessagingHub / product outbox (ADR-101); Passport remains the only IdP.
3. **Modes** (config, not code forks): `STANDALONE` | `CONNECTED_NO_ACQUISITION` | `CONSENT_BASED` | `PATIENT_INITIATED`. Default **disabled + STANDALONE**.
4. **Patient affirmation required** before marketplace account activation. Staff cannot silently accept marketplace terms for a patient.
5. **Kiorly independence:** registration, clinical workflows and payments must succeed when Kiorex, identity-linking or notification providers are down. Acquisition work is asynchronous and fail-open for care.
6. **Flags launch-locked OFF** until Egypt counsel + pilot gate. No production invitations without explicit founder approval.
7. **Verticals** integrate through the shared engine + contracts events; Clinic is the reference adapter first; Pharmacy/Lab/Radiology/Dental/Nurse follow the same contracts.

## Alternatives

- **Monolithic Patient Acquisition Engine service:** rejected — duplicates identity, consent, messaging and growth.
- **Auto-create Kiorex accounts on Kiorly registration:** rejected — violates consent and trust (brief §4.2).
- **Reuse Clinic registration invites as marketplace invites:** rejected — different destination, purpose and legal basis; would confuse staff and patients.

## Consequences

- Products add thin adapters + durable invitation/activation rows + outbox events behind flags.
- Commercial attribution must distinguish NEW vs EXISTING_ACCOUNT_LINKED (engine `classifyAttribution`).
- Counsel (PDPL / e-comms) and residency gates remain human blockers for ENABLEMENT, not for building behind OFF flags.
- Provider onboarding (ADR-109) and this ADR are separate programmes; do not merge backlogs.
