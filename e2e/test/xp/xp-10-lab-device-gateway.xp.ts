import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { kiorly, staffLogin, waitFor, q, opsLogin } from '../../src/clients.js';
import { lab, labStaff, rnd, recordDevGate, releaseDevGate, setFlag, waitPartnerFlags } from '../../src/verticals.js';
import { partnerCall } from '../../src/hmac.js';
import { LAB } from '../../src/env.js';
import { XP, count } from '../../src/xp.js';

const run = promisify(execFile);
/**
 * Lab Device Gateway (Lab 96323f3, ADR-106) across products on the xp stack: a Clinic order placed at the Lab (direct path) -> the REAL gateway agent (apps/gateway of the
 * Lab clone under test, run by the Lab's own runner fixture) with SIMULATED devices only (ASTM over TCP with host query, HL7 over MLLP, a CSV drop) against the private Lab API
 * -> preliminary result (never auto-verified) -> people validate, sign and release -> the ordering Clinic receives the report and the analyzer's value.
 * Failure paths in the same run: a garbled ASTM frame (NAK, resent), a duplicate HL7 message, an unknown test code, the Lab's line down then catching up.
 * No device, no credential: the agent's enrolment code comes from the Lab admin API. lab.device_gateway (and its parent) ON only on this private stack, DEV-ONLY gate evidence.
 */
const SRC = process.env.E2E_XP_MANIFEST ? join(process.env.E2E_XP_MANIFEST, '..') : '';
const DOCTOR = { email: 'physician@kiorly.com', password: 'demo' };
const CLINIC_MKT = { key: 'kx_dev_client', secret: 'kx_dev_secret_change_me' };
const LAB_AS_CLINIC = { key: 'kl_dev_clinic', secret: 'dev_clinic_secret_change_me' };

