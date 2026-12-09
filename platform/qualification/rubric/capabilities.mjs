// Frozen capability list used by rubric.v1.json. "!" marks a safety-relevant item (rubric: all must reach the level).
// Source: V4.2 scope brief; V4.1 master prompt F1/F2. Changing this file needs a new rubric version.
const common = {
  safetyFinancial: ["!tenant and branch isolation", "!function and object authorisation", "!audit trail integrity", "!exact minor-unit money and idempotent payment records"],
  ux: ["AR and EN with RTL/LTR", "role-based home and navigation", "keyboard and accessibility checks", "empty, error and denied states"],
  integration: ["standalone operation", "connected operation with Kiorex", "events with outbox/inbox dedupe", "shared engine adoption"],
  reliability: ["!no lost or duplicated write under concurrency", "backup and restore drill", "rollback of release", "degraded mode when platform or adapters are down"],
  automation: ["business action list with closed loop", "reminders and follow-ups", "financial intelligence with source drill-down"],
  egypt: ["Arabic name and text search", "Egyptian ID, phone and date handling", "EGP amounts", "data protection constraints (Law 151/2020)"],
};
const vertical = {
  clinic: { domain: ["registration and duplicate handling!", "appointments and walk-in", "encounter and notes!", "orders and prescriptions!", "results and follow-up!", "referrals", "billing and receipts!", "insurance claims and remittance!", "inventory", "reporting"],
            workflow: ["book to follow-up journey", "referral closed loop", "claim to ledger journey", "cancellation and refund"] },
  nurse: { domain: ["credential and eligibility check!", "assignment and routing", "visit check-in", "care documentation and tasks!", "handoff!", "supplies", "incident and safety!", "billing"],
           workflow: ["request to completed home visit", "missed or late visit escalation", "visit package consumption"] },
  pharmacy: { domain: ["anonymous OTC boundary!", "prescription verification!", "dispense integrity!", "batch and expiry!", "stock ledger and count!", "authorised substitution!", "purchasing and supplier", "returns and refunds!", "delivery", "insurance"],
              workflow: ["prescription to pickup", "purchase to shelf", "recall of a batch", "partial dispense and backorder"] },
  lab: { domain: ["order and patient match!", "accession and specimen chain!", "rejection and recollection!", "QC rules!", "reference ranges and units!", "validation and release!", "critical results!", "corrected reports!", "billing and insurance"],
         workflow: ["order to released result", "rejected specimen loop", "critical result acknowledgement"] },
  dental: { domain: ["chart (tooth and surface)!", "treatment plan and estimate", "consent!", "chair scheduling", "procedure record!", "external dental lab work", "billing and instalments!", "recall"],
            workflow: ["exam to plan to paid treatment", "lab work order to fit", "recall to booked visit"] },
  radiology: { domain: ["referral and patient verification!", "safety screening!", "scheduling and worklist", "study association!", "report draft, finalise, amend!", "authorised release!", "critical finding!", "billing and insurance"],
               workflow: ["referral to released report", "wrong-study correction", "modality downtime"] },
  surgical: { domain: ["clinician and facility privilege evidence!", "case state machine!", "immutable consent and evidence versions!", "immutable quotation versions!", "resource reservation!", "payment lifecycle events!", "discharge, aftercare and complication!"],
              workflow: ["inquiry to discharge", "revocation or downgrade mid-case", "quote change and refund"] },
  kiorexPatient: { domain: ["account and dependants!", "discovery and availability", "booking and reschedule", "consented record access!", "results and documents!", "payments and insurance status!"],
                   workflow: ["discover to completed visit", "family delegation with revocation!", "Health ID share (single-use)!"] },
  identity: { domain: ["master identity creation!", "assurance evidence lifecycle!", "provider-scoped mapping!", "patient-mediated linking and revocation!", "duplicate review, merge, unmerge!", "registration policy on all write paths!"],
              workflow: ["register to link", "wrong-link correction!", "consent withdrawal!"] },
  onboarding: { domain: ["self-service organisation and branch setup", "credential evidence routing!", "data import preview and rollback!", "plan and entitlement!", "offboarding and export!"],
                workflow: ["signup to first safe activity", "switch from another system"] },
};
const out = {};
for (const [name, v] of Object.entries(vertical)) {
  const dims = { ...common, ...v };
  out[name] = Object.entries(dims).flatMap(([dimension, items]) => items.map((s, i) => ({
    id: `${name}.${dimension}.${String(i + 1).padStart(2, "0")}`, dimension, safety: s.includes("!"), item: s.replace(/!/g, ""),
  })));
}
console.log(JSON.stringify({ version: "1.0.0", rubric: "1.0.0", verticals: out }, null, 1));
