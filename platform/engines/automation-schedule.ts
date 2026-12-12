// V5.1 Parts 23, 28, 197 (scenarios 2, 3, 30): business-timezone scheduling and a buffer that lets local transactions continue when the automation service is down.
/** Offset (minutes east of UTC) of an IANA zone at an instant, from Intl: follows daylight-saving rules without a bundled table. */
export function zoneOffsetMinutes(tz: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}
/** Next UTC instant at which the wall clock in `tz` reads hh:mm, strictly after `after`. Handles zones whose offset changes (Egypt resumed DST). */
export function nextDailyRun(after: Date, tz: string, hh: number, mm: number): Date {
  for (let d = 0; d <= 2; d++) {
    const base = new Date(after.getTime() + d * 86_400_000);
    const off = zoneOffsetMinutes(tz, base);
    const local = new Date(base.getTime() + off * 60_000);
    const guess = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hh, mm) - off * 60_000;
    const exact = guess - (zoneOffsetMinutes(tz, new Date(guess)) - off) * 60_000;     // re-check the offset at the target instant
    if (exact > after.getTime()) return new Date(exact);
  }
  throw new Error("NO_NEXT_RUN");
}

/** Standalone operation: if the automation service is unavailable the product's own transaction has already committed; the event waits here and is replayed once, in order, on recovery. */
export class EventBuffer<E extends { eventId: string }> {
  private q: E[] = []; private delivered = new Set<string>();
  private deliver: (e: E) => Promise<void>; private available: () => boolean;
  constructor(deliver: (e: E) => Promise<void>, available: () => boolean) { this.deliver = deliver; this.available = available; }
  async submit(e: E): Promise<"DELIVERED" | "BUFFERED" | "DUPLICATE"> {
    if (this.delivered.has(e.eventId) || this.q.some((x) => x.eventId === e.eventId)) return "DUPLICATE";
    if (!this.available()) { this.q.push(e); return "BUFFERED"; }
    await this.deliver(e); this.delivered.add(e.eventId); return "DELIVERED";
  }
  async drain(): Promise<number> {
    let n = 0;
    while (this.available() && this.q.length) { const e = this.q[0]!; await this.deliver(e); this.delivered.add(e.eventId); this.q.shift(); n++; }
    return n;
  }
  get pending() { return this.q.length; }
}
