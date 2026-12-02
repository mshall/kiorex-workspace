import { describe, it, expect, beforeAll } from 'vitest';
import { KIOREX_API } from '../../src/env.js';
import { XP } from '../../src/xp.js';

/**
 * ADR-101 part F: the single communication layer across products (planned with the comms-architecture session, 2 Dec 2026). Contract @kiorex/contracts 1.28.0
 * (`/comms/v1/requests`, opt-outs, purposes, usage), client @kiorex/engines 0.9.0 commsClient. Simulated providers only; every comms flag stays OFF outside this private stack.
 * Until the hub ingress (ADR-101 part A) answers on the private Kiorex, every scenario is reported as SKIPPED (never as a pass): the probe below decides.
 * When the hub and the product sides land, each `it.skipIf(!HUB)` body is filled in against the real processes; the titles are the acceptance criteria.
 */
let HUB = false;
describe.skipIf(!XP)('xp-08 ADR-101 single communication layer (brief F)', () => {
  beforeAll(async () => {
    const r = await fetch(`${KIOREX_API}/comms/v1/purposes`).catch(() => null);
    HUB = !!r && r.status !== 404;
  });
  it('probe: is the hub ingress (/comms/v1) built on this Kiorex tip?', () => { expect(typeof HUB).toBe('boolean'); });
  const pending = (title: string) => it.skipIf(!HUB)(title, () => { throw new Error('scenario not written yet: hub ingress now answers, implement this check (ADR-101 part F)'); });
  pending('F1 OTP via Passport: WhatsApp fails, SMS delivers, exactly one CommunicationDelivered');
  pending('F2 Clinic reminder in SHADOW mode: one legacy send, zero hub sends, one parity record');
  pending('F3 Clinic reminder in PRIMARY mode: the hub sends once and the status callback updates the Clinic row');
  pending('F4 hub down 10 minutes: Lab and Pharmacy keep working, rows queue, each is delivered once after recovery, OTP rows expire unsent');
  pending('F5 Lab critical value with the hub down: the local dashboard alert and escalation proceed (local-first safety rule)');
  pending('F6 STOP reply on WhatsApp: suppressed in the hub, CommunicationOptOutRecorded reaches the Clinic, next marketing SUPPRESSED, next reminder still sent');
  pending('F7 tenant isolation: a product key cannot read or cancel another product\'s communication or send for an unbound organisation');
  pending('F8 replay: the same signed request twice = NONCE_REUSED; the same idempotency key re-signed = DUPLICATE');
  pending('F9 no PHI: logs and events of the run carry no phone number, e-mail address, token or variable value');
});
