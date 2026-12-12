// Consumer compatibility gate (Depth Master section 13, T14). Builds the release manifest from the product checkouts next to the workspace and
// fails on: a tarball that does not match its lockfile or its filename, a pinned @kiorex/contracts version with a breaking diff against the current
// source, a major-version split, or two tarballs of one version that differ in more than bundler chunk names. Lag inside the supported window is
// reported, not failed. Skips when the product checkouts are absent.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WORKSPACE } from "../registry/facts.ts";
// @ts-expect-error plain ESM scripts
import { contractBreaks } from "../compat/contract-diff.mjs";
// @ts-expect-error plain ESM scripts
import { normaliseName } from "../compat/vendor-provenance.mjs";
// @ts-expect-error plain ESM scripts
import { buildManifest, POLICY } from "../compat/release-manifest.mjs";

const ROOT = process.env.KX_ROOT ?? WORKSPACE;
const write = (root: string, rel: string, v: unknown) => { const p = join(root, rel); mkdirSync(join(p, ".."), { recursive: true }); writeFileSync(p, JSON.stringify(v)); };

test("bundler chunk names are normalised, real names are not", () => {
  assert.equal(normaliseName("ports-BM5UuL05.d.ts"), "ports.d.ts");
  assert.equal(normaliseName("dist/index.js"), "dist/index.js");
  assert.equal(normaliseName("./ports-CEFlMLjQ.js"), "./ports.js");
});

test("contract diff: removed path, removed event, newly required property and enum removal are breaking; additions are not", () => {
  const a = mkdtempSync(join(tmpdir(), "cd-a-")); const b = mkdtempSync(join(tmpdir(), "cd-b-"));
  write(a, "openapi/x.json", { paths: { "/a": { get: { operationId: "getA" } }, "/b": { post: { operationId: "postB" } } }, components: { schemas: { S: { type: "object", required: ["id"], properties: { id: { type: "string" }, k: { enum: ["X", "Y"] } } } } } });
  write(b, "openapi/x.json", { paths: { "/a": { get: { operationId: "getA" } }, "/c": { get: {} } }, components: { schemas: { S: { type: "object", required: ["id", "n"], properties: { id: { type: "string" }, k: { enum: ["X"] }, n: { type: "string" } } } } } });
  write(a, "events/E.schema.json", { type: "object" });
  const out = contractBreaks(a, b) as string[];
  for (const want of ["/b: path removed", "S: property n newly required", "enum value \"Y\" removed", "E.schema.json: event removed"]) assert.ok(out.some((o) => o.includes(want)), `${want} in ${out.join(" | ")}`);
  assert.ok(!out.some((o) => o.includes("/c")), "an added path is not a break");
});

test("the policy names a window for every package that has consumers", () => {
  for (const p of ["@kiorex/contracts", "@kiorex/engines", "@kiorex/pay-contract", "@kiorex/erx-core", "@kiorex/patient-identity"]) assert.ok(POLICY.window[p], p);
});

const present = existsSync(join(ROOT, "kiorex-contracts", "package.json")) && existsSync(join(ROOT, "clinics-management", ".git"));
test("release manifest of the checked-out consumers", { skip: !present && "product checkouts are not present" }, () => {
  const m = buildManifest(ROOT);
  assert.deepEqual(m.summary.lockfileProblems, [], "tarball does not match its lockfile integrity");
  assert.deepEqual(m.summary.packedIdentityMismatch, [], "tarball name or version differs from what the manifest pins");
  assert.deepEqual(m.summary.contractBreaks, {}, "a pinned @kiorex/contracts version has breaking changes against the current source");
  assert.deepEqual(m.summary.sameVersionNotSemanticallyEquivalent, [], "one version, two different contents");
  assert.ok(!m.summary.outsideWindow.some((x: string) => /OUT_MAJOR/.test(x)), `major split: ${m.summary.outsideWindow.join("; ")}`);
});
