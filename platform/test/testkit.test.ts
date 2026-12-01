// The shared test kit proves itself: a tiny in-memory two-tenant "API" with one deliberately leaky variant shows the sweep can fail, the ledger helpers are exact, and the route audit pins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ledger, routePolicy, tenantSweep as ts } from "../testkit/index.ts";

const doc = { paths: { "/api/v1/suppliers": { get: {}, post: {} }, "/api/v1/suppliers/{id}": { get: { parameters: [{ name: "id", in: "path" }] } }, "/api/v1/sales/{id}/receipt": { get: { parameters: [{ name: "id", in: "path" }] } }, "/api/v1/auth/login": { post: {} } } };
const A = { supplier: ["supplier-a-0001"], sale: ["sale-a-00000001"] };
const mkApi = (leaky: boolean) => async (tenant: "A" | "B", method: string, url: string) => {
  if (url.startsWith("/api/v1/auth")) return { status: 200, body: {} };
  if (tenant === "A") return { status: 200, body: { id: A.supplier[0], name: "ZZ-MARK" } };
  if (leaky && url.split("?")[0] === "/api/v1/suppliers") return { status: 200, body: [{ id: A.supplier[0] }] };
  return { status: url.includes("-a-") ? 404 : 200, body: [] };
};
const setup = () => {
  const routes = ts.routesFromOpenApi(doc as never);
  const inventory = ts.buildInventory(new Map([["Supplier", A.supplier], ["Sale", A.sale]]), ["org-a-0000001"], ["branch-a-00001"]);
  return { routes, inventory, cfg: { routes, inventory, skip: /\/auth\b/, leaks: ts.makeLeakDetector(["ZZ-MARK"], inventory) } };
};
test("sweep: routes expand to A's ids by resource, a clean API passes, a leaky one is reported, the detector sees A's own data", async () => {
  const { cfg, routes, inventory } = setup();
  assert.equal(routes.length, 5);
  assert.deepEqual(ts.expandRoute(inventory, routes.find((r) => r.path.endsWith("{id}") && r.path.includes("suppliers"))!), ["/api/v1/suppliers/supplier-a-0001"]);
  const asA = async (m: string, u: string) => mkApi(false)("A", m, u), clean = async (m: string, u: string) => mkApi(false)("B", m, u), leaky = async (m: string, u: string) => mkApi(true)("B", m, u);
  assert.ok((await ts.detectorSeesOwnData(cfg, asA as never)) >= 1);
  const ok = await ts.crossTenantSweep(cfg, clean as never); assert.deepEqual(ok.failures, []); assert.ok(ok.calls >= 4);
  const bad = await ts.crossTenantSweep(cfg, leaky as never); assert.equal(bad.failures.length, 2); assert.match(bad.failures[0]!, /GET \/api\/v1\/suppliers -> 200 leaked supplier-a-0001/);
  assert.deepEqual(await ts.lowPrivilegeSweep(cfg, [{ name: "cashier", call: clean as never }]), []);
  assert.equal((await ts.wideningSweep(cfg, leaky as never, "orgId=x", {})).length, 1);
  assert.deepEqual(await ts.unauthenticatedSweep(cfg, (async () => ({ status: 401, body: {} })) as never, /\/auth\b/), []);
  assert.equal((await ts.unauthenticatedSweep(cfg, (async () => ({ status: 200, body: {} })) as never, /\/auth\b/)).length, 4);
  assert.throws(() => ts.assertCoverage(cfg, { routes: 300, exportOrPrint: 5, byId: 50, list: 50, tables: 20, ids: 40 }));
  assert.equal(ts.sweepClasses(routes).exportOrPrint, 1);
});
test("sweep: assertUnchanged fails when a row changes during the sweep", async () => {
  let v = 1; await ts.assertUnchanged(async () => v, async () => {});
  await assert.rejects(ts.assertUnchanged(async () => v, async () => { v = 2; }));
});
test("route policy audit: unreviewed signed-in-only routes fail, stale pins are reported", () => {
  const routes = [{ id: "A.x", location: "A.x [/x]", isPublic: true, permissions: [] }, { id: "A.y", location: "A.y [/y]", isPublic: false, permissions: ["p"] }, { id: "A.z", location: "A.z [/z]", isPublic: false, permissions: [] }];
  const r = routePolicy.auditRoutePolicies(routes, new Set(["A.gone"]));
  assert.deepEqual([r.total, r.publicRoutes, r.permRoutes, r.unreviewed, r.staleReviewed], [3, 1, 1, ["A.z [/z]"], ["A.gone"]]);
  assert.deepEqual(routePolicy.auditRoutePolicies(routes, new Set(["A.z"])).unreviewed, []);
});
test("ledger helpers: exact decimal arithmetic, balance vs entries, sign rule, replay, limits, cash drawer, payment cover", async () => {
  assert.equal(ledger.sum(Array(10).fill("0.10")), "1.00"); assert.equal(ledger.sum(["-5.50", "2.25"]), "-3.25"); assert.equal(ledger.sum([]), "0");
  assert.ok(ledger.eq("10.50", "10.5")); assert.equal(ledger.cmp("0.3", "0.30"), 0); assert.equal(ledger.places("10.500"), 1);
  ledger.assertBalanceMatchesEntries("s", "-1.00", [{ type: "PAY", amount: "-0.40" }, { type: "PAY", amount: "-0.60" }], (t) => (t === "INVOICE" ? "positive" : "negative"));
  assert.throws(() => ledger.assertBalanceMatchesEntries("s", "5", [{ type: "PAY", amount: "-1" }]));
  assert.throws(() => ledger.assertBalanceMatchesEntries("s", "1.005", [{ amount: "1.005" }]), /more than 2/);
  assert.throws(() => ledger.assertBalanceMatchesEntries("s", "1", [{ type: "PAY", amount: "1" }], () => "negative"));
  ledger.assertWithin("c", "5", "0", "10"); assert.throws(() => ledger.assertWithin("c", "11", "0", "10"));
  let n = 1; await ledger.assertReplayPostsNothing("r", async () => ({ entries: n, balance: "1" }), async () => {});
  await assert.rejects(ledger.assertReplayPostsNothing("r", async () => ({ entries: n, balance: "1" }), async () => { n++; }));
  assert.equal(ledger.expectedCash({ float: "100.00", cashSales: ["20.00", "10.00"], cashRefunds: ["5.00"], creditCollected: ["2.50"] }), "127.50");
  ledger.assertPaymentsCover("p", "10.00", [{ method: "CARD", amount: "10.00" }]); ledger.assertPaymentsCover("p", "7.00", [{ method: "CASH", amount: "10.00" }]);
  assert.throws(() => ledger.assertPaymentsCover("p", "7.00", [{ method: "CARD", amount: "10.00" }])); assert.throws(() => ledger.assertPaymentsCover("p", "7.00", [{ method: "CASH", amount: "5.00" }]));
});
