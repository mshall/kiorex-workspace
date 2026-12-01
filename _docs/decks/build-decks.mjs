// Builds four .pptx decks into ./out from the handbook. Usage: cd _docs/decks && npm install && node build-decks.mjs
import fs from 'node:fs';
import path from 'node:path';
import { P, F, here, mermaidBlock, renderDiagrams, newDeck, cover, slide, pic, bullets, stat, pill, chartOpts } from './lib.mjs';

const D = await renderDiagrams({
  productmap: mermaidBlock('01_Overview_and_Product_Map.md', 'PASS["Kiorex Passport'),
  layers: mermaidBlock('02_Architecture_and_Diagrams.md', 'subgraph L3'),
  er: mermaidBlock('02_Architecture_and_Diagrams.md', 'erDiagram'),
  erxstate: mermaidBlock('02_Architecture_and_Diagrams.md', 'Issued --> PharmacyChosen'),
  system: mermaidBlock('02_Architecture_and_Diagrams.md', 'PA["Kiorex patient app'),
  erxseq: mermaidBlock('02_Architecture_and_Diagrams.md', 'sign off visit'),
  labstate: mermaidBlock('03_Engines_and_Verticals.md', 'Ordered --> Collected'),
  radlane: mermaidBlock('03_Engines_and_Verticals.md', 'subgraph Doctor'),
  deploy: mermaidBlock('04_Environments_and_Deployment.md', 'subgraph DNS'),
  provider: mermaidBlock('06_Provider_Configs_and_Integrations.md', 'Mock --> Proposed'),
  golive: mermaidBlock('09_Launch_Preparation_and_Founder_Actions.md', 'subgraph Prepare'),
  closes: mermaidBlock('09_Launch_Preparation_and_Founder_Actions.md', 'subgraph F["Founder"]'),
  gantt: mermaidBlock('10_Phase0_Readiness_and_Verdict.md', 'gantt'),
  gateg: mermaidBlock('05_Security_Compliance_and_Regulatory.md', 'Tech --> G'),
});
const out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });
const done = [];
const save = async (d, name) => {
  const f = path.join(out, name); await d.writeFile({ fileName: f }); done.push(f);
  if (process.env.KX_QA) { // QA: one single-slide .pptx per slide (Quick Look renders slide 1 only): qlmanage -t -s 1000 -o dir file
    const all = [...d._slides]; fs.mkdirSync(process.env.KX_QA, { recursive: true });
    for (let i = 1; i < all.length; i++) { d._slides = [all[i], ...all.filter((_, j) => j !== i)]; await d.writeFile({ fileName: path.join(process.env.KX_QA, name.replace('.pptx', '') + '-s' + String(i + 1).padStart(2, '0') + '.pptx') }); }
    d._slides = all;
  }
};
const hdr = (cells) => cells.map((t) => ({ text: t, options: { bold: true, color: P.white, fill: { color: P.indigo }, fontFace: F.body, fontSize: 12 } }));
const row = (cells, fills) => cells.map((t, i) => ({ text: t, options: { fontFace: F.body, fontSize: 11, color: P.ink, fill: { color: i % 2 ? 'FFFFFF' : P.ground }, ...(fills && fills[i] ? fills[i] : {}) } }));

