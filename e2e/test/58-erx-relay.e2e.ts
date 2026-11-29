import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomUUID, createHmac } from 'node:crypto';
import { kiorly, staffLogin, q, waitFor, sleep } from '../src/clients.js';
import { pharmacy, pharmacyStaff } from '../src/verticals.js';
import { KIOREX_API, PHARMACY_API, PH_PARTNER, WEBHOOK_SECRET } from '../src/env.js';

/**
 * eRx relay, REAL end to end on the private stack (`scripts/rx-relay-stack.sh up`): the real Kiorly Clinic (:3141), a Kiorex API (:4141) and the real Kiorly Pharmacy (:3191), each on its own
 * cloned database of synthetic dev data. Passport is not involved (staff password sign-in; the Kiorex relay needs no patient session).
 *   Clinic outbox --signed--> Kiorex /webhooks/kiorly --relay (outbox, retries, dead letter)--signed--> Pharmacy /webhooks/kiorex
 * Nothing here is faked: the events are what the Clinic really emits, the signature is the real partner-webhook scheme, the pharmacy is the real service.
 */
const STACK = !!process.env.E2E_RX_RELAY_STACK && !!process.env.E2E_KIOREX_URL?.includes(':4141');
const d = STACK ? describe : describe.skip; // never against the shared stack: it does not carry this build
const ROOT = new URL('../..', import.meta.url).pathname;
const REG = 'pr_pharmacy_dev';
/** The partner-webhook scheme of kiorex-contracts (`signWebhook`): sha256=hex(HMAC(secret, `${ts}.${body}`)), unix seconds. The e2e package carries no contracts dependency, so the scheme is spelled out here. */
function signWebhook(i: { secret: string; body: string; eventType: string; eventId: string; clientKey?: string }) {
  const ts = String(Math.floor(Date.now() / 1000));
  const headers: Record<string, string> = { 'X-Kiorly-Timestamp': ts, 'X-Kiorly-Signature': `sha256=${createHmac('sha256', i.secret).update(`${ts}.${i.body}`).digest('hex')}`, 'X-Kiorly-Event': i.eventType, 'X-Kiorly-Event-Id': i.eventId };
  if (i.clientKey) headers['X-Kiorly-Client-Key'] = i.clientKey;
  return { headers };
}

