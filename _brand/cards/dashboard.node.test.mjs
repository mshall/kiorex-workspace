// node --test dashboard.node.test.mjs : the dashboard engine, with a fixture product that registers widgets without touching the engine.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "./dashboard-engine.ts";

const base = { version: 1, category: "c", supportedContexts: ["clinical"], requiredCapabilities: [], allowedSizes: ["s", "m"], defaultSize: "s" };
const registry = E.createRegistry([
  { ...base, typeId: "alerts", titleKey: "alerts", mandatory: true },
  { ...base, typeId: "queue", titleKey: "queue", renamedFrom: ["waiting"] },
  { ...base, typeId: "money", titleKey: "money", requiredCapabilities: ["billing.read"] },
  { ...base, typeId: "note", titleKey: "note", multiple: true, options: { range: ["7d", "30d"] } },
]);
const template = { templateId: "fixture", version: 1, dashboardId: "home", widgets: [{ typeId: "alerts" }, { typeId: "queue" }, { typeId: "money" }] };
const who = { context: "clinical", capabilities: new Set() };
const ids = (l, bp = "wide") => E.visible(l, bp).map((x) => x.typeId);
const start = () => E.defaultLayout(registry, template, who);

test("only permitted widgets load", () => {
  assert.deepEqual(ids(start()), ["alerts", "queue"]);
  assert.deepEqual(ids(E.defaultLayout(registry, template, { ...who, capabilities: new Set(["billing.read"]) })), ["alerts", "queue", "money"]);
  assert.deepEqual(E.addable(registry, who, start()).map((d) => d.typeId), ["note"]);
  assert.equal(E.add(registry, who, start(), "money").instances.length, 2);
});

test("a mandatory widget cannot be removed, hidden by a saved layout or left out of it", () => {
  const l = start();
  assert.equal(E.remove(registry, template, l, l.instances[0].instanceId), l);
  const hidden = { ...l, instances: l.instances.map((x) => ({ ...x, hidden: true })) };
  assert.deepEqual(ids(E.resolveLayout(registry, template, who, hidden).layout), ["alerts"]);
  const without = { ...l, instances: l.instances.slice(1) };
  assert.deepEqual(ids(E.resolveLayout(registry, template, who, without).layout), ["alerts", "queue"]);
  assert.deepEqual(ids(E.resolveLayout(registry, { ...template, mandatory: ["queue"] }, who, hidden).layout), ["alerts", "queue"]);
});

test("remove, restore, add, reorder and resize, per breakpoint", () => {
  let l = start();
  const queue = l.instances[1].instanceId;
  l = E.remove(registry, template, l, queue);
  assert.deepEqual(ids(l), ["alerts"]);
  l = E.add(registry, who, l, "queue");
  assert.equal(l.instances.length, 2);
  l = E.add(registry, who, E.add(registry, who, l, "note"), "note");
  assert.equal(new Set(l.instances.map((x) => x.instanceId)).size, 4);
  l = E.move(l, "narrow", queue, 0);
  assert.equal(ids(l, "narrow")[0], "queue");
  assert.equal(ids(l, "wide")[0], "alerts");
  l = E.resize(registry, l, "wide", queue, "m");
  assert.equal(E.sizeAt(l.instances[1], "wide"), "m");
  assert.equal(E.sizeAt(l.instances[1], "narrow"), "s");
  assert.equal(E.resize(registry, l, "wide", queue, "xl"), l);
});

test("untrusted saved layouts: only ids, allowed sizes and allow-listed options survive", () => {
  const evil = { ...start(), instances: [
    { instanceId: "n1", typeId: "note", size: "xl", options: { range: "<script>", patient: "name" }, extra: "data", hidden: false },
    { instanceId: "n1", typeId: "note", size: "s", hidden: false },
    { instanceId: "../x", typeId: "queue" }, { instanceId: "u", typeId: "unknown" }, { instanceId: "m", typeId: "money" }, null,
  ] };
  const r = E.resolveLayout(registry, template, who, evil);
  assert.deepEqual(r.notices, ["dropped-unavailable"]);
  assert.deepEqual(ids(r.layout), ["alerts", "note"]);
  assert.deepEqual(r.layout.instances[1], { instanceId: "n1", typeId: "note", schemaVersion: 1, size: "s", options: { range: "7d" }, hidden: false });
  for (const bad of ["x", { schemaVersion: 2 }, { ...start(), dashboardId: "other" }, { ...start(), instances: Array(61).fill({}) }])
    assert.deepEqual(E.resolveLayout(registry, template, who, bad).notices, ["reset-invalid"]);
});

test("versions: renamed widgets keep their place, a newer template adds its widgets, removed ones stay removed", () => {
  const old = start();
  old.instances[1] = { ...old.instances[1], typeId: "waiting", size: "m" };
  old.instances[1].hidden = true;
  const next = { ...template, version: 2, widgets: [...template.widgets, { typeId: "note" }] };
  const { layout } = E.resolveLayout(registry, next, who, old);
  assert.equal(layout.instances.find((x) => x.typeId === "queue").size, "m");
  assert.deepEqual(ids(layout), ["alerts", "note"]);
  assert.equal(layout.templateVersion, 2);
});

test("store: scoped by tenant, product, dashboard and context; a stale save conflicts", async () => {
  const store = E.createMemoryStore(), key = { product: "fixture", dashboardId: "home", context: "clinical", tenantId: "t1" };
  const first = await store.save(key, start(), null);
  assert.ok(first.ok);
  assert.equal((await store.save(key, start(), null)).conflict, true);
  assert.ok((await store.save(key, start(), first.revision)).ok);
  assert.equal(await store.load({ ...key, tenantId: "t2" }), null);
});

test("registry rejects duplicate ids and impossible sizes", () => {
  assert.throws(() => E.createRegistry([{ ...base, typeId: "a" }, { ...base, typeId: "b", renamedFrom: ["a"] }]));
  assert.throws(() => E.createRegistry([{ ...base, typeId: "a", defaultSize: "xl" }]));
});
