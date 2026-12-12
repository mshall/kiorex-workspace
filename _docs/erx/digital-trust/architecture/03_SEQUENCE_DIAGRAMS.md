# Sequence diagrams and patient journey

Date 12 Dec 2026. Each diagram says what exists. "PLANNED" steps have no code yet. "mock" means a fixture only. Nothing here implies a real provider, a government system, or legal validity.

## 1. Digital signing sequence (engine and erx-core BUILT, mock provider; Clinic wiring into issue PLANNED)

```mermaid
sequenceDiagram
  autonumber
  actor D as Doctor
  participant C as Clinic API (rx-doctor-signing)
  participant P as Policy engine (decidePolicy)
  participant R as Provider router
  participant V as Trust provider (mock)
  participant X as Verifier lattice
  participant M as erx-core machines
  D->>C: Sign prescription (step-up verified)
  C->>C: Snapshot content, compute documentSha256
  C->>P: Is personal signing required here? (unknown = deny)
  P-->>C: Decision with policy version pinned
  C->>R: Route (eligible, healthy, doctor enrolled with owner-verified certificate)
  alt no enrolled certificate
    R-->>C: ENROLMENT_REQUIRED (prescription stays pending)
  else routed
    C->>M: REQUEST_SIGNATURE (hash, sessionId, nonce)
    M-->>C: SIGNATURE_PENDING
    C->>V: Start signing (idempotency key, tenant scoped)
    V-->>D: Provider approval (doctor's own credential)
    V-->>C: Evidence (signed webhook or poll)
    C->>X: Verify chain, revocation, timestamp, hash, session, nonce
    alt verified and hash and session match
      X-->>C: VERIFIED
      C->>M: SIGN_CONFIRMED
      M-->>C: SIGNED
    else timeout, lost response, mismatch, revoked, expired
      C->>M: SIGN_FAILED or stay pending (UNKNOWN_OUTCOME, reconcile before expiry)
    end
  end
  C->>C: ISSUE (only after SIGNED where policy requires it)
```

Rules shown: only a human doctor who is the visit's prescriber can open a session; a replayed nonce is refused; content changed after authorise fails; the mock can never produce a qualified personal signature.

## 2. Patient journey (current flow BUILT; wallet and eight-verdict page PLANNED)

```mermaid
journey
  title Patient: from visit to medicine
  section Visit
    Doctor prescribes and signs: 5: Doctor
    Patient gets a notice with no clinical content: 4: Patient
  section Choose
    Opens prescription in the Kiorly app or on paper with QR: 4: Patient
    Consents to share with a chosen pharmacy: 4: Patient
  section Fulfil
    Pharmacy verifies and prepares: 3: Pharmacist
    Patient collects, or delivery where policy and drug class allow: 4: Patient
  section After
    Reminders for refills and adherence: 3: Patient
    Revoked or replaced prescription is shown as such: 3: Patient
```

## 3. Pharmacy dispensing sequence (Pharmacy intake and dispensing BUILT; ledger PLANNED, WP5)

```mermaid
sequenceDiagram
  autonumber
  actor Pt as Patient
  actor Ph as Pharmacist
  participant Rel as Platform relay
  participant PA as Pharmacy API
  participant L as Entitlement ledger (PLANNED)
  participant S as Safety engine
  Pt->>Rel: Choose pharmacy and consent
  Rel->>PA: PrescriptionIssued hand-off (consent token hash, signature envelope)
  PA->>PA: Idempotent intake, verify signature against a TRUSTED key set
  Ph->>PA: Open validation queue
  PA->>S: Allergy, interaction, duplicate, recall, class checks (UNKNOWN is never "clear")
  Ph->>PA: Validate or reject (pharmacist verified)
  Ph->>L: Reserve quantity (idempotency key)
  alt another pharmacy already holds it
    L-->>Ph: Refused
  else reserved
    L-->>Ph: Entitlement ref, expiry
    Ph->>PA: Dispense (DB-enforced pharmacist sign-off, FEFO lots)
    Ph->>L: Commit partial or full
    PA->>Rel: DispenseCompleted
  end
  Note over PA,L: Revoke, cancel or expiry blocks new dispensing and never erases history
```

## 4. Payment and fulfilment sequence (marketplace order flow BUILT; Rx entitlement gate PLANNED; Pay provider mock)

```mermaid
sequenceDiagram
  autonumber
  actor Pt as Patient
  participant Pl as Platform pharmacy order
  participant Pay as Kiorly Pay (mock provider)
  participant Ph as Pharmacy
  participant Pol as Policy engine
  participant Dv as Delivery
  Pt->>Pl: Order against a prescription
  Pl->>Pl: Validate prescription (verdict) and pharmacy consent
  Pl->>Pay: Authorise payment (idempotency key)
  Pay-->>Pl: Authorised
  Pl->>Ph: Fulfilment request
  Ph-->>Pl: ACCEPTED, or DECLINED with reason (payment released)
  Ph->>Pol: Is delivery permitted for this drug class and market? (default deny)
  alt controlled or not permitted
    Pol-->>Ph: Pickup only
  else permitted
    Pol-->>Ph: Allowed
    Ph->>Dv: Dispatch (FULFIL_DISPATCH)
    Dv-->>Pl: HANDED_OVER or DELIVERY_FAILED (back to READY)
  end
  Pl->>Pay: Capture only for dispensed quantity (partial fulfilment settles pro rata)
```

Commission and tax handling follow the existing Pay documents and ADR-011 (providers file their own taxes). No pricing is stated here.

## 5. National integration sequence (port and mock BUILT; every operation UNAVAILABLE)

```mermaid
sequenceDiagram
  autonumber
  participant K as Kiorly platform
  participant Pol as Policy engine (operating mode)
  participant G as National gateway port
  participant N as National system (UNVERIFIED that one exists)
  K->>Pol: Mode for this country and organisation
  alt mode is not E, or no recorded agreement with evidence
    Pol-->>K: Do not call
  else mode E enabled by gate evidence
    K->>G: Operation (one of 11), idempotency key
    G->>G: Per-operation agreement check
    alt operation has no agreement
      G-->>K: UNAVAILABLE (nothing is sent)
    else agreement and verified documentation (none exist today)
      G->>N: Request
      N-->>G: Acknowledgement
      G->>G: ackGate: no local state change without a valid acknowledgement
      G-->>K: Result
    end
  end
```

No national endpoint, payload or authentication scheme is described anywhere in Kiorly docs because none has been verified.
