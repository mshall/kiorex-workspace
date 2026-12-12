# C4 diagrams: context, containers, components

Date 12 Dec 2026. Mermaid C4. Dashed or "planned" elements do not exist yet. External systems are shown only as candidates; none has approved, partnered with or integrated with Kiorly.

## Level 1: system context

```mermaid
C4Context
  title Kiorly e-Prescription and Digital Trust: context
  Person(doc, "Doctor", "Licensed prescriber")
  Person(pat, "Patient", "Holds and shares the prescription")
  Person(rph, "Pharmacist", "Verifies and dispenses")
  Person(ops, "Kiorly operations", "Runs gates, provider lifecycle, incidents")
  System(kiorly, "Kiorly e-Prescription", "Prepares, signs, verifies, dispenses and audits prescriptions")
  System_Ext(tsp, "Trust service provider", "CANDIDATE. Remote signing, certificates, timestamps. Mock today")
  System_Ext(nat, "National e-prescription system", "UNVERIFIED that one exists. Port answers UNAVAILABLE")
  System_Ext(lic, "Licensing authorities", "CANDIDATE. Manual document review today")
  System_Ext(eda, "Drug authority data", "CANDIDATE. Authorised access not obtained")
  System_Ext(msg, "Messaging channels", "SMS, WhatsApp, email via one hub; templates not approved")
  Rel(doc, kiorly, "Prescribes and signs")
  Rel(pat, kiorly, "Views, consents, chooses pharmacy")
  Rel(rph, kiorly, "Verifies, dispenses")
  Rel(ops, kiorly, "Operates")
  Rel(kiorly, tsp, "Sign and validate (mock)")
  Rel(kiorly, nat, "Mode E only (not available)")
  Rel(kiorly, lic, "Licence checks (manual)")
  Rel(kiorly, eda, "Product data (not obtained)")
  Rel(kiorly, msg, "Notices without clinical content")
```

## Level 2: containers

```mermaid
C4Container
  title Kiorly e-Prescription: containers
  Person(doc, "Doctor")
  Person(pat, "Patient")
  Person(rph, "Pharmacist")
  System_Boundary(k, "Kiorly") {
    Container(cweb, "Clinic web and API", "TypeScript, NestJS, Postgres", "Visit, rx snapshot, signing sessions, revocation, public verify page")
    Container(pharm, "Pharmacy web and API", "TypeScript, NestJS, Postgres", "Intake, validation, dispensing, controlled register")
    Container(plat, "Marketplace platform API", "TypeScript, Postgres", "Patient vault, event relay, pharmacy orders, Rx token check")
    Container(ops, "Ops admin", "Web", "Read-only e-Rx views (PLANNED, WP9)")
    Container(mob, "Staff and patient apps", "Expo", "Rx screens, wallet (PLANNED, WP6)")
    Container(pass, "Passport", "OIDC", "Identity, step-up (choice NEEDS_HUMAN)")
    Container(eng, "Engines library", "Pure TypeScript", "Digital trust, country policy, safety rules, AI guard, SLO, analytics guard")
    Container(core, "erx-core library", "Pure TypeScript", "State machines, rx.v2, signing, projections, binding")
    ContainerDb(bus, "Event outbox and relay", "Signed events", "No clinical content on new events")
    Container(vg, "Verification gateway", "PLANNED WP4", "Eight verdicts, audience projections")
    Container(led, "Entitlement ledger", "PLANNED WP5", "Reserve, commit, release, correct")
  }
  System_Ext(tsp, "Trust provider (mock)")
  System_Ext(nat, "National gateway (UNAVAILABLE)")
  Rel(doc, cweb, "HTTPS")
  Rel(pat, mob, "HTTPS")
  Rel(rph, pharm, "HTTPS")
  Rel(cweb, core, "imports")
  Rel(pharm, core, "imports")
  Rel(cweb, bus, "emits")
  Rel(bus, plat, "relays")
  Rel(plat, pharm, "delivers hand-off")
  Rel(pharm, led, "reserve and commit")
  Rel(vg, led, "reads")
  Rel(cweb, tsp, "signing session via router")
  Rel(plat, nat, "mode E only")
  Rel(cweb, pass, "step-up")
```

## Level 3: components, Clinic signing

```mermaid
flowchart TB
  subgraph Clinic API
    Actor[rx-actor: principal guard]
    Doc[rx-doctor-signing.service: enrol, openSession, authorise, confirm, fail, unknown, expire]
    Rev[rx-revocation.service]
    Snap[rx-snapshot: canonical JSON, digest, chain]
    Share[rx-share.service: print, send, handoff, public verify]
    Safe[rx-safety-check and clinical-safety.service]
  end
  Core[erx-core: applyRxEvent, verifyDocumentBinding, projectRx]
  Eng[digital-trust engine: router, flow, verifier]
  Pol[country-policy: decidePolicy]
  DB[(Postgres: DoctorSigningEnrolment, RxSigningSession, PrescriptionSnapshot)]
  Actor --> Doc
  Actor --> Rev
  Doc --> Core
  Doc --> DB
  Snap --> DB
  Share --> Snap
  Safe --> Snap
  Doc -. PLANNED wiring .-> Eng
  Doc -. PLANNED wiring .-> Pol
```

The dashed links are not wired: Clinic cannot import the workspace engines today (mirror or package is NEEDS_HUMAN, ADR open).

## Level 3: components, digital trust engine

```mermaid
flowchart LR
  Types[types: DocumentClass, SignatureAssurance, deriveAssurance] --> Prov[provider port, 16 operations]
  Prov --> Life[lifecycle: maker-checker, kind ceilings]
  Prov --> Sess[session: actor guard, nonce ledger]
  Prov --> Router[router: eligible, healthy, cost, enrolment]
  Router --> Flow[flow: breaker, tenant idempotency, reconcile]
  Flow --> Ver[verifier lattice]
  Val[validators: cert, signature, timestamp, revocation, anchors] --> Ver
  Mock[mock provider and switches] --> Prov
```
