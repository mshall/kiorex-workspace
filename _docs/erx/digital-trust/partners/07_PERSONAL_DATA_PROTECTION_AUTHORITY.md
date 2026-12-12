# Partner package: Personal data protection authority

Date 12 Dec 2026. Spec section 54. Technical and commercial integration requirements, prepared by Kiorly. Draft for founder review before anything is sent.

> **Status statement.** Personal data protection authority has **not** approved, endorsed, partnered with, contracted with or been contacted by Kiorly. Nothing in this package is an agreement, a claim of compatibility, or a claim that any product of Kiorly is approved by any authority. Every statement about this organisation is UNVERIFIED until an official document is read and recorded in `../03_EXTERNAL_DEPENDENCY_REGISTER.md` (rows: X-08). Open questions are listed in section 22.

**About the organisation (UNVERIFIED).** The authority responsible for personal data protection under Law 151 of 2020 and its executive regulations, as listed in Kiorly's register; its exact name, role and current procedures are not confirmed by an official document read by Kiorly.

The 22 headings below follow the list in spec section 54 (the spec text says "20" informally; 22 items are listed and all are covered). Where Kiorly cannot know the answer, the section asks the organisation to supply it and says so.

## 1. Kiorly platform overview

Kiorly is a healthcare platform: Kiorly Clinic (visits, prescriptions), Kiorly Pharmacy (intake, validation, dispensing), a marketplace platform (patient vault, event relay, pharmacy orders), staff and patient apps, and shared engines for digital trust, country policy and clinical safety. One brand, Kiorly (and Kiorly for Business). Egypt is the first market; Saudi Arabia and the UAE are architectural placeholders with every value unverified. Everything described here is built against mock providers and synthetic data; no production system, real certificate, real patient data or government endpoint is involved. Repository documentation: `_docs/erx/digital-trust/`.

## 2. Intended healthcare use case

A licensed doctor prepares a prescription in Kiorly Clinic and signs it as themselves; the patient receives it, chooses a pharmacy and consents to sharing; the pharmacist verifies and dispenses against a single entitlement ledger so no two pharmacies can over-dispense; revocation, cancellation, expiry and replacement are visible to everyone who needs to know; every step leaves audit evidence. AI never signs, prescribes, substitutes or dispenses. For this authority the use case is compliance: how health data in prescriptions, consent for sharing with a chosen pharmacy, retention, cross-border transfer and breach handling should be treated, and whether registration, licensing or notification is required.

## 3. Proposed integration architecture

Kiorly talks to a provider or authority only through a port, never directly from product code. For signing the port is `DigitalTrustProvider` (16 operations) behind a router, a circuit breaker with tenant-scoped idempotency, and a verifier that decides whether evidence is acceptable. For national systems the port is a mock-able national gateway with 11 operations, each answering UNAVAILABLE until a written agreement exists. Diagrams: `../architecture/01_C4_DIAGRAMS.md` and `../architecture/03_SEQUENCE_DIAGRAMS.md`. For this organisation no integration is proposed until its answers are received; the design is offered so the organisation can say whether it fits.

## 4. Required APIs

Not applicable: no technical integration is sought. Kiorly seeks written guidance and, if required, registration or notification procedures.

## 5. Required SDKs

Not applicable as understood. Kiorly requests any official client libraries or reference implementations, and will not use unofficial ones.

## 6. Sandbox requirements

Kiorly would need a test environment with synthetic data only, documented test cases and a clear separation from production. None exists today; Kiorly uses a mock.

## 7. Authentication requirements

UNVERIFIED. How Kiorly would authenticate to this organisation (and how it would authenticate Kiorly) is unknown. No scheme is assumed.

## 8. Doctor identity verification requirements

Not applicable to this organisation as a signing provider. Where it holds the register that proves a doctor or pharmacist is licensed, see the licence verification question below.

## 9. Digital certificate enrolment process

Not applicable as understood.

## 10. Remote signing requirements

Not applicable as understood.

## 11. Organisation seal requirements

Not applicable as understood.

## 12. Timestamping requirements

Not applicable as understood.

## 13. Long-term validation capabilities

Not applicable as understood, except retention rules for prescription records: see outstanding questions.

## 14. Certificate renewal and revocation

Not applicable as understood.

## 15. Data residency requirements

This is the core question of the package. Kiorly's defaults are: residency per country policy, cross-border transfer denied unless a policy allows it with evidence, no clinical content in events or notices, aggregate analytics only with a minimum group size, and no advertising profiles from prescription data.

## 16. Expected commercial pricing information

No fee information is known. Kiorly makes no pricing promise. Please state any fees for data access, registration, integration or certification.

## 17. Enterprise support

UNVERIFIED. Please describe support channels, hours and technical contacts for integrators.

## 18. SLA requirements

UNVERIFIED. Please state availability expectations for any service Kiorly would depend on.

## 19. Production onboarding process

Please describe the process, lead time and criteria to move from test to production access, and who approves it.

## 20. Required legal agreements

Not drafted. Counsel to confirm which agreements, if any, are needed (data sharing, confidentiality, terms of use).

## 21. Required regulatory approvals

UNVERIFIED. Which approvals Kiorly needs from or about this organisation is an open question for counsel.

## 22. Outstanding questions

1. Is Kiorly, as a platform, a controller, a processor, or both for prescription data, and for which parties?
2. Is registration, licence or permit needed for processing health data, and for cross-border transfer?
3. What consent form is acceptable for sharing a prescription with a pharmacy, and for how long?
4. Retention periods for prescriptions and audit logs.
5. Breach notification deadlines and format.
6. Rules on processing by AI and on de-identified analytics.
7. Data subject rights procedures and timelines.

General: please also tell us anything we have not asked that we must know before a first technical conversation.

---
Prepared for: founder review. Do not send until the founder has approved the content and the channel. Contains no secrets, no pricing promises, no vendor assets and no security findings, because the repository is public.
