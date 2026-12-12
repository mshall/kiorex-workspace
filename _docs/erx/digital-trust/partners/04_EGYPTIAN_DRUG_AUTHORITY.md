# Partner package: Egyptian Drug Authority

Date 12 Dec 2026. Spec section 54. Technical and commercial integration requirements, prepared by Kiorly. Draft for founder review before anything is sent.

> **Status statement.** Egyptian Drug Authority has **not** approved, endorsed, partnered with, contracted with or been contacted by Kiorly. Nothing in this package is an agreement, a claim of compatibility, or a claim that any product of Kiorly is approved by any authority. Every statement about this organisation is UNVERIFIED until an official document is read and recorded in `../03_EXTERNAL_DEPENDENCY_REGISTER.md` (rows: X-09, X-13). Open questions are listed in section 22.

**About the organisation (UNVERIFIED).** The national authority for medicines, as understood by Kiorly and not yet confirmed by an official document. Relevant to Kiorly for the registered-product data, controlled and restricted medicine lists, and pharmacy medicine handling rules.

The 22 headings below follow the list in spec section 54 (the spec text says "20" informally; 22 items are listed and all are covered). Where Kiorly cannot know the answer, the section asks the organisation to supply it and says so.

## 1. Kiorly platform overview

Kiorly is a healthcare platform: Kiorly Clinic (visits, prescriptions), Kiorly Pharmacy (intake, validation, dispensing), a marketplace platform (patient vault, event relay, pharmacy orders), staff and patient apps, and shared engines for digital trust, country policy and clinical safety. One brand, Kiorly (and Kiorly for Business). Egypt is the first market; Saudi Arabia and the UAE are architectural placeholders with every value unverified. Everything described here is built against mock providers and synthetic data; no production system, real certificate, real patient data or government endpoint is involved. Repository documentation: `_docs/erx/digital-trust/`.

## 2. Intended healthcare use case

A licensed doctor prepares a prescription in Kiorly Clinic and signs it as themselves; the patient receives it, chooses a pharmacy and consents to sharing; the pharmacist verifies and dispenses against a single entitlement ledger so no two pharmacies can over-dispense; revocation, cancellation, expiry and replacement are visible to everyone who needs to know; every step leaves audit evidence. AI never signs, prescribes, substitutes or dispenses. For this authority the use case is narrower: Kiorly needs authorised, licensed access to the registered product data (names, active ingredients, strengths, forms, codes, status, recalls) and the official list of controlled and restricted medicines, so prescriptions and safety checks use authoritative data with provenance.

## 3. Proposed integration architecture

Kiorly talks to a provider or authority only through a port, never directly from product code. For signing the port is `DigitalTrustProvider` (16 operations) behind a router, a circuit breaker with tenant-scoped idempotency, and a verifier that decides whether evidence is acceptable. For national systems the port is a mock-able national gateway with 11 operations, each answering UNAVAILABLE until a written agreement exists. Diagrams: `../architecture/01_C4_DIAGRAMS.md` and `../architecture/03_SEQUENCE_DIAGRAMS.md`. For this organisation no integration is proposed until its answers are received; the design is offered so the organisation can say whether it fits.

## 4. Required APIs

UNVERIFIED. No EDA data service or API is known to Kiorly. Kiorly does not scrape websites. Please state whether product, price, recall and controlled-substance data are available through an official channel, in what format and under which terms.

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

Product data is not personal data. Kiorly would store imported data with source, version and date (provenance columns exist from WP3). Please state any restriction on storage, redistribution or display.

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

1. Is there an official channel for authorised access to registered-product data, and under which licence?
2. Where is the official list of controlled and restricted medicines, and how is it updated?
3. How are recalls and withdrawals published, and can Kiorly receive them?
4. Which rules apply to electronic pharmacy ordering and delivery of medicines (register X-14)?
5. Drug coding systems and whether a licence is needed.

General: please also tell us anything we have not asked that we must know before a first technical conversation.

---
Prepared for: founder review. Do not send until the founder has approved the content and the channel. Contains no secrets, no pricing promises, no vendor assets and no security findings, because the repository is public.
