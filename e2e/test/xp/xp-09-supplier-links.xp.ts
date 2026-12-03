import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { opsLogin, q, waitFor } from '../../src/clients.js';
import { KIOREX_API, PHARMACY_API, LAB_API } from '../../src/env.js';
import { recordDevGate, releaseDevGate, setFlag, waitPartnerFlags, lab, labStaff, pharmacy, pharmacyStaff } from '../../src/verticals.js';
import { XP } from '../../src/xp.js';

/**
 * Supplier order links across products (Pharmacy 70c3e1f, contracts 1.43.0; Lab 72815a5, contracts 1.45.0): a SENT purchase order reaches the supplier as a signed,
 * expiring, single-use link, delivered through the REAL Kiorex hub (purpose SUPPLIER_ORDER, the product in hub PRIMARY mode on this private stack). The harness plays the
 * supplier only from what the supplier received: the link is read from the hub's delivered message (Kiorex MESSAGING_MODE=log dev outbox), never re-signed by the harness.
 * Then the supplier opens the read-only page (business data only, no-store) and answers; a second, different answer is refused; the buyer sees the response.
 * Flags ON only on this private stack with DEV-ONLY gate evidence: pharmacy.supplier_order_link, lab.supplier_order_link, the comms_via_hub flags, kiorex.comms_ingress.
 */