// ---------- 1. Executive overview ----------
{
  const d = newDeck('Kiorex and Kiorly: executive overview');
  cover(d, 'Executive overview', 'One healthcare ecosystem for Egypt: patients on Kiorex, providers on Kiorly.', 'Status as of 1 December 2026 · built from the handbook');
  let s = slide(d, 'What it is', 'Overview');
  bullets(s, ['Kiorex: marketplace, Pay (orchestration only, no funds held), Passport sign-in, record vault', 'Kiorly: Clinic and Nurse, Pharmacy, Lab, Radiology, Dental and one staff app', 'Each Kiorly product works alone with its own database and connects only through versioned contracts', 'Providers default to mock until real vendors are approved'], 0.5, 1.2, 4.2, 3.6);
  pic(s, D.productmap, 4.9, 1.1, 4.7, 3.9);
  s = slide(d, 'Where things stand', 'Status');
  stat(s, d, 0.5, 1.2, 2.1, '1', 'live Clinic (AWS) for one real pilot organisation');
  stat(s, d, 2.8, 1.2, 2.1, '4', 'products on kx-test: platform, Passport, Pharmacy, Lab', P.ocean);
  stat(s, d, 5.1, 1.2, 2.1, '0', 'live PSP, WhatsApp, PACS or analyzer vendors used', P.coral);
  stat(s, d, 7.4, 1.2, 2.1, 'NO-GO', 'Phase 0 verdict for an unconditional baseline', P.red);
  bullets(s, ['Radiology, Dental, eRx signing and the identity engine are built but not deployed; all flags OFF', 'eRx is never described as integrated with a national system or legally valid', 'Huawei Cloud Egypt (production decision) is not provisioned'], 0.5, 2.8, 9, 2.2);
  s = slide(d, 'Engines at a glance', 'Engines');
  s.addTable([hdr(['Engine', 'Status', 'Needs before real use']),
    row(['Laboratory', 'BUILT · analyzers SIMULATED', 'Real analyzers, LOINC licence, regulator review']),
    row(['Radiology', 'BUILT · PACS FIXTURE_TESTED', 'Vendor PACS, modality, Google OAuth client']),
    row(['Dental', 'BUILT · BETA · flags OFF', 'Clinical review before enabling']),
    row(['eRx', 'BUILT · flags OFF · no key', 'KMS key, counsel on legal meaning']),
    row(['Patient identity', 'BUILT · merged · not deployed', 'PDPL counsel, OCR hosting']),
    row(['Pay', 'BUILT on mock providers', 'Licensed PSP agreements, counsel'])], { x: 0.5, y: 1.2, w: 9, colW: [1.8, 3.0, 4.2], rowH: 0.5, border: { type: 'solid', color: 'DDE0EE', pt: 0.5 } });
  s = slide(d, 'Programme timeline', 'Roadmap');
  pic(s, D.gantt, 0.5, 1.1, 9, 3.9);
  s = slide(d, 'Cost to run (estimates, USD per month)', 'Operations');
  s.addChart(d.charts.BAR, [{ name: 'USD per month', labels: ['kx-test (AWS)', 'kx-pilot (AWS)', 'kx-pro AWS fallback'], values: [45, 95, 320] }], { x: 0.5, y: 1.1, w: 5.4, h: 3.9, barDir: 'col', showValue: true, dataLabelPosition: 'outEnd', showTitle: true, title: 'Estimated monthly cost', titleFontFace: F.body, titleFontSize: 14, titleColor: P.ink, ...chartOpts() });
  bullets(s, ['kx-test about 45: one t4g.medium host plus CDN, storage and secrets', 'kx-pilot about 95', 'kx-pro on Huawei Egypt is not priced', 'List prices, not quotes: verify in Billing after one month'], 6.2, 1.3, 3.4, 3.4, 13);
  s = slide(d, 'Phase 0 verdict', 'Readiness');
  s.addText([{ text: 'NO-GO ', options: { bold: true, color: P.red } }, { text: 'for an unconditional baseline: gates F (operational) and G (regulatory) are not passed.', options: { color: P.ink } }], { x: 0.5, y: 1.15, w: 9, h: 0.8, fontFace: F.body, fontSize: 18, isTextBox: true, margin: 0, valign: 'top' });
  s.addText([{ text: 'CONDITIONAL GO ', options: { bold: true, color: P.green } }, { text: 'only for continuing the existing Egypt pilot as it stands, with restricted features kept off.', options: { color: P.ink } }], { x: 0.5, y: 2.0, w: 9, h: 0.8, fontFace: F.body, fontSize: 18, isTextBox: true, margin: 0, valign: 'top' });
  bullets(s, ['21 of 50 engines TESTED locally; mean maturity score about 69.9; none marked complete', 'Restricted features off: controlled-drug eRx, commissions and payouts, clinical AI, real PSPs'], 0.5, 3.0, 9, 1.8);
  s = slide(d, 'What only the founder, counsel and vendors can close', 'Next steps');
  pic(s, D.closes, 0.5, 1.1, 9, 3.9);
  const e = d.addSlide(); e.background = { color: P.deep };
  e.addText('Read the handbook for detail', { x: 0.6, y: 1.9, w: 8.5, h: 0.9, fontFace: F.head, fontSize: 34, bold: true, color: P.white, isTextBox: true, margin: 0 });
  e.addText('Twelve numbered documents with diagrams, five PDFs and a map of every document: _docs/README.md in the kiorex-workspace repository.', { x: 0.6, y: 3.0, w: 8, h: 1.0, fontFace: F.body, fontSize: 16, color: 'CFD3E6', isTextBox: true, margin: 0, valign: 'top' });
  await save(d, 'Kiorex_Kiorly_Deck_1_Executive_Overview.pptx');
}

