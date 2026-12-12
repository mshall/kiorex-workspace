// WP9 / EVT-01: the catalogue document lists every spec 34 event once and states the delivery rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const t = readFileSync(join(import.meta.dirname, "..", "..", "_docs", "erx", "digital-trust", "events", "EVENT_CATALOGUE.md"), "utf8");
const NEW = ["PrescriptionCreated", "PrescriptionUpdated", "PrescriptionClinicalReviewCompleted", "PrescriptionReadyForSignature", "PrescriptionSignatureRequested", "PrescriptionSignatureCompleted", "PrescriptionSignatureFailed", "PrescriptionShared", "PrescriptionVerified", "PrescriptionVerificationFailed", "PrescriptionRevoked", "PrescriptionExpired", "PharmacyPrescriptionAccepted", "PharmacyPrescriptionRejected", "PharmacistClarificationRequested", "MedicationAvailabilityConfirmed", "MedicationReserved", "MedicationReservationExpired", "MedicationSubstitutionApproved", "MedicationDispensingAuthorized", "MedicationPartiallyDispensed", "MedicationFullyDispensed", "MedicationDispensingCorrected", "MedicationPickupCompleted", "MedicationDeliveryCompleted", "MedicationReminderScheduled", "PrescriptionRefillRequested", "PrescriptionRefillAuthorized", "DigitalCertificateExpiring", "DigitalCertificateRevoked", "SigningProviderUnavailable", "NationalPrescriptionSubmissionRequested", "NationalPrescriptionAcknowledged", "NationalPrescriptionRejected"];
test("34 new events, each in exactly one table row", () => {
  assert.equal(NEW.length, 34);
  for (const n of NEW) assert.equal(t.split("\n").filter((l) => l.startsWith(`| ${n} |`)).length, 1, n);
});
test("delivery rules cover outbox, idempotency, DLQ, replay, versioning, correlation", () => {
  for (const k of ["Outbox", "Idempotency", "DLQ", "Replay", "Schema versioning", "Correlation", "Reconciliation"]) assert.ok(t.includes(`| ${k} |`), k);
});
test("no Kiorex naming in new event names", () => assert.ok(!NEW.some((n) => /kiorex/i.test(n))));
