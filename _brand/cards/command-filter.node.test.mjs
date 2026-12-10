import { test } from "node:test";
import assert from "node:assert/strict";
import { filterCommands } from "./command-filter.ts";

const c = (label, group) => ({ id: label, label, group, run() {} });
const all = [c("Stock counts", "Stock"), c("Catalogue", "Stock"), c("Counter", "Sales"), c("الطلبات الإلكترونية")];

test("every word must match; label-prefix hits come first", () => {
  assert.deepEqual(filterCommands(all, "co").map((x) => x.label), ["Counter", "Stock counts"]);
  assert.deepEqual(filterCommands(all, "stock cat").map((x) => x.label), ["Catalogue"]);
  assert.equal(filterCommands(all, "  ").length, all.length);
  assert.equal(filterCommands(all, "zzz").length, 0);
});
test("Arabic matches without hamza or ta-marbuta precision", () => {
  assert.equal(filterCommands(all, "الالكترونيه").length, 1);
});