const TOKEN_RE = /\/supplier-orders\/(sl1[A-Za-z0-9_-]{20,})/;
const dev = () => fetch(`${KIOREX_API}/dev/messaging/outbox?limit=200`).then((r) => r.json()).then((b: any) => (b.items ?? []) as any[]);
const pub = (base: string, method: string, path: string, body?: unknown) => fetch(`${base}/public/supplier-orders/${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, headers: r.headers, body: await r.json().catch(() => null) }));
/** the token the supplier received: the delivered hub message for this order (the product's own message copy is redacted) */
async function received(what: string, since: number) {
  return waitFor(`supplier message through the hub (${what})`, async () => {
    for (const m of await dev()) {
      const text = JSON.stringify(m);
      if (Date.parse(m.createdAt ?? m.sentAt ?? new Date().toISOString()) < since - 5000) continue;
      const hit = TOKEN_RE.exec(text);
      if (hit) return hit[1]; // newest first: the message sent for this order
    }
    return undefined;
  }, 60_000, 1500);
}

describe.skipIf(!XP)('xp-09 supplier order links through the hub: Pharmacy and Lab', () => {
  let ops = '';
  const flags = ['kiorex.comms_ingress', 'pharmacy.comms_via_hub', 'lab.comms_via_hub', 'pharmacy.supplier_order_link', 'lab.supplier_order_link'];
  const gated: string[] = [];
  beforeAll(async () => {
    ops = (await opsLogin()).accessToken;
    for (const f of flags) { try { await recordDevGate(ops, f); await setFlag(ops, f, 'ON'); gated.push(f); } catch { /* asserted per product below */ } }
    await waitPartnerFlags().catch(() => undefined);
  });
  afterAll(async () => { for (const f of gated) await releaseDevGate(ops, f).catch(() => undefined); });

  it('Pharmacy: a sent purchase order reaches the supplier through the hub as a link; the page shows business data only; ACCEPT is recorded once, another answer is LINK_USED, the buyer sees it', async () => {
    expect(gated, 'pharmacy.supplier_order_link is catalogued at Kiorex and switchable on this private stack').toContain('pharmacy.supplier_order_link');
    const owner = await pharmacyStaff('owner');
    const org = (await q('kiorly_pharmacy', `select id from "Tenant" order by "createdAt" limit 1`))[0].id;
    await q('kiorly_pharmacy', `update "Tenant" set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('commsHub', jsonb_build_object('mode','primary')) where id = $1`, [org]);
    await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ('kiorly-pharmacy', array[$1], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$1]))`, [org]);
    const branchId = (await q('kiorly_pharmacy', `select id from "Branch" where "orgId" = $1 order by "createdAt" limit 1`, [org]))[0].id;
    const tag = randomUUID().slice(0, 6);
    const sup = await pharmacy(owner, 'POST', '/suppliers', { name: `XP Supplier ${tag}`, phone: `0100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`, email: `orders-${tag}@supplier.example` });
    expect(sup.status, JSON.stringify(sup.body)).toBe(201);
    const drugs = await Promise.all([1, 2].map(async (i) => (await pharmacy(owner, 'POST', '/catalogue/drugs', { brandName: `XP Drug ${tag}-${i}`, activeIngredient: `xp-ingredient-${tag}-${i}`, strength: '500 mg', dosageForm: 'tablet', packSize: '20', price: '50.00' })).body));
    expect(drugs.every((d: any) => d?.id), JSON.stringify(drugs)).toBe(true);
    const po = await pharmacy(owner, 'POST', '/purchase-orders', { branchId, supplierId: sup.body.id, lines: [{ drugId: drugs[0].id, qtyOrdered: 10, unitCost: '10.00' }, { drugId: drugs[1].id, qtyOrdered: 4, unitCost: '25.00' }] });
    expect(po.status, JSON.stringify(po.body)).toBe(201);
    const since = Date.now();
    const sent = await pharmacy(owner, 'POST', `/purchase-orders/${po.body.id}/send`, { via: 'WHATSAPP' });
    expect(sent.status, JSON.stringify(sent.body)).toBeLessThan(300);
    expect(Number((await q('kiorly_pharmacy', `select count(*)::int n from "SupplierOrderLink" where "purchaseOrderId" = $1`, [po.body.id]))[0].n), 'with the flag ON, sending issues the link').toBe(1);
    const link = (await q('kiorly_pharmacy', `select status, "expiresAt" from "SupplierOrderLink" where "purchaseOrderId" = $1 order by "createdAt" desc limit 1`, [po.body.id]))[0];
    expect(link.status).toBe('ACTIVE');
    const comm = await waitFor('hub SUPPLIER_ORDER communication', async () => (await q('kiorex_platform', `select id, state, purpose from "Communication" where purpose = 'SUPPLIER_ORDER' and "createdAt" >= (to_timestamp($1 / 1000.0) at time zone 'UTC') /* Prisma timestamps are UTC without zone */ order by "createdAt" desc limit 1`, [since]))[0], 30_000);
    expect(comm.purpose).toBe('SUPPLIER_ORDER');
    const token = await received(po.body.id, since);
    expect(JSON.stringify(await q('kiorly_pharmacy', `select body from "Notification" where "refId" = $1`, [po.body.id])), 'the Pharmacy keeps no usable link').not.toContain(token);
    const v = await pub(PHARMACY_API, 'GET', token);
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    expect(v.headers.get('cache-control')).toBe('no-store');
    expect(v.body.lines).toHaveLength(2);
    expect(JSON.stringify(v.body)).not.toMatch(/patient|prescription|customer|national/i);
    const key = `xp-acc-${tag}`;
    const [a, b] = await Promise.all([pub(PHARMACY_API, 'POST', `${token}/responses`, { idempotencyKey: key, action: 'ACCEPT' }), pub(PHARMACY_API, 'POST', `${token}/responses`, { idempotencyKey: key, action: 'ACCEPT' })]);
    expect([a.status, b.status], JSON.stringify([a.body, b.body])).toEqual([200, 200]);
    expect([a.body.status, b.body.status].sort()).toEqual(['DUPLICATE', 'RECORDED']);
    const other = await pub(PHARMACY_API, 'POST', `${token}/responses`, { idempotencyKey: `xp-dec-${tag}`, action: 'DECLINE', reason: 'changed my mind (synthetic)' });
    expect([other.status, other.body?.code]).toEqual([409, 'LINK_USED']);
    expect(Number((await q('kiorly_pharmacy', `select count(*)::int n from "SupplierOrderResponse" where "purchaseOrderId" = $1`, [po.body.id]))[0].n)).toBe(1);
    const buyer = await pharmacy(owner, 'GET', `/purchase-orders/${po.body.id}/supplier-link`);
    expect(buyer.status, JSON.stringify(buyer.body)).toBe(200);
    expect(JSON.stringify(buyer.body)).toMatch(/ACCEPT/);
    expect((await pub(PHARMACY_API, 'GET', token.slice(0, -2) + (token.endsWith('A') ? 'BB' : 'AA'))).status, 'a tampered link is refused').toBeGreaterThanOrEqual(400);
  });

  it('Lab: a sent purchase order (whole units) reaches the supplier through the hub as a link (lab.supplier_order); the supplier accepts once; another answer is LINK_USED', async () => {
    expect(gated, 'lab.supplier_order_link is catalogued at Kiorex and switchable on this private stack').toContain('lab.supplier_order_link');
    const owner = await labStaff('owner');
    const org = (await q('kiorly_lab', `select id from "Tenant" where slug = 'demo-lab'`))[0].id;
    await q('kiorly_lab', `insert into "ConfigEntry"(id, "orgId", key, value, level, scope, "updatedAt") values ($1,$2,'comms_hub.mode','"primary"'::jsonb,'org',$2, now()) on conflict do nothing`, [`xp_cfg_sup_${randomUUID().slice(0, 6)}`, org]).catch(async () => q('kiorly_lab', `update "ConfigEntry" set value = '"primary"'::jsonb where "orgId" = $1 and key = 'comms_hub.mode'`, [org]));
    await q('kiorex_platform', `insert into "CommsProductConfig"(product, "orgIds", "updatedAt") values ('kiorly-lab', array[$1], now()) on conflict (product) do update set "orgIds" = array(select distinct unnest("CommsProductConfig"."orgIds" || array[$1]))`, [org]);
    const tag = randomUUID().slice(0, 6);
    const s = await lab(owner, 'POST', '/inventory/suppliers', { name: `XP Reagents ${tag}`, email: `orders-${tag}@supplier.example`, phone: `+20100${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}` });
    expect(s.status, JSON.stringify(s.body)).toBeLessThan(300);
    const items = await Promise.all([0, 1].map(async (i) => (await lab(owner, 'POST', '/inventory/items', { code: `XP${tag}${i}`, name: `XP reagent ${tag}.${i}`, unit: 'box' })).body));
    const po = await lab(owner, 'POST', '/inventory/purchase-orders', { supplierId: s.body.id, expectedAt: '2027-01-15', lines: items.map((it: any, i: number) => ({ itemId: it.id, qty: [10, 2][i], unitCost: 125.5 })) });
    expect(po.status, JSON.stringify(po.body)).toBeLessThan(300);
    expect((await lab(owner, 'POST', `/inventory/purchase-orders/${po.body.id}/send`)).status).toBe(201);
    const since = Date.now();
    const iss = await lab(owner, 'POST', `/inventory/purchase-orders/${po.body.id}/supplier-link`, {});
    expect(iss.status, JSON.stringify(iss.body)).toBe(201);
    const comm = await waitFor('hub SUPPLIER_ORDER communication (Lab)', async () => (await q('kiorex_platform', `select purpose, "templateKey" from "Communication" where purpose = 'SUPPLIER_ORDER' and "templateKey" = 'lab.supplier_order' and "createdAt" >= (to_timestamp($1 / 1000.0) at time zone 'UTC') /* Prisma timestamps are UTC without zone */`, [since]))[0], 30_000);
    expect(comm.templateKey).toBe('lab.supplier_order');
    const token = await received(po.body.id, since);
    const v = await pub(LAB_API, 'GET', token);
    expect(v.status, JSON.stringify(v.body)).toBe(200);
    expect(v.body.lines).toHaveLength(2);
    const a = await pub(LAB_API, 'POST', `${token}/responses`, { idempotencyKey: `xp-lacc-${tag}`, action: 'ACCEPT' });
    expect([a.status, a.body?.status], JSON.stringify(a.body)).toEqual([200, 'RECORDED']);
    const other = await pub(LAB_API, 'POST', `${token}/responses`, { idempotencyKey: `xp-ldec-${tag}`, action: 'DECLINE', reason: 'synthetic' });
    expect([other.status, other.body?.code]).toEqual([409, 'LINK_USED']);
  });
});