// ---------- 2. Architecture and engines ----------
{
  const d = newDeck('Kiorex and Kiorly: architecture and engines');
  cover(d, 'Architecture and engines', 'Layers, data, flows and the status of every engine.', 'Status as of 1 December 2026 · handbook 02, 03, 04, 06');
  let s = slide(d, 'Three layers, one rule', 'Architecture');
  pic(s, D.layers, 0.5, 1.1, 4.8, 3.9);
  bullets(s, ['Products never share a database or import each other', 'They integrate through versioned contracts, signed REST and outbox webhooks', 'Shared logic ships as vendored packages: contracts, erx-core, patient-identity, pay-contract, engines', 'Every provider sits behind an adapter that defaults to MOCK'], 5.5, 1.2, 4.1, 3.7, 13);
  s = slide(d, 'System overview', 'Architecture'); pic(s, D.system, 0.4, 1.0, 9.2, 4.1);
  s = slide(d, 'Conceptual data model', 'Architecture'); pic(s, D.er, 0.5, 1.0, 9, 4.1);
  s = slide(d, 'eRx: issue to dispense', 'Engines'); pic(s, D.erxseq, 0.4, 1.0, 9.2, 4.2);
  s = slide(d, 'eRx lifecycle', 'Engines');
  pic(s, D.erxstate, 0.5, 1.1, 4.6, 3.9);
  bullets(s, ['Signature and trust levels L0 to L2; L3 and L4 are NOT BUILT', 'Controlled medicines are always blocked', 'All signing flags OFF and no KMS key exists', 'Never described as integrated or legally valid'], 5.3, 1.3, 4.3, 3.5, 13);
  s = slide(d, 'Laboratory: order to result', 'Engines'); pic(s, D.labstate, 0.5, 1.1, 5.2, 3.9);
  bullets(s, ['Analyzers SIMULATED or FIXTURE_TESTED', 'Report verification v2, critical-result escalation, FHIR export (OFF)', 'Facility verification is two-reviewer maker-checker'], 5.9, 1.3, 3.7, 3.5, 13);
  s = slide(d, 'Radiology: referral swimlane', 'Engines'); pic(s, D.radlane, 0.4, 1.2, 9.2, 3.6);
  s = slide(d, 'Where each package is tested', 'Quality');
  s.addChart(d.charts.BAR, [{ name: 'tests', labels: ['contracts', 'identity', 'radiology ws', 'pay unit', 'erx-core', 'platform gov', 'pay-contract'], values: [511, 231, 246, 83, 51, 42, 40] }], { x: 0.5, y: 1.1, w: 9, h: 3.9, barDir: 'col', showValue: true, dataLabelPosition: 'outEnd', showTitle: true, title: 'Tests passing per package (local, 30 Nov 2026)', titleFontFace: F.body, titleFontSize: 14, titleColor: P.ink, ...chartOpts() });
  s = slide(d, 'Deployment: AWS kx-test and Huawei Egypt', 'Operations'); pic(s, D.deploy, 0.4, 1.0, 9.2, 4.2);
  s = slide(d, 'Providers: mock to real', 'Integrations'); pic(s, D.provider, 0.5, 1.1, 4.6, 3.9);
  bullets(s, ['One per-environment document switches a channel', 'Second super admin approves real mode', 'No live vendor has ever been called'], 5.3, 1.3, 4.3, 3.5, 13);
  await save(d, 'Kiorex_Kiorly_Deck_2_Architecture_and_Engines.pptx');
}

