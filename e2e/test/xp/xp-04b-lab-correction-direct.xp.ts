import { describe, it, expect, beforeAll } from 'vitest';
import { kiorly, staffLogin, waitFor, q } from '../../src/clients.js';
import { lab, labStaff, rnd } from '../../src/verticals.js';
import { partnerCall } from '../../src/hmac.js';
import { LAB } from '../../src/env.js';
import { XP, count } from '../../src/xp.js';

/**
 * G-P0-01, DIRECT path (opt-in): the Lab sends its events straight to the ordering Kiorly Clinic, not through the Kiorex relay.
 * Needs the Lab env LAB_CLINIC_EVENTS=on (xp-stack.sh sets it; XP_LAB_CLINIC_EVENTS=off turns it off) and a callback on the Lab's KIORLY_CLINIC
 * integration client pointing at the Clinic's marketplace lab-events route, signed with a MARKETPLACE-scope client the Clinic issued (the xp Clinic's
 * seeded dev client kx_dev_client; synthetic, local only).
 * The Clinic order is real (the Clinic doctor drafts and issues it). The harness then plays the Clinic's integration call that places it at the Lab
 * (client kl_dev_clinic, sourceRef = the Clinic order id), because that is the step a Clinic integration makes for a direct order.
 * Release v1 (85) on KIORLY_CLINIC_IMPORT -> correct to 92 -> sign v2 -> release v2. The Clinic must show v2 current, v1 SUPERSEDED, exactly one correction applied,
 * and the Lab's clinic-target outbox rows each SENT once. Since G-XP-05 (founder yes, 3 Dec 2026; ADR-080 amendment 1, Lab 7ae7fb8) the structured values travel too: 92 current, 85 withdrawn.
 */
const DOCTOR = { email: 'physician@kiorly.com', password: 'demo' };
const CLINIC_MKT = { key: 'kx_dev_client', secret: 'kx_dev_secret_change_me' }; // the xp Clinic's seeded MARKETPLACE dev client (synthetic)
const LAB_AS_CLINIC = { key: 'kl_dev_clinic', secret: 'dev_clinic_secret_change_me' }; // the Lab's seeded KIORLY_CLINIC dev client (synthetic)
const sfx = rnd();

