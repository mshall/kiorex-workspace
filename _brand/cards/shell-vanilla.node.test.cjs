const test = require("node:test"), assert = require("node:assert");
const { filter } = require("./shell-vanilla.js");
const items = [{ label: "Bookings" }, { label: "Billing book" }, { label: "الأشعة" }];
test("every word must match; prefix hits first; Arabic folded", () => {
  assert.deepStrictEqual(filter(items, "book").map((c) => c.label), ["Bookings", "Billing book"]);
  assert.deepStrictEqual(filter(items, "bill book").map((c) => c.label), ["Billing book"]);
  assert.deepStrictEqual(filter(items, "الاشعه").map((c) => c.label), ["الأشعة"]);
  assert.strictEqual(filter(items, "").length, 3);
});
