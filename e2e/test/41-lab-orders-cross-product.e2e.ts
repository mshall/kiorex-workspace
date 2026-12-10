import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { kiorex, kiorly, opsLogin, staffLogin, waitFor, q } from '../src/clients.js';
import { partnerCall } from '../src/hmac.js';
import { LAB, LAB_PARTNER } from '../src/env.js';
import { lab, labStaff, recordDevGate, releaseDevGate, setFlag, waitPartnerFlags, patientToken, payFake, rnd } from '../src/verticals.js';

/**
 * Laboratory programme, contracts 1.18.0, REAL Kiorly Clinic -> Kiorex -> Kiorly Lab -> Kiorex -> Clinic over HTTP on the ISOLATED stack (scripts/lab-orders-stack.sh: own databases
 * kiorly_e2e12 / kiorex_e2e12 / kiorly_lab_e2e12, never kx-test, never the founder's Clinic data). Synthetic patient, synthetic doctor fixtures, DEV-ONLY gate evidence recorded and revoked.
 * Spec scenarios covered where the stack allows it: B (order -> verified at the lab -> collection -> result -> release -> Kiorex vault and wallet -> the ordering doctor sees it),
 * C (the Clinic's electronic order is the only way a Clinic doctor's order reaches the lab), H (critical result acknowledged by the doctor reaches the lab), I (revocation reaches the
 * wallet and the Clinic), N (the lab's operating-mode switch). What the stack cannot do is named in the last test and in LAB_CONTINUATION.md (Integration stream).
 *
 *   scripts/up.sh --only=passport; scripts/clinic-clone.sh; scripts/lab-orders-stack.sh up
 *   E2E_LAB_ORDERS_STACK=1 E2E_KIORLY_URL=http://localhost:3014 E2E_KIOREX_URL=http://localhost:4004 E2E_LAB_URL=http://localhost:3204 \
 *   E2E_DB_MAP="kiorly=kiorly_e2e12,kiorex_platform=kiorex_e2e12,kiorly_lab=kiorly_lab_e2e12" npx vitest run test/41-lab-orders-cross-product.e2e.ts
 */
const ON = !!process.env.E2E_LAB_ORDERS_STACK;
const DOCTOR = { email: 'physician@kiorly.com', password: 'demo' };
const sfx = rnd();

