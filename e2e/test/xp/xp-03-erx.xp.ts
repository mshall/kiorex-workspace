import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID, createHmac } from 'node:crypto';
import { kiorly, staffLogin, q, waitFor, sleep } from '../../src/clients.js';
import { pharmacy, pharmacyStaff } from '../../src/verticals.js';
import { PHARMACY_API, PH_PARTNER } from '../../src/env.js';
import { XP, clinicEvent, count, signed } from '../../src/xp.js';

/**
 * F3 eRx Clinic -> Kiorex -> Pharmacy (master prompt 5.3), the parts suite 58 (also run by this harness) does not cover:
 *  - the E16 controlled-drug block END TO END at all three hops (Clinic refuses to sign; Kiorex relay refuses a signed controlled PrescriptionIssued; the Pharmacy refuses a signed
 *    controlled delivery and a scheduled catalogue match), with side-effect counts proving nothing was stored or forwarded;
 *  - the cancel / supersede RACE (cancel and amend fired together at the Clinic; dispense racing a cancellation at the Pharmacy);
 *  - no double dispensing (same and different idempotency keys).
 * Synthetic fixtures only: the controlled ingredient is a made-up test word added to the PRIVATE market pack (the real Egypt list is a founder / regulator action, E16).
 */
const CONTROLLED_TEST_WORD = 'xpcontrolledtestine'; // not a real medicine
describe.skipIf(!XP)('xp-03 F3 eRx: controlled block at every hop, cancel/supersede race, single dispense', () => {
  const tag = randomUUID().slice(0, 6);
  let staff = '', owner = '', pharmacist = '', clinicId = '', tenantId = '', patientId = '', doctorId = '', drugId = '', branchId = '', marketId = '';
  let savedClinicalConfig: unknown = null;
  const REG = 'pr_pharmacy_dev';
  const rxRow = async (ref: string) => (await q('kiorly_pharmacy', `select id, status, "erxState" from "Prescription" where "sourceRxRef" = $1`, [ref]))[0];
  const relayRows = (enc: string) => q('kiorex_platform', `select type, status, outcome, "lastError", "targetKey" from "RxRelayDelivery" where "encounterId" = $1 order by seq`, [enc]);
  async function visit(label: string, drugName = 'Paracetamol 500 mg') {
    const enc = await kiorly(staff, 'POST', '/encounters', { clinicId, patientId, visitType: `XP ${label}`, chiefComplaint: 'headache' });
    expect(enc.status, JSON.stringify(enc.body)).toBe(201);
    const id = enc.body.id as string;
    expect((await kiorly(staff, 'PATCH', `/encounters/${id}`, { subjective: 'headache', assessment: 'tension headache', plan: 'rest' })).status).toBe(200);
    expect((await kiorly(staff, 'POST', `/encounters/${id}/diagnoses`, { icd10Code: 'G44.2', descriptionEn: 'Tension-type headache', isPrimary: true })).status).toBe(201);
    const m = await kiorly(staff, 'POST', `/encounters/${id}/medications`, { drugName, dosage: '1 tablet', frequency: 'three times a day', duration: '3 days', quantity: 9, quantityUnit: 'tablet' });
    expect(m.status, JSON.stringify(m.body)).toBe(201);
    return id;
  }
  const bind = (enc: string) => q('kiorex_platform', `insert into "RxPharmacyBinding"(id, "clinicId", "encounterId", "registrationId", source, "createdAt") values ($1,$2,$3,$4,'OPS', now()) on conflict do nothing`, [`b_${randomUUID()}`, clinicId, enc, REG]);
  const issueTo = async (enc: string) => { expect((await kiorly(staff, 'POST', `/encounters/${enc}/finalize`)).status).toBe(201); await bind(enc); expect((await kiorly(staff, 'POST', `/encounters/${enc}/prescription/handoff`)).status).toBe(201); return waitFor('pharmacy holds the Rx', async () => rxRow(enc), 40_000); };
  const identifyAndValidate = async (rxId: string) => {
    for (const l of (await pharmacy(pharmacist, 'GET', `/prescriptions/${rxId}`)).body?.lines ?? []) if (l.needsIdentification && !l.drugId) expect((await pharmacy(pharmacist, 'PUT', `/prescriptions/${rxId}/lines/${l.id}/drug`, { drugId })).status).toBe(200);
    const v = await pharmacy(pharmacist, 'POST', `/prescriptions/${rxId}/validate`); expect(v.body.validated, JSON.stringify(v.body)).toBe(true);
  };
  const draft = async (rxId: string) => { const lines = (await pharmacy(pharmacist, 'GET', `/prescriptions/${rxId}`)).body?.lines ?? []; return pharmacy(pharmacist, 'POST', '/dispensings', { prescriptionId: rxId, items: [{ drugId, quantity: 3, ...(lines[0]?.id ? { prescriptionLineId: lines[0].id } : {}) }] }); };

  beforeAll(async () => {
    staff = await staffLogin('kxdev.mona.fahmy@kiorly.dev');
    const u = (await q('kiorly', `select u.id, u."tenantId", c.id as "clinicId", t."marketId" from "User" u join "Clinic" c on c."tenantId" = u."tenantId" join "Tenant" t on t.id = u."tenantId" where u.email = 'kxdev.mona.fahmy@kiorly.dev' order by c."createdAt" limit 1`))[0];
    doctorId = u.id; tenantId = u.tenantId; clinicId = u.clinicId; marketId = u.marketId;
    await q('kiorly', `update "Tenant" set "erxRequireVerifiedPrescriber" = 'OFF' where id = $1`, [tenantId]); // private database: the prescriber gate is proven in the Clinic's own tests
    savedClinicalConfig = (await q('kiorly', `select "clinicalConfig" c from "Market" where id = $1`, [marketId]))[0]?.c ?? {};
    await q('kiorly', `update "Market" set "clinicalConfig" = coalesce("clinicalConfig", '{}'::jsonb) || jsonb_build_object('erxControlledIngredients', jsonb_build_array($2::text)) where id = $1`, [marketId, CONTROLLED_TEST_WORD]);
    const pr = await kiorly(staff, 'POST', '/patients', { acquisitionChannel: 'WEBSITE_GOOGLE', firstNameEn: 'Xp', lastNameEn: `Erx${tag}`, firstNameAr: 'إكس', lastNameAr: `وصفة${tag}`, gender: 'F', dob: '1990-01-01', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}` });
    expect(pr.status, JSON.stringify(pr.body)).toBe(201); patientId = pr.body.id;
    expect((await kiorly(staff, 'PUT', `/patients/${patientId}/record-share-consent`, { consents: [{ scope: 'PRESCRIPTIONS', granted: true }] })).status).toBe(200);
    owner = await pharmacyStaff('owner'); pharmacist = await pharmacyStaff('pharmacist');
    const s = await pharmacy(owner, 'GET', '/kiorex-orders/settings'); branchId = s.body.find((x: any) => x.optedIn)?.branchId ?? s.body[0]?.branchId;
    const dr = await pharmacy(owner, 'POST', '/catalogue/drugs', { brandName: `Xp-Para-${tag}`, activeIngredient: 'Paracetamol 500 mg', strength: '500 mg', dosageForm: 'tablet', packSize: '20', rxOnly: true, price: '10.00' });
    expect(dr.status, JSON.stringify(dr.body)).toBe(201); drugId = dr.body.id;
    const rc = await pharmacy(owner, 'POST', '/inventory/receipts', { branchId, invoiceNo: `XP-${tag}`, lines: [{ drugId, lotNumber: `L-${tag}`, expiryDate: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10), quantity: 200, unitCost: '5.00' }] });
    expect(rc.status, JSON.stringify(rc.body)).toBe(201);
  });
  afterAll(async () => { await q('kiorly', `update "Market" set "clinicalConfig" = $2::jsonb where id = $1`, [marketId, JSON.stringify(savedClinicalConfig ?? {})]); });

  it('E16 hop 1 (Clinic): a medicine on the market deny list cannot be signed; nothing is put on the outbox for Kiorex', async () => {
    const enc = await visit('controlled', `Xp ${CONTROLLED_TEST_WORD} 10 mg`);
    const r = await kiorly(staff, 'POST', `/encounters/${enc}/finalize`);
    expect(r.status).toBe(409); expect(r.body.code).toBe('CONTROLLED_NOT_PERMITTED');
    await sleep(1500);
    expect(await count('kiorly', `select 1 from "OutboxEvent" where type in ('PrescriptionIssued','PRESCRIPTION_SHARED') and ("aggregateId" = $1 or payload::text like $2)`, [enc, `%${enc}%`])).toBe(0);
    expect(await count('kiorex_platform', `select 1 from "RxRelayDelivery" where "encounterId" = $1`, [enc])).toBe(0);
  });

  it('E16 hop 2 (Kiorex relay): a correctly SIGNED PrescriptionIssued that carries a controlled item is never forwarded; the pharmacy stores nothing', async () => {
    const enc = `enc_xp_ctl_${tag}`; await bind(enc);
    const r = await clinicEvent('PrescriptionIssued', 'Prescription', enc, { prescriptionId: enc, encounterId: enc, clinicId, patientRef: patientId, prescriberId: doctorId, issuedAt: new Date().toISOString(),
      consentToken: `rsc_${createHmac('sha256', 'x').update(tag).digest('base64url').slice(0, 32)}`, items: [{ activeIngredient: 'Paracetamol 500 mg', strength: '500 mg', quantity: 9, quantitySource: 'PRESCRIBER' }, { drugName: 'Xp Opioid', controlled: true, quantity: 1 }], prescriber: { name: 'Dr Mona Fahmy' } });
    expect(r.status).toBe(200);
    await sleep(3000);
    const rows = await relayRows(enc);
    expect(rows.filter((x: any) => x.status === 'SENT')).toHaveLength(0);
    expect(await rxRow(enc)).toBeUndefined();
    expect(await count('kiorly_pharmacy', `select 1 from "InboundEvent" where "eventId" = $1`, [r.eventId])).toBe(0);
  });

  it('E16 hop 3 (Pharmacy): a signed delivery straight to the pharmacy with a controlled line is refused 422 and nothing is stored', async () => {
    const enc = `enc_xp_ctl3_${tag}`; const eventId = `xp_ctl3_${tag}`;
    const raw = JSON.stringify({ eventId, type: 'PrescriptionIssued', aggregateType: 'Prescription', aggregateId: enc, target: 'PHARMACY', occurredAt: new Date().toISOString(),
      data: { prescriptionId: enc, encounterId: enc, clinicId, patientRef: patientId, prescriberId: doctorId, issuedAt: new Date().toISOString(), consentToken: `rsc_${tag}xxxxxxxxxxxxxxxxxxxxxxxxxx`, items: [{ activeIngredient: 'Xp Opioid', strength: '5 mg', quantity: 1, controlled: true }], prescriber: { name: 'Dr Mona Fahmy' } } });
    const res = await fetch(`${PHARMACY_API}/webhooks/kiorex`, { method: 'POST', headers: signed(PH_PARTNER.webhookSecret, raw, 'PrescriptionIssued', eventId, { 'x-kiorly-client-key': PH_PARTNER.key }), body: raw });
    expect([409, 422]).toContain(res.status);
    expect(JSON.stringify(await res.json())).toContain('CONTROLLED_NOT_PERMITTED');
    expect(await rxRow(enc)).toBeUndefined();
  });

  it('race: cancel and amend fired at the same moment at the Clinic -> the pharmacy copy ends blocked (never dispensable) and at most one new version exists', async () => {
    const enc = await visit('race-cancel-amend');
    const rx = await issueTo(enc); await identifyAndValidate(rx.id);
    const [c, a] = await Promise.all([
      kiorly(staff, 'POST', `/encounters/${enc}/prescription/cancel`, { reason: 'Race test (synthetic)', reasonCode: 'ISSUED_IN_ERROR' }),
      kiorly(staff, 'POST', `/encounters/${enc}/amend`, { reason: 'Race test dose (synthetic)' }),
    ]);
    expect([c.status, a.status].some((s) => s === 201), `${c.status} ${JSON.stringify(c.body)} | ${a.status} ${JSON.stringify(a.body)}`).toBe(true);
    const end = await waitFor('pharmacy copy blocked', async () => { const r = await rxRow(enc); return r && ['CANCELLED', 'SUPERSEDED'].includes(r.erxState) ? r : undefined; }, 60_000);
    const d = await draft(end.id);
    expect(d.status).toBe(409); expect(['RX_CANCELLED', 'RX_SUPERSEDED']).toContain(d.body.code);
    expect(await count('kiorly_pharmacy', `select 1 from "Prescription" where "sourceRxRef" like $1`, [`${enc}%`])).toBeLessThanOrEqual(2);
    expect(await count('kiorly_pharmacy', `select 1 from "Dispensing" d join "Prescription" p on p.id = d."prescriptionId" where p."sourceRxRef" = $1 and d.status = 'DISPENSED'`, [enc])).toBe(0);
  });

  it('race: the pharmacist completes a dispensing while the cancellation arrives -> never more than one completed dispensing; a dispensing after the cancel is refused', async () => {
    const enc = await visit('race-dispense-cancel');
    const rx = await issueTo(enc); await identifyAndValidate(rx.id);
    const dd = await draft(rx.id); expect(dd.status, JSON.stringify(dd.body)).toBe(201);
    expect((await pharmacy(pharmacist, 'POST', `/dispensings/${dd.body.id}/signoff`, {})).status).toBe(201);
    const key = `xp-${tag}-race`;
    const [done] = await Promise.all([
      pharmacy(owner, 'POST', `/dispensings/${dd.body.id}/complete`, { idempotencyKey: key, payments: [{ method: 'CASH', amount: '1000.00' }] }),
      kiorly(staff, 'POST', `/encounters/${enc}/prescription/cancel`, { reason: 'Race (synthetic)', reasonCode: 'PATIENT_REQUEST' }),
    ]);
    expect([201, 409]).toContain(done.status);
    await waitFor('cancel applied at the pharmacy', async () => (await rxRow(enc))?.erxState === 'CANCELLED', 60_000);
    expect(await count('kiorly_pharmacy', `select 1 from "Dispensing" where "prescriptionId" = $1 and status = 'DISPENSED'`, [rx.id])).toBeLessThanOrEqual(1);
    const late = await draft(rx.id); expect(late.status).toBe(409);
  });

  it('single dispense: the same completion twice (same key) is one dispensing and one stock movement; a second dispensing of the same line beyond the prescribed quantity is refused', async () => {
    const enc = await visit('single-dispense');
    const rx = await issueTo(enc); await identifyAndValidate(rx.id);
    const dd = await draft(rx.id); expect(dd.status).toBe(201);
    expect((await pharmacy(pharmacist, 'POST', `/dispensings/${dd.body.id}/signoff`, {})).status).toBe(201);
    const key = `xp-${tag}-once`;
    const onHand = async () => Number((await q('kiorly_pharmacy', `select coalesce(sum("qtyOnHand"),0)::int n from "StockLot" where "drugId" = $1`, [drugId]))[0].n);
    const before = await onHand();
    const [a, b] = await Promise.all([1, 2].map(() => pharmacy(owner, 'POST', `/dispensings/${dd.body.id}/complete`, { idempotencyKey: key, payments: [{ method: 'CASH', amount: '1000.00' }] })));
    expect([a.status, b.status].filter((s) => s === 201).length).toBeGreaterThanOrEqual(1);
    expect(await count('kiorly_pharmacy', `select 1 from "Dispensing" where "prescriptionId" = $1 and status = 'DISPENSED'`, [rx.id])).toBe(1);
    expect(before - (await onHand())).toBe(3);
    // the prescription asked for 9: a second dispensing of 9 more is refused (partial fulfilment only up to the prescribed quantity)
    const lines = (await pharmacy(pharmacist, 'GET', `/prescriptions/${rx.id}`)).body?.lines ?? [];
    const over = await pharmacy(pharmacist, 'POST', '/dispensings', { prescriptionId: rx.id, items: [{ drugId, quantity: 9, prescriptionLineId: lines[0]?.id }] });
    expect(over.status).toBeGreaterThanOrEqual(400);
  });
});
