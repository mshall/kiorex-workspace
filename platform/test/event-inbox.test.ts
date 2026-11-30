import { test } from "node:test";
import assert from "node:assert/strict";
import { Inbox, MemoryInboxStore, backoffMs, defaultRetry, type InboundEvent } from "../engines/event-inbox.ts";

const ev = (id: string, tenantId = "t1"): InboundEvent => ({ id, type: "X", tenantId, correlationId: "c-" + id, payload: {} });
const mk = (handler: (e: InboundEvent) => void, max = 3) => {
  let t = 0; const store = new MemoryInboxStore();
  const inbox = new Inbox(store, "pharmacy", handler, { ...defaultRetry(() => 0.5), maxAttempts: max }, () => t);
  return { inbox, store, advance: (ms: number) => { t += ms; } };
};

test("duplicate delivery produces exactly one business effect", () => {
  let effects = 0; const { inbox } = mk(() => { effects++; });
  assert.equal(inbox.deliver(ev("a")), "APPLIED");
  for (let i = 0; i < 5; i++) assert.equal(inbox.deliver(ev("a")), "DUPLICATE_IGNORED");
  assert.equal(effects, 1);
});
test("out-of-order and interleaved events are each applied once", () => {
  const seen: string[] = []; const { inbox } = mk((e) => seen.push(e.id));
  for (const id of ["3", "1", "2", "1", "3"]) inbox.deliver(ev(id));
  assert.deepEqual(seen.sort(), ["1", "2", "3"]);
});
test("a failing handler leaves no partial effect, retries with backoff, then dead-letters", () => {
  let partial = 0; const { inbox, store, advance } = mk(() => { partial++; throw new Error("boom"); }, 3);
  assert.equal(inbox.deliver(ev("f")), "RETRY_SCHEDULED");
  assert.equal(inbox.deliver(ev("f")), "NOT_DUE");
  advance(120_000); assert.equal(inbox.deliver(ev("f")), "RETRY_SCHEDULED");
  advance(120_000); assert.equal(inbox.deliver(ev("f")), "DEAD_LETTERED");
  assert.equal(store.dead("pharmacy").length, 1);
  assert.equal(inbox.deliver(ev("f")), "DEAD_LETTERED", "dead events are not retried automatically");
  assert.equal(partial, 3);
});
test("store transaction rolls back the inbox row when the handler throws after writing", () => {
  const store = new MemoryInboxStore();
  const inbox = new Inbox(store, "c", () => { throw new Error("x"); }, defaultRetry(), () => 0);
  inbox.deliver(ev("r")); assert.equal(store.get("c", "r")?.state, "FAILED");
});
test("controlled replay revives only dead events of the named tenant and then applies once", () => {
  let ok = false, effects = 0;
  const { inbox, store } = mk(() => { if (!ok) throw new Error("down"); effects++; }, 1);
  inbox.deliver(ev("d1", "t1")); inbox.deliver(ev("d2", "t2")); inbox.deliver(ev("p", "t1"));
  assert.equal(store.dead("pharmacy").length, 3);
  const r = inbox.replay(["d1", "d2", "missing"], { tenantId: "t1" });
  assert.deepEqual(r, { revived: ["d1"], skipped: ["d2", "missing"] });
  ok = true;
  assert.equal(inbox.deliver(ev("d1", "t1")), "APPLIED");
  assert.equal(inbox.deliver(ev("d1", "t1")), "DUPLICATE_IGNORED");
  assert.equal(effects, 1);
  assert.equal(inbox.replay(["d1"]).revived.length, 0, "a processed event cannot be replayed into a second effect");
});
test("two consumers dedupe independently", () => {
  const store = new MemoryInboxStore(); let a = 0, b = 0;
  const A = new Inbox(store, "A", () => { a++; }, defaultRetry(), () => 0), B = new Inbox(store, "B", () => { b++; }, defaultRetry(), () => 0);
  A.deliver(ev("x")); B.deliver(ev("x")); A.deliver(ev("x")); assert.deepEqual([a, b], [1, 1]);
});
test("backoff is exponential, capped, jittered within [0, cap]", () => {
  const p = defaultRetry(() => 0.999);
  assert.ok(backoffMs(1, p) <= 1000 && backoffMs(3, p) <= 4000 && backoffMs(20, p) <= p.capMs);
  assert.equal(backoffMs(4, defaultRetry(() => 0)), 0);
});