// ---------- 3. Product tour ----------
{
  const d = newDeck('Kiorex and Kiorly: product tour');
  cover(d, 'Product tour', 'Clinic, Pharmacy, Lab, Radiology, Dental and the apps.', 'Status as of 1 December 2026 · what is built, what is live, what is off');
  const tour = [
    ['Kiorly Clinic and Nurse', 'LIVE · pilot', P.green, ['Multi-clinic tenants, front desk and queues, encounters and prescriptions', 'HR, billing, reports, home visits and the Nurse edition', 'Works alone; with Kiorex on it holds marketplace appointments', 'eRx signing built but OFF; radiology referrals behind a flag'], 'Founder only: prescriber gate OFF to WARN to ENFORCE, Passport MFA switch. Counsel: eRx meaning, consent texts.'],
    ['Kiorly Pharmacy', 'BUILT · kx-test', P.ocean, ['POS, lot-accurate inventory, pharmacist-gated dispensing', 'Prescription intake with signature verification (OFF)', 'PO approval tiers and three-way match (off by default)', 'Mock providers; never deployed through its own pipeline'], 'Founder: real providers, deployment decision. Counsel: online medicine sales, funds flow.'],
    ['Kiorly Lab', 'BUILT · kx-test', P.ocean, ['Orders, specimens, QC, validation and report verification', 'Gateway agent and analyzers SIMULATED or FIXTURE_TESTED', 'Electronic orders, diagnostic wallet, bank reconciliation', 'Real analyzers and LOINC licence still needed'], 'Vendors and regulators: real analyzers, LOINC licence, pathologist review, legal-signature provider.'],
    ['Kiorly Radiology', 'BUILT · flags OFF', P.amber, ['RIS: referral, booking, worklist, reporting, peer review, sealed reports', 'PACS DICOMweb FIXTURE_TESTED on a local Orthanc', 'Google Drive export on a mock; patient results read-through', 'Vendor PACS and modality validation outstanding'], 'Vendors: PACS, modality, Edge listener, Google OAuth client. Clinical: radiologist sign-off policy.'],
    ['Kiorly Dental', 'BETA · flags OFF', P.amber, ['Odontogram (32 teeth), gum chart, plans, consents', 'Sterilization, lab work orders, billing', 'Runs inside the Radiology repository (ADR-095)', 'Clinical review before enabling'], 'Clinical review before enabling; patient screens only jest-tested; flags stay OFF.'],
    ['Kiorly staff app', 'BUILT · simulator pass', P.ocean, ['One app, modules by entitlement; plain name Kiorly (com.kiorly.app)', 'Clinic, Nurse, Pharmacy, Lab, Radiology, Dental', 'Radiology and Dental sign-in fixed; 599 jest tests pass', 'Android, real devices and store submission not done'], 'Real-device and Android runs, store accounts and declarations, large-title screens on iOS 27.'],
    ['Kiorex patient app and marketplace', 'BUILT · kx-test', P.ocean, ['Find verified doctors, book live slots from each clinic schedule', 'Record vault, imaging results (read-through), choose a pharmacy', 'Deposits through Kiorex Pay (mock providers)', 'Passport gives one sign-in across products'], 'Founder: real PSP and messaging providers, Passport production IdP. Counsel: commissions and funds flow.'],
  ];
  for (const [t, st, c, b, need] of tour) {
    const s = slide(d, t, 'Product tour');
    pill(s, d, 0.5, 1.1, 1.8, st, c);
    bullets(s, b, 0.5, 1.6, 5.0, 3.4, 15);
    s.addShape(d.ShapeType.roundRect, { x: 5.9, y: 1.2, w: 3.6, h: 3.6, fill: { color: P.ground }, line: { color: P.soft, width: 1 }, rectRadius: 0.15, objectName: 'card' });
    s.addText('Needs before real use', { x: 6.1, y: 1.35, w: 3.2, h: 0.35, fontFace: F.head, fontSize: 16, bold: true, color: P.indigo, isTextBox: true, margin: 0 });
    s.addText(need, { x: 6.1, y: 1.8, w: 3.2, h: 1.6, fontFace: F.body, fontSize: 13, color: P.ink, isTextBox: true, margin: 0, valign: 'top' });
    s.addText('Built means pushed and tested in its repository, not deployed, vendor-validated or legally approved.', { x: 6.1, y: 3.7, w: 3.2, h: 0.8, fontFace: F.body, fontSize: 11, color: P.mute, isTextBox: true, margin: 0, valign: 'top' });
  }
  const s = slide(d, 'How the products connect', 'Product tour'); pic(s, D.productmap, 0.5, 1.1, 9, 3.9);
  await save(d, 'Kiorex_Kiorly_Deck_3_Product_Tour.pptx');
}

