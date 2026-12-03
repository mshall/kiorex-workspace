// Kiorly Pay acceptance scenario J (mandate 37): provider execution and payment configuration are not coupled to AWS-specific secrets or services.
// Checks run against the sibling repos next to this workspace (kiorex-platform, kiorex-pay-contract) and this workspace's infra and engines.
// Open couplings are a RATCHET (KNOWN_OPEN): a new coupling fails; a fixed one fails until it is removed from the list, so the list only shrinks.
// WRITE_EVIDENCE=1 writes platform/ops/results/pay-scenario-j.json (the evidence recorded in _docs/payments/PAY_SCENARIO_J_EVIDENCE.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { AwsSecretsManagerStore, HuaweiCsmsStore, createSecretResolver, isCloudPinned, neutralRef, parseSecretRef } from "../engines/secret-store.ts";
import type { HttpRequest } from "../engines/provider-transport.ts";

const WS = join(import.meta.dirname, "..", "..");
const PLATFORM = join(WS, "kiorex-platform", "apps", "api", "src");
const PAY_CONTRACT = join(WS, "kiorex-pay-contract", "src");
const TOFU = join(WS, "infra", "tofu");
const havePlatform = existsSync(join(PLATFORM, "pay", "psp-config.ts"));

const walk = (d: string): string[] => !existsSync(d) ? [] : readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) && !/\.(spec|test)\.ts$/.test(f) ? [p] : []; });
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const read = (p: string) => readFileSync(p, "utf8");

