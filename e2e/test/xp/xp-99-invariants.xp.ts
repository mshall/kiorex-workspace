import { describe, it, expect } from 'vitest';
import { q } from '../../src/db.js';
import { XP, kiorexPayInvariants, clinicMoneyInvariants, pharmacyInvariants } from '../../src/xp.js';

/**
 * xp-99: the last file of every harness run. Read-only sweeps over EVERYTHING the run wrote on the private databases (every xp suite and every legacy suite):
 *  - Gate D money invariants (double entry balances per transaction and in total, single capture, no negative liability, refund bounds, no refund of uncaptured money,
 *    one Clinic deposit per payment, no negative or over-reserved pharmacy stock);
 *  - delivery health: no product outbox row is DEAD, no Kiorex inbox receipt is duplicated, no Kiorex relay row was delivered twice;
 *  - privacy: no synthetic patient name or phone written by the suites appears in Kiorex's stored webhook receipts or relay rows.
 * Suite 40 purges its own edge payments after asserting them; everything else stays and is checked here.
 */
describe.skipIf(!XP)('xp-99 invariant sweep over the whole run', () => {
  it('Gate D: Kiorex Pay ledger invariants hold (D1 balanced tx, D2 trial balance, D3 single capture, D4 no negative liability, D5 refund bounds, D6/D7 no money without a capture)', async () => {
    const v = await kiorexPayInvariants();
    expect(v, JSON.stringify(v, null, 1)).toEqual([]);
    const n = Number((await q('kiorex_platform', `select count(*)::int n from "LedgerTx"`))[0].n);
    expect(n, 'the run posted ledger transactions (an empty ledger would make this sweep vacuous)').toBeGreaterThan(0);
  });

  it('Gate D: Clinic deposits and Pharmacy stock invariants hold', async () => {
    const v = [...(await clinicMoneyInvariants()), ...(await pharmacyInvariants())];
    expect(v, JSON.stringify(v, null, 1)).toEqual([]);
  });

  it('delivery: no outbox row is DEAD in Clinic, Kiorex, Pharmacy or Lab; each Kiorex receipt and relay delivery exists once per event id', async () => {
    for (const db of ['kiorly', 'kiorex_platform', 'kiorly_pharmacy', 'kiorly_lab']) {
      const dead = await q(db, `select type, count(*)::int n from "OutboxEvent" where status::text in ('DEAD','DEAD_LETTER','FAILED_PERMANENT') group by 1`);
      expect(dead, `${db} dead outbox rows`).toEqual([]);
    }
    expect(await q('kiorex_platform', `select "eventId", count(*)::int n from "WebhookReceipt" group by 1 having count(*) > 1`)).toEqual([]);
    expect(await q('kiorex_platform', `select "eventId", "targetKey", count(*)::int n from "RxRelayDelivery" where status = 'SENT' group by 1,2 having count(*) > 1`)).toEqual([]);
  });

  it('privacy: Kiorex stores no synthetic patient name or phone written by the suites in webhook receipts or relay rows', async () => {
    const names = (await q('kiorly', `select "lastNameEn" n, phone from "Patient" where "lastNameEn" ~ '^(Registrant|Race|Erx|Imaging|Fault|Passport)[0-9a-f]{6}$'`)) as { n: string; phone: string }[];
    expect(names.length, 'the suites created synthetic patients').toBeGreaterThan(0);
    const receipts = JSON.stringify(await q('kiorex_platform', `select payload from "WebhookReceipt"`));
    const relay = JSON.stringify(await q('kiorex_platform', `select "lastError", outcome, "targetKey" from "RxRelayDelivery"`));
    for (const { n, phone } of names) {
      expect(receipts.includes(n), `receipt leaks ${n}`).toBe(false); expect(relay.includes(n)).toBe(false);
      if (phone) expect(receipts.includes(phone.slice(-8)), `receipt leaks a phone`).toBe(false);
    }
  });
});