describe.skipIf(!XP)('xp-04b G-P0-01 direct path: Lab LAB_CLINIC_EVENTS=on -> signed callback -> the ordering Clinic (release v1, correct, release v2)', () => {
  let doc: string, owner: string, reception: string, tech: string, director: string, signatory: string, bench: string;
  let tenantId: string, clinicId: string, doctorId: string, patientId: string, phone: string;
  let clinicOrderId: string, labOrderId: string, clientId: string, reportV1: string, reportV2: string;
  const code = `E2ED${sfx}`;
  const sql = (db: string, text: string, params: unknown[] = []) => q(db, text, params);
  const doctor = (m: string, path: string, body?: unknown) => kiorly(doc, m, path, body);
  const clinicTarget = () => `CLINIC:${clientId}`;

  beforeAll(async () => {
    [owner, reception, tech, director, signatory] = await Promise.all((['owner', 'reception', 'tech', 'director', 'signatory'] as const).map(labStaff));
    bench = (await lab(tech, 'GET', '/instruments')).body.find((i: any) => i.kind === 'MANUAL_BENCH').id;
    expect((await lab(owner, 'POST', '/catalogue/tests', { code, nameEn: `E2E Glucose ${code}`, specimenType: 'blood', price: 120, analyteCodes: ['GLU'] })).status).toBe(201);
    doc = await staffLogin(DOCTOR.email, DOCTOR.password);
    const u = (await sql('kiorly', `select id, "tenantId" from "User" where email = $1`, [DOCTOR.email]))[0];
    doctorId = u.id; tenantId = u.tenantId;
    clinicId = (await sql('kiorly', `select id from "Clinic" where "tenantId" = $1 order by "createdAt" limit 1`, [tenantId]))[0].id;
    if (!(await count('kiorly', `select 1 from "ClinicianVerification" where "userId" = $1 and status = 'VERIFIED'`, [doctorId]))) {
      await sql('kiorly', `insert into "ClinicianVerification" (id, "userId", "tenantId", status, "verifiedProfession", "syndicateNumber", "nextReverifyAt", "verifiedAt", "updatedAt") values ($1,$2,$3,'VERIFIED','PHYSICIAN',$4, now() + interval '90 days', now(), now())`, [`e2e4b_cv_${sfx}`, doctorId, tenantId, `SYN-E2E-${sfx}`]);
      await sql('kiorly', `update "User" set profession = 'PHYSICIAN' where id = $1`, [doctorId]);
    }
    patientId = `e2e4b_pat_${sfx}`; phone = `+2011${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    await sql('kiorly', `insert into "Patient" (id, "tenantId", mrn, "firstNameEn", "lastNameEn", gender, phone, "updatedAt") values ($1,$2,$3,'Nadia','Fathy','F',$4,now())`, [patientId, tenantId, `E2E4B-${sfx}`, phone]);
    await sql('kiorly', `insert into "PatientRecordShareConsent" (id, "tenantId", "patientId", scope, granted, source, "updatedAt") values ($1,$2,$3,'LAB_RESULTS',true,'e2e fixture',now())`, [`e2e4b_cn_${sfx}`, tenantId, patientId]);
    await sql('kiorly', `insert into "ServiceCatalogItem" (id, "tenantId", code, "nameEn", "nameAr", category, "updatedAt") values ($1,$2,$3,$4,'اختبار','LAB',now())`, [`e2e4b_ci_${code}`, tenantId, code, `E2E Glucose ${code}`]);
    // the Lab's KIORLY_CLINIC client and its callback to the Clinic (Lab owner action, admin route)
    clientId = (await sql('kiorly_lab', `select id from "IntegrationClient" where key = $1`, [LAB_AS_CLINIC.key]))[0].id;
    const cb = await lab(owner, 'PUT', `/integration-clients/${clientId}/callback`, { callbackUrl: `${process.env.E2E_KIORLY_URL}/marketplace/v1/lab-order-documents/events` /* the Clinic's marketplace routes have no /api/v1 prefix */, callbackKey: CLINIC_MKT.key, callbackSecret: CLINIC_MKT.secret });
    expect(cb.status, JSON.stringify(cb.body)).toBeLessThan(300);
    expect(cb.body.callbackConfigured).toBe(true);
  }, 120_000);

  it('the Clinic doctor issues the order; the Clinic integration places it at the Lab (KIORLY_CLINIC client, sourceRef = the Clinic order id, consent KIORLY_CLINIC_IMPORT)', async () => {
    const catalog = (await sql('kiorly', `select id from "ServiceCatalogItem" where "tenantId" = $1 and code = $2`, [tenantId, code]))[0].id;
    const d = await doctor('POST', '/clinical/lab-orders', { clinicId, patientId, tests: [{ catalogItemId: catalog }], priority: 'ROUTINE', collectionType: 'LAB_VISIT' });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300);
    clinicOrderId = d.body.id;
    const i = await doctor('POST', `/clinical/lab-orders/${clinicOrderId}/issue`, {});
    expect(i.status, JSON.stringify(i.body)).toBeLessThan(300);
    const o = await partnerCall(LAB, LAB_AS_CLINIC, 'POST', '/api/v1/integration/v1/orders', { sourceRef: clinicOrderId, patient: { fullName: 'Nadia Fathy', phone, externalId: patientId, sex: 'F' }, testCodes: [code], consentChannels: ['KIORLY_CLINIC_IMPORT'] });
    expect(o.status, JSON.stringify(o.body)).toBe(200);
    labOrderId = o.body.orderId;
    const lo = (await sql('kiorly_lab', `select source, "sourceRef", "sourceClientId" from "LabOrder" where id = $1`, [labOrderId]))[0];
    expect([lo.source, lo.sourceRef, lo.sourceClientId]).toEqual(['KIORLY_CLINIC', clinicOrderId, clientId]);
  });

  const resultAndSign = async (value: number, resultId?: string) => {
    let rid = resultId;
    if (!rid) {
      const gluId = (await sql('kiorly_lab', `select id from "Analyte" where code = 'GLU' and "orgId" = (select "orgId" from "LabOrder" where id = $1)`, [labOrderId]))[0].id;
      for (const m of ((await lab(tech, 'GET', '/qc/materials')).body as any[]).filter((x) => x.analyteId === gluId)) expect((await lab(tech, 'POST', '/qc/runs', { instrumentId: bench, materialId: m.id, value: Number(m.targetMean) })).status).toBe(201);
      const items = (await lab(tech, 'GET', `/orders/${labOrderId}`)).body.items as { id: string }[];
      const e = await lab(tech, 'POST', '/results', { orderItemId: items[0]!.id, analyteId: gluId, instrumentId: bench, value });
      expect(e.status, JSON.stringify(e.body)).toBe(201); rid = e.body.id;
      expect((await lab(director, 'POST', `/results/${rid}/second-entry`, { value })).status).toBe(201);
      expect((await lab(tech, 'POST', `/results/${rid}/tech-validate`, {})).status).toBe(201);
    } else {
      await lab(tech, 'POST', `/results/${rid}/second-entry`, { value });
      const tv = await lab(tech, 'POST', `/results/${rid}/tech-validate`, {});
      if (tv.status >= 300) { await lab(signatory, 'POST', `/results/${rid}/second-entry`, { value }); expect((await lab(tech, 'POST', `/results/${rid}/tech-validate`, {})).status, 'tech-validate the corrected result').toBeLessThan(300); }
    }
    const mv = await lab(signatory, 'POST', `/orders/${labOrderId}/medical-validate`); expect(mv.status, JSON.stringify(mv.body)).toBeLessThan(300);
    const rep = await lab(signatory, 'POST', `/orders/${labOrderId}/reports`); expect(rep.status, JSON.stringify(rep.body)).toBe(201);
    const rel = await lab(reception, 'POST', `/reports/${rep.body.id}/release`, { channels: ['KIORLY_CLINIC_IMPORT'] });
    expect(rel.status, JSON.stringify(rel.body)).toBe(201);
    return rep.body as { id: string; version?: number; reportVersion?: number };
  };

  it('v1: collection, result 85, validation and release on KIORLY_CLINIC_IMPORT; the Lab signs it to the Clinic callback and the doctor sees 85', async () => {
    const order = (await lab(reception, 'GET', `/orders/${labOrderId}`)).body;
    expect((await lab(reception, 'POST', `/orders/${labOrderId}/verify-identity`, { identifiersChecked: ['phone', 'externalId'] })).status).toBeLessThan(300);
    for (const s of order.specimens as { id: string; barcode: string }[]) for (const [act, tok] of [['collect', reception], ['receive', tech], ['process', tech]] as const) { const r = await lab(tok, 'POST', `/specimens/${s.id}/${act}`, { scannedBarcode: s.barcode }); expect(r.status, `${act}: ${JSON.stringify(r.body)}`).toBe(201); }
    reportV1 = (await resultAndSign(85)).id;
    const row = await waitFor('clinic-target LabResultReleased SENT', async () => (await sql('kiorly_lab', `select status, attempts, payload from "OutboxEvent" where target = $1 and type = 'LabResultReleased' and "aggregateId" = $2`, [clinicTarget(), reportV1]))[0]?.status === 'SENT' ? (await sql('kiorly_lab', `select status, payload from "OutboxEvent" where target = $1 and type = 'LabResultReleased' and "aggregateId" = $2`, [clinicTarget(), reportV1]))[0] : false, 40_000, 500) as any;
    expect(row.payload.data.labOrderId, 'the direct copy carries the Clinic order id').toBe(clinicOrderId);
    const imp = await waitFor('Clinic import v1', async () => (await sql('kiorly', `select status, "reportVersion" v from "LabResultImport" where "orderId" = $1`, [clinicOrderId]))[0] ?? false, 40_000, 500) as any;
    expect([imp.status, imp.v]).toEqual(['ACTIVE', 1]);
  }, 180_000);

  it('correction: 85 -> 92, version 2 signed and released; LabReportCorrected and the v2 release leave the Lab for the Clinic once each, SENT', async () => {
    const res = (await sql('kiorly_lab', `select r.id from "Result" r join "OrderItem" i on i.id = r."orderItemId" where i."orderId" = $1 order by r."enteredAt" desc limit 1`, [labOrderId]))[0];
    const c = await lab(director, 'POST', `/results/${res.id}/correct`, { value: 92, reason: 'transcription error corrected (synthetic)' });
    expect(c.status, JSON.stringify(c.body)).toBeLessThan(300);
    const nid = c.body?.id ?? (await sql('kiorly_lab', `select id from "Result" where "supersedesResultId" = $1`, [res.id]))[0]?.id;
    expect(nid, 'a superseding result row exists').toBeTruthy();
    const v2 = await resultAndSign(92, nid);
    expect(v2.version ?? v2.reportVersion).toBe(2);
    reportV2 = v2.id;
    for (const type of ['LabReportCorrected', 'LabResultReleased']) {
      await waitFor(`clinic-target ${type} SENT`, async () => (await sql('kiorly_lab', `select status from "OutboxEvent" where target = $1 and type = $2 and "aggregateId" = $3`, [clinicTarget(), type, reportV2]))[0]?.status === 'SENT', 40_000, 500);
      expect(await count('kiorly_lab', `select 1 from "OutboxEvent" where target = $1 and type = $2 and "aggregateId" = $3`, [clinicTarget(), type, reportV2]), `one ${type} row for the Clinic`).toBe(1);
    }
  }, 180_000);

  it('the ordering Clinic shows v2 current and v1 SUPERSEDED, the structured value 92 is current and 85 withdrawn (G-XP-05), exactly one correction applied', async () => {
    await waitFor('Clinic import v2', async () => (await sql('kiorly', `select 1 from "LabResultImport" where "orderId" = $1 and "reportVersion" = 2`, [clinicOrderId])).length > 0, 40_000, 500);
    await new Promise((r) => setTimeout(r, 3000)); // let any duplicate delivery arrive before counting
    const imps = await sql('kiorly', `select "reportVersion" v, status, "supersededByVersion" sb from "LabResultImport" where "orderId" = $1 order by "reportVersion"`, [clinicOrderId]);
    expect(imps.find((r: any) => r.v === 2)?.status, JSON.stringify(imps)).toBe('ACTIVE');
    expect(imps.filter((r: any) => r.v === 1).every((r: any) => r.status === 'SUPERSEDED' && r.sb === 2) && imps.some((r: any) => r.v === 1), JSON.stringify(imps)).toBe(true);
    expect(await count('kiorly', `select 1 from "AuditLog" where action = 'LAB_REPORT_CORRECTED' and "resourceId" = $1`, [clinicOrderId]), 'exactly one correction applied').toBe(1);
    expect(await count('kiorly', `select 1 from "LabResultValue" where "orderId" = $1 and coalesce(withdrawn, false) = false and "valueNum" = 85`, [clinicOrderId])).toBe(0);
    const seen = await doctor('GET', `/clinical/lab-orders/patients/${patientId}/results`);
    expect(seen.status, JSON.stringify(seen.body)).toBe(200);
    // G-XP-05 (founder, 3 Dec 2026; ADR-080 amendment 1, Lab 7ae7fb8): structured values reach the ordering Clinic on the direct path under KIORLY_CLINIC_IMPORT,
    // and the corrected value replaces the old one
    const current = await waitFor('Clinic current value 92', async () => { const r = await sql('kiorly', `select "valueNum" v from "LabResultValue" where "orderId" = $1 and coalesce(withdrawn, false) = false`, [clinicOrderId]); return r.some((x: any) => Number(x.v) === 92) ? r : undefined; }, 40_000, 500);
    expect(current.map((x: any) => Number(x.v)), 'only the corrected value is current').toEqual([92]);
    expect(await count('kiorly', `select 1 from "LabResultValue" where "orderId" = $1 and withdrawn = true and "valueNum" = 85`, [clinicOrderId]), 'the version-1 value arrived and was withdrawn, not deleted').toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(seen.body)).toContain('92');
    // nothing for the Clinic was dead-lettered or left pending
    expect(await count('kiorly_lab', `select 1 from "OutboxEvent" where target = $1 and "orderingKey" = $2 and status <> 'SENT'`, [clinicTarget(), `order:${labOrderId}`])).toBe(0);
  }, 90_000);
});