/** Provider execution and payment configuration code: pay, commissions, the vendor wire code, the pay contract. */
const executionFiles = () => [
  ...walk(join(PLATFORM, "pay")), ...walk(join(PLATFORM, "commissions")),
  ...["paymob", "fawry", "stripe"].map((v) => join(PLATFORM, "common", "providers", "vendors", `${v}.ts`)).filter(existsSync),
  ...walk(PAY_CONTRACT),
];
const AWS_TOKENS: Array<[RegExp, string]> = [
  [/@aws-sdk\//, "AWS SDK import"], [/\bsecretsmanager\b/i, "Secrets Manager API"], [/amazonaws\.com/, "AWS endpoint"], [/\bprocess\.env\.AWS_|\benv\.AWS_/, "AWS environment variable"],
  [/["'`]aws-sm:/, "reference pinned to AWS"], [/\bsignV4\b|\bsigv4\b/, "AWS request signing"], [/\bAwsSecretsManager/, "AWS secret store class"], [/arn:aws:/, "AWS ARN"],
];

function pspPurposes(): string[] { return [...read(join(PLATFORM, "pay", "psp-config.ts")).matchAll(/purpose: '([a-z0-9-]+)'/g)].map((m) => m[1]); }
function modulePurposes(cloud: "aws" | "huawei"): string[] {
  const v = read(join(TOFU, "modules", "payment_secrets", cloud, "variables.tf"));
  const block = v.slice(v.indexOf('variable "purposes"')); const list = block.slice(block.indexOf("default"), block.indexOf("]"));
  return [...list.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
}
const tfNames = (file: string, kind: "variable" | "output") => [...read(file).matchAll(new RegExp(`^${kind} "([a-z_]+)"`, "gm"))].map((m) => m[1]).sort();

// ---- open couplings found 3 Dec 2026 (ratchet). Each detector returns true while the coupling is present. ----
interface Coupling { id: string; what: string; owner: string; fix: string; present: () => boolean }
const KNOWN_OPEN: Coupling[] = [
  // empty since 3 Dec 2026: J-OPEN-1..4 closed by WS2 (kiorex-platform 0879bade, b4779da4). Add an entry only for a newly found coupling, with its detector.
];

const evidence: Record<string, unknown> = { scenario: "J cloud portability", date: new Date().toISOString().slice(0, 10), checks: {} as Record<string, string> };
const record = (k: string, v: string) => { (evidence.checks as Record<string, string>)[k] = v; };

test("J1 provider execution code has no AWS SDK, AWS endpoint, AWS signing, AWS ARN or AWS-pinned secret reference", { skip: !havePlatform }, () => {
  const hits: string[] = [];
  for (const f of executionFiles()) { const src = stripComments(read(f)); for (const [re, what] of AWS_TOKENS) if (re.test(src)) hits.push(`${relative(WS, f)}: ${what}`); }
  record("J1", hits.length ? `FAIL ${hits.join("; ")}` : `PASS ${executionFiles().length} files scanned`);
  assert.deepEqual(hits, []);
});

test("J2 payment configuration references are neutral (secret: or env:) and match the IaC containers on both clouds", { skip: !havePlatform }, () => {
  const purposes = pspPurposes();
  assert.ok(purposes.length >= 10, "PSP_SECRETS not found");
  for (const p of purposes) { const r = neutralRef("kiorex", "prod", p); assert.ok(parseSecretRef(r) && !isCloudPinned(r), r); }
  assert.ok(!/aws-sm:|huawei-csms:/.test(read(join(PLATFORM, "pay", "psp-config.ts"))), "psp-config pins a cloud");
  for (const cloud of ["aws", "huawei"] as const) { const missing = purposes.filter((p) => !modulePurposes(cloud).includes(p)); assert.deepEqual(missing, [], `${cloud} module lacks containers for ${missing}`); }
  for (const p of purposes) assert.ok(HuaweiCsmsStore.secretName(`/kiorex/prod/${p}`).length <= 64, p);
  // Per-account references (WS2 control plane, ProviderAccount.secretRefs) are written `secret:/kiorex/<env>/<name>`: neutral, bound by SECRET_STORE.
  // The engine still parses a bare path as bound (compatibility), but platform payment code refuses it (J6): a reference must name its store.
  for (const r of ["secret:/kiorex/prod/kashier-api-key", "secret:/kiorex/test/synthetic-acct-01-hmac", "env:KASHIER_API_KEY"]) assert.equal(isCloudPinned(r), false, r);
  for (const r of ["aws-sm:/kiorex/prod/kashier-api-key", "huawei-csms:/kiorex/prod/kashier-api-key"]) assert.equal(isCloudPinned(r), true, r);
  record("J2", `PASS ${purposes.length} PSP secret purposes neutral; containers on AWS and Huawei; CSMS names within 64; per-account refs secret:/kiorex/<env>/<name> neutral`);
});

test("J3 the same payment configuration resolves unchanged through AWS Secrets Manager, Huawei CSMS and the local store (wire-level fakes, no network)", { skip: !havePlatform }, async () => {
  const purposes = pspPurposes();
  const value = (p: string) => `fixture-${p}-value`; // fixture only, never a real credential
  const awsT = async (r: HttpRequest) => { const id = JSON.parse(r.body ?? "{}").SecretId as string; return { status: 200, headers: {}, body: JSON.stringify({ SecretString: value(id.split("/")[2]), VersionId: "aws-v1" }) }; };
  const hwT = async (r: HttpRequest) => { const name = /\/secrets\/([^/]+)\/versions\/latest$/.exec(r.url)![1]; return { status: 200, headers: {}, body: JSON.stringify({ version: { version_metadata: { id: "v1" }, secret_string: value(name.replace(/^kiorex-prod-/, "")) } }) }; };
  const seed = Object.fromEntries(purposes.map((p) => [`/kiorex/prod/${p}`, value(p)]));
  const resolvers = {
    "aws-sm": createSecretResolver({ store: "aws-sm", environment: "prod", productionClass: true, aws: { region: "eu-central-1" } }, { transport: awsT, awsCredentials: async () => ({ accessKeyId: "AKIDEXAMPLE", secretAccessKey: "fixture" }) }),
    "huawei-csms": createSecretResolver({ store: "huawei-csms", environment: "prod", productionClass: true, huawei: { endpoint: "https://csms.example.invalid", projectId: "p1" } }, { transport: hwT, huaweiToken: async () => "fixture-token" }),
    local: createSecretResolver({ store: "local", environment: "prod", productionClass: false }, { transport: awsT, localSeed: seed }),
  };
  for (const [store, r] of Object.entries(resolvers)) for (const p of purposes) {
    const h = await r.resolve(neutralRef("kiorex", "prod", p));
    assert.equal(h.reveal(), value(p), `${store} ${p}`); assert.equal(h.store, store);
  }
  record("J3", `PASS ${purposes.length} references x 3 stores resolved from one configuration`);
});

test("J4 infrastructure offers the same secret interface on both clouds (IaC modules and host secret contract)", () => {
  const m = (c: string, f: string) => join(TOFU, "modules", "payment_secrets", c, f);
  assert.deepEqual(tfNames(m("aws", "variables.tf"), "variable"), tfNames(m("huawei", "variables.tf"), "variable"));
  assert.deepEqual(tfNames(m("aws", "outputs.tf"), "output"), tfNames(m("huawei", "outputs.tf"), "output"));
  const lib = read(join(TOFU, "deploy", "host", "kx-lib.sh"));
  assert.match(lib, /aws\)[\s\S]*kx_secret_get\(\)/); assert.match(lib, /huawei\)[\s\S]*kx_secret_get\(\)/);
  record("J4", "PASS payment_secrets aws/huawei identical variables and outputs; kx-lib.sh secret contract on both clouds (Huawei path UNVERIFIED at runtime)");
});

test("J5 open couplings match the ratchet (new coupling fails; a fixed one must leave KNOWN_OPEN)", { skip: !havePlatform }, () => {
  const still = KNOWN_OPEN.filter((c) => c.present()).map((c) => c.id);
  const fixed = KNOWN_OPEN.filter((c) => !c.present()).map((c) => c.id);
  evidence.open = KNOWN_OPEN.filter((c) => c.present()).map(({ id, what, owner, fix }) => ({ id, what, owner, fix }));
  record("J5", `OPEN ${still.join(", ") || "none"}`);
  assert.deepEqual(fixed, [], `fixed, remove from KNOWN_OPEN: ${fixed.join(", ")}`);
});

test("J6 a payment secret reference must name its store: bare paths and cloud-pinned references are refused in pay, the control plane and channel-config (WS2 rule, agreed with WS4 3 Dec 2026)", { skip: !havePlatform }, () => {
  const pspConfig = read(join(PLATFORM, "pay", "psp-config.ts"));
  const paySecrets = read(join(PLATFORM, "pay", "pay-secrets.ts"));
  const controlPlane = read(join(PLATFORM, "pay", "orchestration", "control-plane.ts"));
  const channelRef = read(join(PLATFORM, "channel-config", "secret-ref.ts"));
  const problems: string[] = [];
  if (!/secretRef = \([^)]*\) => `secret:\//.test(pspConfig)) problems.push("pay secretRef() does not emit a neutral secret: reference");
  if (!/startsWith\('\/'\)\) return 'BARE_PATH'/.test(paySecrets)) problems.push("pay-secrets does not refuse a bare path");
  if (!/store === 'aws-sm' \|\| r\.store === 'huawei-csms'\) return 'CLOUD_PINNED'/.test(paySecrets)) problems.push("pay-secrets does not refuse cloud-pinned references");
  if (!/secretRefs\/\$\{k\} must be a secret reference with its store/.test(controlPlane)) problems.push("control plane does not validate ProviderAccount.secretRefs");
  if (/store: 'aws-sm', path: body/.test(channelRef) || !/return null; \/\/ a bare path names no store/.test(channelRef)) problems.push("channel-config secret-ref still resolves a bare path");
  if (/@aws-sdk\/|process\.env\.AWS_/.test(stripComments(paySecrets))) problems.push("pay-secrets reads cloud credentials itself (belongs in common/cloud-credentials)");
  record("J6", problems.length ? `FAIL ${problems.join("; ")}` : "PASS bare paths and cloud-pinned refs refused in pay, control plane and channel-config; secret: bound by SECRET_STORE; no binding = NO_STORE");
  assert.deepEqual(problems, []);
});

test("evidence file (WRITE_EVIDENCE=1)", { skip: process.env.WRITE_EVIDENCE !== "1" || !havePlatform }, () => {
  const rev = (d: string) => { try { return execFileSync("git", ["-C", d, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "unknown"; } };
  evidence.scanned = { "kiorex-platform": rev(join(WS, "kiorex-platform")), "kiorex-pay-contract": rev(join(WS, "kiorex-pay-contract")), workspace: rev(WS) };
  evidence.result = (evidence.open as unknown[]).length ? "PARTIAL: no AWS service or SDK coupling in provider execution; open configuration couplings listed" : "PASS";
  writeFileSync(join(WS, "platform", "ops", "results", "pay-scenario-j.json"), JSON.stringify(evidence, null, 2) + "\n");
});
