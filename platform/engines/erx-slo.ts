// WP9 / OBS-01 (spec section 46): e-Prescription and Digital Trust metric catalogue and SLO definitions as code. Pure data and checks, no I/O.
// Targets are PROPOSED defaults (UNVERIFIED): they must be validated by performance testing before any alert is wired (spec 46, last paragraph).
import type { Slo } from "./slo.ts";

export type MetricKind = "counter" | "histogram" | "gauge";
export interface ErxMetric {
  /** Stable OpenTelemetry-style name. */
  name: string;
  kind: MetricKind;
  unit: "1" | "ms" | "s";
  /** Spec 46 "Track" item this metric answers. */
  tracks: string;
  description: string;
  /** Low-cardinality labels only; never identifiers of a patient, prescription, clinician or token. */
  labels: readonly string[];
}

const L = ["country", "tenant_tier", "env"] as const; // tenant_tier = size band, not tenant id
const out = ["outcome"] as const;

export const ERX_METRICS: readonly ErxMetric[] = [
  { name: "kiorly.erx.prescription.create", kind: "counter", unit: "1", tracks: "Prescription creation success rate", description: "Create attempts by outcome (ok, rejected, error).", labels: [...L, ...out] },
  { name: "kiorly.erx.prescription.issue", kind: "counter", unit: "1", tracks: "Prescription issuance success rate", description: "Issue attempts by outcome.", labels: [...L, ...out] },
  { name: "kiorly.erx.signing.attempt", kind: "counter", unit: "1", tracks: "Digital signing success rate", description: "Signing attempts by outcome and provider class.", labels: [...L, ...out, "provider", "assurance"] },
  { name: "kiorly.erx.verification.result", kind: "counter", unit: "1", tracks: "Signature verification success rate", description: "Verification results by verdict.", labels: [...L, "verdict", "caller_class"] },
  { name: "kiorly.erx.signing.provider_latency", kind: "histogram", unit: "ms", tracks: "Signing provider latency", description: "Provider round trip for a signing call.", labels: [...L, "provider", ...out] },
  { name: "kiorly.erx.verification.latency", kind: "histogram", unit: "ms", tracks: "Prescription verification latency", description: "Verification request to verdict.", labels: [...L, "caller_class"] },
  { name: "kiorly.erx.pharmacy.acceptance", kind: "counter", unit: "1", tracks: "Pharmacy acceptance rate", description: "Pharmacy accept or reject decisions.", labels: [...L, ...out] },
  { name: "kiorly.erx.dispensing.completion", kind: "counter", unit: "1", tracks: "Dispensing completion rate", description: "Prescriptions reaching a terminal dispensing state.", labels: [...L, ...out] },
  { name: "kiorly.erx.dispensing.partial", kind: "counter", unit: "1", tracks: "Partial dispensing rate", description: "Dispense commits by kind (partial, full).", labels: [...L, "kind"] },
  { name: "kiorly.erx.dispensing.duplicate_attempt", kind: "counter", unit: "1", tracks: "Duplicate dispensing attempts", description: "Reservation or commit refused as a duplicate.", labels: [...L, "stage"] },
  { name: "kiorly.erx.clinical_alert.raised", kind: "counter", unit: "1", tracks: "Clinical alert frequency", description: "Alerts by severity and override result; never by clinician.", labels: [...L, "severity", "override"] },
  { name: "kiorly.erx.certificate.expiry_event", kind: "counter", unit: "1", tracks: "Signing certificate expiration events", description: "Expiring, expired and revoked certificate events.", labels: [...L, "provider", "kind"] },
  { name: "kiorly.erx.webhook.failure", kind: "counter", unit: "1", tracks: "Webhook processing failures", description: "Provider and national callbacks that failed verification or processing.", labels: [...L, "source", "reason"] },
  { name: "kiorly.erx.event.processing_lag", kind: "histogram", unit: "s", tracks: "Event processing lag", description: "Outbox write to consumer ack.", labels: [...L, "consumer"] },
  { name: "kiorly.erx.reconciliation.failure", kind: "counter", unit: "1", tracks: "Reconciliation failures", description: "Reconciliation runs that found unresolved differences.", labels: [...L, "kind"] },
  { name: "kiorly.erx.authorization.failure", kind: "counter", unit: "1", tracks: "Authorization failures", description: "Denied calls by reason class.", labels: [...L, "reason", "caller_class"] },
  { name: "kiorly.erx.policy.block", kind: "counter", unit: "1", tracks: "Regulatory policy blocks", description: "Actions refused by country policy (fail closed included).", labels: [...L, "reason"] },
];