d('58. eRx relay: Clinic prescription events reach the bound pharmacy (real Clinic, Kiorex, Pharmacy)', () => {
  let staff = ''; let owner = ''; let pharmacist = ''; let clinicId = ''; let tenantId = ''; let patientId = ''; let doctorId = '';
  let drugId = ''; let branchId = '';
  const tag = randomUUID().slice(0, 6);
  const INGREDIENT = 'Paracetamol 500 mg'; // what a free-text Clinic drug travels as (no catalogue ingredient); the stocked product carries the same text so the pharmacy's ingredient safety rule passes

  // ───────── helpers
  const relayRows = (encounterId: string) => q('kiorex_platform', `select id, type, status, "targetKey", attempts, "lastError", outcome, "eventId", "prescriptionId", "envelopeEnc" is not null as held from "RxRelayDelivery" where "encounterId" = $1 order by seq`, [encounterId]);
  const rxRow = async (ref: string) => (await q('kiorly_pharmacy', `select id, status, source, "erxState", "needsReview", "reviewReason", "sourceRxRef", "supersededByRef" from "Prescription" where "sourceRxRef" = $1`, [ref]))[0];
  async function visit(label: string) {
    const enc = await kiorly(staff, 'POST', '/encounters', { clinicId, patientId, visitType: `Relay ${label}`, chiefComplaint: 'headache' });
    expect(enc.status, JSON.stringify(enc.body)).toBe(201);
    return enc.body.id as string;
  }
  async function prescribe(encId: string, drugName = 'Paracetamol 500 mg') {
    expect((await kiorly(staff, 'PATCH', `/encounters/${encId}`, { subjective: 'headache', assessment: 'tension headache', plan: 'rest and fluids' })).status).toBe(200);
    expect((await kiorly(staff, 'POST', `/encounters/${encId}/diagnoses`, { icd10Code: 'G44.2', descriptionEn: 'Tension-type headache', isPrimary: true })).status).toBe(201);
    const m = await kiorly(staff, 'POST', `/encounters/${encId}/medications`, { drugName, dosage: '1 tablet', frequency: 'three times a day', duration: '3 days', quantity: 9, quantityUnit: 'tablet' });
    expect(m.status, JSON.stringify(m.body)).toBe(201);
  }
  const finalize = async (encId: string) => { const r = await kiorly(staff, 'POST', `/encounters/${encId}/finalize`); expect(r.status, JSON.stringify(r.body)).toBe(201); };
  const handoff = async (encId: string) => { const r = await kiorly(staff, 'POST', `/encounters/${encId}/prescription/handoff`); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body; };
  const bindPharmacy = (encId: string) => q('kiorex_platform', `insert into "RxPharmacyBinding"(id, "clinicId", "encounterId", "registrationId", source, "createdAt") values ($1,$2,$3,$4,'CHOSEN', now()) on conflict do nothing`, [`b_${randomUUID()}`, clinicId, encId, REG]);
  const stack = (cmd: string) => execFileSync(`${ROOT}e2e/scripts/rx-relay-stack.sh`, [cmd], { stdio: 'ignore', timeout: 150_000 });
  /** A free-text Clinic drug travels as the line's name (no catalogue ingredient), so the pharmacist binds the stocked product to the prescribed line explicitly, as in daily use. */
  const draft = async (rxId: string) => {
    const lines = (await pharmacy(pharmacist, 'GET', `/prescriptions/${rxId}`)).body?.lines ?? [];
    return pharmacy(pharmacist, 'POST', '/dispensings', { prescriptionId: rxId, items: [{ drugId, quantity: 3, ...(lines[0]?.id ? { prescriptionLineId: lines[0].id } : {}) }] });
  };
  const validate = async (rxId: string) => { const v = await pharmacy(pharmacist, 'POST', `/prescriptions/${rxId}/validate`); expect(v.body.validated, JSON.stringify(v.body)).toBe(true); };
  /** a signed Kiorly Clinic webhook straight into Kiorex (same scheme the Clinic outbox uses), for the cases a real Clinic cannot be made to produce on demand (a replayed or out-of-order delivery) */
  const clinicWebhook = (type: string, id: string, data: Record<string, unknown>, eventId: string) => {
    const body = JSON.stringify({ eventId, type, aggregateType: 'Prescription', aggregateId: id, target: 'KIOREX', occurredAt: new Date().toISOString(), data });
    const s = signWebhook({ secret: WEBHOOK_SECRET, body, eventType: type, eventId });
    return fetch(`${KIOREX_API}/webhooks/kiorly`, { method: 'POST', headers: { ...s.headers, 'content-type': 'application/json' }, body });
  };

  beforeAll(async () => {
    staff = await staffLogin('kxdev.mona.fahmy@kiorly.dev');
    const u = (await q('kiorly', `select u.id, u."tenantId", c.id as "clinicId" from "User" u join "Clinic" c on c."tenantId" = u."tenantId" where u.email = 'kxdev.mona.fahmy@kiorly.dev' order by c."createdAt" limit 1`))[0];
    doctorId = u.id; tenantId = u.tenantId; clinicId = u.clinicId;
    // PRIVATE database only: the prescriber gate would block an unverified dev doctor (the gate itself is proven in the Clinic's own tests)
    await q('kiorly', `update "Tenant" set "erxRequireVerifiedPrescriber" = 'OFF' where id = $1`, [tenantId]);
    // one synthetic patient of this clinic that agreed to share prescriptions with a pharmacy
    const pr = await kiorly(staff, 'POST', '/patients', { acquisitionChannel: 'WEBSITE_GOOGLE', firstNameEn: 'Relay', lastNameEn: `Tester${tag}`, firstNameAr: 'ريلاي', lastNameAr: `اختبار${tag}`, gender: 'F', dob: '1990-01-01', phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, ...(clinicId ? { homeBranchId: undefined } : {}) });
    expect(pr.status, JSON.stringify(pr.body)).toBe(201);
    patientId = pr.body.id;
    const c = await kiorly(staff, 'PUT', `/patients/${patientId}/record-share-consent`, { consents: [{ scope: 'PRESCRIPTIONS', granted: true }] });
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    // pharmacy: owner stocks one drug that matches the prescription
    owner = await pharmacyStaff('owner'); pharmacist = await pharmacyStaff('pharmacist');
    const s = await pharmacy(owner, 'GET', '/kiorex-orders/settings');
    branchId = s.body.find((x: any) => x.optedIn)?.branchId ?? s.body[0]?.branchId;
    const dr = await pharmacy(owner, 'POST', '/catalogue/drugs', { brandName: `Relay-Para-${tag}`, activeIngredient: INGREDIENT, strength: '500 mg', dosageForm: 'tablet', packSize: '20', rxOnly: true, price: '10.00' });
    expect(dr.status, JSON.stringify(dr.body)).toBe(201);
    drugId = dr.body.id;
    const exp = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    const rc = await pharmacy(owner, 'POST', '/inventory/receipts', { branchId, invoiceNo: `RXR-${tag}`, lines: [{ drugId, lotNumber: `L-${tag}`, expiryDate: exp, quantity: 200, unitCost: '5.00' }] });
    expect(rc.status, JSON.stringify(rc.body)).toBe(201);
  });
  afterAll(async () => { try { stack('start-pharmacy'); } catch { /* already up */ } });

  it('Clinic issue -> Kiorex relay -> Pharmacy receives the signed e-Rx (and only the pharmacy it was bound to)', async () => {
    const enc = await visit('issue');
    await prescribe(enc); await finalize(enc);
    await bindPharmacy(enc);
    const h = await handoff(enc);
    expect(h.handedOff).toBe(true);
    const row = await waitFor('relay delivered Issued', async () => (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionIssued' && r.status === 'SENT'), 40_000);
    expect(row).toMatchObject({ targetKey: REG, outcome: 'acknowledged', held: false }); // payload dropped once acknowledged
    const rx = await waitFor('pharmacy holds the Rx', async () => rxRow(enc), 20_000);
    expect(rx).toMatchObject({ source: 'KIORLY_E_RX', erxState: null });
    await validate(rx.id);
    const dd = await draft(rx.id); expect(dd.status, JSON.stringify(dd.body)).toBe(201); // dispensable
    expect((await q('kiorex_platform', `select count(*)::int n from "RxRelayDelivery" where "eventId" = $1`, [row.eventId]))[0].n).toBe(1);
  });

  it('an unbound prescription is parked at Kiorex and never reaches any pharmacy', async () => {
    const enc = await visit('unbound');
    await prescribe(enc); await finalize(enc);
    await handoff(enc); // no pharmacy chosen
    const row = await waitFor('parked', async () => (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionIssued'), 40_000);
    expect(row).toMatchObject({ status: 'PARKED', targetKey: 'UNBOUND', held: true });
    await sleep(2500);
    expect(await rxRow(enc)).toBeUndefined();
    expect((await q('kiorly_pharmacy', `select count(*)::int n from "InboundEvent" where "eventId" = $1`, [row.eventId]))[0].n).toBe(0);
  });

  it('Clinic cancel -> the pharmacy blocks the prescription (no new dispensing, no validation)', async () => {
    const enc = await visit('cancel');
    await prescribe(enc); await finalize(enc); await bindPharmacy(enc); await handoff(enc);
    const rx = await waitFor('pharmacy holds the Rx', async () => rxRow(enc), 40_000);
    await validate(rx.id);
    const c = await kiorly(staff, 'POST', `/encounters/${enc}/prescription/cancel`, { reason: 'Wrong patient selected', reasonCode: 'ISSUED_IN_ERROR' });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    await waitFor('pharmacy applied the cancel', async () => (await rxRow(enc)).erxState === 'CANCELLED', 40_000);
    const after = await rxRow(enc);
    expect(after).toMatchObject({ status: 'CANCELLED', erxState: 'CANCELLED' });
    const dr = await draft(rx.id);
    expect(dr.status).toBe(409); expect(dr.body.code).toBe('RX_CANCELLED');
    const cancelRow = (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionCancelled');
    expect(cancelRow).toMatchObject({ status: 'SENT', targetKey: REG });
  });

  it('Clinic amend -> the old version is blocked as SUPERSEDED, the re-issued new version is validated and dispensable', async () => {
    const enc = await visit('amend');
    await prescribe(enc); await finalize(enc); await bindPharmacy(enc); await handoff(enc);
    const v1 = await waitFor('v1 at the pharmacy', async () => rxRow(enc), 40_000);
    await validate(v1.id);
    expect((await kiorly(staff, 'POST', `/encounters/${enc}/amend`, { reason: 'Dose corrected' })).status).toBe(201);
    await waitFor('v1 superseded at the pharmacy', async () => (await rxRow(enc)).erxState === 'SUPERSEDED', 40_000);
    const old = await draft(v1.id); expect(old.status).toBe(409); expect(old.body.code).toBe('RX_SUPERSEDED');
    expect((await kiorly(staff, 'PATCH', `/encounters/${enc}`, { plan: 'rest, fluids, corrected dose' })).status).toBe(200); await finalize(enc); await handoff(enc);
    const v2 = await waitFor('v2 at the pharmacy', async () => rxRow(`${enc}:v2`), 40_000);
    expect(v2).toMatchObject({ source: 'KIORLY_E_RX', erxState: null });
    await validate(v2.id);
    const d2 = await draft(v2.id); expect(d2.status, JSON.stringify(d2.body)).toBe(201);
    expect((await rxRow(enc)).erxState).toBe('SUPERSEDED');
    const types = (await relayRows(enc)).map((r: any) => `${r.type}:${r.prescriptionId}:${r.status}`);
    expect(types).toEqual([`PrescriptionIssued:${enc}:SENT`, `PrescriptionSuperseded:${enc}:SENT`, `PrescriptionIssued:${enc}:v2:SENT`]);
  });

  it('duplicate delivery changes nothing: a replayed Clinic event is a Kiorex duplicate, a replayed relay delivery is a pharmacy duplicate', async () => {
    const enc = await visit('dup');
    await prescribe(enc); await finalize(enc); await bindPharmacy(enc); await handoff(enc);
    await waitFor('delivered', async () => rxRow(enc), 40_000);
    const issued = (await q('kiorex_platform', `select "eventId" from "RxRelayDelivery" where "encounterId" = $1 and type = 'PrescriptionIssued'`, [enc]))[0].eventId;
    const stored = (await q('kiorex_platform', `select payload from "WebhookReceipt" where "eventId" = $1`, [issued]))[0];
    expect(stored).toBeTruthy();
    // same Clinic event id again (the signed body is whatever the Clinic sent; the receipt keeps only a redacted copy, so a minimal valid body with the same id is enough to hit the inbox dedupe)
    const again = await clinicWebhook('PrescriptionIssued', enc, { prescriptionId: enc, encounterId: enc, clinicId, patientRef: patientId }, issued);
    expect((await again.json()).status).toBe('DUPLICATE');
    expect((await q('kiorex_platform', `select count(*)::int n from "RxRelayDelivery" where "eventId" = $1`, [issued]))[0].n).toBe(1);
    expect((await q('kiorly_pharmacy', `select count(*)::int n from "Prescription" where "sourceRxRef" = $1`, [enc]))[0].n).toBe(1);
    // a SECOND delivery of the same event straight to the pharmacy (what a crash between the send and the acknowledgement causes): same event id, same signature scheme, the pharmacy answers duplicate
    const ob = (await q('kiorly', `select id, type, "aggregateType", "aggregateId", payload, "createdAt" from "OutboxEvent" where id = $1`, [issued]))[0];
    const body = JSON.stringify({ eventId: ob.id, type: ob.type, aggregateType: ob.aggregateType, aggregateId: ob.aggregateId, target: 'PHARMACY', occurredAt: ob.createdAt.toISOString(), data: ob.payload });
    const sig = signWebhook({ secret: PH_PARTNER.webhookSecret, body, eventType: ob.type, eventId: ob.id, clientKey: PH_PARTNER.key });
    const dup = await fetch(`${PHARMACY_API}/webhooks/kiorex`, { method: 'POST', headers: { ...sig.headers, 'content-type': 'application/json' }, body });
    expect(dup.status).toBe(200);
    expect((await dup.json()).duplicate).toBe(true);
    expect((await q('kiorly_pharmacy', `select count(*)::int n from "Prescription" where "sourceRxRef" = $1`, [enc]))[0].n).toBe(1);
  });

  it('out-of-order delivery: a cancellation that arrives before its PrescriptionIssued is remembered, and the prescription is born cancelled at the pharmacy', async () => {
    const enc = `enc_ooo_${tag}`;
    await bindPharmacy(enc);
    const cancelled = await clinicWebhook('PrescriptionCancelled', enc, { prescriptionId: enc, encounterId: enc, clinicId, patientRef: patientId, version: 1, reasonCode: 'SAFETY', cancelledAt: new Date().toISOString(), cancelledBy: { id: doctorId } }, `ev_ooo_c_${tag}`);
    expect(cancelled.status).toBe(200);
    await waitFor('cancel relayed first', async () => (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionCancelled' && r.status === 'SENT'), 30_000);
    expect((await q('kiorly_pharmacy', `select count(*)::int n from "ErxLifecycleEvent" where "eventId" = $1`, [`ev_ooo_c_${tag}`]))[0].n).toBe(1);
    const issued = await clinicWebhook('PrescriptionIssued', enc, {
      prescriptionId: enc, encounterId: enc, clinicId, patientRef: patientId, prescriberId: doctorId, consentToken: `rsc_${createHmac('sha256', 'x').update(tag).digest('base64url').slice(0, 32)}`, issuedAt: new Date().toISOString(),
      items: [{ activeIngredient: INGREDIENT, strength: '500 mg', quantity: 9, quantitySource: 'PRESCRIBER' }], prescriber: { name: 'Dr Mona Fahmy' },
    }, `ev_ooo_i_${tag}`);
    expect(issued.status).toBe(200);
    const rx = await waitFor('Rx born cancelled', async () => rxRow(enc), 30_000);
    expect(rx).toMatchObject({ status: 'CANCELLED', erxState: 'CANCELLED' });
    const dr = await draft(rx.id); expect(dr.status).toBe(409);
  });

  it('relay failure then recovery: with the pharmacy down the cancellation backs off and retries; when it is back it is delivered and the prescription is blocked', async () => {
    const enc = await visit('outage');
    await prescribe(enc); await finalize(enc); await bindPharmacy(enc); await handoff(enc);
    const rx = await waitFor('delivered', async () => rxRow(enc), 40_000);
    await validate(rx.id);
    stack('stop-pharmacy');
    const c = await kiorly(staff, 'POST', `/encounters/${enc}/prescription/cancel`, { reason: 'Patient changed their mind', reasonCode: 'PATIENT_REQUEST' });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    const failing = await waitFor('relay is retrying', async () => (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionCancelled' && r.status === 'FAILED' && r.attempts >= 2), 60_000);
    expect(failing.lastError).toMatch(/^NETWORK/);
    expect(failing.held).toBe(true); // still holds the payload for the retry
    stack('start-pharmacy');
    const done = await waitFor('delivered after recovery', async () => (await relayRows(enc)).find((r: any) => r.type === 'PrescriptionCancelled' && r.status === 'SENT'), 120_000);
    expect(done.attempts).toBeGreaterThan(2);
    await waitFor('blocked', async () => (await rxRow(enc)).erxState === 'CANCELLED', 20_000);
    const dr = await draft(rx.id); expect(dr.status).toBe(409); expect(dr.body.code).toBe('RX_CANCELLED');
  });

  it('what is stored at Kiorex holds ids and codes only: no drug lines, patient name or consent token in the receipt or the relay columns', async () => {
    const rows = await q('kiorex_platform', `select r.*, (select payload from "WebhookReceipt" w where w."eventId" = r."eventId") as receipt from "RxRelayDelivery" r where r."clinicId" = $1`, [clinicId]);
    expect(rows.length).toBeGreaterThan(5);
    for (const r of rows) {
      const flat = JSON.stringify({ ...r, envelopeEnc: undefined });
      expect(flat, r.id).not.toMatch(/paracetamol|rsc_|Relay|Tester|Dr Mona/i);
      if (r.envelopeEnc) expect(r.envelopeEnc).toMatch(/^v1\./);
    }
  });
});
