import { readFileSync, writeFileSync } from "node:fs";

const canvas = readFileSync(
  "/Users/shall/.cursor/projects/Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/canvases/founder-approval-engineering-backlog.canvas.tsx",
  "utf8",
);
const sidecar = JSON.parse(
  readFileSync(
    "/Users/shall/.cursor/projects/Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/canvases/founder-approval-engineering-backlog.canvas.data.json",
    "utf8",
  ),
);
const decisions = sidecar["founder-decisions-v1"] ?? {};
const start = canvas.indexOf("const ITEMS: Item[] = [");
const end = canvas.indexOf("const AREAS:");
const body = canvas.slice(start, end);
const re =
  /\{\s*id: "([^"]+)",\s*area: "([^"]+)",\s*title: "([^"]+)",\s*what: "((?:\\.|[^"\\])*)",\s*youDo: "((?:\\.|[^"\\])*)",\s*doneWhen: "((?:\\.|[^"\\])*)",\s*engState: "((?:\\.|[^"\\])*)",\s*\}/g;
const unquote = (s) => JSON.parse(`"${s}"`);
const items = [];
let m;
while ((m = re.exec(body))) {
  items.push({
    id: m[1],
    area: m[2],
    title: m[3],
    what: unquote(m[4]),
    youDo: unquote(m[5]),
    doneWhen: unquote(m[6]),
    engStateAtTriage: unquote(m[7]),
  });
}
if (items.length !== 109) {
  console.error("expected 109 items, parsed", items.length);
  process.exit(1);
}

