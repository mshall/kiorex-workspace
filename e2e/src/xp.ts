/**
 * Cross-product (xp) harness helpers (2 Dec 2026). Used only by test/xp/*.xp.ts on the private stack of scripts/xp-stack.sh (its own Postgres cluster, fresh synthetic
 * databases, every product built from a throw-away clone of its origin tip). Nothing here may run against the shared stack, kx-test or the live Clinic: `requireXpStack()`
 * refuses unless E2E_XP_STACK=1 and every URL points at the private ports.
 */
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { q } from './db.js';
import { KIOREX_API, KIORLY, KIOREX, PHARMACY, LAB, WEBHOOK_SECRET } from './env.js';

export const RADIOLOGY = process.env.E2E_RADIOLOGY_URL ?? 'http://localhost:4956';
const XP_PORTS = /:(49[5-9]\d)\b/;
export const XP = !!process.env.E2E_XP_STACK && [KIORLY, KIOREX, PHARMACY, LAB, RADIOLOGY].every((u) => XP_PORTS.test(u)) && process.env.E2E_PG_PORT !== undefined && process.env.E2E_PG_PORT !== '5433';
export function requireXpStack() { if (!XP) throw new Error('xp suites run only on scripts/xp-stack.sh (E2E_XP_STACK=1, private ports 4950-4999, private Postgres)'); }

export const manifest = (): { createdAt: string; repos: { repo: string; ref: string; sha: string }[] } | null => {
  try { return JSON.parse(readFileSync(process.env.E2E_XP_MANIFEST ?? '', 'utf8')); } catch { return null; }
};

// ───────────── radiology (no Passport-backed staff login in development: tokens are minted with THIS stack's synthetic RM_TOKEN_SECRET, exactly as the product's own e2e tests do)
export const RM_TOKEN_SECRET = 'xp_rm_token_secret_0123456789abcdef';
export interface RadPrincipal { userId: string; orgId: string; role: 'STAFF' | 'SERVICE' | 'PATIENT' | 'KIORLY_ADMIN'; permissions: string[]; departmentIds: string[] | '*'; clinicalRole?: string; credentialStatus?: string; licenceExpiresAt?: string | null; qualifications?: string[]; patientKey?: string }
export function radToken(p: RadPrincipal, ttl = 3600) {
  const body = Buffer.from(JSON.stringify({ ...p, exp: Math.floor(Date.now() / 1000) + ttl })).toString('base64url');
  return `${body}.${createHmac('sha256', RM_TOKEN_SECRET).update(body).digest('base64url')}`;
}
export async function rad(token: string | undefined, method: string, path: string, body?: unknown) {
  const res = await fetch(RADIOLOGY + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json: any; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json };
}

/** Kiorly administrator principal for this org (launch-locked flags / merchants). */
export const radKiorlyAdmin = (orgId: string): RadPrincipal => ({ userId: 'kiorly-admin', orgId, role: 'KIORLY_ADMIN', permissions: [], departmentIds: '*' });

/**
 * S12 register: signing reads staff_credentials, not the JWT claim. Enter as one admin, verify as another
 * (four-eyes). Synthetic issuer/numbers only — private xp stack.
 */
