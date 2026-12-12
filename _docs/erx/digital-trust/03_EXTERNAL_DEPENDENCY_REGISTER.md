# 03 External dependency register (living)

Owner: the e-Prescription programme lead. Updated whenever a package finds a new blocker or one closes. Status values: OPEN, REQUESTED, RECEIVED, VERIFIED, CLOSED. "Founder" means a decision or an action only the founder can take. No organisation in this register has approved, partnered with or been contacted by Kiorly unless a row says REQUESTED with a date.

Categories follow spec section 56: **D** missing provider documentation, **S** missing sandbox credentials, **C** missing commercial agreement, **V** missing clinical validation, **G** missing government API, **A** missing regulatory approval, **K** missing production credentials or keys, **O** other.

| ID | Cat | Dependency | Blocks | Owner | Status | Safe work done meanwhile |
|---|---|---|---|---|---|---|
| X-01 | D | Official technical documentation of Fixed Egypt / FEDIS (signing, remote signing, certificate enrolment, timestamp, healthcare integration) | DT-03 to DT-06, DT-09; Gate E | Founder / partnerships | OPEN | `DigitalTrustProvider` port, mock, partner package (WP10) |
| X-02 | D | Same for Egypt Trust, El Delta Trust, MCDR (or currently licensed entity), other ITIDA-licensed trust service providers | provider choice | Founder | OPEN | provider comparison template |
| X-03 | A | ITIDA list of currently licensed trust service providers and which certificate classes are accepted for health documents | Gate D | Counsel | OPEN | policy field `acceptedCertificatePolicies` empty = deny |
| X-04 | S | Sandbox credentials per selected provider | `SANDBOX_CONFIGURED`, `SANDBOX_VERIFIED` | Founder | OPEN | mock provider |
| X-05 | C | Commercial agreement, pricing per signature, SLA | `COMMERCIALLY_APPROVED`, Gate E | Founder | OPEN | cost fields in router |
| X-06 | K | Production credentials and signing keys (provider-held; platform KMS key for L2 server attestation) | `PRODUCTION_READY` | Founder + human applies tofu | OPEN | all flags OFF, no key exists |
| X-07 | A | Legal opinion: does a digitally signed prescription from Kiorly satisfy Egyptian prescription and electronic-signature law (Law 15/2004 and executive regulations), and for which drug classes | Gate D, mode B | Counsel | OPEN | requirement matrix rows `UNVERIFIED` |
| X-08 | A | Legal opinion: Personal Data Protection Law 151/2020 and executive regulations for health data, consent for pharmacy sharing, cross-border transfer, retention | Gate B/D | Counsel / DPO | OPEN | residency and cross-border flags default deny |
| X-09 | A | Egyptian Drug Authority requirements; authorised access to the registered-product data (no scraping) | CS-01, mode D | Founder | OPEN | catalogue import with provenance |
| X-10 | G | Existence and access model of any national e-prescription system (Ministry of Health and Population / unified health insurance / EDA) | mode E, NG-01 | Founder | OPEN | mock national gateway; every operation `UNAVAILABLE` |
| X-11 | G | Professional licence verification access (syndicates, Ministry) | DT-06, E-08 | Founder | OPEN | manual document review (existing) |
| X-12 | V | Clinical review of safety rules and reference data by qualified clinicians / clinical pharmacists | Gate C; CS-02 | Clinical lead (NEEDS_HUMAN, NH-PH-009) | OPEN | rules `UNREVIEWED` |
| X-13 | V | Regulator drug list for controlled and restricted medicines (Egypt) | PH-08; E16 | Founder / pharmacy lead | OPEN | hard block by catalogue schedule and per-market deny list |
| X-14 | A | Egypt rules for electronic pharmacy ordering, delivery, medicine handling; pharmacy fulfilment model | mode D, DEL-01, Gate D | Counsel | OPEN | delivery disabled by default |
| X-15 | A | Telemedicine prescription rules | scenario: remote prescribing | Counsel | OPEN | policy field `telemedicinePrescribing` default deny |
| X-16 | O | Licensed terminology: SNOMED CT, ICD, ATC, UCUM usage terms; local drug coding | FH-01 | Founder | OPEN | codes stored as opaque identifiers with system URI |
| X-17 | O | WhatsApp / SMS template approvals for prescription notices | MSG-01 | Founder | OPEN | templates carry no clinical content, ids are placeholders |
| X-18 | K | Production Huawei Egypt keys, HSM or equivalent custody decisions | key custody | Founder | OPEN | KMS injected signer, tofu module OFF |
| X-19 | O | Pilot partners: licensed clinics, dental providers, pharmacies, signed pilot terms | Phase 4, Gate F | Founder | OPEN | sandbox tenants |
| X-20 | O | Doctor onboarding: identity verification and certificate enrolment process agreed with the chosen provider | DT-06, Gate E | Founder + provider | OPEN | enrolment states modelled |
| X-21 | A | Saudi (SFDA, NPHIES, trust providers) and UAE (MOHAP, DHA, Riayati/Malaffi, trust providers) requirements | later markets | Founder | OPEN | `KSA`, `UAE` policy skeletons marked `UNVERIFIED` |
| X-22 | O | Decision: which public verification host and path (`kiorly.com/verify/prescription/{token}`) and who runs it | QR-02 | Founder | OPEN | route built host-agnostic |

Rule: a row moves to CLOSED only with evidence (document, agreement, written determination). The register never records an approval it has not seen.
