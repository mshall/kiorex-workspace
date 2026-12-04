// Classification of every engine x product cell that stays "missing" after the detector fix (4 Dec 2026, remote tips of that day).
// NOT_REQUIRED removes the product from the engine's required list (reason recorded); REAL_GAP keeps the cell missing and names the
// local code, the shared package to adopt, the size and the owning session. check.mjs R12 fails when a missing cell is not classified.
// Sizes: S <= 2 days, M 3-8 days, L 2-4 weeks. Owners: close-clinic (Clinic, Nurse), close-pharmacy, close-lab, close-rad-dental
// (wc-radiology), dental-prod (wc-dental), close-platform (Kiorex, patient app, Passport).
const NR = (reason) => ({ class: "NOT_REQUIRED", reason });
const GAP = (o) => ({ class: "REAL_GAP", ...o });
export const CLASSIFICATION = {
  // ---- REAL_GAP: the product needs the engine and carries a local copy or nothing
  "E10:D": GAP({ localCode: "kiorly-dental apps/dental-api/src/patients.ts (own registry, no matching or blind-index tokens)", adopt: "@kiorex/patient-identity (0.1.x: matchRecords, blind-index tokens, import planner)", size: "M", owner: "dental-prod", note: "Radiology, Lab, Pharmacy and Clinic already import it" }),
  "E20:R": GAP({ localCode: "kiorly-radiology packages/radiology-domain/src/modalities.ts and priors.ts (local modality and procedure codes)", adopt: "@kiorex/engines terminology (code lookup) fed by the Kiorex reference catalogue, as Pharmacy and Lab do through catalogue/reference/reference-sync.ts", size: "M", owner: "close-rad-dental" }),
  "E20:D": GAP({ localCode: "kiorly-dental packages/dental-domain/src/procedures.ts, treatment-plan.ts (local procedure codes)", adopt: "@kiorex/engines terminology fed by the Kiorex reference catalogue", size: "M", owner: "dental-prod" }),
  "E22:D": GAP({ localCode: "kiorly-dental packages/dental-domain/src/patient-profile.ts (allergies, conditions, medications, anticoagulant: stored, no rule evaluation), apps/dental-api/src/wc-clinical.ts", adopt: "@kiorex/engines safetyRules (versioned rule sets with approval) for allergy and anticoagulant alerts before procedures and prescriptions", size: "M", owner: "dental-prod" }),
  "E27:D": GAP({ localCode: "kiorly-dental apps/dental-api/src/wc-practice.ts (inventory-core reorder list, no purchase order)", adopt: "@kiorex/engines procurement (+ makerChecker) for consumable purchase orders from the reorder list", size: "S", owner: "dental-prod" }),
  "E31:L": GAP({ localCode: "kiorly-lab apps/api/src/modules/business/billing.service.ts and providers/kiorly-pay-events.service.ts (invoices and payments, no balanced posting)", adopt: "a balanced E31 ledger (the KVF `ledger` pattern or the platform pay-ledger port) written in the same transaction as each payment, refund and invoice (Gate D)", size: "M", owner: "close-lab" }),
  "E32:P": GAP({ localCode: "kiorly-pharmacy shift cash-up only (kernel-adapter/local/local-kernel.ts); no bank statement matching", adopt: "@kiorex/engines reconcile (bank statement matching with maker-checker close), as Lab adopted in modules/business", size: "M", owner: "close-pharmacy" }),
  "E32:R": GAP({ localCode: "kiorly-radiology apps/api/src/online-payments.ts (Kiorly Pay intents and receipts; payouts never matched to invoices)", adopt: "@kiorex/engines reconcile over Kiorly Pay payout and bank lines", size: "M", owner: "close-rad-dental" }),
  "E32:D": GAP({ localCode: "kiorly-dental apps/dental-api/src/online-payments.ts (same as Radiology)", adopt: "@kiorex/engines reconcile over Kiorly Pay payout and bank lines", size: "M", owner: "dental-prod" }),
  "E33:R": GAP({ localCode: "none: Radiology declares the subscription capability in its manifest (radiology-domain/src/manifest.ts) but has no plan activation, renewal or Lite downgrade", adopt: "the Kiorly subscription kernel used by Lab and Pharmacy (@kiorly/commerce-kernel adapters, billing port) or the Clinic billing-platform API", size: "M", owner: "close-rad-dental" }),
  "E34:L": GAP({ localCode: "none: Lab invoices carry no payer, eligibility or claim (modules/business/billing.service.ts)", adopt: "@kiorex/engines insuranceCore (payer registry, contracted prices, eligibility, claims), as Pharmacy, Radiology and Dental import it", size: "M", owner: "close-lab" }),
  "E48:PP": GAP({ localCode: "kiorex-account apps/dev-idp/src/audit.ts (own hash-chained audit_events table)", adopt: "@kiorex/engines auditChain (verify-then-seal) with a Postgres AuditStore", size: "S", owner: "close-platform" }),
  "E50:PP": GAP({ localCode: "kiorex-account apps/dev-idp/src/app.ts (/healthz only)", adopt: "@kiorex/engines requestStats and slo (per-route latency and error budget), as Lab, Pharmacy and Clinic do", size: "S", owner: "close-platform" }),
  // ---- NOT_REQUIRED: requiredProducts corrected
  "E06:PP": NR("Passport exposes no Kiorex feature-flagged capability; its policy switches (MFA policy, public mode, promotion mode) are configuration (E07), and products evaluate the flag catalogue"),
  "E12:L": NR("Lab keeps no encounter or chart: its clinical output is the result report, owned by E17 Diagnostic Results"),
  "E19:PP": NR("data-sharing consent is owned by each product and the Kiorex vault; Passport's consent is OIDC protocol consent (first-party auto-grant, interactions.ts) and terms acceptance is audited"),
  "E23:PP": NR("Passport sells and lists nothing"),
  "E25:R": NR("Radiology sells scheduled examinations: booking (E13, KVF scheduling) plus invoice (E29); there is no goods order or quote"),
  "E25:D": NR("Dental sells scheduled procedures and treatment plans: booking (E13) plus invoice and instalments (E29); there is no goods order"),
  "E27:C": NR("a general clinic keeps no stock or supplier purchasing (engine intended 'as needed'); nurse supplies are recorded as expenses"),
  "E35:R": NR("deferred: marketplace payments (model B) are refused until founder decision FD-R05 (listing, price display, commission), so no commission is charged (online-payments.ts)"),
  "E35:D": NR("deferred: marketplace payments (model B) are refused until founder decision FD-R05, as in Radiology (online-payments.ts)"),
  "E42:P": NR("deferred: AI orchestration is launch-gated and clinical AI is OFF by default; Pharmacy has no approved AI feature (re-add when an AI flag is approved)"),
  "E42:R": NR("deferred: S22 dictation is launch-locked OFF (contracts 1.56.0) and clinical AI is OFF by default"),
  "E42:D": NR("deferred: S22 dictation and dental.ai are launch-locked OFF; clinical AI is OFF by default"),
  "E43:KX": NR("no RAG engine exists (reference primitive only) and no product feature needs one; founder decision pending on whether RAG is in launch scope"),
  "E43:C": NR("as E43:KX"), "E43:L": NR("as E43:KX"), "E43:P": NR("as E43:KX"), "E43:R": NR("as E43:KX"), "E43:D": NR("as E43:KX"),
  "E44:PP": NR("Passport has no domain workflow beyond protocol and account states; maker-checker approvals live in the products and the Kiorex ops console"),
  "E47:PP": NR("Passport stores no documents or media"),
  "E49:PP": NR("Passport has no business reporting; sign-in metrics belong to observability (E50)"),
};