/** What this session did with an approve. Flags that go live stay off when a named prerequisite is still open. */
const execution = {
  CM01: { state: "already_satisfied", next: "Clinic already pins @kiorex/engines 0.16.0 (vendor tarball), newer than the 0.13.x the 4 Dec review required. No further bump." },
  CM02: { state: "approved_hold", next: "MessagingHub is built; legacy WhatsApp/SMS/email senders stay the live path. Do not switch a family to PRIMARY or delete a legacy sender until a shadow parity report exists. clinic.comms_via_hub stays launch-locked." },
  CM03: { state: "built_flag_off", next: "clinic.branch_hours_v2 is on main, launch-locked OFF. Per-organisation enablement still needs a Kiorex snapshot. Not turned on." },
  CM04: { state: "built_flag_off", next: "clinic.patient_profile_v2 is on main, launch-locked OFF. Not turned on." },
  CM05: { state: "built_flag_off", next: "EncounterNoteSnapshot is on main (no flag; history view stays dark until backfill). Not shown on the live pilot from this approval." },
  CM06: { state: "built_flag_off", next: "clinic.insurance_v2 is on main, launch-locked OFF. Real payers stay manual/mock. Not turned on." },
  CM07: { state: "built_flag_off", next: "clinic.invoice_lifecycle is on main, launch-locked OFF. postRevenue stays the only revenue path. Not turned on." },
  CM08: { state: "built_flag_off", next: "clinic.credential_expiry_v2 is warn-only and launch-locked OFF. Blocking a signature is a separate decision. Not turned on." },
  CM09: { state: "built_flag_off", next: "clinic.data_retention_v2 is on main, launch-locked OFF. Disposal stays disabled. Not turned on." },
  CM10: { state: "built_flag_off", next: "clinic.accountant_export is on main, launch-locked OFF. No filing to any authority. Not turned on." },
  CM11: { state: "in_progress_local", next: "clinic.prearrival_checkin is implemented in the Clinic working tree, launch-locked OFF, not committed. Not turned on." },
  CM12: { state: "in_progress_local", next: "clinic.queue_display_v2 lanes (tickets, clinician, room, estimated wait; no patient names) added in the Clinic working tree, launch-locked OFF. Spoken call only when the flag is ON. Not turned on." },
  CM13: { state: "not_started", next: "Next Clinic build after CM11/CM12 land: room and equipment registry behind clinic.room_resources OFF." },
  CM14: { state: "not_started", next: "Reminder plans per appointment type behind clinic.reminder_plans OFF. Default remains 24h/2h." },
  CM15: { state: "not_started", next: "Timestamped vitals behind clinic.vitals_v2 OFF." },
  CM16: { state: "not_started", next: "Price-list link and branch overrides behind the flag in clinic-modifications.json. Parity test required before any ON." },
  CM17: { state: "not_started", next: "Packages / session bundles. Build behind an OFF flag." },
  CM18: { state: "not_started", next: "Instalment schedules with no auto-charge. Fail closed on card capture." },
  CM19: { state: "not_started", next: "Discount approval threshold. Build behind an OFF flag." },
  CM20: { state: "not_started", next: "Explicit doctor commission rules. Build behind an OFF flag." },
  CM21: { state: "not_started", next: "Patient feedback via the shared engine. Do not add a second feedback store." },
  CM22: { state: "not_started", next: "Incident register for general clinics." },
  CM23: { state: "not_started", next: "Recall / follow-up campaigns behind an OFF flag. No live sends." },
  CM24: { state: "not_started", next: "Waitlist offer accept path." },
  CM25: { state: "not_started", next: "Named permission capabilities." },
  CM26: { state: "not_started", next: "Approved leave blocks slots." },
  CM27: { state: "not_started", next: "Calendar drag/resize." },
  CM28: { state: "not_started", next: "Clinical letters / certificates PDF." },
  CM29: { state: "not_started", next: "Order sets and in-house tests." },
  CM30: { state: "not_started", next: "Clinician task inbox." },
  CM31: { state: "not_started", next: "Patient medication list and reconcile." },
  CM32: { state: "not_started", next: "Patient app touchpoints, each behind its own flag and consent." },
  CM33: { state: "not_started", next: "Consumables / product inventory." },
  CM34: { state: "not_started", next: "Specialty clinical templates." },
  CM35: { state: "not_started", next: "Accessibility and theme parity." },
  CM36: { state: "not_started", next: "Staff-app front-desk mode." },
  CM37: { state: "not_started", next: "Recurring appointment series." },
  CM38: { state: "not_started", next: "Group sessions seat model." },
  CM39: { state: "not_started", next: "Visit-plan pause/resume/extend for general clinics under the existing flags. GKN1 stays the nurse gate." },
  CM40: { state: "built_flag_off", next: "clinic.onboarding_provider_policy (OB-22) is built and launch-locked OFF. Not turned on." },
  CM41: { state: "built_flag_off", next: "clinic.onboarding_engine, clinic.credential_events and clinic.org_import_receiver are built and launch-locked OFF. Not turned on." },
  "Clinic-credit-deploy": { state: "code_on_main", next: "SELECT … FOR UPDATE daily repair is in credit-wallet.service.ts on main. Deploy to AWS run 47675487683 succeeded for main b0ba877c. A live credits:drift check around the next daily repair is still UNVERIFIED. No new deploy from this session." },
  "OB-14": { state: "approved_hold", next: "Applicant portal is BUILT and OFF. Arabic/a11y and malware-path review are still open, so kiorex.provider_applicant_portal stays OFF." },
  "OB-15": { state: "approved_hold", next: "Ops center is BUILT and OFF. Ops training and the agent roster are still open, so kiorex.provider_ops_center stays OFF." },
  "OB-19": { state: "approved_hold", next: "Funnel KPIs are BUILT and OFF. Who may see aggregates is not named, so the flag stays OFF." },
  "OB-21": { state: "approved_hold", next: "Provisioning is still mock and Mode D reuse policy is unsigned (mode-d-reuse is undecided). Flags stay OFF." },
  "OB-35": { state: "approved_hold", next: "Checklist works with the flag OFF. Model, PHI guard and budget are not set, so the AI consultant flag stays OFF." },
  "OB-36": { state: "approved_hold", next: "Nudges stay locked until hub templates, consent and caps exist and the hub is live. Flag stays OFF. No messages sent." },
  "OB-12": { state: "blocked_human", next: "Meta template approval, opt-in wording and secrets are still required. Channel not enabled. No WhatsApp sends." },
  "OB-17": { state: "recorded", next: "Founder approved productising Passport staff onboarding. Cross-org share stays blocked while passport-share is undecided. No build that shares credentials across organisations." },
  "OB-33/34": { state: "recorded", next: "Joint Playwright Modes A–D and load are prioritised before any onboarding flag ON. Suite not run this session. Flags stay OFF." },
  "OB-37": { state: "recorded", next: "Founder owns the maturity/cost report as of 7 Dec 2026. PARTIAL drafts in _docs/onboarding/COST_MODEL.md and FINAL_REPORT.md stand. No new owner was named." },
  "OB-18": { state: "approved_hold", next: "Credential-event flags stay OFF until the joint consume proof is green." },
  "OB-38/39": { state: "blocked_human", next: "Live KYC, registry and OCR need vendor contracts and secrets. Mocks stay the only mode." },
  "credential-events-org": { state: "recorded", next: "Per-org credential sync is approved in principle. No organisation was named, so no org flag was turned on." },
  "ADR-110-enable": { state: "approved_hold", next: "Founder/pilot approval is recorded. The item still requires counsel before any flag ON or live invite. patients.marketplace_acquisition and kiorex.patient_acquisition_activation stay OFF. No invite SMS or WhatsApp." },
  "ADR-110-pipeline": { state: "not_started", next: "Build durable invite, single-use token, MessagingHub templates and Clinic mint UI behind OFF flags. Cannot go live without ADR-110-enable plus counsel." },
  S16: { state: "approved_hold", next: "dental.patient_app stays OFF until counsel sign-off is filed. The app keeps showing not available." },
  S20: { state: "blocked_human", next: "A person must run the Arabic screen-reader pass. Automated axe is not a substitute." },
  R08: { state: "needs_choice", next: "Approve did not say allowlist or disallow for CSP framing. No CSP change." },
  R09: { state: "needs_choice", next: "FD-R07 scope (in/out, who reports, liability) was not written in the note. No teleradiology build." },
  "malware-scanner": { state: "blocked_human", next: "Adapter exists. A real scanner host is not provisioned. Uploads stay on the current fail-closed fixture." },
  "clinical-content": { state: "blocked_human", next: "Clinical owners and pack contents were not supplied. Scaffolds stay empty. No invented protocols or dose limits." },
  "pdf-font": { state: "blocked_human", next: "No licensed or OFL font path was supplied for the hosts. PDF_FONT_PATH was not set." },
  "G-XP-01": { state: "needs_choice", next: "The three decisions (Radiology listing/booking API, Passport service identity, facility-to-partner map) were not written in the note. Kiorex imaging stays on the mock port." },
  "vertical-events": { state: "approved_hold", next: "wc-e2e proof is not recorded as green. *.vertical_events flags stay OFF." },
  "field-offline": { state: "needs_choice", next: "The clinical allow-list of offline writes was not written in the note. No new offline clinical writes were enabled." },
  "FD-R05": { state: "needs_choice", next: "Who the merchant is, and when imaging is charged, was not written in the note. No payment path was added." },
  "kiorly-finance": { state: "not_started", next: "Role is approved. Who holds it was not named. Role not added to the control plane in this session." },
  "ADR-sign": { state: "recorded", next: "ADR-041 through ADR-057 are Accepted by the founder on 7 Dec 2026 (canvas ADR-sign). Numbering scheme A stands. ADR-058 stays unused." },
  "money-attribution": { state: "recorded", next: "Ratified: PROVIDER_FIRST; windows 30, 30 and 7 days; no charge for provider-led-then-marketplace; 7-day notice for money-policy changes. Two-admin ACTIVE policy in the console is still an ops step. lt binding versus the 72-hour window, and 410 versus 301 for delisted profiles, were not chosen." },
  "growth-budget": { state: "recorded", next: "EGP 150,000 per month is the planning ceiling. The split is the literal budget reading B in KX-29 section 09 (50/25/15/10). Staging still applies: full amount only after the liquidity gate." },
  "review-markup": { state: "needs_choice", next: "The note did not choose true or false. Code default is unchanged." },
  "districts-NH040": { state: "blocked_human", next: "No Egypt district dataset was attached. The market pack was not edited." },
  "search-console": { state: "blocked_human", next: "Search Console, Bing and Google Business Profile ownership is a human claim. No tokens were added." },
  "hosts-ssr": { state: "recorded", next: "Founder approved the launch-guide 11.7 shape: patient host kiorex.com and SSR as its own App Runner service. No DNS or certificate change was made (dns-acm is still undecided)." },
  "growth-providers": { state: "blocked_human", next: "Real WhatsApp marketing, email and analytics vendors are not named and counsel pack is open. Flags stay mock/gated. No live sends." },
  "super-admin-procs": { state: "not_started", next: "Procedures are approved to be written from the existing proposed thresholds. Runbook not written this session." },
  "commission-link": { state: "needs_choice", next: "When Pharmacy/Lab/Nurse commission becomes active was not stated. The link stays inert." },
  "launch-gates-6.1": { state: "recorded", next: "Founder approved recording real gates. No flag was turned ON. DEV-ONLY gates stay out of production." },
  "growth-numbers-gated": { state: "recorded", next: "PROPOSED_DEFAULT numbers for fraud, experiments, LTV, sponsored promotions and automation are ratified. Fraud stays in shadow. No enforce flip." },
  "new-market": { state: "needs_choice", next: "No country code, currency, quiet hours or cost cap was given. market.<cc>.live was not recorded." },
  "whatsapp-accept": { state: "recorded", next: "Clinic acceptance of KIOREX_WHATSAPP is approved. Live sends stay off until the hub channel, templates and consent are live (OB-12 and growth-providers). Config constant was not flipped in this session." },
  "enterprise-leads": { state: "needs_choice", next: "No owner was named. No fee share, reward or credit was added." },
  "fees-wording": { state: "recorded", next: "The EGP 40 new-patient fee example in KX-29 stands as the approved illustration. VAT wording was not rewritten." },
  "delegated-defaults": { state: "recorded", next: "The existing PROPOSED_DEFAULT set (partial refunds, 10% deposit capped at 200 EGP, quotas, retention, keepOriginalUploads, doctor-absent telehealth) is confirmed. Code defaults were already those values." },
  "card-tokenisation": { state: "approved_hold", next: "Founder wants saved-card auto-renew. Counsel is still required (NH-PSP-01). Stays fail-closed. No auto-charge was built." },
  "enrolment-wording": { state: "blocked_human", next: "EN/AR OTP and enrolment page wording was not supplied in the note. TODO_NEEDS_HUMAN markers stay. No template was sent to Meta." },
};

