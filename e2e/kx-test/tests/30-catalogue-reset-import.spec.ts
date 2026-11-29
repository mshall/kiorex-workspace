import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { URLS } from '../lib/hosts';
import { ensureSession, savedLocalStorage, type PersonaName } from '../lib/session';
import { xlsx } from '../lib/xlsx';

/**
 * Catalogue reset and import in Pharmacy (platform release 29 Nov 2026, Pharmacy 0e49bd7) and Lab (22f3738), on the synthetic demo organisations the suite already uses:
 * "Kiorly Demo Pharmacy" (OWNER persona) and "Demo Diagnostics (synthetic)" (OWNER persona). No real organisation exists on kx-test and none is reachable: every call is scoped by the signed-in staff's own organisation.
 *  Pharmacy: CSV and xlsx dry run (writes nothing), apply (idempotent replay), wrong file / bad key refusals, role limits (cashier), reset (confirmation text, own items only, kept counts equal), undo (once), no leak into the national list or the shared seed rows.
 *  Lab: upload + mapping, dry run, apply (invalid rows refused unless skipped, stale hash refused, idempotent replay), xlsx, reset (confirmation, open-orders acknowledgement), undo (once), kept counts equal.
 * Own rows are stable and tagged ("[TEST] KXE2E ...", supplier / test codes KXE2E-*), so a re-run does not grow the data: the Lab test rows are deactivated again at the end (the Pharmacy has no deactivation route: its three tagged items stay).
 * The Pharmacy reset is limited to 3 per hour per pharmacy (RATE_LIMITED): the test then reports a skip with that reason instead of failing.
 * The Lab reset archives the WHOLE demo catalogue for a few seconds and the same test restores it (undo is in a finally block); the counts before and after are compared.
 */
const PH = `${URLS.pharmacy}/api/v1`; const LAB = `${URLS.lab}/api/v1`;
type R = { status: number; body: any; text: string };
const call = async (base: string, token: string | null, method: string, path: string, o: { json?: unknown; raw?: Buffer | string; headers?: Record<string, string> } = {}): Promise<R> => {
  const headers: Record<string, string> = { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(o.json !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.raw !== undefined ? { 'content-type': 'application/octet-stream' } : {}), ...(o.headers ?? {}) };
  const res = await fetch(`${base}${path}`, { method, headers, body: o.json !== undefined ? JSON.stringify(o.json) : o.raw as any });
  const text = await res.text(); let body: any = text; try { body = JSON.parse(text); } catch { /* text */ }
  return { status: res.status, body, text };
};
const tokenOf = (p: PersonaName, key: string) => { const t = savedLocalStorage(p, key); if (!t) throw new Error(`no saved session for ${p}`); return t; };