/** Label names that must never appear on a metric (identity, content, secrets, per-person ranking). */
export const FORBIDDEN_LABELS: readonly string[] = ["patient", "patient_id", "patient_ref", "prescription_id", "rx_id", "clinician", "clinician_id", "prescriber", "prescriber_id", "doctor", "token", "qr_token", "drug", "medication", "diagnosis", "national_id", "email", "phone"];

export interface ErxSlo extends Slo { metric: string; /** good = outcome ok, or latency under thresholdMs */ thresholdMs?: number; status: "PROPOSED" }
const d = 30;
export const ERX_SLOS: readonly ErxSlo[] = [
  { name: "erx-prescription-issue-success", metric: "kiorly.erx.prescription.issue", target: 0.995, windowDays: d, status: "PROPOSED" },
  { name: "erx-signing-success", metric: "kiorly.erx.signing.attempt", target: 0.99, windowDays: d, status: "PROPOSED" },
  { name: "erx-signing-provider-latency-p95-under-5s", metric: "kiorly.erx.signing.provider_latency", target: 0.95, thresholdMs: 5000, windowDays: d, status: "PROPOSED" },
  { name: "erx-verification-latency-p95-under-800ms", metric: "kiorly.erx.verification.latency", target: 0.99, thresholdMs: 800, windowDays: d, status: "PROPOSED" },
  { name: "erx-verification-availability", metric: "kiorly.erx.verification.result", target: 0.999, windowDays: d, status: "PROPOSED" },
  { name: "erx-event-lag-under-60s", metric: "kiorly.erx.event.processing_lag", target: 0.99, thresholdMs: 60_000, windowDays: d, status: "PROPOSED" },
];

/** Problems with the catalogue itself; the test requires an empty list. */
export function validateCatalogue(metrics: readonly ErxMetric[] = ERX_METRICS, slos: readonly ErxSlo[] = ERX_SLOS): string[] {
  const p: string[] = [];
  const names = new Set<string>();
  for (const m of metrics) {
    if (!/^kiorly\.erx\.[a-z_]+(\.[a-z_]+)*$/.test(m.name)) p.push(`${m.name}: name must be kiorly.erx.<area>.<what>`);
    if (names.has(m.name)) p.push(`${m.name}: duplicate`);
    names.add(m.name);
    for (const l of m.labels) if (FORBIDDEN_LABELS.includes(l)) p.push(`${m.name}: forbidden label ${l}`);
    if (m.kind === "histogram" && m.unit === "1") p.push(`${m.name}: histogram needs a time unit`);
  }
  const snames = new Set<string>();
  for (const s of slos) {
    if (!names.has(s.metric)) p.push(`${s.name}: unknown metric ${s.metric}`);
    if (snames.has(s.name)) p.push(`${s.name}: duplicate`);
    snames.add(s.name);
    if (!(s.target > 0 && s.target < 1)) p.push(`${s.name}: target must be between 0 and 1 exclusive`);
    if (!(s.windowDays >= 1)) p.push(`${s.name}: window`);
    const m = metrics.find((x) => x.name === s.metric);
    if (m?.kind === "histogram" && !(s.thresholdMs && s.thresholdMs > 0)) p.push(`${s.name}: latency SLO needs thresholdMs`);
    if (m?.kind !== "histogram" && s.thresholdMs) p.push(`${s.name}: thresholdMs only on a histogram`);
  }
  return p;
}
