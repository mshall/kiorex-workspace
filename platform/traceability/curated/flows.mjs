// Curated six-flow model. Every anchor is resolved by build.mjs against the scanned routes (repo + method + path -> file:line)
// and every event name against the contracts index; the build fails if one does not resolve, so nothing here can name a
// route or event that does not exist at the audited commit. Failure-path "tests" are pointers found by title keyword in the
// static test index; a pointer is NOT a pass result and no test was run for them in this audit.

const R = (repo, method, path) => ({ repo, method, path });
const KX = "kiorex-platform", CL = "kiorly-clinic", PH = "kiorly-pharmacy", LB = "kiorly-lab", RD = "kiorly-radiology", PP = "kiorex-account";

export const FLOWS = [
  {
    flowId: "F1-registration",
    name: "Registration: front desk, QR, Passport, import, OCR",
    actors: ["Reception", "Patient", "Guardian", "Kiorex Passport", "Clinic admin (import)"],
    modes: ["standalone (Clinic only)", "marketplace-linked (Passport / Health Passport redeem)"],
    engines: ["E01", "E02", "E03", "E04", "E06", "E07", "E08", "E10", "E11", "E12", "E19", "E38", "E42", "E44", "E45", "E46", "E47", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Public QR / link registration submit", product: "C", engines: ["E10", "E47", "E03"], anchors: [R(CL, "GET", "/public/registration/:token"), R(CL, "POST", "/public/registration/:token")], events: ["PatientRegistrationStarted"] },
      { id: "S2", name: "Normalize and match (human review on possible match)", product: "C", engines: ["E10", "E44"], anchors: [R(CL, "POST", "/patients/identity/match"), R(CL, "POST", "/registration/submissions/:id/match")], events: ["PatientIdentityMatched", "PatientIdentityConflictDetected"] },
      { id: "S3", name: "Accept / reject submission (reviewer)", product: "C", engines: ["E11", "E19", "E02"], anchors: [R(CL, "POST", "/registration/submissions/:id/accept"), R(CL, "POST", "/registration/submissions/:id/reject")], events: ["PatientRegistrationCompleted", "PatientRegistrationFailed", "PatientIdentityCreated", "PatientRecordLinked"] },
      { id: "S4", name: "Passport / Health Passport redeem", product: "C", engines: ["E01", "E10"], anchors: [R(CL, "POST", "/patients/passport/redeem"), R(CL, "POST", "/patients/passport/confirm")], events: ["HealthPassportRedeemed"] },
      { id: "S5", name: "Kiosk and offline drafts", product: "C", engines: ["E10", "E14"], anchors: [R(CL, "POST", "/public/kiosk/new-patient"), R(CL, "POST", "/patients/offline-drafts/sync")], events: [] },
      { id: "S6", name: "Document OCR / voice draft (AI gated)", product: "C", engines: ["E42", "E47"], anchors: [R(CL, "POST", "/patients/onboarding/draft/id-ocr")], events: [] },
      { id: "S7", name: "Relationships / guardians", product: "C", engines: ["E11", "E19"], anchors: [R(CL, "POST", "/patients/:id/relationships")], events: ["PatientRelationshipCreated"] },
    ],
    intended: `flowchart TD
 A[Patient or reception] --> B[Manual / QR / OCR / Passport / import]
 B --> C[E10 normalize and match on strong identifiers]
 C --> D{Outcome}
 D -->|Verified existing| E[Link authorized existing record]
 D -->|No match| F[Create new record]
 D -->|Possible match or conflict| G[Human review]
 G --> H[Approve link or create or reject]
 E --> I[E11 local patient registry]
 F --> I
 H --> I
 I --> J[E19 consent and record access]
 J --> K[Registration completed]
 K --> O[E46 outbox]
 O --> M[E38 notify and E48 audit]`,
    asBuilt: `sequenceDiagram
 participant P as Patient or reception
 participant C as Clinic API
 participant ID as patient-identity package
 participant OB as Clinic outbox
 participant KX as Kiorex webhook route
 P->>C: POST /public/registration/:token (QR or link)
 C->>ID: normalize and match (blind-index tokens)
 alt strong identifier match
 C-->>P: submission queued, staff confirms link
 else possible match or conflict
 C->>C: human review queue (submissions/:id/match)
 else no match
 C->>C: reviewer accepts, record created
 end
 C->>OB: PatientRegistration* and PatientIdentity* (identity-events.service)
 OB->>KX: signed webhook (only some are consumed)
 Note over KX: events are acknowledged, not applied: PatientIdentity events have no Kiorex effect yet`,
    differences: [
      "Registration and identity events are emitted by Clinic only; no other product registers patients through the identity engine into a matching outbox (Pharmacy, Lab, Radiology import @kiorex/patient-identity helpers but emit none of the PatientRegistration* events).",
      "Contracts register PatientIdentityVerified, PatientRecordLinked and PatientConsentRevoked, but no emission site exists in any scanned source (constants only).",
      "Kiorex has no consumer behaviour for PatientRegistration*/PatientIdentity* beyond the default acknowledge route (webhooks.service default: IGNORED).",
      "OCR and speech drafts run through a document-text provider port; real OCR/speech hosting is not deployed (handbook 03: needs hosting and PDPL counsel).",
    ],
    failures: [
      { id: "F1-dup-replay", title: "duplicate submission replay", test: /duplicate|replay|idempot/i, paths: /patient-identity|registration|onboarding/i },
      { id: "F1-conflict", title: "conflicting identifiers sent to human review, never auto-merged on name/phone/DOB", test: /(never|no) (auto|automatic)|human review|name.*phone|conflict/i, paths: /patient-identity|identity|registration/i },
      { id: "F1-invalid-token", title: "invalid or expired registration token", test: /(invalid|expired|revoked).*token|token.*(invalid|expired|revoked)/i, paths: /registration|identity/i },
      { id: "F1-cross-tenant", title: "cross-tenant access to a patient record", test: /cross[- ]tenant|tenant isolation|other tenant/i, paths: /patient|identity|tenan/i },
      { id: "F1-import-dry-run", title: "import dry-run does not write", test: /dry[- ]?run/i, paths: /import|migration|identity/i },
      { id: "F1-offline-draft", title: "offline draft sync idempotent", test: /offline/i, paths: /onboarding|draft/i },
      { id: "F1-guardian", title: "guardian / dependent acts for a patient", test: /guardian|dependent|relationship/i, paths: /identity|relationship|patient/i },
      { id: "F1-consent-revoked", title: "revoked consent blocks record access", test: /consent.*revok|revok.*consent/i, paths: /consent|compliance|records|identity/i },
    ],
    safetyGates: ["Matching never auto-merges on name, phone or date of birth alone (engine rule; verify per test)", "AI/OCR drafts are suggestions for a human, clinical AI default off", "No raw identifiers in Passport events (opaque references)"],
  },
  {
    flowId: "F2-appointment-booking",
    name: "Appointment booking (Kiorex marketplace orchestrating, Clinic owning the appointment)",
    actors: ["Patient", "Kiorex", "Clinic", "Pay (deposit)", "Notification"],
    modes: ["marketplace (Kiorex hold, deposit, confirm)", "standalone (front desk, clinic link; no Kiorex)", "Kiorex outage (Clinic continues)"],
    engines: ["E01", "E02", "E03", "E04", "E06", "E07", "E08", "E09", "E10", "E11", "E13", "E14", "E23", "E24", "E25", "E29", "E30", "E31", "E35", "E36", "E37", "E38", "E40", "E41", "E44", "E45", "E46", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Discover provider and live slots", product: "KX", engines: ["E36", "E37", "E23"], anchors: [R(KX, "GET", "/providers/:id/slots"), R(CL, "GET", "/marketplace/v1/clinics/:clinicId/slots")], events: ["SLOTS_CHANGED", "PROVIDER_PROFILE_UPDATED", "LISTING_STATUS_CHANGED"] },
      { id: "S2", name: "Idempotent hold", product: "KX", engines: ["E13", "E36"], anchors: [R(KX, "POST", "/bookings"), R(CL, "POST", "/marketplace/v1/holds")], events: [] },
      { id: "S3", name: "Deposit (optional, supported tenders only)", product: "KX", engines: ["E30", "E31", "E24"], anchors: [R(KX, "POST", "/bookings/:id/deposit-checkout"), R(CL, "POST", "/marketplace/v1/bookings/:externalRef/deposit-paid")], events: [] },
      { id: "S4", name: "Confirm held slot (Clinic is the only confirmer)", product: "KX", engines: ["E13", "E44"], anchors: [R(KX, "POST", "/bookings/:id/confirm"), R(CL, "POST", "/marketplace/v1/bookings")], events: ["APPOINTMENT_CONFIRMED", "MARKETPLACE_BOOKING_CONFIRM_TIMEOUT"] },
      { id: "S5", name: "Event delivery to Kiorex (state follows Clinic)", product: "KX", engines: ["E46", "E36"], anchors: [R(KX, "POST", "/webhooks/kiorly")], events: ["CHECKED_IN", "CHECK_IN_REVERTED", "COMPLETED", "NO_SHOW", "CANCELLED_BY_CLINIC", "CANCELLED_BY_PATIENT", "RESCHEDULED"] },
      { id: "S6", name: "Cancel / reschedule by either party", product: "KX", engines: ["E13", "E30"], anchors: [R(KX, "POST", "/bookings/:id/cancel"), R(KX, "POST", "/bookings/:id/reschedule"), R(CL, "POST", "/marketplace/v1/bookings/:externalRef/cancel"), R(CL, "POST", "/marketplace/v1/bookings/:externalRef/reschedule")], events: [] },
      { id: "S7", name: "Waitlist autofill", product: "C", engines: ["E13", "E38"], anchors: [R(CL, "POST", "/marketplace/v1/waitlist"), R(CL, "POST", "/marketplace/v1/waitlist/offers/:offerId/accept")], events: ["WAITLIST_OFFER", "WAITLIST_OFFER_CREATED", "WAITLIST_OFFER_EXPIRED"] },
      { id: "S8", name: "Commission charge and review invitation after completion", product: "C", engines: ["E35", "E41", "E40"], anchors: [], events: ["COMMISSION_CHARGE_CREATED", "COMMISSION_CHARGE_REVERSED", "COMMISSION_CHARGE_STATUS_CHANGED", "REVIEW_INVITATION_ELIGIBLE"] },
    ],
    intended: `sequenceDiagram
 participant P as Patient
 participant K as Kiorex
 participant C as Kiorly Clinic
 participant Pay as Pay engine
 participant N as Notification
 P->>K: Discover verified provider and service
 K->>C: Query live slots
 C-->>K: Availability
 P->>K: Choose time
 K->>C: Idempotent hold
 C-->>K: Hold reference and expiry
 opt Deposit needed and supported
 K->>Pay: Initiate payment
 Pay-->>K: Verified result
 end
 K->>C: Confirm held slot
 C-->>K: APPOINTMENT_CONFIRMED
 K->>N: Confirmation and reminders
 N-->>P: Appointment details
 P->>C: Attend
 C-->>K: CHECKED_IN or COMPLETED`,
    asBuilt: `sequenceDiagram
 participant P as Patient
 participant K as Kiorex API
 participant C as Clinic marketplace API
 participant PAY as Kiorex Pay
 participant WH as Kiorex webhook route
 P->>K: GET /providers/:id/slots
 K->>C: GET /marketplace/v1/clinics/:clinicId/slots
 P->>K: POST /bookings (Idempotency-Key)
 K->>C: POST /marketplace/v1/holds (HMAC)
 C-->>K: hold id and expiry
 opt deposit
 K->>PAY: POST /bookings/:id/deposit-checkout
 PAY-->>K: payment captured (verified)
 K->>C: POST /marketplace/v1/bookings/:ref/deposit-paid
 end
 P->>K: POST /bookings/:id/confirm
 K->>C: POST /marketplace/v1/bookings (Idempotency-Key)
 C->>C: appointment SCHEDULED to CONFIRMED (Clinic owns state)
 C-->>WH: outbox APPOINTMENT_CONFIRMED (signed)
 WH->>K: booking.applyEvent: CONFIRMED
 C-->>WH: CHECKED_IN / COMPLETED / NO_SHOW / CANCELLED_*
 Note over K,C: Kiorex outage: Clinic keeps working; outbox retries. Clinic outage: Kiorex answers 503 CLINIC_SYSTEM_BUSY, booking stays HELD or UNCERTAIN and reconciles by GET-by-ref`,
    differences: [
      "As-built matches the intended model: Clinic owns the appointment, Kiorex orchestrates (booking-state.ts: 'Kiorly appointment status is authoritative').",
      "Notification to the patient is sent by the Kiorex messaging hub (mock senders; real providers blocked FD-04), not by a separate Notification engine hop.",
      "WAITLIST_OFFER_CREATED and WAITLIST_OFFER_EXPIRED are acknowledged with no action in Kiorex (route returns IGNORED); WAITLIST_OFFER has no handler under that name (delivery path is the waitlist module).",
      "Appointment event names are generic status words (CHECKED_IN, COMPLETED, NO_SHOW, RESCHEDULED), so a static search for consumers is ambiguous: consumers were verified by hand in webhooks.service.ts BOOKING_EVENTS.",
    ],
    failures: [
      { id: "F2-hold-expiry", title: "hold expiry", test: /hold.*(expir|timeout)|expir.*hold/i, paths: /booking|hold|marketplace|slot/i },
      { id: "F2-slot-race", title: "simultaneous requests for the same slot", test: /race|concurrent|simultaneous|double[- ]book/i, paths: /booking|hold|slot|appointment|schedul/i },
      { id: "F2-idempotent-retry", title: "idempotent retry of hold and confirm", test: /idempot/i, paths: /booking|hold|marketplace/i },
      { id: "F2-reschedule", title: "reschedule keeps one appointment", test: /reschedul/i, paths: /booking|marketplace|appointment/i },
      { id: "F2-cancel-refund", title: "cancellation and deposit refund compensation", test: /cancel.*refund|refund.*cancel|compensat/i, paths: /booking|pay|cancel|07-cancellation/i },
      { id: "F2-no-show", title: "no-show", test: /no[- _]show/i, paths: /booking|appointment|lifecycle/i },
      { id: "F2-waitlist", title: "waitlist offer accept and decline", test: /waitlist/i, paths: /waitlist|booking|12-/i },
      { id: "F2-timezone", title: "timezone handling", test: /timezone|time zone|cairo|dst/i, paths: /slot|schedul|booking|appointment/i },
      { id: "F2-resource-conflict", title: "resource or clinician conflict", test: /resource|clinician.*conflict|overlap/i, paths: /schedul|slot|appointment/i },
      { id: "F2-kiorly-down", title: "Kiorly (Clinic) outage seen from Kiorex", test: /(kiorly|clinic).*(down|outage|busy|unavailable)|circuit/i, paths: /booking|resilien|10-/i },
      { id: "F2-stale-listing", title: "no stale listing or availability after pause", test: /paused|stale|listing.*(hidden|status)/i, paths: /listing|catalog|booking|sync/i },
      { id: "F2-standalone", title: "Clinic works standalone, Kiorex offline", test: /standalone|kiorex.*(off|disabled|disconnected)|FEATURE_DISABLED/i, paths: /connect|flags|marketplace|08-|22-/i },
    ],
    safetyGates: ["Kiorex never confirms independently of Clinic (ADR-005)", "Safety controls are never flags (ADR-025)", "Provider-led bookings never carry the marketplace fee (growth rule)"],
  },
  {
    flowId: "F3-erx",
    name: "eRx: issue, relay, verify, dispense (standalone and marketplace)",
    actors: ["Credentialed doctor", "Clinic", "Kiorex", "Patient", "Pharmacy / pharmacist"],
    modes: ["standalone (print or direct hand-off)", "marketplace (patient picks a pharmacy, Kiorex relays)", "manual lawful process (Pharmacy manual prescription)"],
    engines: ["E01", "E02", "E03", "E06", "E07", "E09", "E10", "E11", "E12", "E15", "E16", "E19", "E20", "E22", "E23", "E24", "E25", "E26", "E28", "E29", "E30", "E31", "E36", "E38", "E44", "E45", "E46", "E47", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Doctor signs and issues (immutable version)", product: "C", engines: ["E16", "E12", "E22"], anchors: [R(CL, "POST", "/encounters/:id/prescription/send"), R(CL, "POST", "/encounters/:id/prescription/handoff"), R(CL, "GET", "/encounters/:id/prescription/state")], events: ["PrescriptionIssued", "PRESCRIPTION_SHARED"] },
      { id: "S2", name: "Cancel or supersede", product: "C", engines: ["E16"], anchors: [R(CL, "POST", "/encounters/:id/prescription/cancel")], events: ["PrescriptionCancelled", "PrescriptionSuperseded"] },
      { id: "S3", name: "Kiorex vault copy and pharmacy choice (explicit, no broadcast)", product: "KX", engines: ["E36", "E19", "E47"], anchors: [R(KX, "GET", "/me/prescriptions"), R(KX, "PUT", "/me/prescriptions/:id/pharmacy")], events: ["PrescriptionPharmacyChosen"] },
      { id: "S4", name: "Relay to the bound pharmacy", product: "KX", engines: ["E46", "E16"], anchors: [R(KX, "POST", "/webhooks/kiorly"), R(KX, "GET", "/admin/rx-relay")], events: [] },
      { id: "S5", name: "Pharmacy receives and verifies", product: "P", engines: ["E16", "E22", "E26"], anchors: [R(PH, "POST", "/webhooks/kiorex"), R(PH, "POST", "/prescriptions/:id/verify"), R(PH, "POST", "/prescriptions/manual")], events: [] },
      { id: "S6", name: "Credentialed pharmacist signs off, single dispense", product: "P", engines: ["E16", "E22", "E26", "E44"], anchors: [R(PH, "POST", "/dispensings"), R(PH, "POST", "/dispensings/:id/signoff"), R(PH, "POST", "/dispensings/:id/complete")], events: ["DispenseCompleted"] },
      { id: "S7", name: "Order status back to Kiorex (pickup or delivery)", product: "P", engines: ["E25", "E28"], anchors: [R(PH, "POST", "/kiorex-orders/:id/ready"), R(PH, "POST", "/kiorex-orders/:id/out-for-delivery"), R(PH, "POST", "/kiorex-orders/:id/reject")], events: ["OrderReady", "OrderOutForDelivery", "OrderRejected"] },
      { id: "S8", name: "Kiorex pharmacy order and cancel", product: "KX", engines: ["E25", "E30"], anchors: [R(KX, "POST", "/pharmacy/orders"), R(KX, "POST", "/pharmacy/orders/:id/cancel")], events: [] },
    ],
    intended: `sequenceDiagram
 participant Dr as Credentialed Doctor
 participant C as Clinic
 participant X as Kiorex
 participant P as Patient
 participant Rx as Pharmacy
 Dr->>C: Finalize encounter and prescription
 C->>C: Prescriber, consent, safety, immutable version
 opt Approved signing infrastructure
 C->>C: Sign digest through KMS adapter
 end
 C-->>X: PrescriptionIssued
 X-->>P: Prescription in authorized record
 P->>X: Select pharmacy
 X-->>Rx: Authorized relay with opaque token
 Rx->>Rx: Verify identity, expiry, trust, interactions, stock
 alt Verification fails or controlled drug
 Rx-->>X: Reject or block
 else Credentialed pharmacist approves
 Rx->>Rx: Idempotent single dispense
 Rx-->>X: DispenseCompleted
 end
 C-->>X: Cancellation or supersession
 X-->>Rx: Propagate latest version`,
    asBuilt: `sequenceDiagram
 participant Dr as Doctor
 participant C as Clinic
 participant X as Kiorex webhook and vault
 participant RL as Kiorex rx-relay
 participant Rx as Pharmacy
 Dr->>C: POST /encounters/:id/prescription/send
 Note over C: erx-core trust policy and validity; signing flag OFF, no key, HMAC attestation only
 C-->>X: PrescriptionIssued (signed webhook)
 X->>X: vault copy under consent (records)
 X->>RL: rxRelay.onClinicEvent
 alt pharmacy bound by explicit patient choice
 RL-->>Rx: POST /webhooks/kiorex (forwarded)
 Rx->>Rx: POST /prescriptions/:id/verify, interaction and stock checks
 Rx->>Rx: POST /dispensings, signoff, complete (single dispense)
 Rx-->>X: DispenseCompleted / OrderReady
 else none bound
 RL->>RL: recorded and parked, never broadcast
 end
 C-->>X: PrescriptionCancelled or Superseded
 X->>RL: forwarded to the bound pharmacy (replayable)
 Note over X,Rx: controlled drugs always blocked`,
    differences: [
      "As-built relay matches the intended model for choice-bound relay and no broadcast (webhooks.service.ts case PrescriptionIssued).",
      "No managed signing in the relay: Kiorex cannot sign (PROVIDER_WIRING: E16 e-signature NOT WIRED by decision); Clinic signing is BUILT with all flags OFF and no key, so trust level remains HMAC attestation only.",
      "Dental is an intended gated issuer; DentalPrescriptionIssued is a dental-local event (not in contracts) and no Kiorex or Pharmacy consumer exists.",
      "PrescriptionSuperseded: producer found only by constant reference (indirect); verify the emission path before relying on it.",
      "Partial fulfilment is modelled in erx-core (PARTIALLY_DISPENSED) and Pharmacy has a 'partial' queue, but the cross-product partial path was not exercised in this audit.",
    ],
    failures: [
      { id: "F3-verify-fail", title: "verification failure rejects the order", test: /verif.*(fail|invalid|reject)|invalid.*(token|prescription)|RX_INVALID/i, paths: /prescription|erx|rx|marketplace|dispens/i },
      { id: "F3-controlled", title: "controlled drug blocked", test: /controlled/i, paths: /erx|rx|prescription|dispens/i },
      { id: "F3-duplicate-dispense", title: "no duplicate dispensing (idempotent single dispense)", test: /(double|duplicate|second|twice).*(dispens)|dispens.*(idempot|once|single)/i, paths: /dispens|prescription|erx/i },
      { id: "F3-expiry", title: "expired prescription refused", test: /expir/i, paths: /erx|prescription|dispens/i },
      { id: "F3-replay", title: "replayed or tampered token refused", test: /replay|tamper|forg/i, paths: /erx|token|rx|webhook/i },
      { id: "F3-cancel-race", title: "cancel or supersede racing a dispense", test: /supersed|cancel.*dispens|dispens.*cancel|revok/i, paths: /erx|prescription|dispens|58-/i },
      { id: "F3-no-broadcast", title: "relay only to the chosen pharmacy", test: /broadcast|bound pharmacy|never.*(other|all) pharmac|park/i, paths: /rx-relay|erx|58-|relay/i },
      { id: "F3-partial", title: "partial fulfilment only when policy permits", test: /partial/i, paths: /prescription|erx|pharmac|dispens/i },
      { id: "F3-stock", title: "stock reservation and refund handling", test: /stock|reserv|refund/i, paths: /dispens|pharmac|inventory/i },
      { id: "F3-privacy", title: "no PHI in the relay or logs", test: /phi|privacy|no .*(name|phone)|opaque/i, paths: /rx|erx|relay|records/i },
      { id: "F3-standalone", title: "standalone local verification without Kiorex", test: /standalone|local verif|manual prescription|print/i, paths: /erx|prescription|rx|manual/i },
    ],
    safetyGates: ["Controlled-drug eRx blocked (erx-core controlledBlockers)", "Managed signing, trust enforcement and legal claims stay OFF without key custody and counsel", "Credentialed pharmacist sign-off before dispense", "No broadcast: delivery only to a patient-chosen pharmacy"],
  },
  {
    flowId: "F4-lab",
    name: "Laboratory: order to release",
    actors: ["Doctor (Clinic)", "Nurse (Clinic edition)", "Kiorex", "Lab reception / technician / signatory", "Patient"],
    modes: ["standalone lab intake", "integrated (Clinic electronic order, Kiorex relay)", "Nurse sample custody", "external order"],
    engines: ["E02", "E03", "E10", "E11", "E13", "E14", "E15", "E17", "E18", "E19", "E20", "E22", "E23", "E24", "E25", "E26", "E27", "E28", "E29", "E38", "E44", "E45", "E46", "E47", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Clinic issues electronic lab order", product: "C", engines: ["E15", "E19"], anchors: [R(CL, "POST", "/clinical/lab-orders")], events: ["LabOrderIssued", "LabOrderCancelled", "LabOrderSuperseded"] },
      { id: "S2", name: "Nurse hands collected sample to a lab", product: "C", engines: ["E28", "E15"], anchors: [], events: ["LabOrderPlaced"] },
      { id: "S3", name: "Kiorex relay to the selected lab", product: "KX", engines: ["E46", "E36"], anchors: [R(KX, "POST", "/webhooks/kiorly"), R(KX, "POST", "/webhooks/lab")], events: [] },
      { id: "S4", name: "Lab intake of electronic order events", product: "L", engines: ["E15", "E45"], anchors: [R(LB, "POST", "/integration/v1/lab-order-events")], events: ["LabOrderCreated"] },
      { id: "S5", name: "Results, QC, validation", product: "L", engines: ["E17", "E22"], anchors: [R(LB, "POST", "/results"), R(LB, "POST", "/results/:id/tech-validate"), R(LB, "POST", "/results/:id/medical-validate"), R(LB, "POST", "/qc/runs")], events: ["LabOrderStatusChanged"] },
      { id: "S6", name: "Critical value escalation and acknowledgement", product: "L", engines: ["E22", "E38"], anchors: [R(LB, "POST", "/critical-alerts/:id/ack"), R(CL, "POST", "/clinical/lab-orders/critical/:id/acknowledge")], events: ["LabCriticalEscalated", "LabCriticalAcknowledged"] },
      { id: "S7", name: "Release with correction / revocation", product: "L", engines: ["E17", "E47"], anchors: [], events: ["LabResultReleased", "LabReportCorrected", "LabReportRevoked", "LabStructuredResultsShared"] },
      { id: "S8", name: "Referring clinic and patient vault", product: "C", engines: ["E12", "E19"], anchors: [R(CL, "GET", "/clinical/lab-orders/patients/:patientId/results")], events: [] },
      { id: "S9", name: "Billing and payment record (separate from release)", product: "L", engines: ["E29", "E31"], anchors: [], events: ["LabInvoiceIssued", "LabPaymentRecorded"] },
    ],
    intended: `flowchart TD
 A[Clinic order or other authorized origin] --> B[Electronic order version]
 B --> C[Kiorex relay to selected lab or standalone intake]
 C --> D[Verify patient, order, consent]
 D --> E[Collection scheduling and sample collection]
 E --> F[Barcode and accession]
 F --> G[Worklist and analyzer gateway]
 G --> H[Result and QC]
 H --> I{Critical value?}
 I -->|Yes| J[Escalation and acknowledgment]
 I -->|No| K[Credentialed validation]
 J --> K
 K --> L[Release report with opaque verification reference]
 L --> M[Authorized referring clinic and patient vault]
 L --> N[Notify patient]
 L --> P[Correction or revocation]`,
    asBuilt: `sequenceDiagram
 participant C as Clinic
 participant KX as Kiorex webhook route
 participant L as Lab API
 participant An as Analyzer (simulated or fixture)
 C->>C: POST /clinical/lab-orders (electronic order version)
 C-->>KX: LabOrderIssued / Cancelled / Superseded (signed)
 KX->>KX: lab.onClinicOrderEvent (kept for the LINKED patient, patient picks lab)
 KX-->>L: POST /integration/v1/lab-order-events
 L->>L: order accessioned, specimens, worklist
 An-->>L: results (simulator or HL7 fixture only)
 L->>L: POST /results, tech-validate, medical-validate (two validations)
 alt critical value
 L-->>KX: LabCriticalEscalated (ids and level, no values)
 KX-->>C: forwardToClinic
 C-->>KX: LabCriticalAcknowledged
 KX-->>L: relayCriticalAck (stops escalation)
 end
 L-->>KX: LabResultReleased, LabStructuredResultsShared (consent + wallet flag)
 KX-->>C: forwardToClinic (doctor sees the result)
 L-->>KX: LabReportRevoked, LabReportCorrected as needed`,
    differences: [
      "LabReportCorrected, LabOrderCreated, LabInvoiceIssued and LabPaymentRecorded are emitted by Lab but have no Kiorex or Clinic handler (acknowledged by the default route; LOCAL_EVENT_TYPES keeps them local).",
      "Analyzer integration is simulator or fixture only; no hardware evidence (handbook 03).",
      "The Clinic lab-results handler switches on LabOrderStatusChanged, LabResultReleased, LabStructuredResultsShared, LabCriticalEscalated and LabReportRevoked; LabReportCorrected is absent from that switch, so a correction does not reach the Clinic through an event.",
      "LabFacilityRecordUpdated is a signed REST call (POST /lab/facility-records), not a registered event.",
    ],
    failures: [
      { id: "F4-identity-custody", title: "identity mismatch and chain of custody", test: /identifier mismatch|identity|custody|accession/i, paths: /lab|specimen|nurse|11-|41-/i },
      { id: "F4-sample-exception", title: "sample exceptions (rejected, hemolysed, insufficient)", test: /reject.*sample|sample.*reject|hemoly|insufficient|recollect/i, paths: /lab|specimen/i },
      { id: "F4-qc-block", title: "QC failure blocks release", test: /qc.*(block|fail)|westgard|levey/i, paths: /lab|qc|analysis/i },
      { id: "F4-critical", title: "critical value escalation with fallback", test: /critical/i, paths: /lab|critical|escalat/i },
      { id: "F4-two-person", title: "two-step validation before release", test: /second[- ]entry|medical[- ]validate|tech[- ]validate|signatory|validation/i, paths: /lab|release|result/i },
      { id: "F4-correction", title: "report correction versioning", test: /correct|amend|supersed/i, paths: /lab|report|release/i },
      { id: "F4-revoke", title: "report revocation withdraws vault copies", test: /revok|entered.in.error/i, paths: /lab|report|wallet|vault|diagnostic/i },
      { id: "F4-consent-vault", title: "structured sharing only under consent", test: /consent|wallet/i, paths: /lab|diagnostic|wallet|vault/i },
      { id: "F4-fhir", title: "read-only FHIR export", test: /fhir/i, paths: /lab|fhir/i },
      { id: "F4-payment-release", title: "payment never releases or blocks clinical release", test: /payment.*(release|clinical)|release.*payment|unpaid/i, paths: /lab|release|billing/i },
      { id: "F4-nurse", title: "nurse sample custody end to end", test: /nurse/i, paths: /11-nurse|nurse|lab/i },
    ],
    safetyGates: ["No automatic release based on payment, AI inference or device data alone", "Results travel to Kiorex only under consent and as ids for critical events", "Clinical AI disabled by default"],
  },
  {
    flowId: "F5-radiology",
    name: "Radiology: referral to released report",
    actors: ["Referring doctor (Clinic)", "Kiorex", "Radiology staff", "Radiologist", "Patient"],
    modes: ["standalone center intake", "integrated department", "Clinic referral via Kiorex relay"],
    engines: ["E02", "E03", "E06", "E07", "E09", "E10", "E11", "E12", "E13", "E15", "E17", "E18", "E19", "E20", "E22", "E23", "E24", "E36", "E37", "E38", "E44", "E45", "E46", "E47", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Clinic issues versioned imaging referral with consent", product: "C", engines: ["E18", "E19"], anchors: [], events: ["RadiologyReferralIssued", "RadiologyReferralCancelled", "RadiologyReferralSuperseded"] },
      { id: "S2", name: "Kiorex keeps referral for the LINKED patient", product: "KX", engines: ["E18", "E36"], anchors: [R(KX, "GET", "/me/imaging/referrals"), R(KX, "POST", "/webhooks/kiorly")], events: [] },
      { id: "S3", name: "Radiology accepts referral, verifies, schedules", product: "R", engines: ["E13", "E18"], anchors: [R(RD, "POST", "/v1/referrals"), R(RD, "POST", "/v1/referrals/claim"), R(RD, "POST", "/v1/referrals/:id/confirm"), R(RD, "POST", "/v1/exams/:id/schedule")], events: [] },
      { id: "S4", name: "Safety screening", product: "R", engines: ["E22"], anchors: [R(RD, "POST", "/v1/exams/:id/screen"), R(RD, "POST", "/v1/exams/:id/identity")], events: [] },
      { id: "S5", name: "Perform, acquire, study to PACS", product: "R", engines: ["E45", "E47"], anchors: [R(RD, "POST", "/v1/exams/:id/start"), R(RD, "POST", "/v1/exams/:id/acquisition"), R(RD, "POST", "/v1/exams/:id/upload"), R(RD, "POST", "/v1/exams/:id/image-access")], events: [] },
      { id: "S6", name: "Radiologist reports, signs, releases", product: "R", engines: ["E17", "E44"], anchors: [R(RD, "PUT", "/v1/reports/:id/draft"), R(RD, "POST", "/v1/reports/:id/sign"), R(RD, "POST", "/v1/reports/:id/release"), R(RD, "POST", "/v1/reports/:id/amend")], events: ["RadiologyReportReleased"] },
      { id: "S7", name: "Critical finding escalation", product: "R", engines: ["E22", "E38"], anchors: [R(RD, "POST", "/v1/reports/:id/critical"), R(RD, "POST", "/v1/critical/:id/acknowledge")], events: ["RadiologyCriticalFindingEscalated"] },
      { id: "S8", name: "Patient read-through report and viewer (nothing stored on Kiorex)", product: "KX", engines: ["E36", "E47"], anchors: [R(KX, "GET", "/me/imaging/reports"), R(KX, "GET", "/me/imaging/reports/:facilityId/:reportId")], events: [] },
    ],
    intended: `flowchart TD
 A[Credentialed doctor issues imaging referral] --> B[Versioned referral and consent]
 B --> C[Selected imaging center or standalone intake]
 C --> D[Verify referral, schedule modality]
 D --> E[Safety screening]
 E --> F{Approved?}
 F -->|No| G[Clinical review or decline]
 F -->|Yes| H[Perform examination]
 H --> I[Modality to tenant PACS and DICOM study]
 I --> J[Radiologist interprets and validates]
 J --> K[Release report]
 K --> L[Authorized referring clinician]
 K --> M[Kiorex read-through patient report and viewer]
 K --> N[Escalate critical finding when applicable]`,
    asBuilt: `sequenceDiagram
 participant C as Clinic
 participant KX as Kiorex
 participant R as Radiology API
 participant PACS as PACS (fixture Orthanc)
 C-->>KX: RadiologyReferralIssued (signed webhook, contracts 1.19.0)
 KX->>KX: imaging.onReferralEvent (kept for LINKED patient)
 R->>R: POST /v1/referrals (claim, confirm), consent and trust checked
 R->>R: POST /v1/exams/:id/screen, schedule, start
 R->>PACS: upload, DICOMweb (FIXTURE_TESTED on local Orthanc only)
 R->>R: report draft, sign, peer review if required, release
 R-->>KX: RadiologyReportReleased (outbox; routed on /webhooks/radiology)
 KX-->>C: not relayed: Clinic receives no RadiologyReportReleased event
 R-->>KX: RadiologyCriticalFindingEscalated
 KX->>KX: read-through viewer, scoped short-lived image access
 Note over R,KX: radiology events are consumed on /webhooks/radiology; per the route comment they are NOT routed on /webhooks/kiorly`,
    differences: [
      "Radiology and Dental are BUILT and pushed but not deployed; no tenant PACS or modality exists; PACS is FIXTURE_TESTED on a local Orthanc, Drive export on a mock.",
      "RadiologyReportReleased and RadiologyCriticalFindingEscalated are deliberately not routed on the Clinic-signed /webhooks/kiorly route (forgery guard) and are handled on the radiology route.",
      "Radiology has 15 domain events in radiology-domain; only 2 are registered in contracts. The other 13 are local and unregistered by design (not emitted to Kiorex).",
      "The referring Clinic gets the released report through patient read-through and the Radiology API, not through a Clinic event handler.",
    ],
    failures: [
      { id: "F5-referral-lifecycle", title: "referral issue, cancel, supersede", test: /referral.*(cancel|supersed|amend)|(cancel|supersed|amend).*referral/i, paths: /radiology|referral|imaging/i },
      { id: "F5-consent-revoked", title: "consent revocation stops access", test: /consent|revok/i, paths: /radiology|referral|imaging/i },
      { id: "F5-capacity", title: "modality capacity and resource scheduling", test: /capacity|modality|equipment|resource|schedul/i, paths: /radiology|schedul|exam/i },
      { id: "F5-screening", title: "safety screening blocks unsafe examination", test: /screen/i, paths: /radiology|screen|exam/i },
      { id: "F5-study-match", title: "study matches the examination", test: /study|accession|mwl|worklist|match/i, paths: /radiology|pacs|dicom|exam/i },
      { id: "F5-report-correction", title: "report amendment and sealed versions", test: /amend|supersed|sealed|version/i, paths: /radiology|report/i },
      { id: "F5-critical", title: "critical finding escalation with fallback", test: /critical/i, paths: /radiology|critical|report/i },
      { id: "F5-viewer-access", title: "scoped short-lived image access", test: /image[- ]access|viewer|short[- ]lived|ttl|token/i, paths: /radiology|pacs|image|viewer|imaging/i },
      { id: "F5-pacs-outage", title: "PACS outage and retry", test: /pacs.*(outage|down|retry|fail)|retry|unavailable/i, paths: /radiology|pacs/i },
      { id: "F5-no-pacs-copy", title: "no PACS data copied to Kiorex", test: /read[- ]through|nothing stored|no copy|not stored/i, paths: /imaging|radiology|kiorex/i },
    ],
    safetyGates: ["PACS (DICOMweb), edge gateway and Drive export stay gated until vendor and hardware proof", "Entire PACS data is never copied to Kiorex", "No release based on payment"],
  },
  {
    flowId: "F6-payment",
    name: "Payment: initiation, verified outcome, ledger, reconciliation",
    actors: ["Customer", "Kiorex or Kiorly product", "Kiorex Pay", "Licensed PSP (mock today)", "Finance reviewer"],
    modes: ["marketplace deposit and orders (Kiorex Pay)", "standalone provider payments (per product)", "mock only: no real PSP is live (FD-04)"],
    engines: ["E02", "E03", "E07", "E24", "E25", "E29", "E30", "E31", "E32", "E33", "E34", "E35", "E38", "E44", "E45", "E46", "E48", "E49", "E50"],
    stages: [
      { id: "S1", name: "Create intent with idempotency key; hosted checkout", product: "KX", engines: ["E30", "E24"], anchors: [R(KX, "POST", "/pay/links/:token/checkout"), R(KX, "POST", "/bookings/:id/deposit-checkout")], events: [] },
      { id: "S2", name: "Verified PSP outcome (signature, amount, currency, replay)", product: "KX", engines: ["E30", "E45"], anchors: [R(KX, "POST", "/pay/webhooks/:psp")], events: [] },
      { id: "S3", name: "Authoritative posting to the pay ledger and notify the product", product: "KX", engines: ["E31", "E46"], anchors: [R(CL, "POST", "/marketplace/v1/deposit-links/:token/paid")], events: [] },
      { id: "S4", name: "Refund and destination choice", product: "KX", engines: ["E30", "E31"], anchors: [R(KX, "POST", "/admin/payments/refund")], events: ["RefundDestinationChosen"] },
      { id: "S5", name: "Held for review (unsafe abort, mismatch) and release or refund", product: "KX", engines: ["E44", "E32"], anchors: [R(KX, "GET", "/admin/payments/held-for-review"), R(KX, "POST", "/admin/payments/:paymentId/review/release"), R(KX, "POST", "/admin/payments/:paymentId/review/refund")], events: [] },
      { id: "S6", name: "Bank / IPN matching with maker-checker", product: "KX", engines: ["E32", "E44"], anchors: [R(KX, "POST", "/admin/payments/matching/ipn"), R(KX, "GET", "/admin/payments/matching/queue"), R(KX, "POST", "/admin/payments/matching/:id/confirm")], events: [] },
      { id: "S7", name: "Provider payouts (bank-only)", product: "KX", engines: ["E32", "E31"], anchors: [R(KX, "POST", "/admin/payouts/run"), R(CL, "POST", "/marketplace/v1/payouts")], events: [] },
      { id: "S8", name: "Commission charges, collection and statements", product: "C", engines: ["E35", "E31"], anchors: [R(CL, "POST", "/marketplace/v1/commission-collections"), R(KX, "GET", "/admin/commissions/reconciliation")], events: ["COMMISSION_CHARGE_CREATED", "COMMISSION_CHARGE_REVERSED", "COMMISSION_CHARGE_STATUS_CHANGED", "CommissionAdjusted"] },
      { id: "S9", name: "Provider credit wallet (closed loop, separate from patient credit)", product: "C", engines: ["E31"], anchors: [], events: ["ProviderCreditGranted", "ProviderCreditConsumed", "ProviderCreditExpired"] },
    ],
    intended: `sequenceDiagram
 participant U as Customer
 participant P as Kiorex or Kiorly product
 participant E as E30 Pay
 participant PSP as Licensed PSP
 participant L as E31 Ledger
 participant R as E32 Reconcile
 U->>P: Confirm payable order
 P->>E: Create intent with idempotency key
 E->>PSP: Initiate supported tender
 PSP-->>E: Signed provider outcome
 E->>E: Verify signature, amount, currency, replay
 E->>L: Record authoritative financial posting
 L-->>P: Payment state and receipt
 PSP-->>R: Settlement or bank evidence
 R->>L: Match, review discrepancies
 R->>R: Approve settlement when lawful`,
    asBuilt: `sequenceDiagram
 participant U as Customer
 participant K as Kiorex API
 participant PAY as Pay service (mock PSP adapters)
 participant LG as Pay ledger
 participant C as Clinic
 participant F as Finance (ops)
 U->>K: POST /bookings/:id/deposit-checkout
 K->>PAY: PaymentIntent CREATED (idempotent)
 PAY-->>K: POST /pay/webhooks/:psp (signed, replay-guarded)
 PAY->>PAY: verify, then CAPTURED or FAILED
 PAY->>LG: ledger entries (patient credit, provider credit, platform revenue kept separate)
 PAY-->>C: outbox kiorly.deposit_paid job (signed REST, not a registered event)
 C->>C: POST /marketplace/v1/bookings/:ref/deposit-paid
 F->>PAY: POST /admin/payments/matching/ipn, queue, confirm (maker-checker)
 F->>PAY: POST /admin/payouts/run (bank-only payouts)
 Note over PAY,C: money events travel as signed REST jobs (kiorly.* outbox job types), so the contract index registers only RefundDestinationChosen and provider-credit events`,
    differences: [
      "Pay is BUILT on mock providers only; no real PSP, no real transfer; counsel gate on funds flow stays (founder direction 26 Nov).",
      "Platform money notifications to Kiorly use outbox job types (kiorly.deposit_paid, kiorly.payout_recorded, kiorly.commission_collection, kiorly.commission_rate, kiorly.reviews_sync, kiorly.record_share_consent, nurse_lab.status_push) that are signed REST commands, not contract events. They are intentionally outside the events index and covered by OpenAPI marketplace routes.",
      "Platform pay.* outbox jobs (pay.order_captured, pay.deposit_captured, pay.refund_requested, pay.refund_settled, pay.review_resolved, pay.corporate_move, pay.refund_credit_expired) are internal jobs.",
      "Lab and Clinic keep their own payment tables; Lab emits LabPaymentRecorded and LabInvoiceIssued with no consumer.",
      "E31 and E32 are Kiorex-platform logic; Pharmacy, Lab, Radiology and Dental have ledger-like code but no reconciliation or settlement engine.",
    ],
    failures: [
      { id: "F6-webhook-retry-dup", title: "webhook retries and duplicate callbacks", test: /duplicate|replay|idempot|retr(y|ies)/i, paths: /pay|webhook|psp/i },
      { id: "F6-out-of-order", title: "out-of-order transitions", test: /out[- ]of[- ]order|late|stale|after refund/i, paths: /pay|booking|webhook/i },
      { id: "F6-amount-currency", title: "currency and amount mismatch", test: /mismatch|currency|amount/i, paths: /pay|psp|webhook/i },
      { id: "F6-signature", title: "bad signature refused", test: /signature|hmac|forg|tamper/i, paths: /pay|psp|webhook/i },
      { id: "F6-refund", title: "refund and partial refund", test: /refund/i, paths: /pay|refund|07-|50-/i },
      { id: "F6-chargeback", title: "chargeback / dispute", test: /chargeback|dispute/i, paths: /pay|commission|psp/i },
      { id: "F6-bank-match", title: "bank matching and exceptions", test: /match|ipn|bank|settlement/i, paths: /pay|reconcil|settlement|57-/i },
      { id: "F6-maker-checker", title: "maker-checker on adjustments", test: /maker|checker|second approver|two[- ]person|four[- ]eyes/i, paths: /pay|reconcil|settlement|plan|commission/i },
      { id: "F6-ledger-invariant", title: "ledger invariants (balanced, immutable)", test: /invariant|balanced|immutable|append[- ]only|double[- ]entry/i, paths: /ledger|pay|credit/i },
      { id: "F6-concurrency", title: "concurrent captures or refunds", test: /concurren|race|parallel|double/i, paths: /pay|ledger|refund|credit/i },
      { id: "F6-mock-never-real", title: "mock success never counted in a real environment", test: /mock.*(real|prod)|mode[- ]guard|real mode|never.*simulat/i, paths: /pay|psp|mode/i },
      { id: "F6-clinical-isolation", title: "payment failure never alters clinical state", test: /(payment|deposit).*(fail|declin).*(appointment|clinical)|clinical.*unaffected|unsafe abort/i, paths: /pay|booking|deposit|13-|07-/i },
    ],
    safetyGates: ["No real transfer without a licensed provider and approved funds flow", "Never mark success on a mock response in a real environment (mode guard)", "Clinical state and payment state are separate machines", "Unset rates and fees produce no invented charge"],
  },
];