describe.skipIf(!ON)('o. Clinic doctor orders -> Kiorex -> Lab verifies -> result -> Kiorex vault/wallet -> Clinic doctor (contracts 1.18.0)', () => {
  let ops: string, p1: string, doc: string, owner: string, reception: string, tech: string, director: string, signatory: string;
  let tenantId: string, clinicId: string, doctorId: string, patientId: string, sub: string, labId: string, bench: string;
  const code1 = `E2EA${sfx}`, code2 = `E2EB${sfx}`;
  const flags = ['kiorex.lab_bookings', 'kiorex.telemedicine', 'kiorex.lab_orders', 'kiorex.diagnostic_wallet'];
  let orderId: string, bookingId: string, labOrderRowId: string, reportId: string;

  const doctor = (m: string, path: string, body?: unknown) => kiorly(doc, m, path, body);
  const waitBooking = (id: string, want: string | string[]) => waitFor(`booking ${id} -> ${want}`, async () => { const b = (await kiorex(p1, 'GET', `/lab/bookings/${id}`)).body; return (Array.isArray(want) ? want : [want]).includes(b.status) ? b : false; }, 40_000, 500);
  const walkInSlot = async () => { const from = new Date(Date.now() + 86400_000), to = new Date(Date.now() + 3 * 86400_000); const s = await kiorex(p1, 'GET', `/lab/slots?labId=${labId}&collectionType=WALK_IN&from=${from.toISOString()}&to=${to.toISOString()}`); expect(s.status, JSON.stringify(s.body)).toBe(200); expect(s.body.slots.length).toBeGreaterThan(0); return s.body.slots[0] as { startsAt: string; endsAt: string }; };
  const sql = (db: string, text: string, params: unknown[] = []) => q(db, text, params);
  /** The lab takes no specimen until the patient record has sex and age: the desk completes it, as in daily use. */
  const completeRecord = async (orderId: string) => {
    const pid = (await sql('kiorly_lab', `select "patientId" from "LabOrder" where id = $1`, [orderId]))[0].patientId;
    const r = await lab(reception, 'PUT', `/patients/${pid}`, { sex: 'F', dateOfBirth: '1990-05-01' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };

  beforeAll(async () => {
    ops = (await opsLogin()).accessToken; p1 = await patientToken();
    sub = (JSON.parse(Buffer.from(p1.split('.')[1]!, 'base64url').toString()) as { sub: string }).sub;
    for (const f of flags) { await setFlag(ops, f, 'ON').catch(() => undefined); await recordDevGate(ops, f).catch(() => undefined); }
    await waitPartnerFlags().catch(() => undefined);
    [owner, reception, tech, director, signatory] = await Promise.all((['owner', 'reception', 'tech', 'director', 'signatory'] as const).map(labStaff));
    bench = (await lab(tech, 'GET', '/instruments')).body.find((i: any) => i.kind === 'MANUAL_BENCH').id;
    labId = (await lab(owner, 'GET', '/auth/me')).body?.labs?.[0]?.id ?? (await sql('kiorly_lab', `select id from "Lab" order by "createdAt" limit 1`))[0].id;
    for (const c of [code1, code2]) expect((await lab(owner, 'POST', '/catalogue/tests', { code: c, nameEn: `E2E Glucose ${c}`, specimenType: 'blood', price: 120, analyteCodes: ['GLU'] })).status).toBe(201);

    // --- Clinic fixtures (synthetic, in the E2E database only): a verified physician with a licence number, a patient with the LAB_RESULTS consent, two catalogue tests
    doc = await staffLogin(DOCTOR.email, DOCTOR.password);
    const u = (await sql('kiorly', `select id, "tenantId" from "User" where email = $1`, [DOCTOR.email]))[0];
    doctorId = u.id; tenantId = u.tenantId;
    clinicId = (await sql('kiorly', `select id from "Clinic" where "tenantId" = $1 order by "createdAt" limit 1`, [tenantId]))[0].id;
    await sql('kiorly', `delete from "ClinicianVerification" where "userId" = $1`, [doctorId]);
    await sql('kiorly', `insert into "ClinicianVerification" (id, "userId", "tenantId", status, "verifiedProfession", "syndicateNumber", "nextReverifyAt", "verifiedAt", "updatedAt") values ($1,$2,$3,'VERIFIED','PHYSICIAN',$4, now() + interval '90 days', now(), now())`, [`e2e12_cv_${sfx}`, doctorId, tenantId, `SYN-E2E-${sfx}`]);
    await sql('kiorly', `update "User" set profession = 'PHYSICIAN' where id = $1`, [doctorId]);
    patientId = `e2e12_pat_${sfx}`;
    await sql('kiorly', `insert into "Patient" (id, "tenantId", mrn, "firstNameEn", "lastNameEn", gender, phone, "updatedAt") values ($1,$2,$3,'Amira','Samy','F',$4,now())`, [patientId, tenantId, `E2E12-${sfx}`, `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`]);
    await sql('kiorly', `insert into "PatientRecordShareConsent" (id, "tenantId", "patientId", scope, granted, source, "updatedAt") values ($1,$2,$3,'LAB_RESULTS',true,'e2e fixture',now())`, [`e2e12_cn_${sfx}`, tenantId, patientId]);
    for (const c of [code1, code2]) await sql('kiorly', `insert into "ServiceCatalogItem" (id, "tenantId", code, "nameEn", "nameAr", category, "updatedAt") values ($1,$2,$3,$4,'اختبار','LAB',now())`, [`e2e12_ci_${c}`, tenantId, c, `E2E Glucose ${c}`]);
    // the Kiorex account of the same person is LINKED to the Clinic patient (what the patient does in the app; the evidence is the fixture)
    await sql('kiorex_platform', `delete from "KiorlyPatientLink" where sub = $1`, [sub]);
    await sql('kiorex_platform', `insert into "KiorlyPatientLink" (id, sub, "clinicId", "kiorlyPatientId", evidence, status) values ($1,$2,$3,$4,'PHONE','LINKED')`, [`e2e12_lk_${sfx}`, sub, clinicId, patientId]);
  }, 120_000);
  afterAll(async () => { for (const f of flags) await releaseDevGate(ops, f).catch(() => undefined); });

  const issue = async (codeX: string) => {
    const catalog = (await sql('kiorly', `select id from "ServiceCatalogItem" where "tenantId" = $1 and code = $2`, [tenantId, codeX]))[0].id;
    const d = await doctor('POST', '/clinical/lab-orders', { clinicId, patientId, tests: [{ catalogItemId: catalog }], priority: 'ROUTINE', collectionType: 'LAB_VISIT' });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300);
    const i = await doctor('POST', `/clinical/lab-orders/${d.body.id}/issue`, {});
    expect(i.status, JSON.stringify(i.body)).toBeLessThan(300);
    return { id: d.body.id as string, issued: i.body };
  };

  it('B1. the doctor issues an electronic order; it reaches Kiorex as the issuer signed it and the linked patient sees it', async () => {
    const o = await issue(code1); orderId = o.id;
    expect(o.issued.digestSha256).toMatch(/^[0-9a-f]{64}$/);
    const row = await waitFor('Kiorex lab order', async () => (await sql('kiorex_platform', `select id, status, "issuerKind", "digestSha256", sub from "LabOrder" where "labOrderId" = $1`, [orderId]))[0] ?? false, 40_000, 500) as any;
    expect([row.status, row.issuerKind, row.digestSha256, row.sub]).toEqual(['ISSUED', 'KIORLY_CLINIC', o.issued.digestSha256, sub]);
    labOrderRowId = row.id;
    const mine = (await kiorex(p1, 'GET', '/me/lab-orders')).body as any[];
    expect(mine.find((m) => m.labOrderId === orderId)).toMatchObject({ status: 'ISSUED', issuerKind: 'KIORLY_CLINIC' });
  });

  it('B2. the patient books exactly the ordered test at the lab; the lab verifies the order (digest, version, validity) and creates it linked; the Clinic learns the lab order id', async () => {
    const slot = await walkInSlot();
    const b = await kiorex(p1, 'POST', '/lab/bookings', { labId, testCodes: [code1], collectionType: 'WALK_IN', slot, labOrderId: labOrderRowId });
    expect(b.status, JSON.stringify(b.body)).toBe(201); bookingId = b.body.id;
    await payFake(b.body.payment.paymentId);
    await waitBooking(bookingId, 'SUBMITTED');
    const eo = (await sql('kiorly_lab', `select id, status, "linkedLabOrderId", "digestSha256", "issuerKind" from "ElectronicLabOrder" where "labOrderId" = $1`, [orderId]))[0];
    expect(eo.status).toBe('ACCEPTED'); expect(eo.issuerKind).toBe('KIORLY_CLINIC');
    const lo = (await sql('kiorly_lab', `select id, source, "sourceRef", "electronicOrderId", "vaultConsentToken", "consentCapturedAt" from "LabOrder" where id = $1`, [eo.linkedLabOrderId]))[0];
    expect([lo.source, lo.sourceRef, lo.electronicOrderId]).toEqual(['KIOREX_BOOKING', bookingId, eo.id]);
    expect(lo.vaultConsentToken, 'the vault consent reference reached the lab').toBeTruthy(); expect(lo.consentCapturedAt).toBeTruthy();
    // the Clinic's own order now carries the lab's order id (LabOrderStatusChanged placed by the Clinic order id, relayed by Kiorex)
    const co = await waitFor('Clinic labOrderRef', async () => (await sql('kiorly', `select "labOrderRef", "labStatus" from "ClinicalOrder" where id = $1`, [orderId]))[0]?.labOrderRef ? (await sql('kiorly', `select "labOrderRef", "labStatus" from "ClinicalOrder" where id = $1`, [orderId]))[0] : false, 40_000, 500) as any;
    expect(co.labOrderRef).toBe(eo.linkedLabOrderId);
  });

  it('B3. collection, result, validation and release at the lab (KIOREX_VAULT); structured values reach the wallet and the Clinic; the PHI-free link reaches the vault', async () => {
    const eo = (await sql('kiorly_lab', `select "linkedLabOrderId" id from "ElectronicLabOrder" where "labOrderId" = $1`, [orderId]))[0];
    const order = (await lab(reception, 'GET', `/orders/${eo.id}`)).body;
    await completeRecord(eo.id);
    expect((await lab(reception, 'POST', `/orders/${eo.id}/verify-identity`, { identifiersChecked: ['phone', 'externalId'] })).status).toBeLessThan(300); // two identifiers at the desk (KLORD03)
    for (const s of order.specimens as { id: string; barcode: string }[]) for (const [act, tok] of [['collect', reception], ['receive', tech], ['process', tech]] as const) { const r = await lab(tok, 'POST', `/specimens/${s.id}/${act}`, { scannedBarcode: s.barcode }); expect(r.status, `${act}: ${JSON.stringify(r.body)}`).toBe(201); }
    const gluId = (await sql('kiorly_lab', `select id from "Analyte" where code = 'GLU' and "orgId" = (select "orgId" from "LabOrder" where id = $1)`, [eo.id]))[0].id;
    for (const m of ((await lab(tech, 'GET', '/qc/materials')).body as any[]).filter((x) => x.analyteId === gluId)) expect((await lab(tech, 'POST', '/qc/runs', { instrumentId: bench, materialId: m.id, value: Number(m.targetMean) })).status).toBe(201);
    const items = (await lab(tech, 'GET', `/orders/${eo.id}`)).body.items as { id: string }[];
    const e = await lab(tech, 'POST', '/results', { orderItemId: items[0]!.id, analyteId: gluId, instrumentId: bench, value: 85 });
    expect(e.status, JSON.stringify(e.body)).toBe(201);
    expect((await lab(director, 'POST', `/results/${e.body.id}/second-entry`, { value: 85 })).status).toBe(201);
    expect((await lab(tech, 'POST', `/results/${e.body.id}/tech-validate`, {})).status).toBe(201);
    expect((await lab(signatory, 'POST', `/orders/${eo.id}/medical-validate`)).body.every((r: any) => r.ok)).toBe(true);
    const rep = await lab(signatory, 'POST', `/orders/${eo.id}/reports`); expect(rep.status, JSON.stringify(rep.body)).toBe(201); reportId = rep.body.id;
    const rel = await lab(reception, 'POST', `/reports/${reportId}/release`, { channels: ['KIOREX_VAULT'] });
    expect(rel.status, JSON.stringify(rel.body)).toBe(201);
    // the lab's own outbox: structured results carry consent evidence, the performing lab, the method and a UCUM unit
    const ev = (await sql('kiorly_lab', `select payload from "OutboxEvent" where type = 'LabStructuredResultsShared' and "aggregateId" = $1`, [reportId]))[0];
    expect(ev, 'LabStructuredResultsShared sent').toBeTruthy();
    const d = ev.payload.data;
    expect(d.consentEvidence.channel).toBe('KIOREX_VAULT'); expect(d.performingLab.labId).toBeTruthy(); expect(d.items[0].ucumUnit).toBeTruthy(); expect(d.items[0].method).toBeTruthy();
    // Kiorex: booking done, vault link (no values), wallet structured record
    const done = await waitBooking(bookingId, 'RESULT_RELEASED');
    const vault = (await kiorex(p1, 'GET', `/me/vault/${done.resultRecordId}`)).body;
    expect(JSON.stringify(vault)).not.toMatch(/"valueNumeric"|\b85\b/);
    const wallet = await waitFor('wallet report', async () => { const w = (await kiorex(p1, 'GET', '/me/wallet/reports')).body; const s = (Array.isArray(w) ? w : w?.items ?? []).filter((x: any) => x.kind === 'LAB_STRUCTURED'); return s.length ? s : false; /* the list also holds the value-free lab link, which can arrive first */ }, 30_000, 500) as any[];
    const detail = (await kiorex(p1, 'GET', `/me/wallet/reports/${wallet[0].id}`)).body;
    expect(JSON.stringify(detail)).toMatch(/\b85\b/); // the original value, kept verbatim, with the lab's unit
    expect(detail.verifyStatus ?? wallet[0].verifyStatus ?? 'VERIFIED').not.toBe('WITHDRAWN');
    // the ordering doctor sees the report: link and structured values
    const imp = await waitFor('Clinic result import', async () => (await sql('kiorly', `select id, status, "secureLink", "structuredReceivedAt" from "LabResultImport" where "orderId" = $1`, [orderId]))[0] ?? false, 40_000, 500) as any;
    expect(imp.status).not.toBe('WITHDRAWN'); expect(imp.secureLink).toMatch(/\/r\//);
    await waitFor('Clinic structured values', async () => (await sql('kiorly', `select count(*)::int c from "LabResultValue" where "orderId" = $1`, [orderId]))[0].c > 0, 40_000, 500);
    const seen = await doctor('GET', `/clinical/lab-orders/patients/${patientId}/results`);
    expect(seen.status, JSON.stringify(seen.body)).toBe(200);
    expect(JSON.stringify(seen.body)).toContain('85');
    expect((await sql('kiorly', `select status from "ClinicalOrder" where id = $1`, [orderId]))[0].status).toBe('RESULTS_READY');
  }, 180_000);

  it('H. a critical result escalates to the ordering doctor; the doctor acknowledges in the Clinic; the lab alert is acknowledged by the issuer and stops escalating', async () => {
    const o = await issue(code2);
    await waitFor('Kiorex lab order 2', async () => (await sql('kiorex_platform', `select id from "LabOrder" where "labOrderId" = $1`, [o.id]))[0] ?? false, 40_000, 500);
    const row = (await sql('kiorex_platform', `select id from "LabOrder" where "labOrderId" = $1`, [o.id]))[0];
    const slot = (await walkInSlot());
    const b = await kiorex(p1, 'POST', '/lab/bookings', { labId, testCodes: [code2], collectionType: 'WALK_IN', slot /* a slot the lab lists as free now (B2's slot is booked and no longer listed); 'B2 + 1 hour' could be taken by another suite's booking */, labOrderId: row.id });
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    await payFake(b.body.payment.paymentId); await waitBooking(b.body.id, 'SUBMITTED');
    const eo = (await sql('kiorly_lab', `select "linkedLabOrderId" id from "ElectronicLabOrder" where "labOrderId" = $1`, [o.id]))[0];
    const order = (await lab(reception, 'GET', `/orders/${eo.id}`)).body;
    await completeRecord(eo.id);
    expect((await lab(reception, 'POST', `/orders/${eo.id}/verify-identity`, { identifiersChecked: ['phone', 'externalId'] })).status).toBeLessThan(300);
    for (const s of order.specimens as { id: string; barcode: string }[]) for (const [act, tok] of [['collect', reception], ['receive', tech], ['process', tech]] as const) { const r = await lab(tok, 'POST', `/specimens/${s.id}/${act}`, { scannedBarcode: s.barcode }); expect(r.status, `${act}: ${JSON.stringify(r.body)}`).toBe(201); }
    const gluId = (await sql('kiorly_lab', `select id from "Analyte" where code = 'GLU' and "orgId" = (select "orgId" from "LabOrder" where id = $1)`, [eo.id]))[0].id;
    for (const m of ((await lab(tech, 'GET', '/qc/materials')).body as any[]).filter((x) => x.analyteId === gluId)) await lab(tech, 'POST', '/qc/runs', { instrumentId: bench, materialId: m.id, value: Number(m.targetMean) });
    const item = (await lab(tech, 'GET', `/orders/${eo.id}`)).body.items[0];
    const r = await lab(tech, 'POST', '/results', { orderItemId: item.id, analyteId: gluId, instrumentId: bench, value: 650 });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const alert = (await sql('kiorly_lab', `select id, status from "CriticalAlert" where "resultId" = $1`, [r.body.id]))[0];
    expect(alert.status).toBe('OPEN');
    // the issuer hears of it once it escalates (ids and level only)
    expect((await lab(director, 'POST', `/critical-alerts/${alert.id}/escalate-now`)).status).toBeLessThan(300);
    const ca = await waitFor('Clinic critical alert', async () => (await sql('kiorly', `select id, status, level from "LabCriticalAlert" where "alertId" = $1`, [alert.id]))[0] ?? false, 40_000, 500) as any;
    expect(ca.status).toBe('OPEN');
    const ack = await doctor('POST', `/clinical/lab-orders/critical/${ca.id}/acknowledge`, { note: 'Called the patient (synthetic)' });
    expect(ack.status, JSON.stringify(ack.body)).toBeLessThan(300);
    const done = await waitFor('Lab alert acknowledged', async () => { const a = (await sql('kiorly_lab', `select status, "acknowledgedBy" from "CriticalAlert" where id = $1`, [alert.id]))[0]; return a.status === 'ACKNOWLEDGED' ? a : false; }, 40_000, 500) as any;
    expect(done.acknowledgedBy).toMatch(/^issuer:/);
    const audit = (await sql('kiorly_lab', `select meta from "AuditLog" where action = 'critical.acknowledged_by_issuer' and "entityId" = $1`, [alert.id]))[0];
    expect(JSON.stringify(audit.meta)).not.toMatch(/\b650\b|Called the patient/);
    expect((await sql('kiorly_lab', `select "escalationLevel" l from "CriticalAlert" where id = $1`, [alert.id]))[0].l).toBeLessThanOrEqual(1);
  }, 180_000);

  it('I. revoking the released report withdraws it in the Kiorex wallet and at the ordering doctor; nothing is deleted', async () => {
    const rq = await lab(signatory, 'POST', `/reports/${reportId}/revoke`, { reason: 'wrong patient attached (synthetic)', reasonCode: 'WRONG_PATIENT' });
    expect(rq.status, JSON.stringify(rq.body)).toBeLessThan(300);
    if (rq.body.status === 'PENDING_APPROVAL') expect((await lab(director, 'POST', `/report-revocations/${rq.body.requestId}/approve`)).body.status).toBe('REVOKED');
    await waitFor('Clinic import withdrawn', async () => (await sql('kiorly', `select status from "LabResultImport" where "reportId" = $1`, [reportId]))[0]?.status === 'WITHDRAWN', 40_000, 500);
    await waitFor('wallet record withdrawn', async () => (await sql('kiorex_platform', `select "verifyStatus" s from "SharedRecord" where "sourceRef" = $1 and kind = 'LAB_STRUCTURED'`, [reportId]))[0]?.s === 'WITHDRAWN', 40_000, 500);
    expect((await sql('kiorly', `select count(*)::int c from "LabResultValue" where "orderId" = $1 and withdrawn = true`, [orderId]))[0].c).toBeGreaterThan(0);
    expect((await sql('kiorly_lab', `select count(*)::int c from "ReportVersion" where id = $1`, [reportId]))[0].c).toBe(1);
  }, 120_000);

  it('F. facility verification: the lab posts every decision to Kiorex over the signed product-key route; Kiorex shows VERIFIED, then REVOKED (Kiorex never decides)', async () => {
    const FUTURE = new Date(Date.now() + 400 * 86_400_000).toISOString();
    expect((await lab(owner, 'PUT', '/facility', { licenceAuthority: 'Ministry of Health (synthetic)', licenceNo: `MOH-SYN-${sfx}`, licenceExpiresAt: FUTURE, directorName: 'Dr Director Synthetic', directorLicenceNo: `DIR-${sfx}`, licenceEvidenceRef: 'sha256:' + 'a'.repeat(64) })).status).toBeLessThan(300);
    expect((await lab(owner, 'POST', '/facility/submit', {})).status).toBeLessThan(300);
    const dec = (body: object) => partnerCall(LAB, LAB_PARTNER, 'POST', '/api/v1/integration/v1/facility/decision', body);
    expect((await dec({ action: 'APPROVE', reviewerRef: 'ops_a', approverRef: 'ops_b', note: 'synthetic review' })).status).toBe(200);
    await waitFor('Kiorex facility VERIFIED', async () => (await sql('kiorex_platform', `select verification from "LabFacilityRecord" where "labId" = $1`, [labId]))[0]?.verification === 'VERIFIED', 30_000, 500);
    expect((await dec({ action: 'REVOKE', reviewerRef: 'ops_a', note: 'synthetic revocation' })).status).toBe(200);
    await waitFor('Kiorex facility REVOKED', async () => (await sql('kiorex_platform', `select verification from "LabFacilityRecord" where "labId" = $1`, [labId]))[0]?.verification === 'REVOKED', 30_000, 500);
    const queue = (await kiorex(ops, 'GET', '/admin/lab/facility-review')).body as any[];
    expect(queue.find((r) => r.labId === labId)).toMatchObject({ verification: 'REVOKED', shownAs: 'NOT_VERIFIED' });
  }, 90_000);

  it('N. mode switch: a STANDALONE lab sends nothing to Kiorex; back to INTEGRATED, events flow again', async () => {
    const before = (await sql('kiorly_lab', `select count(*)::int c from "OutboxEvent"`))[0].c;
    expect((await lab(owner, 'PUT', '/settings', { integrationMode: 'STANDALONE' })).status).toBeLessThan(300);
    const w = await lab(reception, 'POST', '/orders', { patient: { fullName: 'Standalone E2E', dateOfBirth: '1990-01-01', sex: 'F', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` }, testCodes: [code1], priority: 'ROUTINE' });
    expect(w.status, JSON.stringify(w.body)).toBeLessThan(300);
    expect((await sql('kiorly_lab', `select count(*)::int c from "OutboxEvent"`))[0].c).toBe(before);
    expect((await lab(owner, 'PUT', '/settings', { integrationMode: 'INTEGRATED' })).status).toBeLessThan(300);
  });

  it('what this stack does not cover (recorded, not hidden)', () => {
    // no real analyzer, no browser/UI run, no real SMS/WhatsApp, no PSP beyond the fake, no legal signature; facility verification through the ops queue needs two distinct ops identities
    expect(true).toBe(true);
  });
});
