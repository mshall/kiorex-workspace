# 05 Documentation index (spec section 53, matrix row DOC-02)

Date 12 Dec 2026. One line per required document. Status: **WRITTEN** (exists, describes the current state with evidence labels), **PARTIAL**, **PLANNED** (owner package has not delivered; page to be added when it does). Nothing here claims approval by any authority or provider.

| Required document (spec 53) | Location | Status |
|---|---|---|
| Architecture overview | `architecture/00_ARCHITECTURE_OVERVIEW.md` | WRITTEN |
| Current-state architecture | same, section 2 | WRITTEN |
| Target-state architecture | same, section 3 | WRITTEN |
| C4 context, container, component diagrams | `architecture/01_C4_DIAGRAMS.md` | WRITTEN (Mermaid) |
| Prescription lifecycle state diagrams | `architecture/02_LIFECYCLE_STATE_DIAGRAMS.md` | WRITTEN, matches erx-core 0.5.0 |
| Digital signing sequence | `architecture/03_SEQUENCE_DIAGRAMS.md` section 1 | WRITTEN (mock; Clinic wiring PLANNED) |
| Patient journey | same, section 2 | WRITTEN (wallet PLANNED) |
| Pharmacy dispensing sequence | same, section 3 | WRITTEN (ledger PLANNED) |
| Payment and fulfilment sequence | same, section 4 | WRITTEN |
| National integration sequence | same, section 5 | WRITTEN (all UNAVAILABLE) |
| Database ERD | `architecture/04_DATABASE_ERD.md` | WRITTEN (ledger and gateway tables PLANNED) |
| API documentation | `architecture/05_API_DOCUMENTATION_INDEX.md` | PARTIAL (index; gateway, ledger, FHIR PLANNED) |
| Event catalog | `events/EVENT_CATALOGUE.md` (WP9) | WRITTEN by WP9 |
| Security threat model | `security/threat-model.md` (WP9) | WRITTEN by WP9 |
| Clinical safety controls | Clinic and workspace `safety-rules.ts` and `erx-ai-guard.ts` (WP3); a dedicated page is not yet written | PLANNED |
| Privacy impact assessment inputs | inputs spread across threat model, policy engine cross-border guard and event catalogue; a consolidated PIA input page is not yet written | PLANNED |
| Country regulatory policy matrix | `compliance/egypt-regulatory-matrix.md` and `.json` (WP7) | WRITTEN, every row UNVERIFIED |
| Digital trust provider comparison | `partners/00_PROVIDER_COMPARISON.md` | WRITTEN, criteria only, every provider cell UNVERIFIED |
| External dependency register | `03_EXTERNAL_DEPENDENCY_REGISTER.md` | WRITTEN, living |
| Production readiness checklist | `runbooks/PRODUCTION_READINESS_CHECKLIST.md` | WRITTEN, all OPEN |
| Deployment guide | `runbooks/DEPLOYMENT_GUIDE.md` | WRITTEN (kx-test only) |
| Operations runbooks | `runbooks/OPERATIONS_RUNBOOKS.md` | WRITTEN (some steps PLANNED) |
| Incident response guide | `runbooks/INCIDENT_RESPONSE.md` | WRITTEN |
| Disaster recovery guide | `runbooks/DISASTER_RECOVERY.md` | WRITTEN, no drill done |
| Doctor onboarding guide | `guides/DOCTOR_ONBOARDING_GUIDE.md` | WRITTEN (flow PLANNED) |
| Pharmacist onboarding guide | `guides/PHARMACIST_ONBOARDING_GUIDE.md` | WRITTEN |
| Patient usage guide | `guides/PATIENT_USAGE_GUIDE.md` | WRITTEN, Arabic PLANNED |
| Sandbox configuration guide | `guides/SANDBOX_CONFIGURATION_GUIDE.md` | WRITTEN (mock only) |
| Production activation guide | `guides/PRODUCTION_ACTIVATION_GUIDE.md` | WRITTEN, not runnable today |

## Partner packages (spec section 54)

None of these organisations has approved, partnered with or been contacted by Kiorly. Each package has the 22 listed headings and an outstanding-questions section; drafts await founder review (register X-31).

| Package | File |
|---|---|
| Fixed Egypt / FEDIS | `partners/01_FIXED_EGYPT_FEDIS.md` |
| Egypt Trust | `partners/02_EGYPT_TRUST.md` |
| Other verified Egyptian trust service providers | `partners/03_OTHER_VERIFIED_EGYPTIAN_TSPS.md` |
| Egyptian Drug Authority | `partners/04_EGYPTIAN_DRUG_AUTHORITY.md` |
| Ministry of Health and Population | `partners/05_MINISTRY_OF_HEALTH_AND_POPULATION.md` |
| Professional licensing authorities | `partners/06_PROFESSIONAL_LICENSING_AUTHORITIES.md` |
| Personal data protection authority | `partners/07_PERSONAL_DATA_PROTECTION_AUTHORITY.md` |

| WP11 scenario results (40 mandatory scenarios) | `06_WP11_SCENARIO_RESULTS.md` |

## Later waves
Pharmacy and UX documents (WP4, WP5, WP6, WP8, WP11) will add pages here when they land; update this table in the same PR.