const out = {
  schemaVersion: 1,
  updatedAt: "2026-12-07T00:11:06.475Z",
  source: "canvas:founder-approval-engineering-backlog",
  sidecarKey: "founder-decisions-v1",
  note: "Synced from the canvas sidecar on 7 Dec 2026. approve means proceed on the recommended path, including the safety steps that path names. Flags, live Pay, live messaging and acquisition invites were not turned on where a prerequisite in youDo is still open. postpone, reject, need_info and undecided were not implemented.",
  counts: { total: items.length, approve: 0, approve_build_only: 0, postpone: 0, reject: 0, need_info: 0, undecided: 0 },
  decisions: {},
};
for (const item of items) {
  const d = decisions[item.id];
  const status = d?.status && d.status !== "undecided" ? d.status : "undecided";
  out.counts[status] += 1;
  out.decisions[item.id] = {
    status,
    note: d?.note ?? "",
    updatedAt: d?.updatedAt ?? null,
    area: item.area,
    title: item.title,
    what: item.what,
    youDo: item.youDo,
    doneWhen: item.doneWhen,
    engStateAtTriage: item.engStateAtTriage,
    execution: status === "undecided"
      ? { state: "left_alone", next: "Undecided. Not implemented." }
      : execution[item.id] ?? { state: "not_started", next: "Approved. No execution note was mapped." },
  };
}
const missing = Object.keys(execution).filter((id) => !out.decisions[id]);
if (missing.length) {
  console.error("execution ids missing from canvas", missing);
  process.exit(1);
}
const approvedMissing = items.filter((i) => out.decisions[i.id].status === "approve" && !execution[i.id]).map((i) => i.id);
if (approvedMissing.length) {
  console.error("approved without execution", approvedMissing);
  process.exit(1);
}
writeFileSync(new URL("./DECISIONS.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.counts));
