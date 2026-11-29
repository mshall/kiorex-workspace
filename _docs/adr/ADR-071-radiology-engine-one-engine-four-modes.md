# ADR-071: One Radiology Engine in its own product repo

Status: Proposed (30 Nov 2026).

**Decision.** Radiology is a new product repo `kiorly-radiology` with one engine (KRE) of 18 domain modules (see `engine-modules.ts`; status per module is recorded honestly there). It consumes the 14 shared engines only through versioned ports (`ports.ts`), each mapped to the existing implementation; Insurance has none and stays a defined port. Standalone, integrated-department and Kiorex-connected operation use the same engine, selected by KVF configuration. Own database; talks to Kiorex and Clinic over HMAC REST plus outbox like Lab and Pharmacy.

**Why not inside Clinic.** Clinic is the system of record for clinic appointments (ADR-005) and a standalone imaging centre is a different tenant type with different data (studies, equipment, reports). **Why not a monorepo with Lab.** Separate databases and release cadence are the standing rule.

**Department model.** A department is not a tenant. The host organisation owns the patient registry, billing consolidation and administration; the department adds permissions, resources, services and reporting. Persistence of this hierarchy is R-P0-2.