// ---------- 4. Launch readiness and Phase 0 ----------
{
  const d = newDeck('Kiorex and Kiorly: launch readiness and Phase 0');
  cover(d, 'Launch readiness and Phase 0', 'The verdict, the gates, the evidence and who closes what.', 'Status as of 1 December 2026 · Phase 0 update 17');
  let s = slide(d, 'Verdict', 'Phase 0');
  s.addText([{ text: 'NO-GO', options: { bold: true, color: P.red, fontSize: 40 } }], { x: 0.5, y: 1.15, w: 4, h: 0.8, fontFace: F.head, isTextBox: true, margin: 0 });
  s.addText('for an unconditional Phase 0 baseline. Gates F and G fail, and nothing contradicts that.', { x: 0.5, y: 2.0, w: 4.3, h: 1.2, fontFace: F.body, fontSize: 16, color: P.ink, isTextBox: true, margin: 0, valign: 'top' });
  s.addText([{ text: 'CONDITIONAL GO', options: { bold: true, color: P.green } }, { text: ' only for continuing the existing Egypt pilot, features below kept disabled.', options: { color: P.ink } }], { x: 0.5, y: 3.3, w: 4.3, h: 1.4, fontFace: F.body, fontSize: 16, isTextBox: true, margin: 0, valign: 'top' });
  stat(s, d, 5.3, 1.2, 2.0, '21/50', 'engines TESTED (local, synthetic)');
  stat(s, d, 7.5, 1.2, 2.0, '69.9', 'mean maturity score (estimates)', P.ocean);
  stat(s, d, 5.3, 2.7, 2.0, '42/42', 'governance suite passes', P.green);
  stat(s, d, 7.5, 2.7, 2.0, '0', 'engines marked complete', P.coral);
  s = slide(d, 'The seven gates', 'Phase 0');
  const g = (t, c) => ({ color: c, bold: true });
  s.addTable([hdr(['Gate', 'Question', 'Result']),
    row(['A Architecture', 'Registry, fitness, tenancy', 'Pass at the evidenced level'], [null, null, g('', P.green)]),
    row(['B Functional', 'End-to-end behaviour', 'Not re-run this wave']),
    row(['C Security', 'Controls and assurance', 'Partial; no new scans'], [null, null, g('', P.amber)]),
    row(['D Financial', 'Pay, ledger, licensed arrangement', 'Fail: arrangement unconfirmed'], [null, null, g('', P.red)]),
    row(['E Clinical safety', 'Safety review', 'Not re-assessed']),
    row(['F Operational', 'Real restore, rollback, load, failover', 'Not passed'], [null, null, g('', P.red)]),
    row(['G Regulatory', 'No unsupported claims; features off', 'Technical side met, not passed'], [null, null, g('', P.red)])], { x: 0.5, y: 1.15, w: 9, colW: [1.9, 3.8, 3.3], rowH: 0.45, border: { type: 'solid', color: 'DDE0EE', pt: 0.5 } });
  s = slide(d, 'Gate F evidence (local, synthetic)', 'Phase 0');
  s.addChart(d.charts.BAR, [{ name: 'P95 ms', labels: ['100 users', '1,000 users'], values: [84, 660] }], { x: 0.5, y: 1.1, w: 4.6, h: 3.9, barDir: 'col', showValue: true, dataLabelPosition: 'outEnd', showTitle: true, title: 'Pharmacy API read P95 (ms)', titleFontFace: F.body, titleFontSize: 14, titleColor: P.ink, ...chartOpts() });
  bullets(s, ['100 users: 1,558 req/s, P95 84 ms, 0% failed: meets the 300 ms target', '1,000 users on one process: 31.4% connection failures: fails', 'Zero duplicate postings under 5x duplicate submissions', 'Restore of 14 MB in 4.93 s says nothing about production RTO or RPO'], 5.3, 1.3, 4.3, 3.7, 13);
  s = slide(d, 'Gate G: what blocks it', 'Phase 0'); pic(s, D.gateg, 0.5, 1.2, 9, 3.7);
  s = slide(d, 'Go-live order', 'Launch'); pic(s, D.golive, 0.5, 1.0, 9, 4.2);
  s = slide(d, 'Who closes what', 'Launch'); pic(s, D.closes, 0.5, 1.1, 9, 3.9);
  s = slide(d, 'Blockers', 'Launch');
  s.addTable([hdr(['Blocker', 'Owner', 'Blocks launch?']),
    row(['No real-environment restore, rollback, scaled load or failover', 'SRE, founder approval', 'Yes']),
    row(['Legal, regulator and clinical rows open (eRx validity, funds flow, controlled drugs)', 'Counsel', 'For those features']),
    row(['Pilot prescriber gate rollout and Passport MFA switch', 'Founder', 'For the pilot gate']),
    row(['Real PSP, SMS and WhatsApp providers', 'Founder', 'For money and messaging']),
    row(['Remaining reference engines not adopted; duplicated code G-01 to G-08', 'Engineering', 'No'])], { x: 0.5, y: 1.15, w: 9, colW: [5.4, 1.9, 1.7], rowH: 0.55, border: { type: 'solid', color: 'DDE0EE', pt: 0.5 } });
  s = slide(d, 'Programme timeline', 'Launch'); pic(s, D.gantt, 0.5, 1.1, 9, 3.9);
  await save(d, 'Kiorex_Kiorly_Deck_4_Launch_Readiness_and_Phase0.pptx');
}
console.log(done.join('\n'));