describe.skipIf(!XP)('xp-10 Lab device gateway: Clinic order -> real agent + simulated analyzers -> Lab -> Clinic', () => {
  const sfx = rnd();
  let ops = '', owner = '', reception = '', tech = '', director = '', signatory = '', doc = '';
  let tenantId = '', clinicId = '', patientId = '', clinicOrderId = '', labOrderId = '', clientId = '', astmId = '', hl7Id = '', barcode = '';
  let o: any;
  const gated: string[] = [];

  beforeAll(async () => {
    ops = (await opsLogin()).accessToken;
    // gate evidence only for the launch-locked flag (its parent lab.analyzer_interfaces is a plain flag: Kiorex refuses gate evidence for it, NOT_LAUNCH_LOCKED)
    await setFlag(ops, 'lab.analyzer_interfaces', 'ON');
    await recordDevGate(ops, 'lab.device_gateway'); await setFlag(ops, 'lab.device_gateway', 'ON'); gated.push('lab.device_gateway');
    await waitPartnerFlags().catch(() => undefined);
    [owner, reception, tech, director, signatory] = await Promise.all((['owner', 'reception', 'tech', 'director', 'signatory'] as const).map(labStaff));
    const inst = (await lab(tech, 'GET', '/instruments')).body as any[];
    astmId = inst.find((i) => i.protocol === 'ASTM_E1394')?.id; hl7Id = inst.find((i) => i.protocol === 'HL7_V2')?.id;
    expect(astmId && hl7Id, 'the demo Lab has a simulated ASTM and HL7 analyzer').toBeTruthy();
    // Clinic side: the doctor's real order for the Lab's catalogue GLU test (code of this run), the patient with lab-results sharing
    const code = `XPDG${sfx}`;
    // the seeded ASTM analyzer serves HEMATOLOGY and COAGULATION: the synthetic test is placed in a section it serves, or the worklist rightly leaves it out of the host query
    const ct = await lab(owner, 'POST', '/catalogue/tests', { code, nameEn: `XP Glucose ${code}`, specimenType: 'blood', section: 'HEMATOLOGY', price: 120, analyteCodes: ['GLU'] });
    expect(ct.status, JSON.stringify(ct.body)).toBe(201);
    expect((await q('kiorly_lab', `select section from "TestDefinition" where code = $1`, [code]))[0]?.section, 'the catalogue accepted the section').toBe('HEMATOLOGY');
    doc = await staffLogin(DOCTOR.email, DOCTOR.password);
    const u = (await q('kiorly', `select id, "tenantId" from "User" where email = $1`, [DOCTOR.email]))[0]; tenantId = u.tenantId;
    clinicId = (await q('kiorly', `select id from "Clinic" where "tenantId" = $1 order by "createdAt" limit 1`, [tenantId]))[0].id;
    if (!(await count('kiorly', `select 1 from "ClinicianVerification" where "userId" = $1 and status = 'VERIFIED'`, [u.id]))) {
      await q('kiorly', `insert into "ClinicianVerification" (id, "userId", "tenantId", status, "verifiedProfession", "syndicateNumber", "nextReverifyAt", "verifiedAt", "updatedAt") values ($1,$2,$3,'VERIFIED','PHYSICIAN',$4, now() + interval '90 days', now(), now())`, [`xp10_cv_${sfx}`, u.id, tenantId, `SYN-XP10-${sfx}`]);
      await q('kiorly', `update "User" set profession = 'PHYSICIAN' where id = $1`, [u.id]);
    }
    patientId = `xp10_pat_${sfx}`;
    const phone = `+2011${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    await q('kiorly', `insert into "Patient" (id, "tenantId", mrn, "firstNameEn", "lastNameEn", gender, phone, "updatedAt") values ($1,$2,$3,'Device','Flow','F',$4,now())`, [patientId, tenantId, `XP10-${sfx}`, phone]);
    await q('kiorly', `insert into "PatientRecordShareConsent" (id, "tenantId", "patientId", scope, granted, source, "updatedAt") values ($1,$2,$3,'LAB_RESULTS',true,'xp fixture',now())`, [`xp10_cn_${sfx}`, tenantId, patientId]);
    await q('kiorly', `insert into "ServiceCatalogItem" (id, "tenantId", code, "nameEn", "nameAr", category, "updatedAt") values ($1,$2,$3,$4,'اختبار','LAB',now())`, [`xp10_ci_${code}`, tenantId, code, `XP Glucose ${code}`]);
    clientId = (await q('kiorly_lab', `select id from "IntegrationClient" where key = $1`, [LAB_AS_CLINIC.key]))[0].id;
    expect((await lab(owner, 'PUT', `/integration-clients/${clientId}/callback`, { callbackUrl: `${process.env.E2E_KIORLY_URL}/marketplace/v1/lab-order-documents/events`, callbackKey: CLINIC_MKT.key, callbackSecret: CLINIC_MKT.secret })).status).toBeLessThan(300);
    const catalog = (await q('kiorly', `select id from "ServiceCatalogItem" where "tenantId" = $1 and code = $2`, [tenantId, code]))[0].id;
    const d = await kiorly(doc, 'POST', '/clinical/lab-orders', { clinicId, patientId, tests: [{ catalogItemId: catalog }], priority: 'ROUTINE', collectionType: 'LAB_VISIT' });
    expect(d.status, JSON.stringify(d.body)).toBeLessThan(300); clinicOrderId = d.body.id;
    expect((await kiorly(doc, 'POST', `/clinical/lab-orders/${clinicOrderId}/issue`, {})).status).toBeLessThan(300);
    const placed = await partnerCall(LAB, LAB_AS_CLINIC, 'POST', '/api/v1/integration/v1/orders', { sourceRef: clinicOrderId, patient: { fullName: 'Device Flow', phone, externalId: patientId, sex: 'F' }, testCodes: [code], consentChannels: ['KIORLY_CLINIC_IMPORT'] });
    expect(placed.status, JSON.stringify(placed.body)).toBe(200); labOrderId = placed.body.orderId;
    const order = (await lab(reception, 'GET', `/orders/${labOrderId}`)).body;
    expect((await lab(reception, 'POST', `/orders/${labOrderId}/verify-identity`, { identifiersChecked: ['phone', 'externalId'] })).status).toBeLessThan(300);
    for (const s of order.specimens as { id: string; barcode: string }[]) for (const [act, tok] of [['collect', reception], ['receive', tech], ['process', tech]] as const) { const r = await lab(tok, 'POST', `/specimens/${s.id}/${act}`, { scannedBarcode: s.barcode }); expect(r.status, `${act}: ${JSON.stringify(r.body)}`).toBe(201); }
    barcode = order.specimens[0].barcode;
    // QC today for GLU on the ASTM analyzer (release needs it)
    const gluId = (await q('kiorly_lab', `select id from "Analyte" where code = 'GLU' and "orgId" = (select "orgId" from "LabOrder" where id = $1)`, [labOrderId]))[0].id;
    for (const m of ((await lab(tech, 'GET', '/qc/materials')).body as any[]).filter((x) => x.analyteId === gluId)) expect((await lab(tech, 'POST', '/qc/runs', { instrumentId: astmId, materialId: m.id, value: Number(m.targetMean) })).status).toBe(201);
  }, 180_000);
  afterAll(async () => { for (const f of gated) await releaseDevGate(ops, f).catch(() => undefined); });

  it('the Lab director registers the devices and a gateway; the REAL agent enrols with a one-time code and runs the simulated analyzers through every failure path, nothing dead-lettered', async () => {
    for (const [id, body] of [[astmId, { connection: { transport: 'TCP_LISTEN', host: '10.20.0.4', port: 5000, framing: 'lowlevel', hostQuery: 'QUERY' }, credentialRef: 'env://LAB_ASTM_1_PASSWORD' }], [hl7Id, { connection: { transport: 'TCP_LISTEN', host: '10.20.0.5', port: 2575 } }]] as const) {
      const r = await lab(director, 'PUT', `/analyzers/instruments/${id}/connection`, body); expect(r.status, JSON.stringify(r.body)).toBe(200);
    }
    expect((await lab(director, 'PUT', `/analyzers/instruments/${astmId}/connection`, { connection: { transport: 'TCP_LISTEN', host: '10.20.0.4', port: 5000 }, credentialRef: 'plain-password-not-a-ref' })).status, 'a device credential is a reference only').toBeGreaterThanOrEqual(400);
    const g = await lab(director, 'POST', '/analyzers/gateways', { labId: (await q('kiorly_lab', `select "labId" from "Instrument" where id = $1`, [astmId]))[0].labId, name: `XP bench gateway ${sfx} (simulated)` });
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
    const code = (await lab(director, 'POST', `/analyzers/gateways/${g.body.id}/enrolment-codes`, {})).body.code;
    expect(code).toBeTruthy();
    const arg = { apiOrigin: LAB, code, astmId, hl7Id, csvId: hl7Id, a: barcode, b: `XPDGB${sfx}`, c: `XPDGC${sfx}`, d: `XPDGD${sfx}`, e: `XPDGE${sfx}` };
    const labSrc = join(SRC, 'kiorly-lab');
    const { stdout } = await run(process.execPath, [join(labSrc, 'apps/api/test/fixtures/device-gateway-runner.mjs'), JSON.stringify(arg)], { cwd: join(labSrc, 'apps/gateway'), timeout: 120_000, maxBuffer: 4_000_000, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
    const line = stdout.split('\n').find((l) => l.startsWith('RESULT '));
    expect(line, stdout.slice(0, 500)).toBeTruthy();
    o = JSON.parse(line!.slice(7));
    expect(o.error).toBeUndefined();
    expect(o.enrolled).toBe(g.body.id);
    expect(o.hostQuery.some((r: string) => r.startsWith(`O|1|${barcode}||^^^GLU`)), `host query answered from the Lab worklist: ${o.hostQuery.join(' / ')}`).toBe(true);
    expect(o.hostQueryUnknown.at(-1), 'a barcode with no order: no information').toBe('L|1|I');
    expect(o.garbled.frames, 'garbled frame: NAK').toEqual([21]);
    expect(o.resent.frames, 'the device resends and it is accepted').toEqual([6]);
    expect(o.dupSecond).toMatch(/duplicate stored/);
    expect([o.queuedOffline, o.caughtUp, o.hostQueryOffline], 'the Lab line down: queued, answered from the cached worklist, caught up').toEqual([true, true, true]);
    expect(o.deadLetters).toBe(0);
  }, 180_000);

  it('the analyzer value is a PRELIMINARY result (never auto-verified); people validate, sign and release; the ordering Clinic receives the report and the value 92', async () => {
    const r = (await q('kiorly_lab', `select r.id, r."valueNumeric" v, r.status, r.source, r."autoVerified" av from "Result" r join "OrderItem" i on i.id = r."orderItemId" where i."orderId" = $1`, [labOrderId]));
    expect(r.map((x: any) => [Number(x.v), x.status, x.source, x.av]), 'one result from the ASTM analyzer, the resent frame stored once').toEqual([[92, 'ENTERED', 'ANALYZER_ASTM', false]]);
    expect(await count('kiorly_lab', `select 1 from "UnmatchedResult" where "specimenBarcode" = $1`, [`XPDGC${sfx}`]), 'a result the Lab cannot place is held for a person, not dropped').toBe(1);
    expect((await lab(tech, 'POST', `/results/${r[0].id}/tech-validate`, {})).status).toBe(201);
    expect((await lab(signatory, 'POST', `/orders/${labOrderId}/medical-validate`)).status).toBeLessThan(300);
    const rep = await lab(signatory, 'POST', `/orders/${labOrderId}/reports`); expect(rep.status, JSON.stringify(rep.body)).toBe(201);
    expect((await lab(reception, 'POST', `/reports/${rep.body.id}/release`, { channels: ['KIORLY_CLINIC_IMPORT'] })).status).toBe(201);
    const imp = await waitFor('Clinic import', async () => (await q('kiorly', `select status from "LabResultImport" where "orderId" = $1`, [clinicOrderId]))[0], 40_000, 500) as any;
    expect(imp.status).toBe('ACTIVE');
    const vals = await waitFor('Clinic value 92', async () => { const x = await q('kiorly', `select "valueNum" v from "LabResultValue" where "orderId" = $1 and coalesce(withdrawn, false) = false`, [clinicOrderId]); return x.length ? x : undefined; }, 40_000, 500);
    expect(vals.map((x: any) => Number(x.v)), 'the analyzer value, unrounded, reaches the ordering doctor').toEqual([92]);
    expect(await count('kiorly_lab', `select 1 from "OutboxEvent" where target = $1 and "orderingKey" = $2 and status <> 'SENT'`, [`CLINIC:${clientId}`, `order:${labOrderId}`])).toBe(0);
  }, 120_000);
});