/** Separate clinical and financial state machines (each verified against the cited source at the audited commit). */
export const STATE_MODELS = {
  clinical: [
    { id: "booking", title: "Kiorex booking intent (follows the Clinic appointment)", source: { repo: "kiorex-platform", file: "apps/api/src/booking/booking-state.ts" }, mermaid: `stateDiagram-v2
 [*] --> INTENT
 INTENT --> HELD
 INTENT --> EXPIRED
 INTENT --> CANCELLED
 HELD --> PENDING_CLINIC
 HELD --> CONFIRMED
 HELD --> EXPIRED
 HELD --> CANCELLED
 PENDING_CLINIC --> CONFIRMED
 PENDING_CLINIC --> EXPIRED
 PENDING_CLINIC --> CANCELLED
 CONFIRMED --> CHECKED_IN
 CONFIRMED --> COMPLETED
 CONFIRMED --> NO_SHOW
 CONFIRMED --> CANCELLED
 CHECKED_IN --> COMPLETED
 CHECKED_IN --> CONFIRMED : CHECK_IN_REVERTED
 CHECKED_IN --> CANCELLED
 COMPLETED --> [*]
 NO_SHOW --> [*]
 CANCELLED --> [*]
 EXPIRED --> [*]` },
    { id: "rx", title: "Prescription lifecycle (erx-core, one machine for every product)", source: { repo: "kiorex-erx-core", file: "src/lifecycle.ts" }, mermaid: `stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> ISSUED : ISSUE
 DRAFT --> CANCELLED : CANCEL
 ISSUED --> PARTIALLY_DISPENSED : DISPENSE_PARTIAL
 ISSUED --> DISPENSED : DISPENSE_COMPLETE
 ISSUED --> EXPIRED : EXPIRE
 ISSUED --> CANCELLED : CANCEL
 ISSUED --> REVOKED : REVOKE
 ISSUED --> SUPERSEDED : SUPERSEDE
 PARTIALLY_DISPENSED --> PARTIALLY_DISPENSED : DISPENSE_PARTIAL
 PARTIALLY_DISPENSED --> DISPENSED : DISPENSE_COMPLETE
 PARTIALLY_DISPENSED --> EXPIRED : EXPIRE
 PARTIALLY_DISPENSED --> CANCELLED : CANCEL
 PARTIALLY_DISPENSED --> REVOKED : REVOKE
 DISPENSED --> [*]
 EXPIRED --> [*]
 CANCELLED --> [*]
 REVOKED --> [*]
 SUPERSEDED --> [*]` },
    { id: "lab-order", title: "Lab order status (clinical and operational, never driven by payment)", source: { repo: "kiorly-lab", file: "apps/api/prisma/schema.prisma" }, mermaid: `stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> AWAITING_COLLECTION
 AWAITING_COLLECTION --> COLLECTED
 COLLECTED --> IN_LAB
 IN_LAB --> PARTIALLY_RESULTED
 IN_LAB --> AWAITING_VALIDATION
 PARTIALLY_RESULTED --> AWAITING_VALIDATION
 AWAITING_VALIDATION --> VALIDATED
 VALIDATED --> RELEASED
 DRAFT --> CANCELLED
 AWAITING_COLLECTION --> CANCELLED
 RELEASED --> [*]
 CANCELLED --> [*]` },
    { id: "lab-result", title: "Lab result status", source: { repo: "kiorly-lab", file: "apps/api/prisma/schema.prisma" }, mermaid: `stateDiagram-v2
 [*] --> ENTERED
 ENTERED --> TECH_VALIDATED
 TECH_VALIDATED --> MEDICAL_VALIDATED
 MEDICAL_VALIDATED --> RELEASED
 RELEASED --> CORRECTED
 ENTERED --> REJECTED
 ENTERED --> ENTERED_IN_ERROR
 RELEASED --> ENTERED_IN_ERROR
 CORRECTED --> [*]
 REJECTED --> [*]
 ENTERED_IN_ERROR --> [*]` },
    { id: "dispensing", title: "Pharmacy dispensing", source: { repo: "kiorly-pharmacy", file: "apps/api/prisma/schema.prisma" }, mermaid: `stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> VALIDATED
 VALIDATED --> RESERVED
 RESERVED --> SIGNED_OFF
 SIGNED_OFF --> DISPENSED
 DRAFT --> CANCELLED
 VALIDATED --> CANCELLED
 RESERVED --> CANCELLED
 DISPENSED --> [*]
 CANCELLED --> [*]` },
  ],
  financial: [
    { id: "payment-intent", title: "Payment intent and refund (Kiorex Pay)", source: { repo: "kiorex-platform", file: "apps/api/prisma/schema.prisma" }, mermaid: `stateDiagram-v2
 [*] --> CREATED
 CREATED --> CAPTURED : verified PSP outcome
 CREATED --> FAILED
 CAPTURED --> PARTIALLY_REFUNDED
 CAPTURED --> REFUNDED
 PARTIALLY_REFUNDED --> REFUNDED
 FAILED --> [*]
 REFUNDED --> [*]
 state "Refund" as RF {
  [*] --> REQUESTED
  REQUESTED --> SETTLED
  REQUESTED --> FAILED_REFUND
 }` },
  ],
  separation: "Clinical machines never read payment status to change a clinical result. The deposit path reads the appointment status (deposit-settlement.service) to decide settlement; the reverse direction (payment failure changing a clinical state) was not found. Unsafe home-visit abort moves the booking to CANCELLED and the deposit to HOLD_FOR_REVIEW, not to NO_SHOW (booking-state.ts).",
};