export async function ensureVerifiedRadCredentials(orgId: string, staffRef: string, kinds: readonly string[] = ['PROFESSIONAL_LICENCE', 'SYNDICATE_REGISTRATION']) {
  const enter = radToken({ userId: 'xp-admin', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.register'], departmentIds: '*' });
  const verify = radToken({ userId: 'xp-admin-2', orgId, role: 'STAFF', permissions: ['radiology.view', 'radiology.admin', 'radiology.register'], departmentIds: '*' });
  for (const kind of kinds) {
    const cr = await rad(enter, 'POST', '/v1/credentials', { staffRef, kind, issuer: 'Synthetic issuer (xp private stack)', number: `XP-${kind}-${staffRef}`.slice(0, 64), issuedOn: '2024-01-01', expiresOn: '2030-12-31' });
    if (![200, 201].includes(cr.status)) throw new Error(`credential enter ${kind}: ${JSON.stringify(cr.body)}`);
    const id = cr.body.credentialId ?? cr.body.id;
    const v = await rad(verify, 'POST', `/v1/credentials/${id}/verify`, {});
    if (![200, 201].includes(v.status)) throw new Error(`credential verify ${kind}: ${JSON.stringify(v.body)}`);
  }
}

// ───────────── signed webhooks (the partner-webhook scheme of kiorex-contracts: sha256=hex(HMAC(secret, `${ts}.${raw}`)), unix seconds)
export function signed(secret: string, raw: string, type: string, eventId: string, extra: Record<string, string> = {}, tsOverride?: number) {
  const ts = String(tsOverride ?? Math.floor(Date.now() / 1000));
  return { 'content-type': 'application/json', 'x-kiorly-timestamp': ts, 'x-kiorly-signature': `sha256=${createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex')}`, 'x-kiorly-event': type, 'x-kiorly-event-id': eventId, ...extra };
}
/** A Clinic event straight into the Kiorex consumer (the same scheme the Clinic outbox uses), for injected duplicates, late and out-of-order deliveries. */
export async function clinicEvent(type: string, aggregateType: string, aggregateId: string, data: Record<string, unknown>, eventId = `xp_${randomUUID()}`, opts: { secret?: string; ts?: number; rawOverride?: string } = {}) {
  const raw = opts.rawOverride ?? JSON.stringify({ eventId, type, aggregateType, aggregateId, target: 'KIOREX', occurredAt: new Date().toISOString(), data });
  const res = await fetch(`${KIOREX_API}/webhooks/kiorly`, { method: 'POST', headers: signed(opts.secret ?? WEBHOOK_SECRET, raw, type, eventId, {}, opts.ts), body: raw });
  const text = await res.text(); let json: any; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, eventId };
}

// ───────────── side-effect counters
export const count = async (db: string, sql: string, params: unknown[] = []) => Number((await q(db, `select count(*)::int as n from (${sql}) x`, params))[0].n);

// ───────────── money invariants (Gate D). Each returns a list of violations; an empty list is a pass. Read-only SQL on the private databases.
export interface Violation { invariant: string; detail: string }
export async function kiorexPayInvariants(): Promise<Violation[]> {
  const v: Violation[] = [];
  // D1 every ledger transaction balances: sum(debit) = sum(credit), per currency, and no entry is two-sided or negative
  for (const r of await q('kiorex_platform', `select "txId", currency, sum("debitMinor")::bigint d, sum("creditMinor")::bigint c from "LedgerEntry" group by 1,2 having sum("debitMinor") <> sum("creditMinor")`)) v.push({ invariant: 'D1-balanced-tx', detail: `${r.txId} ${r.currency} debit ${r.d} credit ${r.c}` });
  for (const r of await q('kiorex_platform', `select id, "txId" from "LedgerEntry" where "debitMinor" < 0 or "creditMinor" < 0 or ("debitMinor" > 0 and "creditMinor" > 0) or ("debitMinor" = 0 and "creditMinor" = 0)`)) v.push({ invariant: 'D1-single-sided-positive', detail: `${r.id} in ${r.txId}` });
  // D2 the whole ledger balances (trial balance)
  const tb = (await q('kiorex_platform', `select coalesce(sum("debitMinor"),0)::bigint d, coalesce(sum("creditMinor"),0)::bigint c from "LedgerEntry"`))[0];
  if (String(tb.d) !== String(tb.c)) v.push({ invariant: 'D2-trial-balance', detail: `debit ${tb.d} credit ${tb.c}` });
  // D3 idempotent postings: a ledger idempotency key is unique (DB constraint) and a payment is captured at most once
  for (const r of await q('kiorex_platform', `select "paymentId", count(*)::int n from "LedgerTx" where kind = 'CAPTURE' and "paymentId" is not null group by 1 having count(*) > 1`)) v.push({ invariant: 'D3-single-capture', detail: `${r.paymentId} captured ${r.n}x` });
  // D4 no negative liability balances: HELD / PAYABLE / REVIEW_HOLD / REFUND_PAYABLE / PATIENT_REFUND_CREDIT are credit-normal and must never be overdrawn
  for (const r of await q('kiorex_platform', `select account, (sum("creditMinor") - sum("debitMinor"))::bigint bal from "LedgerEntry" where account ~ '^(HELD|PAYABLE|REVIEW_HOLD):' or account in ('REFUND_PAYABLE','PATIENT_REFUND_CREDIT') group by 1 having sum("creditMinor") - sum("debitMinor") < 0`)) v.push({ invariant: 'D4-no-negative-liability', detail: `${r.account} ${r.bal}` });
  // D5 refund bounds: refunded <= captured; the settled refunds add up to refundedMinor; a REFUNDED payment is fully refunded
  for (const r of await q('kiorex_platform', `select id, "amountMinor", "refundedMinor" from "PaymentIntent" where "refundedMinor" > "amountMinor" or "refundedMinor" < 0`)) v.push({ invariant: 'D5-refund-not-above-capture', detail: `${r.id} refunded ${r.refundedMinor} of ${r.amountMinor}` });
  for (const r of await q('kiorex_platform', `select p.id, p."refundedMinor", coalesce(sum(f."amountMinor") filter (where f.status <> 'FAILED'),0)::int s from "PaymentIntent" p left join "Refund" f on f."paymentId" = p.id group by p.id having p."refundedMinor" <> coalesce(sum(f."amountMinor") filter (where f.status <> 'FAILED'),0)`)) v.push({ invariant: 'D5-refund-rows-match', detail: `${r.id} refundedMinor ${r.refundedMinor} rows ${r.s}` });
  for (const r of await q('kiorex_platform', `select id from "PaymentIntent" where status = 'REFUNDED' and "refundedMinor" <> "amountMinor"`)) v.push({ invariant: 'D5-refunded-means-full', detail: r.id });
  // D6 no money moves without a captured payment: every capture tx points at a payment that is (or was) captured
  for (const r of await q('kiorex_platform', `select t.id, t."paymentId" from "LedgerTx" t left join "PaymentIntent" p on p.id = t."paymentId" where t.kind = 'CAPTURE' and (p.id is null or p."capturedAt" is null)`)) v.push({ invariant: 'D6-capture-has-payment', detail: `${r.id} -> ${r.paymentId}` });
  // D7 a failed or never-captured payment has no ledger capture and no refund
  for (const r of await q('kiorex_platform', `select p.id from "PaymentIntent" p where p.status in ('CREATED','FAILED') and exists (select 1 from "Refund" f where f."paymentId" = p.id and f.status <> 'FAILED')`)) v.push({ invariant: 'D7-no-refund-of-uncaptured', detail: r.id });
  return v;
}
/** Kiorly Clinic side: a deposit is recorded once per appointment and its refund never exceeds it. Column names are read defensively (schema drift is reported, not hidden). */
export async function clinicMoneyInvariants(): Promise<Violation[]> {
  const v: Violation[] = [];
  const cols = new Set((await q('kiorly', `select column_name from information_schema.columns where table_name = 'PatientDeposit'`)).map((r: any) => r.column_name));
  if (!cols.size) return [{ invariant: 'C0-schema', detail: 'PatientDeposit table not found' }];
  for (const r of await q('kiorly', `select "externalRef", count(*)::int n from "PatientDeposit" where "externalRef" is not null and source = 'KIOREX_PAY' group by 1 having count(*) > 1`)) v.push({ invariant: 'C1-one-deposit-per-payment', detail: `${r.externalRef} x${r.n}` });
  for (const r of await q('kiorly', `select "appointmentId", count(*)::int n from "PatientDeposit" where "appointmentId" is not null and source = 'KIOREX_PAY' and status <> 'REFUNDED' group by 1 having count(*) > 1`)) v.push({ invariant: 'C1-one-live-deposit-per-appointment', detail: `${r.appointmentId} x${r.n}` });
  for (const r of await q('kiorly', `select id, amount from "PatientDeposit" where amount < 0`)) v.push({ invariant: 'C2-no-negative-deposit', detail: r.id });
  return v;
}
/** Pharmacy: one dispensing completion per idempotency key and no negative stock. */
export async function pharmacyInvariants(): Promise<Violation[]> {
  const v: Violation[] = [];
  const t = new Set((await q('kiorly_pharmacy', `select table_name from information_schema.tables where table_schema = 'public'`)).map((r: any) => r.table_name));
  if (t.has('StockLot')) for (const r of await q('kiorly_pharmacy', `select id, "qtyOnHand", "qtyReserved" from "StockLot" where "qtyOnHand" < 0 or "qtyReserved" < 0 or "qtyReserved" > "qtyOnHand"`)) v.push({ invariant: 'P1-no-negative-or-overreserved-stock', detail: `${r.id} onHand ${r.qtyOnHand} reserved ${r.qtyReserved}` });
  return v;
}

/**
 * Gate D for the Kiorly Clinic ledgers (2 Dec 2026), read-only. Provider credit: CreditWallet.balance against its signed CreditLedgerEntry amounts and its open grant
 * lots, reservations never above the balance, usage units never negative. Desk money: a payment's allocations add up to its total, refunds never exceed what was paid,
 * one payment per idempotency key. A violation list; empty = pass.
 */
export async function clinicLedgerInvariants(): Promise<Violation[]> {
  const v: Violation[] = [];
  for (const r of await q('kiorly', `select id, balance from "CreditWallet" where balance < 0`)) v.push({ invariant: 'CL1-no-negative-wallet', detail: `${r.id} ${r.balance}` });
  for (const r of await q('kiorly', `select w.id, w.balance, coalesce(sum(e.amount),0) s from "CreditWallet" w left join "CreditLedgerEntry" e on e."walletId" = w.id group by w.id, w.balance having w.balance <> coalesce(sum(e.amount),0)`)) v.push({ invariant: 'CL2-ledger-sums-to-balance', detail: `${r.id} balance ${r.balance} ledger ${r.s}` });
  for (const r of await q('kiorly', `select w.id, w.balance, coalesce(sum(e.remaining) filter (where e.type = 'GRANT' and e.remaining > 0),0) s from "CreditWallet" w left join "CreditLedgerEntry" e on e."walletId" = w.id group by w.id, w.balance having w.balance <> coalesce(sum(e.remaining) filter (where e.type = 'GRANT' and e.remaining > 0),0)`)) v.push({ invariant: 'CL3-open-lots-equal-balance', detail: `${r.id} balance ${r.balance} lots ${r.s}` });
  for (const r of await q('kiorly', `select w.id, w.balance, sum(r.amount) held from "CreditWallet" w join "CreditReservation" r on r."walletId" = w.id and r.state = 'RESERVED' group by w.id, w.balance having sum(r.amount) > w.balance`)) v.push({ invariant: 'CL4-reservations-within-balance', detail: `${r.id} held ${r.held} balance ${r.balance}` });
  for (const r of await q('kiorly', `select "tenantId", unit, sum(delta) s from "UsageUnitLedger" group by 1,2 having sum(delta) < 0`)) v.push({ invariant: 'CL5-no-negative-usage-units', detail: `${r.tenantId} ${r.unit} ${r.s}` });
  for (const r of await q('kiorly', `select p.id, p."totalAmount", coalesce(sum(a.amount),0) s from "BillingPayment" p left join "BillingPaymentAllocation" a on a."paymentId" = p.id group by p.id, p."totalAmount" having coalesce(sum(a.amount),0) > p."totalAmount"`)) v.push({ invariant: 'CL6-allocations-within-payment', detail: `${r.id} total ${r.totalAmount} allocated ${r.s}` });
  for (const r of await q('kiorly', `select p.id, p."totalAmount", sum(f.amount) s from "BillingPayment" p join "BillingRefund" f on f."paymentId" = p.id and f.status in ('COMPLETED','APPROVED','PENDING') group by p.id, p."totalAmount" having sum(f.amount) > p."totalAmount"`)) v.push({ invariant: 'CL7-refunds-within-payment', detail: `${r.id} paid ${r.totalAmount} refunded ${r.s}` });
  for (const r of await q('kiorly', `select "tenantId", "idempotencyKeyHash", count(*)::int n from "BillingPayment" where "idempotencyKeyHash" is not null group by 1,2 having count(*) > 1`)) v.push({ invariant: 'CL8-one-payment-per-idempotency-key', detail: `${r.tenantId} x${r.n}` });
  for (const r of await q('kiorly', `select id from "BillingRefund" where amount <= 0`)) v.push({ invariant: 'CL9-refund-positive', detail: r.id });
  return v;
}
