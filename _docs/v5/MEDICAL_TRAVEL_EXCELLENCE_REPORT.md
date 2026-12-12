# Medical Travel Management: V5 Part 11 reconciliation (Wave 0), 12 Dec 2026

**Method and limits:** same as the Surgical report (V2 registry, GO/NO-GO, code layout of `apps/api/src/medical-travel`). Statuses are carried, not re-run. Kiorly stays asset-light: no hotels, vehicles or fleets of its own.

| V5 section | Requirement | Class | Basis | Remaining gap |
|---|---|---|---|---|
| 114 | Advanced agency CRM | PARTIAL | SMT-16, `inquiry.service`, `agency.service` | coordinator shift cover, supplier availability, enterprise API |
| 115 | Partner contract management | IMPLEMENTED_UNVERIFIED | SMT-14 agreements, multi-agency; SMT-13 onboarding | real agreements; confidentiality of agency contracts tested on fixtures only |
| 116 | Dynamic Package Builder | PARTIAL | SMT-15, `package.service` | optional components / alternative suppliers, confirmed-vs-estimated cost labels unverified |
| 117 | Multicurrency financial management | PARTIAL (rules BUILT, FIXTURE_TESTED in marketplace PR 84; not wired) | every offer, package and quotation carries one ISO currency (`^[A-Z]{3}$`) and the quotation hash includes it; a search of `apps/api` found no exchange-rate, rate-effective-time, settlement-currency or conversion handling | supplier invoice currency vs settlement currency, rate source and time, exchange differences, refunds, and a guard against silently summing currencies need building and tests |
| 118 | Supplier liabilities and settlement | PARTIAL | SMT-20 reconciliation, SMT-24 | overdue supplier payment rule missing (SMT-21 remains) |
| 119 | Package profitability | PARTIAL | SMT-27 agency Financial Intelligence | API only; no screens; incomplete costs must read as incomplete |
| 120 | Intelligent itinerary planning | PARTIAL | SMT-24, `route.service`, `coordination.service` | free-text availability; clinical readiness precedence over flights unverified |
| 121 | Disruption management | PARTIAL | surgical `planDisruption` exists (route `POST disruptions`, policy `travel.disruption`, "no automatic medical reschedule"); no agency-side equivalent found in `apps/api/src/medical-travel` | human approval for consequential rescheduling and cost impact not exercised |
| 122 | Multilingual communications | UNVERIFIED | MessagingHub is the single sender | no use of unreviewed machine translation for consent or clinical instructions (rule to test) |
| 123 | White-label patient portal | MISSING | GO/NO-GO: NO-GO | build; branding/domain approval |
| 124 | International B2B partner network (P1) | EXTERNALLY_BLOCKED | GO/NO-GO: international NO-GO | counsel, licensing, cross-border data and payment approvals |
| 125 | Travel and Medical Document Vault | IMPLEMENTED_UNVERIFIED | `documents.service` | minimum-necessary views for travel staff (driver sees no clinical data) need a negative test |
| 126 | Agency Command Center | PARTIAL | SMT-27 | portal screens |
| 127 | Acceptance | NOT MET | 0 GO | Agency Standalone/Connected, package publication are CONDITIONAL GO on kx-test with synthetic data only |

## What V5 adds from this session
Planned travel playbooks (139) in `DOMAIN_ACTION_PLAYBOOK_REGISTRY.json`: unanswered inquiry, expiring quotation, missing hotel confirmation and unassigned transfer at A3 (create an owned task and notify the agency, never contact a patient clinically); itinerary conflict, supplier invoice mismatch, customer balance and disruption at A2 (a person approves any rescheduling or money step). None is registered yet; adapters NOT_BUILT.

## Next build items (by risk)
1. Multicurrency model and tests (117): conversion record with rate source/time, same-currency guard on aggregation. 2. Minimum-necessary document views negative tests (125). 3. Supplier overdue-payment and supplier-price rules (SMT-21). 4. White-label (123) after branding approval.