// ───────────────────────────── Pharmacy ─────────────────────────────
test.describe.serial('Pharmacy catalogue: import (CSV, xlsx), reset, undo', () => {
  let owner = ''; let cashier = ''; let ownOrg = '';
  const tag = String(randomInt(100, 999)); const HEAD = ['name', 'active ingredient', 'strength', 'dosage form', 'pack size', 'price', 'category', 'supplier code'];
  const csvRows = (price: string) => [HEAD, ['[TEST] KXE2E Alpha', 'Paracetamol', '500 mg', 'tablet', '20 tablets', price, 'Analgesics', 'KXE2E-A'], ['[TEST] KXE2E Beta', 'Ibuprofen', '400 mg', 'tablet', '30 tablets', '40.50', 'Analgesics', 'KXE2E-B'], ['', 'Nothing', '1 mg', 'tablet', '10', '5', 'Other', 'KXE2E-BAD']];
  const toCsv = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n') + '\n';
  const xlsxRows = [HEAD, ['[TEST] KXE2E Gamma', 'Amoxicillin', '500 mg', 'capsule', '16 capsules', '62.50', 'Antibiotics', 'KXE2E-C']];
  let base: any; let existing = 0;
  const search = async (q = 'KXE2E') => (await call(PH, owner, 'GET', `/catalogue/drugs?q=${encodeURIComponent(q)}&pageSize=50`)).body.items as Array<{ id: string; orgId: string | null; brandName: string; active: boolean }>;

  test.beforeAll(async ({ browser }) => {
    await ensureSession(browser, 'pharmacyOwner'); await ensureSession(browser, 'pharmacyCashier');
    owner = tokenOf('pharmacyOwner', 'kiorly.token'); cashier = tokenOf('pharmacyCashier', 'kiorly.token');
  });

  test('baseline: the owner sees the demo pharmacy summary; unauthenticated is 401; the cashier is refused (403) on summary, template, dry run and reset', async () => {
    const me = await call(PH, owner, 'GET', '/auth/me'); expect(me.status).toBe(200); ownOrg = me.body.tenant.id; expect(me.body.tenant.name).toBe('Kiorly Demo Pharmacy');
    const s = await call(PH, owner, 'GET', '/catalogue/reset/summary'); expect(s.status).toBe(200); base = s.body;
    expect(base.retentionDays).toBe(30); expect(base.kept.sharedDemoItems).toBeGreaterThan(100); expect(base.canReset).toBe(base.remove.items > 0);
    existing = (await search()).filter((d) => d.orgId === ownOrg).length;
    for (const [m, p] of [['GET', '/catalogue/reset/summary'], ['GET', '/catalogue/import/template'], ['POST', '/catalogue/reset'], ['PUT', '/catalogue/import/preview?name=x.csv']] as const) {
      expect((await call(PH, null, m, p, m === 'POST' ? { json: { confirmText: 'RESET' } } : {})).status, `${m} ${p} unauthenticated`).toBe(401);
    }
    expect((await call(PH, cashier, 'GET', '/catalogue/reset/summary')).status).toBe(403);
    expect((await call(PH, cashier, 'POST', '/catalogue/reset', { json: { confirmText: 'RESET' } })).status).toBe(403);
    expect((await call(PH, cashier, 'PUT', '/catalogue/import/preview?name=x.csv&mode=ADD_NEW', { raw: toCsv(csvRows('25.00')) })).status).toBe(403);
    expect((await call(PH, cashier, 'PUT', '/catalogue/import/apply?name=x.csv&mode=REPLACE', { raw: toCsv(csvRows('25.00')), headers: { 'idempotency-key': `kx-${randomUUID()}` } })).status).toBe(403);
    const tpl = await fetch(`${PH}/catalogue/import/template?format=xlsx`, { headers: { authorization: `Bearer ${owner}` } }); expect(tpl.status).toBe(200); expect((await tpl.arrayBuffer()).byteLength).toBeGreaterThan(500); expect(tpl.headers.get('content-type')).toContain('spreadsheetml');
    const tplCsv = await call(PH, owner, 'GET', '/catalogue/import/template?format=csv'); expect(tplCsv.status).toBe(200); expect(tplCsv.text).toContain('active ingredient');
  });

  test('CSV dry run: 2 valid rows, 1 error row (name empty), auto mapping, NOTHING is written', async () => {
    const r = await call(PH, owner, 'PUT', '/catalogue/import/preview?name=kx-e2e.csv&mode=ADD_AND_UPDATE', { raw: toCsv(csvRows('25.00')) }); expect(r.status, r.text.slice(0, 300)).toBe(200);
    expect(r.body).toMatchObject({ format: 'csv', rowCount: 3, validRows: 2, errorRowCount: 1 }); expect(r.body.issues[0]).toMatchObject({ rowNo: 4, severity: 'ERROR', code: 'MISSING_NAME' });
    expect(r.body.plan.create + r.body.plan.update + r.body.plan.unchanged).toBe(2); expect(r.body.plan.create).toBe(2 - Math.min(existing, 2)); expect(r.body.mapping.brandName).toBe(0);
    expect((await search()).filter((d) => d.orgId === ownOrg).length, 'dry run writes nothing').toBe(existing);
    expect((await call(PH, owner, 'GET', '/catalogue/reset/summary')).body.remove.items).toBe(base.remove.items);
  });

  test('xlsx dry run: a real .xlsx file is read (sheet, headers, auto mapping), writes nothing; unreadable and empty files are refused', async () => {
    const r = await call(PH, owner, 'PUT', '/catalogue/import/preview?name=kx-e2e.xlsx&mode=ADD_NEW', { raw: xlsx('Catalogue', xlsxRows) }); expect(r.status, r.text.slice(0, 300)).toBe(200);
    expect(r.body).toMatchObject({ format: 'xlsx', rowCount: 1, validRows: 1, errorRowCount: 0 }); expect(r.body.headers).toEqual(HEAD);
    expect((await search('KXE2E Gamma')).filter((d) => d.orgId === ownOrg).length).toBe(existing >= 3 ? 1 : 0);
    const empty = await call(PH, owner, 'PUT', '/catalogue/import/preview?name=empty.csv&mode=ADD_NEW', { raw: Buffer.alloc(0) }); expect(empty.status).toBe(400); expect(empty.body.code ?? empty.body.errorCode).toBe('EMPTY_FILE');
    const junk = await call(PH, owner, 'PUT', '/catalogue/import/preview?name=junk.xlsx&mode=ADD_NEW', { raw: Buffer.from('this is not a zip file at all') }); expect(junk.status).toBe(400);
    const badMap = await call(PH, owner, 'PUT', `/catalogue/import/preview?name=kx.csv&mode=ADD_NEW&mapping=${encodeURIComponent('not json')}`, { raw: toCsv(csvRows('25.00')) }); expect(badMap.status).toBe(400); expect(badMap.body.code ?? badMap.body.errorCode).toBe('BAD_MAPPING');
  });

  test('apply: refused with error rows unless skipped (FILE_HAS_ERRORS), bad Idempotency-Key refused; with skipInvalid the CSV imports and a replay with the same key changes nothing', async () => {
    const csv = toCsv(csvRows('25.00')); const q = 'name=kx-e2e.csv&mode=ADD_AND_UPDATE';
    const noKey = await call(PH, owner, 'PUT', `/catalogue/import/apply?${q}&skipInvalid=true`, { raw: csv, headers: { 'idempotency-key': 'short' } }); expect(noKey.status).toBe(400);
    const strict = await call(PH, owner, 'PUT', `/catalogue/import/apply?${q}`, { raw: csv, headers: { 'idempotency-key': `kx-${tag}-${randomUUID()}` } }); expect(strict.status, strict.text.slice(0, 200)).toBe(409); expect(strict.body.code ?? strict.body.errorCode).toBe('FILE_HAS_ERRORS');
    const key = `kx-${tag}-${randomUUID()}`;
    const ok = await call(PH, owner, 'PUT', `/catalogue/import/apply?${q}&skipInvalid=true`, { raw: csv, headers: { 'idempotency-key': key } }); expect(ok.status, ok.text.slice(0, 300)).toBe(200);
    expect(ok.body).toMatchObject({ status: 'COMPLETED', replayed: false, skippedInvalid: 1 }); expect(ok.body.created + ok.body.updated + ok.body.unchanged).toBe(2); expect(ok.body.created).toBe(2 - Math.min(existing, 2));
    const again = await call(PH, owner, 'PUT', `/catalogue/import/apply?${q}&skipInvalid=true`, { raw: csv, headers: { 'idempotency-key': key } }); expect(again.status).toBe(200); expect(again.body).toMatchObject({ replayed: true, runId: ok.body.runId });
    const diff = await call(PH, owner, 'PUT', `/catalogue/import/apply?${q}&skipInvalid=true`, { raw: csv + 'x', headers: { 'idempotency-key': key } }); expect(diff.status).toBe(409); expect(diff.body.code ?? diff.body.errorCode).toBe('IDEMPOTENCY_KEY_REUSED');
    const run = await call(PH, owner, 'GET', `/catalogue/import/runs/${ok.body.runId}`); expect(run.status).toBe(200); expect(run.body.status).toBe('COMPLETED');
    expect((await call(PH, owner, 'GET', `/catalogue/import/runs/by-key/${key}`)).body.runId).toBe(ok.body.runId);
  });

  test('update mode changes a price (UPDATE_EXISTING), xlsx adds the third item, and the items belong to THIS pharmacy only (never shared or national rows)', async () => {
    const price = `${randomInt(100, 900)}.50`;
    const up = await call(PH, owner, 'PUT', '/catalogue/import/apply?name=kx-e2e-update.csv&mode=UPDATE_EXISTING&skipInvalid=true', { raw: toCsv(csvRows(price)), headers: { 'idempotency-key': `kx-${tag}-${randomUUID()}` } }); expect(up.status, up.text.slice(0, 300)).toBe(200); expect(up.body.updated).toBe(1); expect(up.body.created).toBe(0);
    const x = await call(PH, owner, 'PUT', '/catalogue/import/apply?name=kx-e2e.xlsx&mode=ADD_AND_UPDATE', { raw: xlsx('Catalogue', xlsxRows), headers: { 'idempotency-key': `kx-${tag}-${randomUUID()}` } }); expect(x.status, x.text.slice(0, 300)).toBe(200); expect(x.body.created + x.body.unchanged + x.body.updated).toBe(1);
    const items = await search(); const mine = items.filter((d) => /\[TEST\] KXE2E/.test(d.brandName));
    expect(mine.map((d) => d.brandName).sort()).toEqual(['[TEST] KXE2E Alpha', '[TEST] KXE2E Beta', '[TEST] KXE2E Gamma']);
    for (const d of mine) { expect(d.orgId, 'imported rows are the pharmacy\'s own').toBe(ownOrg); expect(d.active).toBe(true); }
    expect(items.filter((d) => d.orgId !== ownOrg && /KXE2E/.test(d.brandName))).toHaveLength(0); // nothing of ours in the shared seed rows
    const ref = await call(PH, owner, 'GET', '/catalogue/reference/drugs?q=KXE2E'); expect(ref.status).toBe(200); expect(ref.body.items).toEqual([]); // nor in the national reference list
    const alpha = (await search('KXE2E Alpha')).find((d: any) => d.orgId === ownOrg) as any; const pr = await call(PH, owner, 'GET', `/catalogue/prices/${alpha.id}`); expect(pr.status, pr.text.slice(0, 200)).toBe(200); expect(JSON.stringify(pr.body)).toContain(price.split('.')[0]!);
  });

  test('reset: wrong confirmation is refused (CONFIRMATION_MISMATCH, nothing archived); the right word archives only the own items; kept counts and the shared / national lists are unchanged; undo restores once; a second undo is refused', async () => {
    const before = (await call(PH, owner, 'GET', '/catalogue/reset/summary')).body; expect(before.remove.items).toBeGreaterThanOrEqual(3); expect(before.canReset).toBe(true);
    const wrong = await call(PH, owner, 'POST', '/catalogue/reset', { json: { confirmText: 'please do it' } }); expect(wrong.status).toBe(400); expect(wrong.body.code ?? wrong.body.errorCode).toBe('CONFIRMATION_MISMATCH');
    expect((await call(PH, owner, 'GET', '/catalogue/reset/summary')).body.remove.items, 'a wrong word archives nothing').toBe(before.remove.items);
    const done = await call(PH, owner, 'POST', '/catalogue/reset', { json: { confirmText: 'reset' } }); // the word is not case sensitive
    if (done.status === 429) test.skip(true, `reset limit reached (3 per hour per pharmacy): ${done.text.slice(0, 120)}`);
    expect(done.status, done.text.slice(0, 300)).toBeLessThan(300); const batchId = done.body.batchId as string; expect(batchId).toBeTruthy();
    try {
      expect(done.body.archived).toBe(before.remove.items); expect(done.body.protectedItems).toBe(before.protected.items);
      const mid = (await call(PH, owner, 'GET', '/catalogue/reset/summary')).body;
      expect(mid.remove.items).toBe(0); expect(mid.kept).toEqual(before.kept); // stock lots, ledger, sales, POs, national list and shared demo rows stay exactly as they were
      expect((await search()).filter((d) => d.orgId === ownOrg && d.active)).toHaveLength(0); // gone from the live catalogue
      expect(mid.batches[0]).toMatchObject({ id: batchId, status: 'ACTIVE', canUndo: true });
      // the import template still works and a fresh dry run now plans creates again (the keys are free)
      const r = await call(PH, owner, 'PUT', '/catalogue/import/preview?name=kx-e2e.csv&mode=ADD_NEW', { raw: toCsv(csvRows('25.00')) }); expect(r.body.plan.create).toBe(2);
    } finally {
      const undo = await call(PH, owner, 'POST', `/catalogue/reset/${batchId}/undo`); expect(undo.status, undo.text.slice(0, 300)).toBeLessThan(300);
      expect(undo.body).toMatchObject({ restored: before.remove.items, conflicts: 0 });
    }
    const after = (await call(PH, owner, 'GET', '/catalogue/reset/summary')).body; expect(after.remove.items).toBe(before.remove.items); expect(after.kept).toEqual(before.kept);
    expect((await search()).filter((d) => d.orgId === ownOrg && d.active).length).toBe(3);
    const twice = await call(PH, owner, 'POST', `/catalogue/reset/${batchId}/undo`); expect(twice.status).toBe(409); expect(twice.body.code ?? twice.body.errorCode).toBe('ALREADY_RESTORED');
    const foreign = await call(PH, owner, 'POST', '/catalogue/reset/nonexistentbatchid000000/undo'); expect(foreign.status).toBe(404); // a batch id of another pharmacy is indistinguishable from an unknown one
    const backup = await fetch(`${PH}/catalogue/reset/backup.csv`, { headers: { authorization: `Bearer ${owner}` } }); expect(backup.status).toBe(200); expect(backup.headers.get('cache-control')).toContain('no-store'); const bt = await backup.text(); expect(bt).toContain('[TEST] KXE2E Alpha'); expect(bt).not.toMatch(/synthetic-eg:/); // own items only, never the shared seed
  });
});

// ───────────────────────────── Lab ─────────────────────────────
test.describe.serial('Lab catalogue: import (CSV, xlsx), reset, undo', () => {
  let owner = ''; let tech = ''; let ownOrg = '';
  const HEAD = ['code', 'name_en', 'name_ar', 'specimen', 'unit', 'price', 'turnaround_minutes', 'section'];
  const rows = [HEAD, ['KXE2E-A', '[TEST] KXE2E Glucose', 'اختبار', 'Serum', 'mg/dL', '30', '60', 'CHEMISTRY'], ['KXE2E-B', '[TEST] KXE2E Urea', '', 'Serum', 'mg/dL', '45', '60', 'CHEMISTRY'], ['', '[TEST] KXE2E bad row', '', 'Serum', '', '10', '60', 'CHEMISTRY']];
  const xrows = [HEAD, ['KXE2E-C', '[TEST] KXE2E Hemoglobin', '', 'Whole blood', 'g/dL', '35', '45', 'HEMATOLOGY']];
  const toCsv = (r: string[][]) => r.map((x) => x.join(',')).join('\n') + '\n';
  const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64');
  let existingCodes: string[] = [];
  const tests = async (search = 'KXE2E') => (await call(LAB, owner, 'GET', `/catalogue/tests?active=false&search=${encodeURIComponent(search)}`)).body as Array<{ id: string; code: string; orgId: string; active: boolean; archivedAt: string | null }>;
  const run = async (filename: string, content: Buffer | string, mode: string, o: { skipInvalid?: boolean; key?: string; hash?: string } = {}) => {
    const up = await call(LAB, owner, 'POST', '/catalogue/bulk-import/runs', { json: { filename, contentBase64: b64(content) } }); expect(up.status, up.text.slice(0, 300)).toBe(201);
    const pv = await call(LAB, owner, 'POST', `/catalogue/bulk-import/runs/${up.body.runId}/preview`, { json: { mode } }); expect(pv.status, pv.text.slice(0, 300)).toBeLessThan(300);
    return { up, pv, apply: async (over: { previewHash?: string; skipInvalid?: boolean; key?: string } = {}) => {
      const r = await call(LAB, owner, 'POST', `/catalogue/bulk-import/runs/${up.body.runId}/apply`, { json: { previewHash: over.previewHash ?? pv.body.hash, skipInvalid: over.skipInvalid ?? o.skipInvalid }, headers: over.key ? { 'idempotency-key': over.key } : {} });
      // Lab limits per lab and hour: upload 20, preview 60, apply 10, reset 3, undo 6 (a rejected call counts too). A re-run inside the hour reports a skip, not a failure.
      if (r.status === 429) test.skip(true, `Lab catalogue rate limit (apply 10 per hour per lab): ${r.text.slice(0, 140)}`);
      return r;
    } };
  };

  test.beforeAll(async ({ browser }) => {
    await ensureSession(browser, 'labOwner'); await ensureSession(browser, 'labTech');
    owner = tokenOf('labOwner', 'kiorly.lab.token'); tech = tokenOf('labTech', 'kiorly.lab.token');
  });

  test('baseline: owner summary names the lab and what a reset keeps; unauthenticated 401; the technologist is refused (403) on summary, upload and reset', async () => {
    const me = await call(LAB, owner, 'GET', '/auth/me'); expect(me.status).toBe(200); ownOrg = me.body.tenant.id; expect(me.body.tenant.name).toBe('Demo Diagnostics (synthetic)');
    const s = await call(LAB, owner, 'GET', '/catalogue/reset/summary'); expect(s.status).toBe(200); expect(s.body).toMatchObject({ confirmName: 'Demo Diagnostics (synthetic)', confirmWord: 'RESET', undoDays: 30 }); expect(s.body.keep.orders).toBeGreaterThan(0);
    existingCodes = (await tests()).map((t) => t.code);
    for (const [m, p] of [['GET', '/catalogue/reset/summary'], ['POST', '/catalogue/reset'], ['POST', '/catalogue/bulk-import/runs'], ['GET', '/catalogue/bulk-import/template.csv']] as const) expect((await call(LAB, null, m, p, m === 'POST' ? { json: {} } : {})).status, `${m} ${p} unauthenticated`).toBe(401);
    expect((await call(LAB, tech, 'GET', '/catalogue/reset/summary')).status).toBe(403);
    expect((await call(LAB, tech, 'POST', '/catalogue/reset', { json: { confirmText: 'RESET' } })).status).toBe(403);
    const t = await fetch(`${LAB}/catalogue/bulk-import/template.xlsx`, { headers: { authorization: `Bearer ${owner}` } }); expect(t.status).toBe(200); expect(t.headers.get('content-type')).toContain('spreadsheetml');
    const tc = await fetch(`${LAB}/catalogue/bulk-import/template.csv`, { headers: { authorization: `Bearer ${owner}` } }); expect(tc.status).toBe(200); expect(await tc.text()).toContain('name_en');
  });

  test('CSV upload + dry run: 2 valid rows and 1 refused (CODE_REQUIRED); the dry run writes nothing; an unknown mode is refused', async () => {
    const { up, pv } = await run('kx-e2e.csv', toCsv(rows), 'ADD_ONLY');
    expect(up.body).toMatchObject({ format: 'csv', rows: 3, missing: [] }); expect(pv.body.summary).toMatchObject({ rows: 3, errors: 1 }); expect(pv.body.summary.create + pv.body.summary.skip + pv.body.summary.unchanged).toBe(2);
    expect(pv.body.issues).toEqual(expect.arrayContaining([expect.objectContaining({ row: 4, field: 'code', code: 'CODE_REQUIRED', level: 'error' })])); expect(pv.body.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await tests()).map((t) => t.code).sort()).toEqual(existingCodes.sort()); // nothing written
    const bad = await call(LAB, owner, 'POST', `/catalogue/bulk-import/runs/${up.body.runId}/preview`, { json: { mode: 'WIPE_EVERYTHING' } }); expect(bad.status).toBe(400);
    const junk = await call(LAB, owner, 'POST', '/catalogue/bulk-import/runs', { json: { filename: 'x.exe', contentBase64: b64('MZ') } }); expect([415, 422]).toContain(junk.status);
    const other = await call(LAB, owner, 'GET', '/catalogue/bulk-import/runs/cmxdoesnotexist0000000000'); expect(other.status).toBe(404); // a run of another lab looks exactly like an unknown one
  });

  test('apply: invalid rows refused (IMPORT_INVALID) unless skipped; a stale hash is refused; with the right hash and skipInvalid the tests are created; a replay with the same key changes nothing', async () => {
    const r = await run('kx-e2e.csv', toCsv(rows), 'ADD_ONLY');
    const strict = await r.apply(); expect(strict.status, strict.text.slice(0, 200)).toBe(422); expect(strict.body.code).toBe('IMPORT_INVALID');
    const stale = await r.apply({ previewHash: '0'.repeat(64), skipInvalid: true }); expect(stale.status).toBe(409); expect(stale.body.code).toBe('STALE_PREVIEW');
    const key = `kx-${randomUUID()}`; const ok = await r.apply({ skipInvalid: true, key }); expect(ok.status, ok.text.slice(0, 300)).toBeLessThan(300);
    expect(ok.body).toMatchObject({ mode: 'ADD_ONLY', skippedInvalid: 1 }); expect(ok.body.created + ok.body.skipped + ok.body.unchanged).toBe(2); expect(ok.body.created).toBe(existingCodes.includes('KXE2E-A') ? 0 : 2);
    const again = await r.apply({ skipInvalid: true, key }); expect(again.status).toBeLessThan(300); expect(again.body.created).toBe(ok.body.created);
    expect(new Set((await tests()).map((t) => t.code))).toEqual(new Set([...existingCodes, 'KXE2E-A', 'KXE2E-B']));
    for (const t of await tests()) expect(t.orgId).toBe(ownOrg);
  });

  test('xlsx upload + dry run + apply creates the third test (a real .xlsx file)', async () => {
    const r = await run('kx-e2e.xlsx', xlsx('Tests', xrows), 'ADD_ONLY'); expect(r.up.body).toMatchObject({ format: 'xlsx', rows: 1 }); expect(r.pv.body.summary.errors).toBe(0);
    const ok = await r.apply(); expect(ok.status, ok.text.slice(0, 300)).toBeLessThan(300); expect(ok.body.created + ok.body.skipped).toBe(1);
    expect((await tests()).map((t) => t.code)).toEqual(expect.arrayContaining(['KXE2E-A', 'KXE2E-B', 'KXE2E-C']));
    const done = await call(LAB, owner, 'GET', `/catalogue/bulk-import/runs/${r.up.body.runId}`); expect(done.body.status).toBe('APPLIED');
  });

  test('reset: wrong word refused; open orders need an explicit acknowledgement (OPEN_ORDERS_REFERENCE_TESTS); then the whole own catalogue is archived, kept counts equal, undo restores everything once; reference list untouched', async () => {
    const before = (await call(LAB, owner, 'GET', '/catalogue/reset/summary')).body; expect(before.remove.tests).toBeGreaterThanOrEqual(3);
    const wrong = await call(LAB, owner, 'POST', '/catalogue/reset', { json: { confirmText: 'delete' } }); expect(wrong.status).toBe(400); expect(wrong.body.code).toBe('CONFIRMATION_MISMATCH');
    if (before.openOrders.count > 0) { const open = await call(LAB, owner, 'POST', '/catalogue/reset', { json: { confirmText: 'RESET' } }); expect(open.status).toBe(409); expect(open.body.code).toBe('OPEN_ORDERS_REFERENCE_TESTS'); }
    expect((await call(LAB, owner, 'GET', '/catalogue/reset/summary')).body.remove.tests, 'refused attempts archive nothing').toBe(before.remove.tests);
    const done = await call(LAB, owner, 'POST', '/catalogue/reset', { json: { confirmText: 'Demo Diagnostics (synthetic)', acknowledgeOpenOrders: true }, headers: { 'idempotency-key': `kx-${randomUUID()}` } });
    if (done.status === 429) test.skip(true, `lab reset limited: ${done.text.slice(0, 120)}`);
    expect(done.status, done.text.slice(0, 300)).toBeLessThan(300); const batchId = done.body.batchId as string; expect(batchId).toBeTruthy();
    let undone = false;
    try {
      expect(done.body.counts).toMatchObject({ tests: before.remove.tests, panels: before.remove.panels });
      const mid = (await call(LAB, owner, 'GET', '/catalogue/reset/summary')).body;
      expect(mid.remove).toMatchObject({ tests: 0, panels: 0, prices: 0 }); expect(mid.keep).toEqual(before.keep); // orders, invoices, results, result fields, intervals and the reference list stay
      expect(await tests()).toHaveLength(0); expect(mid.undo).toMatchObject({ id: batchId, undoable: true });
    } finally {
      const undo = await call(LAB, owner, 'POST', `/catalogue/reset/${batchId}/undo`); undone = undo.status < 300; expect(undo.status, undo.text.slice(0, 300)).toBeLessThan(300);
      expect(undo.body.restored).toMatchObject({ tests: before.remove.tests, panels: before.remove.panels }); expect(undo.body.skipped.tests).toBe(0);
    }
    expect(undone).toBe(true);
    const after = (await call(LAB, owner, 'GET', '/catalogue/reset/summary')).body; expect(after.remove).toEqual(before.remove); expect(after.keep).toEqual(before.keep);
    expect((await tests()).map((t) => t.code)).toEqual(expect.arrayContaining(['KXE2E-A', 'KXE2E-B', 'KXE2E-C']));
    const twice = await call(LAB, owner, 'POST', `/catalogue/reset/${batchId}/undo`); expect(twice.status).toBe(409); expect(twice.body.code).toBe('ALREADY_UNDONE');
    const foreign = await call(LAB, owner, 'POST', '/catalogue/reset/cmxnotmybatch000000000000/undo'); expect(foreign.status).toBe(404);
  });

  test.afterAll(async () => { // leave the demo lab as found: our three tagged tests are switched off again (the lab has no delete)
    if (!owner) return;
    for (const t of await tests().catch(() => [])) if (/^KXE2E-/.test(t.code) && !existingCodes.includes(t.code) && t.active) await call(LAB, owner, 'PUT', `/catalogue/tests/${t.id}`, { json: { active: false } });
  });
});
